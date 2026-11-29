import { addDays, daysBetween, parseDate, todayIso } from '../../shared/core/dates';

describe('parseDate', () => {
  it.each([
    ['2026-11-29', '2026-11-29'],
    ['29/11/2026', '2026-11-29'],
    ['29-11-26', '2026-11-29'],
    ['5.1.2027', '2027-01-05'],
    ['29 Nov 2026', '2026-11-29'],
    ['29-nov-26', '2026-11-29'],
    ['3 September 2027', '2027-09-03'],
    ['4 Sept 2027', '2027-09-04'],
    ['Nov 29, 2026', '2026-11-29'],
    ['  29/11/2026  ', '2026-11-29'],
  ])('reads %s', (input, expected) => {
    expect(parseDate(input)).toBe(expected);
  });

  it('reads numeric dates day-first', () => {
    expect(parseDate('03/04/2027')).toBe('2027-04-03');
  });

  it.each(['31/02/2026', '29/02/2027', '00/10/2026', '12/13/2026', 'Novx 3 2026', 'tomorrow', ''])(
    'rejects %j',
    (input) => {
      expect(parseDate(input)).toBeNull();
    },
  );

  it('accepts 29 February in a leap year', () => {
    expect(parseDate('29/02/2028')).toBe('2028-02-29');
  });
});

describe('day arithmetic', () => {
  it('counts whole days across months and years', () => {
    expect(daysBetween('2026-11-29', '2026-12-01')).toBe(2);
    expect(daysBetween('2026-12-31', '2027-01-01')).toBe(1);
    expect(daysBetween('2026-11-29', '2026-11-28')).toBe(-1);
  });

  it('adds and subtracts days', () => {
    expect(addDays('2026-11-29', 3)).toBe('2026-12-02');
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
  });

  it('uses the local calendar day for today', () => {
    expect(todayIso(new Date(2026, 10, 29, 23, 59))).toBe('2026-11-29');
    expect(todayIso(new Date(2026, 0, 5, 0, 1))).toBe('2026-01-05');
  });
});
