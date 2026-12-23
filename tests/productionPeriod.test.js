import test from 'node:test';
import assert from 'node:assert/strict';
import { format } from 'date-fns';
import { productionPeriod, productionYears } from '../src/lib/productionPeriod.js';
import { productionReports } from '../src/lib/productionReports.js';
import { linePerformance } from '../src/lib/lineReport.js';

const date = d => format(d, 'yyyy-MM-dd');

test('Yıl listesinde önce güncel yıl ve geçmiş kayıt yılları tekrar etmeden yer alır', () => {
  const records = ['2023-01-01', '2023-05-31', '2024-01-01', null].map(record_date => ({ record_date }));
  assert.deepEqual(productionYears(records, 2026), [2026, 2025, 2024, 2023]);
});

test('Aylık rapor artık yılın son gününü, özel seçim ise seçilen aralığı korur', () => {
  const february = productionPeriod({ mode: 'month', year: 2024, month: 1 });
  assert.deepEqual([date(february.from), date(february.to)], ['2024-02-01', '2024-02-29']);
  const range = { from: new Date(2024, 8, 10), to: new Date(2025, 1, 20) };
  assert.deepEqual(productionPeriod({ mode: 'custom', range }), range);
  assert.deepEqual(productionPeriod({ mode: 'custom', range: {} }), {});
});

test('Yıllık rapor 1 Ocak ve 31 Aralık dahil aynı kodu farklı aylarda işleyen hatları karşılaştırır', () => {
  const records = ['2024-12-31', '2025-01-01', '2025-12-31', '2026-01-01'].map((record_date, i) => ({
    record_date, part_code: 'X', robot_no: 'RK01', station: 1, line_name: i === 2 ? 'B' : 'A',
    part_duration: 50 + i * 10, ifs_duration: 60,
  }));
  const { from, to } = productionPeriod({ mode: 'year', year: 2025, month: 7 });
  const ranking = productionReports(records, date(from), date(to), 'x')[4];
  const performance = linePerformance(ranking.lineDetails, 'B', false);
  assert.deepEqual(performance.ranking.rows, [['X', 2, 'B', 1, 70, 10, 16.67, 1, 0]]);
  assert.equal(ranking.rows[0][3], 1);
  assert.equal(ranking.rows[0][4], 60);
});
