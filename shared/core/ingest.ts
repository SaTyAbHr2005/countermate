import Papa from 'papaparse';
import { parseDate } from './dates.js';
import { parseAmount, parseQuantity } from './numbers.js';
import { ItemSchema, type Category, type Item } from './schema.js';

export const MAX_BYTES = 1_000_000;
export const MAX_ROWS = 2_000;
export const MAX_NAME_LENGTH = 80;
const BYTE_ORDER_MARK = String.fromCharCode(0xfeff);

export interface RowIssue {
  /** Spreadsheet row number: the header is row 1, the first item row 2. */
  row: number;
  message: string;
}

export interface IngestResult {
  items: Item[];
  errors: RowIssue[];
  warnings: RowIssue[];
  /** Set when the whole file is unusable; items is then empty. */
  fatal?: string;
}

type Field =
  | 'name'
  | 'qty'
  | 'unit'
  | 'sellPrice'
  | 'costPrice'
  | 'expiryDate'
  | 'soldLast7Days'
  | 'lastSoldDate'
  | 'leadTimeDays'
  | 'category';

const FIELD_ALIASES: Record<Field, string[]> = {
  name: ['name', 'item', 'itemname', 'product', 'productname', 'description', 'particulars'],
  qty: ['qty', 'quantity', 'stock', 'stockqty', 'closingstock', 'instock', 'balance', 'units'],
  unit: ['unit', 'uom', 'pack'],
  sellPrice: ['sellprice', 'sellingprice', 'price', 'mrp', 'rate', 'saleprice', 'sp'],
  costPrice: ['costprice', 'cost', 'purchaseprice', 'buyprice', 'cp', 'purchaserate'],
  expiryDate: ['expiry', 'expirydate', 'exp', 'expdate', 'bestbefore', 'usebefore', 'expireson'],
  soldLast7Days: [
    'soldlast7days',
    'sold7d',
    'sales7d',
    'weeklysales',
    'last7dayssales',
    'soldthisweek',
  ],
  lastSoldDate: ['lastsold', 'lastsolddate', 'lastsale', 'lastsaledate'],
  leadTimeDays: ['leadtime', 'leadtimedays', 'restockdays', 'supplierdays'],
  category: ['category', 'type', 'department', 'section'],
};

const REQUIRED: Field[] = ['name', 'qty', 'sellPrice'];

const CATEGORY_WORDS: Record<string, Category> = {
  grocery: 'grocery',
  kirana: 'grocery',
  staples: 'grocery',
  fmcg: 'grocery',
  snacks: 'grocery',
  beverages: 'grocery',
  bakery: 'bakery',
  bread: 'bakery',
  cakes: 'bakery',
  dairy: 'dairy',
  milk: 'dairy',
  produce: 'produce',
  fruits: 'produce',
  vegetables: 'produce',
  veg: 'produce',
  fruit: 'produce',
  otc: 'pharmacy_otc',
  pharmacyotc: 'pharmacy_otc',
  medicine: 'pharmacy_otc',
  pharmacy: 'pharmacy_otc',
  rx: 'pharmacy_rx',
  pharmacyrx: 'pharmacy_rx',
  prescription: 'pharmacy_rx',
  personalcare: 'personal_care',
  cosmetics: 'personal_care',
  toiletries: 'personal_care',
  apparel: 'apparel',
  clothing: 'apparel',
  fashion: 'apparel',
  garments: 'apparel',
  other: 'other',
};

const normalizeKey = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '');

function mapHeaders(headers: string[]): Map<Field, string> {
  const mapped = new Map<Field, string>();
  for (const header of headers) {
    const key = normalizeKey(header);
    for (const [field, aliases] of Object.entries(FIELD_ALIASES) as [Field, string[]][]) {
      if (!mapped.has(field) && aliases.includes(key)) mapped.set(field, header);
    }
  }
  return mapped;
}

function parseCategory(raw: string | undefined): Category {
  return CATEGORY_WORDS[normalizeKey(raw ?? '')] ?? 'other';
}

