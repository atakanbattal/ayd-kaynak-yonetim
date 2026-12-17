// Sayfa boyutu sunucuda daha düşük olsa da alınan satır sayısı kadar ilerle.
export async function readAllRows(createQuery) {
  const rows = [];
  let total;
  do {
    const { data, error, count } = await createQuery({ count: 'exact' })
      .order('id').range(rows.length, rows.length + 999);
    if (error) throw error;
    total ??= count;
    if (count == null || total !== count || (!data.length && rows.length < total)) {
      throw new Error('Kayıtların tamamı alınamadı. Lütfen tekrar deneyin.');
    }
    rows.push(...data);
  } while (rows.length < total);
  if (rows.length !== total || new Set(rows.map(r => r.id)).size !== total) {
    throw new Error('Kayıtlar yükleme sırasında değişti. Lütfen tekrar deneyin.');
  }
  return rows;
}
