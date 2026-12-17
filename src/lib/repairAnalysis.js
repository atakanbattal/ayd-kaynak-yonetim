const months = ['Oca', 'Şub', 'Mar', 'Nis', 'May', 'Haz', 'Tem', 'Ağu', 'Eyl', 'Eki', 'Kas', 'Ara'];
const monthLabel = m => months[Number(m.slice(5)) - 1] + ' ' + m.slice(0, 4);
export const monthEnd = m => new Date(Date.UTC(Number(m.slice(0, 4)), Number(m.slice(5)), 0)).toISOString().slice(0, 10);
export const offsetMonth = (m, step) => new Date(Date.UTC(Number(m.slice(0, 4)), Number(m.slice(5)) - 1 + step, 1)).toISOString().slice(0, 7);
export const decimal = (value, digits = 2) => value == null ? '—' : value.toLocaleString('tr-TR', { maximumFractionDigits: digits, minimumFractionDigits: digits });
export const percent = n => n == null ? '—' : '%' + decimal(n, 3);
export const points = n => n == null ? '—' : (n > 0 ? '+' : '') + decimal(n, 3);
const rounded = value => value == null ? null : Number(value.toFixed(4));
const sum = (rows, field) => rows.reduce((n, row) => n + row[field], 0);

// Aylık giriş her zaman öncelikli. Hat toplamı hesaplanır, aylık giriş olarak saklanmaz.
export function monthlyProduction(totals, lineCounts = []) {
  const sums = new Map();
  for (const row of lineCounts) {
    if (!(row.production_qty > 0)) continue;
    sums.set(row.year_month, (sums.get(row.year_month) || 0) + Number(row.production_qty));
  }
  return key => {
    const quantity = Number(totals[key]?.total_production);
    const plant = quantity > 0 ? quantity : null;
    const lines = sums.get(key) ?? null;
    return { plant, lines, difference: plant && lines ? lines - plant : null,
      production: plant ?? lines, fallback: !plant && !!lines };
  };
}

export function repairAnalysis(records, totals, from, to, costOf = row => Number(row.total_cost) || 0, lineCounts = []) {
  const productionFor = monthlyProduction(totals, lineCounts);
  const byMonth = new Map();
  for (const record of records) {
    const date = record.record_date;
    if (!date || date < from || date > to) continue;
    const key = date.slice(0, 7);
    const stats = byMonth.get(key) || { repairs: 0, count: 0, cost: 0, days: new Set() };
    stats.repairs += Number(record.quantity) || 0;
    stats.cost += costOf(record);
    stats.count++;
    stats.days.add(date);
    byMonth.set(key, stats);
  }
  const rows = [];
  // Dönemin sınırlarında seçilen günleri tam ay üretimine bölme.
  for (let key = from.slice(0, 7); key <= to.slice(0, 7); key = offsetMonth(key, 1)) {
    const stats = byMonth.get(key);
    const repairs = stats?.repairs ?? 0;
    const partial = from > key + '-01' || to < monthEnd(key);
    const { plant, lines, difference, production, fallback } = productionFor(key);
    const rate = !partial && production ? 100 * repairs / production : null;
    const previous = rows.at(-1)?.rate;
    const delta = rate != null && previous != null ? rate - previous : null;
    const status = partial ? 'Kısmi ay' : !production ? 'Üretim eksik' : fallback ? 'Hat toplamı' : !stats ? 'Tamir kaydı yok' : 'Hesaplandı';
    rows.push({ key, month: monthLabel(key), plant, lines, difference, fallback, production, repairs, rate, delta, status, cost: stats?.cost ?? 0,
      count: stats?.count ?? 0, days: stats?.days.size ?? 0, perThousand: rate == null ? null : rate * 10 });
  }
  const valid = rows.filter(r => r.rate != null);
  const production = sum(valid, 'production');
  const covered = sum(valid, 'repairs');
  const repairs = sum(rows, 'repairs');
  const ranked = [...valid].sort((a, b) => a.rate - b.rate);
  return { rows, production, repairs, covered, excluded: repairs - covered, cost: sum(rows, 'cost'),
    rate: production ? 100 * covered / production : null, valid: valid.length,
    best: ranked[0], worst: ranked.at(-1), latest: valid.at(-1) };
}

export function repairGroups(records, keyOf, costOf) {
  const groups = new Map();
  let total = 0;
  for (const row of records) {
    const name = keyOf(row) || 'Belirtilmemiş';
    const group = groups.get(name) || { name, quantity: 0, count: 0, cost: 0 };
    const quantity = Number(row.quantity) || 0;
    group.quantity += quantity;
    group.count++;
    group.cost += costOf(row);
    total += quantity;
    groups.set(name, group);
  }
  let cumulative = 0;
  return [...groups.values()].sort((a, b) => b.quantity - a.quantity).map(g => {
    cumulative += g.quantity;
    return { ...g, share: total ? g.quantity * 100 / total : null, cumulative: total ? cumulative * 100 / total : null };
  });
}

