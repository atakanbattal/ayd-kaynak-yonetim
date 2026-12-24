import { lineRankingTable, rankLines } from './lineReport.js';

const codeOf = value => String(value ?? '').trim().toUpperCase();
const dateLabel = day => day.split('-').reverse().join('.');
const daysBetween = (a, b) => (Date.parse(b) - Date.parse(a)) / 86400000;
const round = n => Math.round(n * 100) / 100;
const robotName = value => codeOf(value).replace(/^RK[ -]*0*(\d+)$/, (_, digits) => 'RK' + digits.padStart(2, '0'));
const focalRobots = ['RK25', 'RK27', 'RK29'];
const nonPartCodes = new Set(['0', 'ARIZA', 'ARIZALI ROBOT']);

function addMeasurement(map, key, row) {
  const measured = Number(row.part_duration);
  if (!key || !(measured > 0) || !Number.isFinite(measured)) return;
  const stats = map.get(key) ?? { count: 0, seconds: 0, comparable: 0, onTarget: 0 };
  stats.count++;
  stats.seconds += measured;
  const target = Number(row.ifs_duration);
  if (Number.isFinite(target) && target > 0) {
    stats.comparable++;
    if (measured <= target) stats.onTarget++;
  }
  map.set(key, stats);
}

const average = stats => stats.seconds / stats.count;

// Her kod için bir günde tek gözlem tut. Son üretim tarihi, aynı kurulum
// devam ederken de ilerler. Başlangıç raporu ise yalnızca yeni yerleri izler.
function bindingHistory(productionByCode, from) {
  const intervals = [];
  const repeats = [];
  for (const [code, history] of productionByCode) {
    let previousStart;
    let lastProduction;
    for (const entry of history.values()) {
      const { day, starts, places } = entry;
      if (starts.length) {
        if (previousStart && day >= from) intervals.push([code, dateLabel(previousStart.day), dateLabel(day),
          daysBetween(previousStart.day, day), previousStart.starts.join(', '), starts.join(', ')]);
        previousStart = entry;
      }
      if (!places.length) continue;
      places.sort();
      // Bir istasyonda üretim sürüyorsa diğer istasyonların eklenmesi paralel üretimdir.
      if (lastProduction && day >= from && !entry.continues) {
        repeats.push({ code, day, previousDay: lastProduction.day, gap: daysBetween(lastProduction.day, day),
          previous: lastProduction.places.join(', '), current: places.join(', ') });
      }
      lastProduction = entry;
    }
  }
  intervals.sort((a, b) => a[3] - b[3] || a[0].localeCompare(b[0]));
  repeats.sort((a, b) => a.gap - b.gap || b.day.localeCompare(a.day) || a.code.localeCompare(b.code));
  return { intervals, repeats };
}

export function repeatProduction(repeats, maxDays) {
  const events = maxDays ? repeats.filter(e => e.gap <= maxDays) : repeats;
  const byCode = new Map();
  for (const event of events) {
    const group = byCode.get(event.code) ?? { count: 0, shortest: event.gap, latest: event };
    group.count++;
    group.shortest = Math.min(group.shortest, event.gap);
    if (event.day > group.latest.day) group.latest = event;
    byCode.set(event.code, group);
  }
  const summary = {
    title: 'Kod bazında tekrarlar',
    headers: ['Parça kodu', 'Tekrar sayısı', 'En kısa süre (gün)', 'Son dönüş', 'Son robot / istasyon'],
    rows: [...byCode.values()].sort((a, b) => b.count - a.count || a.shortest - b.shortest)
      .map(({ count, shortest, latest }) => [latest.code, count, shortest, dateLabel(latest.day), latest.current]),
  };
  return {
    title: 'Tekrar üretim',
    headers: ['Parça kodu', 'Önceki son üretim', 'Tekrar üretim', 'Kaç gün sonra', 'Önceki robot / istasyon', 'Yeni robot / istasyon'],
    rows: events.map(e => [e.code, dateLabel(e.previousDay), dateLabel(e.day), e.gap, e.previous, e.current]),
    note: 'Süre, önceki son üretimden dönüşe kadar geçen takvim günüdür. Aynı günün tüm robot ve istasyonları tek sayılır. Üretim bir istasyonda sürerken eklenen istasyonlar sayılmaz. Aynı istasyona dönüş için arada başka bir kod görülmelidir. Kayıtlar olası yeniden kurulumları gösterir.',
    summary,
  };
}

