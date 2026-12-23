import test from 'node:test';
import assert from 'node:assert/strict';
import { productionReports } from '../src/lib/productionReports.js';
import { linePerformance, lineReport } from '../src/lib/lineReport.js';
import { reportWorkbook } from '../src/lib/reportWorkbook.js';

const record = (day, line, code, duration, target = 90) => ({
  record_date: '2026-03-' + String(day).padStart(2, '0'), robot_no: 'RK25', station: 1,
  line_name: line, part_code: code, part_duration: duration, ifs_duration: target,
});
const records = [
  record(1, 'A', 'X', 80), record(2, 'A', 'X', 100), record(3, 'A', 'X', 90),
  record(4, 'B', 'X', 75, null), record(5, 'C', 'X', 75, 0),
  record(6, 'A', 'Y', 60), record(7, 'B', 'Y', 65, Infinity),
  record(8, 'A', 'Z', 120), record(9, 'C', 'Z', 0), record(10, 'N/A', 'Z', 90),
];
const ranking = productionReports(records, '2026-03-01', '2026-03-31')[4];

test('Hat seçimi, diğer hatlara göre sıra ve yüzde farkı korur. Ölçümler kendi ağırlığıyla sayılır', () => {
  const result = linePerformance(ranking.lineDetails, 'A', false);
  assert.deepEqual(result.ranking.rows[0], ['X', 3, 'A', 3, 90, 15, 20, 3, 66.67]);
  const [a] = result.lines;
  assert.equal(a.mean, 82.5);
  assert.equal(a.success, 75);
  assert.equal(a.leadership, 50);
  assert.equal(result.kpiCards.at(-1).value, '%75');
});

test('Ortak birinciliği her hat kazanır. Hedefi olmayan hat için sıfır başarı yazılmaz', () => {
  const result = linePerformance(ranking.lineDetails, '', false);
  assert.deepEqual(result.ranking.rows, ranking.rows);
  assert.deepEqual(result.lines.map(l => [l.name, l.wins, l.shared, l.leadership, l.success]), [
    ['C', 1, 1, 100, null], ['A', 1, 2, 50, 75], ['B', 1, 2, 50, null],
  ]);
  assert.equal(result.kpiCards.at(-1).value, '%75');
  const report = lineReport(result, {});
  assert.equal(report.sections[0].data[0].success, null);
  assert.equal(report.sections[1].data[2].missing, 2);
});

test('Tek hatlı ölçümler isteğe bağlıdır, birincilik oranını değiştirmez', () => {
  const result = linePerformance(ranking.lineDetails, 'A', true);
  assert.deepEqual(result.ranking.rows.at(-1), ['Z', '—', 'A', 1, 120, '—', '—', 1, 0]);
  assert.equal(result.lines[0].success, 60);
  assert.equal(result.lines[0].leadership, 50);
  const onlyZ = productionReports(records, '2026-03-08', '2026-03-31', 'z')[4];
  assert.equal(onlyZ.rows.length, 0);
  assert.equal(linePerformance(onlyZ.lineDetails, '', true).lines[0].leadership, null);
});

test('Dönem, kod, hat ve son kayıt kuralları grafik, tablo ve Excel için aynıdır', () => {
  const input = [...records, { ...record(3, 'A', 'X', 120), updated_at: '2026-03-09' }];
  const section = productionReports(input, '2026-03-02', '2026-03-04', ' x ')[4];
  const result = linePerformance(section.lineDetails, 'A', false);
  const report = lineReport(result, { Dönem: '02.03.2026 – 04.03.2026', 'Parça kodu': 'x' });
  assert.equal(report.filters.Hat, 'A');
  assert.deepEqual(report.sections[0].data, [{ name: 'A', success: 0, leadership: 0 }]);
  assert.deepEqual(report.sections[1].data, [{ name: 'A', onTarget: 0, over: 2, missing: 0 }]);
  const book = reportWorkbook(report);
  assert.equal(book.Sheets['Hat performansı'].C2.v, 110);
  const detail = book.Sheets[result.ranking.title];
  assert.equal(detail.G2.v, 46.67);
  assert.equal(detail.I2.v, 0);
  assert.equal(detail.A3, undefined);
});
