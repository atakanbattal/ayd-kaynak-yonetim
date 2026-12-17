import { readAllRows } from './readAllRows.js';

export function fetchAllImprovements(createQuery) {
  return readAllRows(options => createQuery(options).order('improvement_date', { ascending: false }));
}
