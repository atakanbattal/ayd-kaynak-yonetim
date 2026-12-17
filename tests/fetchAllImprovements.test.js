import assert from 'node:assert/strict';
import test from 'node:test';
import { fetchAllImprovements } from '../src/lib/fetchAllImprovements.js';

function queryWithPages(readPage) {
  return options => {
    assert.equal(options.count, 'exact');
    const order = [];
    return {
      order(column, { ascending = true } = {}) {
        order.push([column, ascending]);
        return this;
      },
      range(from, to) {
        assert.deepEqual(order, [['improvement_date', false], ['id', true]]);
        return readPage(from, to);
      },
    };
  };
}

for (const total of [0, 1000, 1167, 2000]) {
  test(`Tüm ${total} iyileştirme kaydını birer kez yükler`, async () => {
    const records = Array.from({ length: total }, (_, id) => ({ id }));
    const rows = await fetchAllImprovements(queryWithPages((from, to) => {
      assert.ok(from === 0 || from < total);
      return { data: records.slice(from, Math.min(to + 1, from + 1000)), count: total };
    }));
    assert.deepEqual(rows, records);
  });
}

test('Sonraki sayfa hatasında eksik liste döndürmez', async () => {
  const query = queryWithPages(from => from === 0
    ? { data: [{ id: 1 }], count: 2 }
    : { error: new Error('Bağlantı kesildi') });
  await assert.rejects(fetchAllImprovements(query), /Bağlantı kesildi/);
});

test('Sayfa sınırında yinelenen kayıtları rapora dahil etmez', async () => {
  const query = queryWithPages(() => ({ data: [{ id: 1 }], count: 2 }));
  await assert.rejects(fetchAllImprovements(query), /değişti/);
});
