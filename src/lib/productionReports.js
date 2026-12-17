const codeOf = value => String(value ?? '').trim().toUpperCase();
const dateLabel = day => day.split('-').reverse().join('.');
const daysBetween = (a, b) => (Date.parse(b) - Date.parse(a)) / 86400000;
const round = n => Math.round(n * 100) / 100;
const robotName = value => codeOf(value).replace(/^RK[ -]*0*(\d+)$/, (_, digits) => 'RK' + digits.padStart(2, '0'));
const focalRobots = ['RK25', 'RK27', 'RK29'];

function addMeasurement(map, key, row) {
  const measured = Number(row.part_duration);
  if (!key || !(measured > 0) || !Number.isFinite(measured)) return;
  const stats = map.get(key) ?? { count: 0, seconds: 0, comparable: 0, onTarget: 0 };
  stats.count++;
  stats.seconds += measured;
  const target = Number(row.ifs_duration);
  if (target > 0) {
    stats.comparable++;
    if (measured <= target) stats.onTarget++;
  }
  map.set(key, stats);
}

const average = stats => stats.seconds / stats.count;

// Önce tüm geçmişi sırala. Dönem ve kod filtresi önce uygulanırsa aradaki
// başka bir kod veya dönemden önceki son bağlama kaybolur.
export function productionReports(records, from, to, search = '') {
  const days = new Map();
  const stations = new Map();
  const previousStarts = new Map();
  const codes = new Map();
  const changes = [];
  const startsByCode = new Map();
  const intervals = [];
  const returns = [];
  const robots = [];
  const lines = [];
  const term = codeOf(search);
  const byStationDay = new Map();
  const conflicts = [];
  for (const row of records) {
    if (!row.record_date || row.record_date > to) continue;
    const key = JSON.stringify([row.record_date, robotName(row.robot_no) || row.robot_id, row.station]);
    const group = byStationDay.get(key) || { codes: new Set() };
    const code = codeOf(row.part_code);
    if (code) group.codes.add(code);
    const stamp = Date.parse(row.updated_at || row.created_at) || 0;
    if (!group.row || (code && !group.row.part_code?.trim()) ||
        (!!code === !!group.row.part_code?.trim() && stamp >= group.stamp)) {
      group.row = row;
      group.stamp = stamp;
    }
    byStationDay.set(key, group);
  }
  const history = [...byStationDay.values()].sort((a, b) => a.row.record_date.localeCompare(b.row.record_date));

  for (const { row, codes: observed } of history) {
    const day = row.record_date;
    const code = codeOf(row.part_code);
    const robot = robotName(row.robot_no);
    if (day >= from && observed.size > 1 && [...observed].some(c => c.includes(term))) {
      conflicts.push([dateLabel(day), robot, row.station, row.line_name, code, [...observed].filter(c => c !== code).join(', ')]);
    }
    const visible = day >= from && code.includes(term);
    if (visible && !days.has(day)) days.set(day, { codes: new Set(), changed: new Set(), count: 0, compared: 0 });
    if (!code || /^[-–—]+$/.test(code)) continue;
    const summary = days.get(day);
    if (visible) {
      summary.codes.add(code);
      if (!codes.has(code)) codes.set(code, { robots: new Map(), lines: new Map() });
      const group = codes.get(code);
      addMeasurement(group.robots, robot, row);
      if (row.line_name && row.line_name !== 'N/A') addMeasurement(group.lines, row.line_name, row);
    }
    if (!robot || !row.station) continue;
    const key = JSON.stringify([robot, row.station]);
    const last = stations.get(key);
    const run = JSON.stringify([robot, row.station, code]);
    if (visible && last && last.day !== day) summary.compared++;
    if (last?.code !== code) {
      if (visible && last && last.day !== day) {
        summary.changed.add(code);
        summary.count++;
        changes.push([dateLabel(day), robot, row.station, row.line_name, dateLabel(last.day), last.code, code]);
        const previous = previousStarts.get(run);
        if (previous) {
          returns.push([code, robot, row.station, dateLabel(previous.start), dateLabel(previous.end),
            dateLabel(day), daysBetween(previous.start, day), daysBetween(previous.end, day) - 1]);
        }
      }
      if (!startsByCode.has(code)) startsByCode.set(code, new Map());
      const starts = startsByCode.get(code);
      if (!starts.has(day)) starts.set(day, []);
      starts.get(day).push(robot + ' / ' + row.station);
      previousStarts.set(run, { start: day, end: day });
    } else {
      previousStarts.get(run).end = day;
    }
    stations.set(key, { code, day });
  }

  for (const [code, group] of [...codes].sort(([a], [b]) => a.localeCompare(b, 'tr', { numeric: true }))) {
    for (const robot of focalRobots) {
      const base = group.robots.get(robot);
      if (!base) continue;
      const others = [...group.robots].filter(([name]) => name !== robot)
        .sort(([, a], [, b]) => average(a) - average(b));
      if (!others.length) robots.push([code, robot, base.count, round(average(base)), 'Eşleşme yok', '—', '—', '—']);
      for (const [name, other] of others) {
        robots.push([code, robot, base.count, round(average(base)), name, other.count, round(average(other)), round(average(other) - average(base))]);
      }
    }
    if (group.lines.size < 2) continue;
    const ranked = [...group.lines].sort(([, a], [, b]) => average(a) - average(b));
    const best = average(ranked[0][1]);
    let rank = 1;
    ranked.forEach(([name, stats], i) => {
      if (i && round(average(stats)) !== round(average(ranked[i - 1][1]))) rank = i + 1;
      lines.push([code, rank, name, stats.count, round(average(stats)), round(average(stats) - best),
        stats.comparable, stats.comparable ? round(100 * stats.onTarget / stats.comparable) : '—']);
    });
  }
  for (const [code, starts] of startsByCode) {
    if (!code.includes(term)) continue;
    let previous;
    for (const [day, stations] of starts) {
      if (previous && day >= from) intervals.push([code, dateLabel(previous), dateLabel(day),
        daysBetween(previous, day), starts.get(previous).join(', '), stations.join(', ')]);
      previous = day;
    }
  }
  intervals.sort((a,b) => a[3] - b[3] || a[0].localeCompare(b[0]));
  const daily = [...days].reverse().map(([day, s]) => [dateLabel(day), s.codes.size, s.compared, s.count, s.changed.size,
    s.compared ? round(100 * s.count / s.compared) : '—']);
  return [
    { title: 'Günlük kod değişimi', headers: ['Tarih', 'Farklı kod', 'Karşılaştırılan istasyon', 'Değişim', 'Farklı gelen kod', 'Değişim (%)'], rows: daily,
      note: 'Robot ve istasyonun son dolu kaydıyla karşılaştırılır. İlk gözlemler sayılmaz. Kod filtresi gelen koda uygulanır.' },
    { title: 'Değişim ayrıntıları', headers: ['Tarih', 'Robot', 'İstasyon', 'Hat', 'Önceki kayıt', 'Çıkan kod', 'Gelen kod'], rows: changes.reverse() },
    { title: 'Tekrar bağlama', headers: ['Parça kodu', 'Robot', 'İstasyon', 'İlk bağlama', 'Son görülme', 'Tekrar bağlama', 'Başlangıç arası (gün)', 'Ara (gün)'], rows: returns.reverse(),
      note: 'Aynı istasyonda araya başka kod girince yeni bağlama sayılır. Ara, son görülme ile dönüş arasındaki tam takvim günüdür. Kayıtsız günler de dahildir.' },
    { title: 'RK25 · RK27 · RK29', headers: ['Parça kodu', 'Referans', 'Ölçüm', 'Ort. sn', 'Diğer robot', 'Diğer ölçüm', 'Diğer ort. sn', 'Fark (sn)'], rows: robots,
      note: 'Aynı kodun dönem içindeki pozitif süreleri karşılaştırılır. Negatif fark diğer robotun daha hızlı olduğunu gösterir.' },
    { title: 'Hat sıralaması', headers: ['Parça kodu', 'Sıra', 'Hat', 'Ölçüm', 'Ort. sn', 'Lidere fark (sn)', 'IFS ölçümü', 'IFS başarısı (%)'], rows: lines,
      note: 'En az iki hatta ölçülen kodlar ortalama süreye göre sıralanır. Başarı, geçerli IFS hedefini aşmayan ölçümlerin oranıdır.' },
    { title: 'Çelişkili kodlar', headers: ['Tarih', 'Robot', 'İstasyon', 'Hat', 'Kullanılan kod', 'Diğer kodlar'], rows: conflicts.reverse(),
      note: 'Aynı gün ve istasyonda birden fazla kod kaydedilmiş. Hesaplarda son güncellenen dolu kod kullanılır. Kayıtları kontrol edin.' },
    { title: 'Tesis genelinde bağlama', headers: ['Parça kodu', 'Önceki başlangıç', 'Yeni başlangıç', 'Aralık (gün)', 'Önceki robot / istasyon', 'Yeni robot / istasyon'], rows: intervals,
      note: 'Tüm istasyonlarda bu kodun ilk görülmesi veya başka bir koddan geçişi başlangıçtır. Aynı gündeki başlangıçlar birleştirilir. En kısa aralıklar önce gelir.' },
  ];
}
