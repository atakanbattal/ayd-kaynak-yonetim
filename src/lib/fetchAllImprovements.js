// Her sayfa için yeni sorgu oluşturulur. Aynı günün kayıtları sayfalar
// arasında yer değiştirmesin diye ikinci sıralama anahtarı id'dir.
export async function fetchAllImprovements(createQuery) {
  const pageSize = 1000;
  const rows = [];
  let total;

  do {
    const { data, count, error } = await createQuery({ count: 'exact' })
      .order('improvement_date', { ascending: false })
      .order('id')
      .range(rows.length, rows.length + pageSize - 1);

    if (error) throw error;
    if (count == null || (total !== undefined && count !== total) || (!data.length && rows.length < count)) {
      throw new Error('İyileştirme kayıtlarının tamamı yüklenemedi. Lütfen tekrar deneyin.');
    }
    total = count;
    rows.push(...data);
  } while (rows.length < total);

  if (rows.length !== total || new Set(rows.map(row => row.id)).size !== total) {
    throw new Error('İyileştirme listesi yükleme sırasında değişti. Lütfen tekrar deneyin.');
  }
  return rows;
}