export function repairSections(summary, target = null) {
  const series = summary.rows.map(r => ({ month: r.month, repairs: r.repairs, rate: rounded(r.rate), target }));
  return [
    ...(summary.valid ? [{
      title: 'Aylık tamir oranı · üretime göre', type: 'chart', chartType: 'line', data: series,
      config: { xAxisKey: 'month', yAxisFormat: 'percent', xAxisAngle: -35, xAxisHeight: 70,
        lines: [{ key: 'rate', name: 'Tamir / üretim', format: 'percent', color: '#c2410c' },
          ...(target == null ? [] : [{ key: 'target', name: 'Hedef', format: 'percent', color: '#0f766e' }])] },
    }] : []),
    { title: 'Aylık tamir adedi', type: 'chart', chartType: 'bar', data: series,
      config: { xAxisKey: 'month', xAxisAngle: -35, xAxisHeight: 70, bars: [{ key: 'repairs', name: 'Tamir adedi', color: '#2563eb' }] } },
    { title: 'Tamir ve üretim karşılaştırması', headers: ['Ay', 'Üretim', 'Tamir', 'Oran (%)', 'Önceki aya fark (puan)', '1.000 adette', 'Kayıt', 'Tamir günü', 'Kapsam'],
      rows: summary.rows.map(r => [r.month, r.production, r.repairs, rounded(r.rate), rounded(r.delta), rounded(r.perThousand), r.count, r.days, r.status]),
      options: { rightAlignColumns: [1,2,3,4,5,6,7] } },
    ...(summary.rows.some(r => r.lines) ? [{
      title: 'Üretim kaynakları ve farklar', headers: ['Ay', 'Aylık giriş', 'Hat toplamı', 'Hat − aylık', 'Oranda kullanılan kaynak'],
      rows: summary.rows.map(r => [r.month, r.plant, r.lines, r.difference, r.rate == null ? r.status : r.fallback ? 'Otomatik hat toplamı' : 'Aylık giriş']),
    }] : []),
    { title: 'Hesaplama ve kapsam', type: 'list', items: [
      { header: 'Ağırlıklı tamir oranı ' + percent(summary.rate), details: [
        decimal(summary.covered, 0) + ' tamir / ' + decimal(summary.production, 0) + ' üretim × 100. Üretim verisi olan ' + summary.valid + ' tam ay kullanıldı.',
        decimal(summary.excluded, 0) + ' tamir oran dışında. Kısmi aylar veya üretimi olmayan aylar için yüzde hesaplanmaz.',
        ...(summary.rows.some(r => r.fallback && r.rate != null) ? ['Aylık girişi eksik aylar için hat toplamı otomatik kullanıldı. Eksik hat varsa oran yüksek çıkabilir.'] : []),
        'Tamir işlem adedi kullanılır. Aynı parça birden fazla kez tamir edilmiş olabilir.',
      ] },
      ...(summary.worst ? [{ header: 'En yüksek ve en düşük oran', details: [
        summary.worst.month + ' ' + percent(summary.worst.rate) + ' · ' + summary.best.month + ' ' + percent(summary.best.rate),
        ...(target == null ? [] : ['Hedef ' + percent(target) + ' üzerinde ' + summary.rows.filter(r => r.rate != null && r.rate > target).length + ' ay var.']),
      ] }] : []),
    ] },
  ];
}

export function groupSection(title, rows) {
  return { title, headers: ['Grup', 'Tamir', 'Kayıt', 'Tamirler içindeki pay (%)', 'Birikimli pay (%)', 'Maliyet (₺)'],
    rows: rows.map(r => [r.name, r.quantity, r.count, rounded(r.share), rounded(r.cumulative), Number(r.cost.toFixed(2))]),
    options: { rightAlignColumns: [1, 2, 3, 4, 5] } };
}


// Her hat yalnızca aynı ayın kendi üretim miktarıyla karşılaştırılır.
export function lineRepairRates(records, counts, months, names) {
  const stats = new Map();
  const get = (month, id) => {
    const key = month + ':' + id;
    if (!stats.has(key)) stats.set(key, { key, month, name: names.get(id) || 'Belirtilmemiş', repairs: 0, production: null });
    return stats.get(key);
  };
  const selected = new Set(months.map(r => r.key));
  for (const c of counts) {
    if (!selected.has(c.year_month) || !(c.production_qty > 0)) continue;
    const entry = get(c.year_month, c.line_id);
    entry.production = (entry.production || 0) + Number(c.production_qty);
  }
  for (const r of records) {
    const key = r.record_date?.slice(0,7);
    if (selected.has(key)) get(key, r.source_line_id).repairs += Number(r.quantity) || 0;
  }
  return [...stats.values()].map(r => ({ ...r, rate: r.production ? 100 * r.repairs / r.production : null }))
    .sort((a,b) => b.month.localeCompare(a.month) || (b.rate ?? -1) - (a.rate ?? -1) || b.repairs - a.repairs);
}
