import test from 'node:test';
import assert from 'node:assert/strict';
import { productionChanges, productionDraft } from '../src/lib/productionEntries.js';
import { monthlyProduction, repairAnalysis, repairGroups, lineRepairRates, repairSections, monthEnd, offsetMonth } from '../src/lib/repairAnalysis.js';

const records = [['2025-12-30', 1], ['2026-01-01', 2], ['2026-01-01', 3], ['2026-02-02', 15], ['2026-03-05', 8]]
  .map(([record_date, quantity]) => ({ record_date, quantity, total_cost: quantity * 2 }));
const totals = { '2026-01': { total_production: 100 }, '2026-02': { total_production: 900 },
  '2026-03': { total_production: 0 }, '2026-05': { total_production: 500 } };

test('Tamir oranı, satır veya ay ortalaması yerine adet ve üretim toplamlarından hesaplanır', () => {
  const s = repairAnalysis(records, totals, '2026-01-01', '2026-04-30');
  assert.equal(s.rate, 2);
  assert.equal(s.covered, 20);
  assert.equal(s.production, 1000);
  assert.equal(s.excluded, 8);
  assert.equal(s.cost, 56);
  assert.equal(s.rows[0].count, 2);
  assert.equal(s.rows[0].days, 1);
  assert.equal(s.rows[0].perThousand, 50);
  assert.equal(s.rows[1].delta, 15 * 100 / 900 - 5);
  assert.equal(s.rows[2].rate, null);
  assert.equal(s.rows[3].rate, null);
  assert.equal(s.worst.key, '2026-01');
  const series = repairSections(s, 2)[0].data;
  assert.deepEqual(series.map(r => r.rate), [5, 1.6667, null, null]);
  assert.equal(series[0].target, 2);
});

test('Kısmi ayın seçili günleri tam aylık üretime bölünmez', () => {
  const s = repairAnalysis(records, totals, '2026-01-02', '2026-02-02');
  assert.equal(s.rate, null);
  assert.equal(s.excluded, 15);
  assert.equal(s.rows[1].status, 'Kısmi ay');
  assert.equal(s.valid, 0);
  assert.equal(s.worst, undefined);
});

test('Üretimi olan boş ay ile eksik üretim ayrılır, boşluktan sonra değişim yoktur', () => {
  const s = repairAnalysis(records, totals, '2026-02-01', '2026-05-31');
  assert.equal(s.rows.at(-1).status, 'Tamir kaydı yok');
  assert.equal(s.rows.at(-1).rate, 0);
  assert.equal(s.rows.at(-1).delta, null);
  assert.equal(s.rate, 1500 / 1400);
  assert.equal(monthEnd('2024-02'), '2024-02-29');
  assert.equal(offsetMonth('2025-12', 1), '2026-01');
});

test('Dağılım her tamiri bir kez sayar, boş gruplar kaybolmaz', () => {
  const groups = repairGroups(records, r => r.quantity > 3 ? 'A' : null, r => r.total_cost);
  assert.deepEqual(groups.map(r => [r.name, r.quantity, r.count, r.cost]), [['A', 23, 2, 46], ['Belirtilmemiş', 6, 3, 12]]);
  assert.equal(groups.at(-1).cumulative, 100);
});

const counts = [
  { year_month: '2026-02', line_id: 'A', production_qty: 600 },
  { year_month: '2026-03', line_id: 'A', production_qty: 50 },
  { year_month: '2026-03', line_id: 'B', production_qty: 150 },
];
test('Aylık toplam yoksa hatlar otomatik kullanılır ve aylık giriş sonradan öncelik alır', () => {
  const estimate = repairAnalysis(records, totals, '2026-02-01', '2026-03-31', undefined, counts);
  assert.equal(estimate.production, 1100);
  assert.equal(estimate.rows[0].difference, -300);
  assert.equal(estimate.rows[0].fallback, false);
  assert.equal(estimate.rows[1].fallback, true);
  assert.equal(estimate.rows[1].rate, 4);
  assert.equal(totals['2026-03'].total_production, 0);
  const saved = { ...totals, '2026-03': { total_production: 400 } };
  assert.equal(monthlyProduction(saved, counts)('2026-03').production, 400);
  assert.equal(repairSections(estimate)[3].rows[1][4], 'Otomatik hat toplamı');
});

test('Aylık giriş ve hat toplamları ayrı tutulur, kısmi ay oran dışında kalır', () => {
  const rows = [['2026-02', 430973], ['2026-06', 434135], ['2026-08', 430366]].map(
    ([year_month, production_qty]) => ({ year_month, production_qty }));
  const values = { '2026-02': {total_production:429203}, '2026-06': {total_production:483099} };
  const read = monthlyProduction(values, rows);
  assert.equal(read('2026-02').difference, 1770);
  assert.equal(read('2026-06').difference, -48964);
  assert.equal(read('2026-08').production, 430366);
  assert.equal(read('2026-12').production, null);
  const partial = repairAnalysis([], values, '2026-08-02', '2026-08-31', undefined, rows);
  assert.equal(partial.production, 0);
  assert.equal(partial.rows[0].rate, null);
});

test('Hat ekranı doğru ayı açar, sadece değişenleri kaydeder ve yanlışlıkla silmeyi önler', () => {
  const lines = [{id:'A', name:'A'}, {id:'B', name:'B'}];
  const {entries} = productionDraft(lines, counts, '2026-02');
  assert.equal(entries[0].production_qty, '600');
  assert.equal(entries[1].production_qty, '');
  assert.deepEqual(productionChanges(entries,'2026-02'), []);
  for (const invalid of ['', '5.5','-1','test']) {
    entries[0].production_qty = invalid;
    assert.throws(() => productionChanges(entries,'2026-02'));
  }
  entries[0].production_qty = '0';
  assert.deepEqual(productionChanges(entries,'2026-02'), [{year_month:'2026-02',line_id:'A',production_qty:0}]);
});

test('Hat oranlarında başka hatların ve ayların üretimi kullanılmaz', () => {
  const rows = lineRepairRates(records.map(r => ({ ...r, source_line_id: 'A' })), counts,
    [{ key: '2026-03' }, { key: '2026-01' }], new Map([['A','Hat A'],['B','Hat B']]));
  assert.deepEqual(rows.map(r => [r.name, r.rate]), [['Hat A', 16], ['Hat B', 0], ['Hat A', null]]);
});
