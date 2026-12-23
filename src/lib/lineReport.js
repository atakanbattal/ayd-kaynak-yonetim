const round = n => Math.round(n * 100) / 100;
const ratio = (value, total) => total ? round(100 * value / total) : null;
const number = n => n.toLocaleString('tr-TR');

// Hat filtresinden önce, aynı kodu işleyen tüm hatlarla kıyasla.
export function rankLines(code, measurements) {
  const sorted = [...measurements].map(([name, stats]) => ({
    code, name, ...stats, mean: stats.seconds / stats.count,
  })).sort((a, b) => a.mean - b.mean);
  const shared = sorted.length > 1;
  const best = sorted[0]?.mean;
  let rank = 1;
  return sorted.map((item, i) => {
    if (i && round(item.mean) !== round(sorted[i - 1].mean)) rank = i + 1;
    const gap = rank === 1 ? 0 : item.mean - best;
    return { ...item, rank: shared ? rank : null, gap: shared ? round(gap) : null,
      gapRate: shared ? ratio(gap, best) : null, success: ratio(item.onTarget, item.comparable) };
  });
}

export function lineRankingTable(details) {
  return {
    title: 'Kod bazında hat sıralaması',
    headers: ['Parça kodu', 'Sıra', 'Hat', 'Ölçüm', 'Ort. sn', 'Lidere fark (sn)', 'Fark (%)', 'IFS ölçümü', 'IFS başarısı (%)'],
    rows: details.map(d => [d.code, d.rank ?? '—', d.name, d.count, round(d.mean), d.gap ?? '—',
      d.gapRate ?? '—', d.comparable, d.success ?? '—']),
    options: { rightAlignColumns: [1, 3, 4, 5, 6, 7, 8] },
  };
}

export const lineNote = 'IFS başarısı yalnızca hedefi olan ölçümlerde hesaplanır. Hedefe eşit veya daha kısa süreler başarılıdır. Birincilik oranı, hattın ortak kodlarının yüzde kaçında en hızlı olduğunu gösterir. En kısa süreyi paylaşan hatların her biri birinci sayılır.';
export const rankNote = 'Her kodda en kısa ortalama süre birinci olur. Yüzde fark, liderin süresine göre hesaplanır. Tek hat seçseniz de sıralama tüm hatları kapsar. Tek hatta ölçülen kodlar sıralamaya girmez.';

export function linePerformance(details, selected, includeSingle) {
  const visible = details.filter(d => (includeSingle || d.rank != null) && (!selected || d.name === selected));
  const groups = new Map();
  const codes = new Set();
  let count = 0, comparable = 0, onTarget = 0;
  for (const d of visible) {
    const line = groups.get(d.name) ?? { name: d.name, count: 0, seconds: 0, comparable: 0, onTarget: 0, shared: 0, wins: 0 };
    line.count += d.count;
    line.seconds += d.seconds;
    line.comparable += d.comparable;
    line.onTarget += d.onTarget;
    if (d.rank != null) line.shared++;
    if (d.rank === 1) line.wins++;
    groups.set(d.name, line);
    codes.add(d.code);
    count += d.count;
    comparable += d.comparable;
    onTarget += d.onTarget;
  }
  const lines = [...groups.values()].map(l => ({
    ...l, mean: round(l.seconds / l.count), success: ratio(l.onTarget, l.comparable),
    leadership: ratio(l.wins, l.shared), over: l.comparable - l.onTarget, missing: l.count - l.comparable,
  })).sort((a, b) => (b.leadership ?? -1) - (a.leadership ?? -1) || b.shared - a.shared ||
    a.name.localeCompare(b.name, 'tr', { numeric: true }));
  const kpiCards = [
    { title: 'Hat', value: number(lines.length) },
    { title: 'Parça kodu', value: number(codes.size) },
    { title: 'Ölçüm', value: number(count) },
    { title: 'Hedefte / IFS ölçümü', value: number(onTarget) + ' / ' + number(comparable) },
    { title: 'IFS başarısı', value: comparable ? '%' + number(ratio(onTarget, comparable)) : 'Hedef yok' },
  ];
  return { lines, kpiCards, ranking: lineRankingTable(visible), selected, includeSingle };
}

export function lineReport({ lines, kpiCards, ranking, selected, includeSingle }, filters) {
  const sections = [];
  const chart = { halfWidth: lines.length <= 6, maxBarSize: 72, xAxisAngle: -25, yAxisWidth: 40, height: 212,
    showValues: lines.length <= 5 };
  const rates = [];
  if (lines.some(l => l.comparable)) rates.push({ key: 'success', name: 'IFS başarısı (%)', color: '#047857' });
  if (lines.some(l => l.shared)) rates.push({ key: 'leadership', name: 'Birincilik oranı (%)', color: '#4f46e5' });
  if (rates.length) sections.push({
    type: 'chart', chartType: 'bar', title: 'Hat performans oranları (%)',
    data: lines.map(({ name, success, leadership }) => ({ name, success, leadership })),
    config: { ...chart, yAxisFormat: 'percent', yAxisDomain: [0, 100], bars: rates },
  });
  sections.push({
    type: 'chart', chartType: 'bar', title: 'IFS hedefine göre ölçümler',
    data: lines.map(({ name, onTarget, over, missing }) => ({ name, onTarget, over, missing })),
    config: { ...chart, bars: [
      { key: 'onTarget', name: 'Hedefte', color: '#047857' },
      { key: 'over', name: 'Hedef üstü', color: '#d97706' },
      { key: 'missing', name: 'Hedefsiz', color: '#94a3b8' },
    ] },
  }, {
    title: 'Hat performansı',
    headers: ['Hat', 'Ölçüm', 'Ort. sn', 'Hedefte', 'Hedef üstü', 'Hedefsiz', 'IFS başarısı (%)', 'Ortak kod', 'Birincilik', 'Birincilik (%)'],
    rows: lines.map(l => [l.name, l.count, l.mean, l.onTarget, l.over, l.missing, l.success ?? '—', l.shared, l.wins, l.leadership ?? '—']),
    options: { keepTogether: true, compact: true, rightAlignColumns: [1, 2, 3, 4, 5, 6, 7, 8, 9] },
  }, ranking, { type: 'list', title: 'Hesaplama yöntemi', items: [
    { header: 'Hat performansı', details: [lineNote] },
    { header: 'Parça koduna göre sıralama', details: [rankNote] },
  ] });
  return {
    title: 'Hat sıralaması ve performans raporu', landscape: true, reportId: 'HAT-' + Date.now(),
    filters: { ...filters, Hat: selected || 'Tüm hatlar', Kapsam: includeSingle ? 'Tüm kodlar' : 'En az iki hatta ölçülen kodlar' },
    kpiCards, sections,
  };
}