/** Keeps letters, combining marks (needed by Indic scripts) and digits. */
const slug = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^\p{L}\p{M}\p{N}]+/gu, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 60) || 'item';

/**
 * Removes control characters and bidirectional overrides, which can make a
 * name display differently from what it contains, then collapses spaces.
 */
const cleanText = (s: string) =>
  s
    .replace(/[\p{Cc}‪-‮⁦-⁩]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();

/** Raw cell text quoted back in an error message, kept short. */
const quote = (s: string) => (s.length > 20 ? `${s.slice(0, 20)}…` : s);

/** Truncates by characters, never splitting an emoji or surrogate pair. */
const truncate = (s: string, max: number) => Array.from(s).slice(0, max).join('');

/**
 * Turns a pasted or uploaded stock sheet into validated items. Bad rows are
 * reported with their row number and skipped; good rows still load.
 */
export function parseInventoryCsv(text: string): IngestResult {
  const result: IngestResult = { items: [], errors: [], warnings: [] };
  const fail = (fatal: string): IngestResult => ({ ...result, items: [], fatal });

  if (new TextEncoder().encode(text).length > MAX_BYTES) {
    return fail('The file is larger than 1 MB. Split it into smaller sheets.');
  }
  const clean = text.startsWith(BYTE_ORDER_MARK) ? text.slice(1) : text;
  if (!clean.trim()) return fail('The file is empty.');

  const parsed = Papa.parse<Record<string, string>>(clean, {
    header: true,
    skipEmptyLines: 'greedy',
    transformHeader: (h) => h.trim(),
    // Stop parsing one row past the limit instead of parsing a huge sheet.
    preview: MAX_ROWS + 1,
  });
  const rows = parsed.data;
  if (rows.length === 0) return fail('The sheet has a header row but no items.');
  if (rows.length > MAX_ROWS) return fail(`The sheet has more than ${MAX_ROWS} items.`);

  const columns = mapHeaders(parsed.meta.fields ?? []);
  const missing = REQUIRED.filter((f) => !columns.has(f));
  if (missing.length > 0) {
    const names = { name: 'item name', qty: 'quantity', sellPrice: 'selling price (or MRP)' };
    return fail(
      `Missing column: ${missing.map((f) => names[f as keyof typeof names]).join(', ')}.`,
    );
  }
  if (!columns.has('soldLast7Days')) {
    result.warnings.push({
      row: 1,
      message: 'No "sold last 7 days" column, so every item is treated as not selling.',
    });
  }

  const cell = (row: Record<string, string>, field: Field) => {
    const header = columns.get(field);
    return header === undefined ? undefined : row[header];
  };

  const merged = new Map<string, { item: Item; row: number }>();

  rows.forEach((row, index) => {
    const rowNo = index + 2;
    const error = (message: string) => result.errors.push({ row: rowNo, message });
    const warn = (message: string) => result.warnings.push({ row: rowNo, message });

    let name = cleanText(cell(row, 'name') ?? '');
    if (!name) return error('Item name is empty.');
    if (Array.from(name).length > MAX_NAME_LENGTH) {
      name = truncate(name, MAX_NAME_LENGTH);
      warn(`Name shortened to ${MAX_NAME_LENGTH} characters.`);
    }

    const qty = parseQuantity(cell(row, 'qty'));
    if (!qty.ok || qty.value === undefined) return error(`"${name}": quantity is not a number.`);
    if (qty.value.qty < 0) return error(`"${name}": quantity cannot be negative.`);

    const sell = parseAmount(cell(row, 'sellPrice'));
    if (!sell.ok || sell.value === undefined)
      return error(`"${name}": selling price is not a number.`);
    if (sell.value < 0) return error(`"${name}": selling price cannot be negative.`);

    const cost = parseAmount(cell(row, 'costPrice'));
    if (!cost.ok) return error(`"${name}": cost price is not a number.`);
    if (cost.value !== undefined && cost.value < 0)
      return error(`"${name}": cost price cannot be negative.`);
    if (cost.value !== undefined && cost.value > sell.value) {
      warn(`"${name}": cost is higher than the selling price, so no discount will be offered.`);
    }

    const sold = parseAmount(cell(row, 'soldLast7Days'));
    if (!sold.ok || (sold.value ?? 0) < 0)
      return error(`"${name}": sold last 7 days is not a valid number.`);

    const lead = parseAmount(cell(row, 'leadTimeDays'));
    const leadTimeDays =
      lead.ok && lead.value !== undefined && lead.value >= 0 && lead.value <= 90
        ? Math.round(lead.value)
        : undefined;
    if (lead.ok && lead.value !== undefined && leadTimeDays === undefined) {
      warn(`"${name}": restock time ignored, expected 0 to 90 days.`);
    }

    const rawExpiry = (cell(row, 'expiryDate') ?? '').trim();
    const expiryDate = rawExpiry ? parseDate(rawExpiry) : undefined;
    if (expiryDate === null)
      return error(`"${name}": expiry date "${quote(rawExpiry)}" is not a real date.`);

    const rawLastSold = (cell(row, 'lastSoldDate') ?? '').trim();
    let lastSoldDate = rawLastSold ? parseDate(rawLastSold) : undefined;
    if (lastSoldDate === null) {
      warn(`"${name}": last sold date "${quote(rawLastSold)}" ignored.`);
      lastSoldDate = undefined;
    }

    const item: Item = {
      id: '',
      name,
      category: parseCategory(cell(row, 'category')),
      qty: qty.value.qty,
      unit: truncate(cleanText(cell(row, 'unit') ?? ''), 16) || qty.value.unit || 'pcs',
      costPrice: cost.value,
      sellPrice: sell.value,
      expiryDate,
      soldLast7Days: sold.value ?? 0,
      lastSoldDate,
      leadTimeDays,
    };

    // The same product with the same expiry is one stock line; a different
    // expiry is a separate batch so the oldest one can be cleared first.
    const key = `${name.toLowerCase()}|${expiryDate ?? ''}`;
    const existing = merged.get(key)?.item;
    if (existing) {
      existing.qty += item.qty;
      existing.soldLast7Days += item.soldLast7Days;
      if (
        item.lastSoldDate &&
        (!existing.lastSoldDate || item.lastSoldDate > existing.lastSoldDate)
      ) {
        existing.lastSoldDate = item.lastSoldDate;
      }
      warn(`"${name}": duplicate row merged with an earlier row.`);
      return;
    }
    merged.set(key, { item, row: rowNo });
  });

  const usedIds = new Set<string>();
  for (const { item, row } of merged.values()) {
    const base = `${slug(item.name)}${item.expiryDate ? `-${item.expiryDate}` : ''}`;
    let id = base;
    for (let n = 2; usedIds.has(id); n++) id = `${base}-${n}`;
    usedIds.add(id);

    // Final gate: every item must satisfy the same schema the API enforces,
    // which also catches absurd values such as a 400-digit quantity.
    const checked = ItemSchema.safeParse({ ...item, id });
    if (!checked.success) {
      const field = checked.error.issues[0]?.path.join('.') ?? 'a value';
      result.errors.push({ row, message: `"${item.name}": ${field} is out of range.` });
      continue;
    }
    result.items.push(checked.data);
  }
  return result;
}

const EXPORT_COLUMNS = [
  'name',
  'category',
  'qty',
  'unit',
  'costPrice',
  'sellPrice',
  'expiryDate',
  'soldLast7Days',
  'lastSoldDate',
  'leadTimeDays',
] as const;

/**
 * Text that a spreadsheet would run as a formula is prefixed with an
 * apostrophe, so an exported sheet cannot execute anything when opened.
 */
function csvCell(value: unknown): string {
  if (value === undefined || value === null) return '';
  let s = String(value);
  if (typeof value === 'string' && /^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function itemsToCsv(items: Item[]): string {
  const lines = [EXPORT_COLUMNS.join(',')];
  for (const item of items) lines.push(EXPORT_COLUMNS.map((c) => csvCell(item[c])).join(','));
  return lines.join('\n');
}
