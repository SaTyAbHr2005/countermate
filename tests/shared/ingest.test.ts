import { itemsToCsv, MAX_ROWS, parseInventoryCsv } from '../../shared/core/ingest';
import { ItemSchema } from '../../shared/core/schema';

const HEADER = 'Item Name,Qty,MRP,Cost Price,Expiry,Sold last 7 days,Category';

describe('parseInventoryCsv', () => {
  it('maps common header spellings and parses a clean row', () => {
    const { items, errors, fatal } = parseInventoryCsv(
      `${HEADER}\nBrown Bread,18 pkt,₹50,38,30/11/2026,21,Bakery`,
    );
    expect(fatal).toBeUndefined();
    expect(errors).toEqual([]);
    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({
      name: 'Brown Bread',
      qty: 18,
      unit: 'pkt',
      sellPrice: 50,
      costPrice: 38,
      expiryDate: '2026-11-30',
      soldLast7Days: 21,
      category: 'bakery',
    });
    expect(ItemSchema.safeParse(items[0]).success).toBe(true);
  });

  it('handles a byte order mark, semicolons and Windows line endings', () => {
    const csv = `${String.fromCharCode(0xfeff)}name;quantity;price\r\nRice 5kg;10;450\r\n`;
    const { items, fatal } = parseInventoryCsv(csv);
    expect(fatal).toBeUndefined();
    expect(items[0]).toMatchObject({ name: 'Rice 5kg', qty: 10, sellPrice: 450 });
  });

  it('keeps Devanagari names intact', () => {
    const { items } = parseInventoryCsv('name,qty,price\nआटा 10 किलो,5,420');
    expect(items[0]?.name).toBe('आटा 10 किलो');
  });

  it('reports bad rows by row number and still loads the good ones', () => {
    const csv = [
      'name,qty,price,expiry',
      'Good Item,5,20,',
      ',5,20,',
      'Bad Qty,-2,20,',
      'Bad Price,3,free,',
      'Bad Date,3,20,31/02/2026',
    ].join('\n');
    const { items, errors } = parseInventoryCsv(csv);
    expect(items.map((i) => i.name)).toEqual(['Good Item']);
    expect(errors.map((e) => e.row)).toEqual([3, 4, 5, 6]);
    expect(errors[3]?.message).toContain('31/02/2026');
  });

  it('warns when cost is above the selling price but keeps the item', () => {
    const { items, warnings } = parseInventoryCsv('name,qty,price,cost\nOdd Item,1,10,12');
    expect(items).toHaveLength(1);
    expect(warnings.some((w) => w.message.includes('cost is higher'))).toBe(true);
  });

  it('warns once when there is no sales column', () => {
    const { items, warnings } = parseInventoryCsv('name,qty,price\nSalt,3,28');
    expect(items[0]?.soldLast7Days).toBe(0);
    expect(warnings).toEqual([{ row: 1, message: expect.stringContaining('not selling') }]);
  });

  it('merges duplicate rows with the same expiry and keeps other batches apart', () => {
    const csv = [
      'name,qty,price,expiry,sold last 7 days',
      'Milk,10,28,2026-12-01,5',
      'milk,4,28,2026-12-01,2',
      'Milk,6,28,2026-12-05,0',
    ].join('\n');
    const { items } = parseInventoryCsv(csv);
    expect(items).toHaveLength(2);
    expect(items[0]).toMatchObject({ qty: 14, soldLast7Days: 7, expiryDate: '2026-12-01' });
    expect(items[1]).toMatchObject({ qty: 6, expiryDate: '2026-12-05' });
    expect(new Set(items.map((i) => i.id)).size).toBe(2);
  });

  it('shortens very long names', () => {
    const { items, warnings } = parseInventoryCsv(`name,qty,price\n${'x'.repeat(120)},1,5`);
    expect(items[0]?.name).toHaveLength(80);
    expect(warnings[1]?.message).toContain('shortened');
  });

  it('falls back to "other" for unknown categories', () => {
    const { items } = parseInventoryCsv('name,qty,price,category\nKite,4,30,Toys');
    expect(items[0]?.category).toBe('other');
  });

  it.each([
    ['', 'empty'],
    ['   \n  ', 'empty'],
    ['name,qty,price', 'no items'],
    ['product,stock\nSoap,3', 'selling price'],
  ])('rejects unusable file %j', (csv, message) => {
    const result = parseInventoryCsv(csv);
    expect(result.items).toEqual([]);
    expect(result.fatal).toContain(message);
  });

  it('rejects sheets that are too large', () => {
    const rows = Array.from({ length: MAX_ROWS + 1 }, (_, i) => `Item ${i},1,1`);
    expect(parseInventoryCsv(`name,qty,price\n${rows.join('\n')}`).fatal).toContain('more than');
    expect(parseInventoryCsv('x'.repeat(1_000_001)).fatal).toContain('1 MB');
  });
});

describe('itemsToCsv', () => {
  it('round-trips through the parser', () => {
    const { items } = parseInventoryCsv(`${HEADER}\n"Bread, brown",18,50,38,30/11/2026,21,bakery`);
    const again = parseInventoryCsv(itemsToCsv(items));
    expect(again.items[0]).toMatchObject({
      name: 'Bread, brown',
      qty: 18,
      expiryDate: '2026-11-30',
    });
  });

  it('neutralises spreadsheet formulas in text cells', () => {
    const csv = itemsToCsv([
      {
        id: 'a',
        name: '=HYPERLINK("x")',
        category: 'other',
        qty: 1,
        unit: '@u',
        sellPrice: 5,
        soldLast7Days: 0,
      },
    ]);
    const row = csv.split('\n')[1]!;
    expect(row.startsWith(`"'=HYPERLINK(""x"")"`)).toBe(true);
    expect(row).toContain(",'@u,");
  });
});

describe('parseInventoryCsv hardening', () => {
  it('rejects absurd numbers through the schema instead of loading Infinity', () => {
    const { items, errors } = parseInventoryCsv(`name,qty,price\nBig,${'9'.repeat(400)},10`);
    expect(items).toEqual([]);
    expect(errors[0]).toMatchObject({ row: 2, message: expect.stringContaining('out of range') });
  });

  it('rejects merged duplicates that overflow the quantity limit', () => {
    const { items, errors } = parseInventoryCsv('name,qty,price\nX,900000,1\nX,900000,1');
    expect(items).toEqual([]);
    expect(errors[0]?.message).toContain('qty');
  });

  it('strips control characters and bidi overrides from names', () => {
    const { items } = parseInventoryCsv('name,qty,price\n"Soap\u202E\u0007 bar",2,30');
    expect(items[0]?.name).toBe('Soap bar');
  });

  it('keeps error messages short when a cell is huge', () => {
    const { errors } = parseInventoryCsv(`name,qty,price,expiry\nMilk,1,28,${'x'.repeat(5000)}`);
    expect(errors[0]!.message.length).toBeLessThan(80);
  });

  it('builds short ids that keep Indic letters readable', () => {
    const { items } = parseInventoryCsv(`name,qty,price\nहल्दी पाउडर,3,40\n${'ab '.repeat(26)},1,1`);
    expect(items[0]?.id).toBe('हल्दी-पाउडर');
    expect(items[1]!.id.length).toBeLessThanOrEqual(60);
  });
});
