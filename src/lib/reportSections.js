// Eski raporlarda alt tablolar tek bir kayıt listesinin sonuna eklenmişti.
export function separateTables(report) {
  const table = report.tableData;
  if (!table?.rows?.some(row => row[0] === '===')) return report;
  const main = { ...table, rows: [] };
  const sections = [...(report.sections || [])];
  let active = main;
  for (let i = 0; i < table.rows.length; i++) {
    const row = table.rows[i];
    if (row[0] === '===' && row.every(c => c === '===') && table.rows[i+2]) {
      const title = table.rows[++i][0];
      const headers = [...table.rows[++i]];
      while (headers.length && !headers.at(-1)) headers.pop();
      active = { headers, rows: [] };
      sections.push({ title, tableData: active });
    } else active.rows.push(row.slice(0, active.headers.length));
  }
  return { ...report, tableData: main, sections };
}

export function monthlyTrend(rows, dateOf, title, label, amount = () => 1, format = 'number') {
  const monthly = new Map();
  for (const r of rows) {
    const month = dateOf(r)?.slice(0,7);
    if (!month) continue;
    monthly.set(month, (monthly.get(month) || 0) + (Number(amount(r)) || 0));
  }
  const data = [...monthly].sort(([a],[b]) => a.localeCompare(b)).map(([month,value]) => ({
    month, value: Number(value.toFixed(2)),
  }));
  return { type: 'chart', chartType: 'bar', data, title,
    config: { xAxisKey: 'month', xAxisAngle: -30, xAxisHeight: 60, yAxisFormat: format,
      bars: [{key:'value', name:label, format, color:'#2563eb'}] } };
}

export function distribution(title, counts, label = 'Kayıt') {
  const data = Object.entries(counts).sort((a,b) => b[1] - a[1]);
  const total = data.reduce((n, [,v]) => n + v, 0);
  return { title, headers: ['Grup', label, 'Pay (%)'], rows: data.map(([name, value]) =>
    [name, value, total ? Number((100 * value / total).toFixed(2)) : null]) };
}

export function scrapPPM(quantity, scrap) {
  const total = Number(quantity) + Number(scrap);
  return total > 0 ? Number(scrap) * 1000000 / total : null;
}
