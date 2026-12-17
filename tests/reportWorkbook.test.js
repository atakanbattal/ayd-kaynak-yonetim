import test from 'node:test';
import assert from 'node:assert/strict';
import * as XLSX from 'xlsx';
import { reportWorkbook } from '../src/lib/reportWorkbook.js';
import { separateTables, monthlyTrend, distribution, scrapPPM } from '../src/lib/reportSections.js';
import { readAllRows } from '../src/lib/readAllRows.js';

test('Ayrı tablolar, filtreler ve açıklamalar Excel dosyasında korunur', () => {
  const report = separateTables({ title: 'Deneme', filters: { Dönem: '2026' },
    tableData: { headers: ['Kod', 'Adet'], rows: [['0001', 0], ['__DESC__', 'açıklama'], ['===','==='], ['Alt/Tablo',''], ['Ad',''], ['Hat','']] } });
  const book = reportWorkbook(report);
  assert.deepEqual(book.SheetNames, ['Özet', 'Alt Tablo', 'Kayıtlar']);
  assert.equal(book.Sheets['Kayıtlar'].B2.v, 0);
  assert.equal(book.Sheets['Kayıtlar'].C2.v, 'açıklama');
  assert.equal(book.Sheets['Alt Tablo'].A2.v, 'Hat');
  assert.ok(XLSX.write(book, { type: 'buffer', bookType: 'xlsx' }).length);
});

test('Grafikler tarih sıralı sayısal değerlerle benzersiz sekmelere aktarılır', () => {
  const chart = monthlyTrend(['2026-02', '2026-01', '2026-02'], x => x, 'A'.repeat(40), 'Adet');
  const book = reportWorkbook({ title: 'Deneme', sections: [chart, chart] });
  assert.equal(book.SheetNames.length, 3);
  assert.ok(book.SheetNames.every(name => name.length <= 31));
  assert.equal(book.Sheets[book.SheetNames[1]].B3.v, 2);
  assert.equal(distribution('Hat', { A: 3, B: 1 }).rows[0][2], 75);
});

test('PPM tamamen hurda ve veri olmayan günleri ayırt eder', () => {
  assert.equal(scrapPPM(0, 0), null);
  assert.equal(scrapPPM(0, 1), 1000000);
  assert.equal(scrapPPM(999, 1), 1000);
});

test('Günlük üretim görünümü tarih ve hat birleşik anahtarıyla sayfalanır', async () => {
  const rows = [{ day: 1, line: 'A' }, { day: 1, line: 'B' }];
  const factory = () => ({ order() { return this; }, range(i) { return { count: rows.length, data: [rows[i]] }; } });
  assert.deepEqual(await readAllRows(factory, ['day','line']), rows);
  await assert.rejects(readAllRows(factory, ['day']));
});

import { annualImpact, costAtDate } from '../src/lib/improvementImpact.js';

test('Yıllık etki kayıt tarihindeki tarife veya kayıtlı birim maliyetle hesaplanır', () => {
  const line = { costs: [{ validFrom: '2026-04-01', totalCostPerSecond: 3 }, { validFrom: '2026-01-01', totalCostPerSecond: 2 }] };
  const row = { improvement_date: '2026-03-01', line_id: 1, prev_time: 30, new_time: 27, annual_quantity: 1000, impact: 0 };
  const getCost = (_,date) => costAtDate(line, date);
  assert.equal(annualImpact(row, getCost), 6000);
  assert.equal(annualImpact({ ...row, cost_snapshot: { totalCostPerSecond: 1 } }, getCost), 3000);
  assert.equal(annualImpact({ ...row, new_time: 40 }, getCost), 0);
  assert.equal(line.costs[0].totalCostPerSecond, 3);
});