// Önce tüm geçmişi sırala. Dönem ve kod filtresi önce uygulanırsa aradaki
// başka bir kod veya dönemden önceki son bağlama kaybolur.
export function productionReports(records, from, to, search = '', exact = false) {
  const days = new Map();
  const stations = new Map();
  const previousStarts = new Map();
  const codes = new Map();
  const changes = [];
  const productionByCode = new Map();
  const returns = [];
  const robots = [];
  const lineDetails = [];
  const term = codeOf(search);
  const matches = code => exact ? code === term : code.includes(term);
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
    if (day >= from && observed.size > 1 && [...observed].some(matches)) {
      conflicts.push([dateLabel(day), robot, row.station, row.line_name, code, [...observed].filter(c => c !== code).join(', ')]);
    }
    const visible = day >= from && matches(code);
    if (visible && !days.has(day)) days.set(day, { codes: new Set(), changed: new Set(), count: 0, compared: 0 });
    if (!code || /^[-–—]+$/.test(code)) continue;
    const summary = days.get(day);
    if (visible) {
      summary.codes.add(code);
      if (!codes.has(code)) codes.set(code, { robots: new Map(), lines: new Map() });
      const group = codes.get(code);
      addMeasurement(group.robots, robot, row);
      const line = row.line_name?.trim();
      if (line && line !== 'N/A') addMeasurement(group.lines, line, row);
    }
    if (!robot || !row.station) continue;
    const key = JSON.stringify([robot, row.station]);
    const last = stations.get(key);
    const run = JSON.stringify([robot, row.station, code]);
    // Arıza gibi durum kayıtları, yeniden kurulum için kod değişikliği kanıtı değildir.
    const isPart = robot !== 'OTOMASYON' && !nonPartCodes.has(code);
    if (matches(code)) {
      if (!productionByCode.has(code)) productionByCode.set(code, new Map());
      const production = productionByCode.get(code);
      if (!production.has(day)) production.set(day, { day, starts: [], places: [], continues: false });
      const entry = production.get(day);
      const place = robot + ' / ' + row.station;
      if (last?.code !== code) entry.starts.push(place);
      if (isPart) {
        entry.places.push(place);
        if (last?.part === code) entry.continues = true;
      }
    }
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
      previousStarts.set(run, { start: day, end: day });
    } else {
      previousStarts.get(run).end = day;
    }
    stations.set(key, { code, day, part: isPart ? code : last?.part });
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
    lineDetails.push(...rankLines(code, group.lines));
  }
  const { intervals, repeats } = bindingHistory(productionByCode, from);
  const daily = [...days].reverse().map(([day, s]) => [dateLabel(day), s.codes.size, s.compared, s.count, s.changed.size,
    s.compared ? round(100 * s.count / s.compared) : '—']);
  return [
    { title: 'Günlük kod değişimi', headers: ['Tarih', 'Farklı kod', 'Karşılaştırılan istasyon', 'Değişim', 'Farklı gelen kod', 'Değişim (%)'], rows: daily,
      note: 'Robot ve istasyonun son dolu kaydıyla karşılaştırılır. İlk gözlemler sayılmaz. Kod filtresi gelen koda uygulanır.' },
    { title: 'Değişim ayrıntıları', headers: ['Tarih', 'Robot', 'İstasyon', 'Hat', 'Önceki kayıt', 'Çıkan kod', 'Gelen kod'], rows: changes.reverse() },
    { title: 'Aynı istasyona dönüş', headers: ['Parça kodu', 'Robot', 'İstasyon', 'İlk bağlama', 'Son görülme', 'Tekrar bağlama', 'Başlangıç arası (gün)', 'Ara (gün)'], rows: returns.reverse(),
      note: 'Aynı istasyonda araya başka kod girince yeni bağlama sayılır. Ara, son görülme ile dönüş arasındaki tam takvim günüdür. Kayıtsız günler de dahildir.' },
    { title: 'RK25 · RK27 · RK29', headers: ['Parça kodu', 'Referans', 'Ölçüm', 'Ort. sn', 'Diğer robot', 'Diğer ölçüm', 'Diğer ort. sn', 'Fark (sn)'], rows: robots,
      note: 'Aynı kodun dönem içindeki pozitif süreleri karşılaştırılır. Negatif fark diğer robotun daha hızlı olduğunu gösterir.' },
    { ...lineRankingTable(lineDetails.filter(d => d.rank != null)), title: 'Hat sıralaması', lineDetails },
    { title: 'Çelişkili kodlar', headers: ['Tarih', 'Robot', 'İstasyon', 'Hat', 'Kullanılan kod', 'Diğer kodlar'], rows: conflicts.reverse(),
      note: 'Aynı gün ve istasyonda birden fazla kod kaydedilmiş. Hesaplarda son güncellenen dolu kod kullanılır. Kayıtları kontrol edin.' },
    { title: 'Başlangıç aralıkları', headers: ['Parça kodu', 'Önceki başlangıç', 'Yeni başlangıç', 'Aralık (gün)', 'Önceki robot / istasyon', 'Yeni robot / istasyon'], rows: intervals,
      note: 'Tüm istasyonlarda bu kodun ilk görülmesi veya başka bir koddan geçişi başlangıçtır. Aynı gündeki başlangıçlar birleştirilir. En kısa aralıklar önce gelir.' },
    { ...repeatProduction(repeats), repeats },
  ];
}
