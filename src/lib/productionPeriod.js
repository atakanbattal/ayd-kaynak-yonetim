import { endOfMonth, endOfYear } from 'date-fns';

export function productionYears(records, currentYear) {
  const years = new Set([currentYear, currentYear - 1]);
  for (const { record_date } of records) {
    const year = Number(record_date?.slice(0, 4));
    if (Number.isInteger(year) && year >= 1900 && year <= 9999) years.add(year);
  }
  return [...years].sort((a, b) => b - a);
}

export function productionPeriod({ mode, year, month, range }) {
  if (mode === 'custom') return range;
  const annual = mode === 'year';
  const from = new Date(year, annual ? 0 : month, 1);
  return { from, to: annual ? endOfYear(from) : endOfMonth(from) };
}
