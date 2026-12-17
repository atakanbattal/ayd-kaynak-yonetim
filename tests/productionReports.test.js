import test from 'node:test';
import assert from 'node:assert/strict';
import { productionReports } from '../src/lib/productionReports.js';

const rec = (d, code, extra = {}) => ({
  record_date: '2026-03-' + String(d).padStart(2, '0'), robot_no: 'RK25', station: 1, line_name: 'A',
  part_code: code, part_duration: 90, ifs_duration: 90, ...extra,
});
const reports = (rows, from = '2026-03-01', code = '') => productionReports(rows, from, '2026-03-31', code);

test('Kod filtresi ve dönem başı, önceki kodu ya da aradaki farklı ürünü gizlemez', () => {
  const [daily, changes, returns] = reports([rec(7, 'a'), rec(2, 'A'), rec(1, ' A '), rec(4, 'B'), rec(6, '')], '2026-03-07', 'a');
  assert.deepEqual(daily.rows, [['07.03.2026', 1, 1, 1, 1, 100]]);
  assert.deepEqual(changes.rows[0].slice(-2), ['B', 'A']);
  assert.deepEqual(returns.rows[0].slice(-5), ['01.03.2026', '02.03.2026', '07.03.2026', 6, 4]);
});

test('İki istasyona aynı kod geldiğinde iki değişim ve bir farklı kod sayılır', () => {
  const [daily, changes, returns] = reports([rec(1,'A'), rec(1,'B',{station:2}), rec(3,'C'), rec(3,'C',{station:2}), rec(6,'C')]);
  assert.deepEqual(daily.rows[1].slice(1), [1,2,2,1,100]);
  assert.equal(changes.rows.length,2);
  assert.equal(returns.rows.length,0);
  assert.equal(daily.rows[2].at(-1),'—');
});

test('Robot karşılaştırması ve hat sırası eksik süreleri dışarıda tutar, eşitliği korur', () => {
  const data = [rec(1,'X'),rec(2,'X',{part_duration:110}), rec(3,'X',{part_duration:null}),
    rec(4,'X',{robot_no:'RK01',line_name:'B',part_duration:80,ifs_duration:null}),
    rec(5,'X',{robot_no:'RK27',line_name:'C',part_duration:80}), rec(6,'Y',{robot_no:'RK29'})];
  const [, , , robots, lines] = reports(data);
  assert.deepEqual(robots.rows[0], ['X','RK25',2,100,'RK01',1,80,-20]);
  assert.equal(robots.rows.at(-1)[4], 'Eşleşme yok');
  assert.deepEqual(lines.rows.map(row => row[1]), [1,1,3]);
  assert.deepEqual(lines.rows.map(row => row.at(-1)), ['—',100,50]);
});

test('Aynı günün farklı kodları raporlanır, son dolu kayıt tek kez hesaplanır', () => {
  const rows = [rec(1,'A'),rec(2,'B',{updated_at:'2026-03-03'}),rec(2,'C',{updated_at:'2026-03-02'}),rec(2,'',{updated_at:'2026-03-04'})];
  const [, changes, , , , conflicts] = reports(rows);
  assert.equal(changes.rows.length, 1);
  assert.deepEqual(conflicts.rows[0].slice(-2), ['B','C']);
});

test('Tesis raporu aynı gün başlayan istasyonları birleştirir ve başka robota geçişi bulur', () => {
  const rows = [rec(1,'A'), rec(1,'A',{station:2}), rec(2,'A'), rec(5,'A',{robot_no:'RK27'})];
  const intervals = reports(rows,'2026-03-04')[6].rows;
  assert.equal(intervals.length, 1);
  assert.deepEqual(intervals[0].slice(3), [4,'RK25 / 1, RK25 / 2','RK27 / 1']);
});
