import * as XLSX from 'xlsx';

const cell = value => value && typeof value === 'object' ? value.value ?? JSON.stringify(value) : value ?? '';
const entries = obj => Object.entries(obj || {}).map(([label, value]) => [label, cell(value)]);

export function reportWorkbook(report) {
  const book = XLSX.utils.book_new();
  const names = new Set();
  function sheet(title, headers, rows) {
    if (!rows?.length) return;
    const base = (title || 'Detay').replace(/[\\/?:*\[\]']/g, ' ').trim().slice(0, 31) || 'Detay';
    let name = base;
    for (let n = 2; names.has(name.toUpperCase()); n++) {
      const suffix = ' ' + n;
      name = base.slice(0, 31 - suffix.length) + suffix;
    }
    names.add(name.toUpperCase());
    const values = [headers, ...rows].map(row => row.map(v => {
      const item = cell(v);
      return typeof item === 'string' ? item.slice(0, 32767) : item;
    }));
    const ws = XLSX.utils.aoa_to_sheet(values);
    ws['!cols'] = headers.map((_, i) => ({ wch: Math.min(65, Math.max(13, ...values.slice(0, 250).map(row => String(row[i] ?? '').length + 3))) }));
    ws['!autofilter'] = { ref: ws['!ref'] };
    XLSX.utils.book_append_sheet(book, ws, name);
  }
  sheet('Özet', ['Gösterge', 'Değer'], [
    ['Rapor', report.title], ['Rapor no', report.reportId], ...entries(report.filters),
    ...(report.kpiCards || []).map(k => [k.title, k.value]), ...entries(report.singleItemData),
  ]);
  const sections = [...(report.sections || [])];
  if (report.tableData) sections.push({ title: 'Kayıtlar', tableData: report.tableData });
  for (const section of sections) {
    if (section.type === 'chart') {
      const config = section.config || {};
      const fields = [...(config.bars || []), ...(config.lines || [])];
      if (!fields.length) fields.push({ key: config.dataKey || 'value', name: 'Değer' });
      sheet(section.title, ['Grup', ...fields.map(f => f.name || f.key)], section.data.map(point =>
        [point[config.xAxisKey || config.nameKey || 'name'], ...fields.map(f => point[f.key])]));
    } else if (section.type === 'list') {
      sheet(section.title, ['Başlık', 'Ayrıntı'], section.items.map(item => [item.header, item.details?.join('\n')]));
    } else {
      const table = section.tableData || section;
      if (!table.headers || !table.rows?.length) continue;
      const extra = table.rows.some(r => r[0] === '__DESC__');
      const rows = [];
      for (const row of table.rows) {
        if (row[0] === '__DESC__' && rows.length) {
          rows.at(-1)[table.headers.length] = row[1];
        } else rows.push([...row]);
      }
      sheet(section.title, extra ? [...table.headers, 'Açıklama'] : table.headers, rows);
    }
  }
  return book;
}

export function downloadReport(report) {
  const fileName = (report.reportId || report.title || 'rapor').replace(/[\\/?:*"<>|]/g, '-');
  XLSX.writeFile(reportWorkbook(report), fileName + '.xlsx', { compression: true });
}
