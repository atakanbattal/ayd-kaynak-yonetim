// Boş kalan eski değerlerin fark edilmeden toplamda kalmasını engelle.
export function productionChanges(entries, yearMonth) {
  return entries.flatMap(row => {
    const value = row.production_qty.trim();
    if (!value && row.original > 0) {
      throw new Error(row.line_name + ' için kayıtlı adet var. Üretim yoksa 0 girin.');
    }
    const quantity = Number(value);
    if (!Number.isSafeInteger(quantity) || quantity < 0) {
      throw new Error(row.line_name + ' için sıfır veya pozitif tam sayı girin.');
    }
    if (quantity === row.original) return [];
    return [{ year_month: yearMonth, line_id: row.line_id, production_qty: quantity }];
  });
}

export function productionDraft(lines, counts, key) {
  const [year, month] = key.split('-');
  const values = new Map(counts.filter(r => r.year_month === key).map(r => [r.line_id, Number(r.production_qty)]));
  const entries = lines.map(l => ({
    line_id: l.id, line_name: l.name, original: values.get(l.id) ?? 0,
    production_qty: values.has(l.id) ? String(values.get(l.id)) : ''
  }));
  return { year, month, entries };
}
