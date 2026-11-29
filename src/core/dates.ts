/**
 * Date helpers that work on calendar days (yyyy-mm-dd strings), never on
 * times of day, so expiry maths cannot drift across time zones or DST.
 */

const MS_PER_DAY = 86_400_000;

const MONTH_NAMES = [
  'january',
  'february',
  'march',
  'april',
  'may',
  'june',
  'july',
  'august',
  'september',
  'october',
  'november',
  'december',
];

const pad = (n: number) => String(n).padStart(2, '0');

function toIso(year: number, month: number, day: number): string | null {
  if (month < 1 || month > 12 || day < 1) return null;
  const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
  if (day > daysInMonth) return null;
  return `${year}-${pad(month)}-${pad(day)}`;
}

const fullYear = (y: string) => (y.length === 2 ? 2000 + Number(y) : Number(y));

/** "Nov", "nov", "November" and "Sept" all resolve; "Novx" does not. */
function monthFromName(name: string): number | undefined {
  const key = name.toLowerCase();
  const index = MONTH_NAMES.findIndex((full) => key.length >= 3 && full.startsWith(key));
  return index === -1 ? undefined : index + 1;
}

/**
 * Parses the date formats shopkeepers actually type. Numeric dates are read
 * day-first (Indian convention). Returns an ISO date or null if the input is
 * not a real calendar date.
 */
export function parseDate(input: string): string | null {
  const s = input.trim().replace(/\s+/g, ' ');
  if (!s) return null;

  let m = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/.exec(s);
  if (m) return toIso(Number(m[1]), Number(m[2]), Number(m[3]));

  m = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2}|\d{4})$/.exec(s);
  if (m) return toIso(fullYear(m[3]!), Number(m[2]), Number(m[1]));

  m = /^(\d{1,2})[ -]([a-z]{3,9})[ ,-]*(\d{2}|\d{4})$/i.exec(s);
  if (m) {
    const month = monthFromName(m[2]!);
    return month ? toIso(fullYear(m[3]!), month, Number(m[1])) : null;
  }

  m = /^([a-z]{3,9})[ -](\d{1,2}),? (\d{4})$/i.exec(s);
  if (m) {
    const month = monthFromName(m[1]!);
    return month ? toIso(Number(m[3]), month, Number(m[2])) : null;
  }

  return null;
}

/** Today's calendar date in the user's local time zone. */
export function todayIso(now: Date = new Date()): string {
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

function utcDay(iso: string): number {
  const [y, m, d] = iso.split('-').map(Number);
  return Date.UTC(y!, m! - 1, d!);
}

/** Whole days from `from` to `to`; negative when `to` is earlier. */
export function daysBetween(from: string, to: string): number {
  return Math.round((utcDay(to) - utcDay(from)) / MS_PER_DAY);
}

export function addDays(iso: string, days: number): string {
  const d = new Date(utcDay(iso) + days * MS_PER_DAY);
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
}
