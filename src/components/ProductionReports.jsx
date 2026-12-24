import React, { useMemo, useState } from 'react';
import { format } from 'date-fns';
import { Download, Printer } from 'lucide-react';
import * as XLSX from 'xlsx';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent } from '@/components/ui/card';
import { DateRangePicker } from '@/components/ui/date-range-picker';
import { useToast } from '@/components/ui/use-toast';
import { openPrintWindow } from '@/lib/utils';
import { productionReports, repeatProduction } from '@/lib/productionReports';
import { productionPeriod, productionYears } from '@/lib/productionPeriod';
import { linePerformance, lineReport, rankNote } from '@/lib/lineReport';
import { downloadReport } from '@/lib/reportWorkbook';
import LinePerformance from '@/components/LinePerformance';

const months = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'];

export default function ProductionReports({ records }) {
  const today = new Date();
  const currentYear = today.getFullYear();
  const [calendar, setCalendar] = useState({ mode: 'month', year: currentYear, month: today.getMonth() });
  const years = useMemo(() => productionYears(records, currentYear), [records, currentYear]);
  const period = useMemo(() => productionPeriod(calendar), [calendar]);
  const [search, setSearch] = useState('');
  const [exact, setExact] = useState(false);
  const [index, setIndex] = useState(0);
  const [selectedLine, setSelectedLine] = useState('');
  const [includeSingle, setIncludeSingle] = useState(false);
  const [maxDays, setMaxDays] = useState('');
  const [showCodes, setShowCodes] = useState(false);
  const [limit, setLimit] = useState(100);
  const { toast } = useToast();
  const changePeriod = patch => {
    setCalendar(previous => ({ ...previous, ...patch }));
    setLimit(100);
  };
  const selectRange = range => {
    const start = range?.from || today;
    changePeriod({
      mode: 'custom', year: start.getFullYear(), month: start.getMonth(),
      range: range?.from ? { from: start, to: range.to || start } : {},
    });
  };
  const from = period.from ? format(period.from, 'yyyy-MM-dd') : '1900-01-01';
  const to = period.to ? format(period.to, 'yyyy-MM-dd') : '9999-12-31';
  const reports = useMemo(() => productionReports(records, from, to, search, exact), [records, from, to, search, exact]);
  const repeatIndex = reports.findIndex(r => r.repeats);
  const showRepeats = index === repeatIndex;
  const repeat = useMemo(() => {
    const { repeats, ...full } = reports[repeatIndex];
    return maxDays ? repeatProduction(repeats, Number(maxDays)) : full;
  }, [reports, repeatIndex, maxDays]);
  const { lineDetails } = reports[index];
  const lineNames = useMemo(() => [...new Set(lineDetails?.map(d => d.name))]
    .sort((a, b) => a.localeCompare(b, 'tr', { numeric: true })), [lineDetails]);
  const performance = useMemo(() => lineDetails && linePerformance(lineDetails, selectedLine, includeSingle),
    [lineDetails, selectedLine, includeSingle]);
  const repeatTable = showCodes ? repeat.summary : repeat;
  const current = showRepeats ? repeatTable : performance?.ranking ?? reports[index];
  const note = showRepeats ? repeat.note : performance ? rankNote : current.note;
  const filters = {
    Dönem: period.from ? format(period.from, 'dd.MM.yyyy') + ' – ' + format(period.to || period.from, 'dd.MM.yyyy') : 'Tümü',
    'Parça kodu': search.trim() || 'Tümü',
  };
  const repeatReport = () => ({
    title: 'Robotlarda tekrar üretim', landscape: true,
    reportId: 'Tekrar-uretim-' + (period.from ? from + '-' + to : 'tum-gecmis') + (maxDays ? '-' + maxDays + '-gun' : ''),
    filters: { ...filters, 'Dönüş süresi': maxDays ? 'En fazla ' + maxDays + ' gün' : 'Tümü', Hesaplama: repeat.note },
    kpiCards: [{ title: 'Farklı parça kodu', value: repeat.summary.rows.length }, { title: 'Toplam dönüş', value: repeat.rows.length }],
    sections: [repeat.summary, repeat],
  });
  const exportWorkbook = () => {
    const book = XLSX.utils.book_new();
    for (const section of [...reports, repeat.summary]) {
      const table = section.repeats ? repeat : section;
      const sheet = XLSX.utils.aoa_to_sheet([table.headers, ...table.rows]);
      sheet['!cols'] = table.headers.map(name => ({ wch: Math.max(18, name.length + 3) }));
      sheet['!autofilter'] = { ref: sheet['!ref'] };
      XLSX.utils.book_append_sheet(book, sheet, section.title);
    }
    XLSX.writeFile(book, 'uretim_raporlari_' + from + '_' + to + '.xlsx');
  };
  const print = () => {
    if (performance) return openPrintWindow(lineReport(performance, filters), toast);
    const report = showRepeats ? repeatReport() : {
      title: current.title, landscape: true, reportId: 'UR-' + Date.now(),
      filters: { ...filters, Hesaplama: current.note },
    };
    const { title, headers, rows } = current;
    return openPrintWindow({ ...report, sections: [{ title, headers, rows }] }, toast);
  };

  return <Card><CardContent className="pt-6 space-y-5">
    <div className="flex flex-wrap items-center gap-2 text-sm">
      <div className="inline-flex rounded-lg border bg-slate-50 p-1" role="group" aria-label="Rapor dönemi">
        {['month', 'year'].map(mode => (
          <Button key={mode} size="sm" className="h-8" aria-pressed={calendar.mode === mode}
            variant={calendar.mode === mode ? 'default' : 'ghost'} onClick={() => changePeriod({ mode })}>
            {mode === 'month' ? 'Aylık' : 'Yıllık'}
          </Button>
        ))}
      </div>
      {calendar.mode !== 'custom' && (
        <select aria-label="Rapor yılı" className="h-10 rounded-md border bg-white px-3"
          value={calendar.year} onChange={e => changePeriod({ year: Number(e.target.value) })}>
          {!years.includes(calendar.year) && <option value={calendar.year}>{calendar.year}</option>}
          {years.map(year => <option key={year} value={year}>{year}</option>)}
        </select>
      )}
      {calendar.mode === 'month' && (
        <select aria-label="Rapor ayı" className="h-10 rounded-md border bg-white px-3"
          value={calendar.month} onChange={e => changePeriod({ month: Number(e.target.value) })}>
          {months.map((month, i) => <option key={month} value={i}>{month}</option>)}
        </select>
      )}
      <DateRangePicker placeholder="Tüm tarihler" value={period} onChange={selectRange} />
      <Button variant="outline" onClick={() => { setSearch(''); setExact(false); selectRange(); setSelectedLine(''); setIncludeSingle(false); setMaxDays(''); }}>Tüm geçmiş</Button>
    </div>
    <div className="flex flex-wrap gap-3">
      <Input type="search" className="sm:w-60" placeholder="Parça kodu ara" aria-label="Parça kodu ara" value={search} onChange={e => { setSearch(e.target.value); setExact(false); setLimit(100); }} />
      {!performance && !showRepeats && <Button className="sm:ml-auto" variant="outline" disabled={!current.rows.length} onClick={print}><Printer className="mr-2 h-4 w-4"/>Raporu yazdır</Button>}
      <Button className={performance || showRepeats ? 'sm:ml-auto' : ''} disabled={!reports.some(r => r.rows.length)} onClick={exportWorkbook}><Download className="mr-2 h-4 w-4"/>Tüm raporlar · Excel</Button>
    </div>
    <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
      {[[repeatIndex, 'Tekrar üretilen farklı kod', repeat.summary.rows.length],
        [1, 'İstasyonlarda kod değişimi', reports[1].rows.length], [2, 'Aynı istasyona dönüş', reports[2].rows.length],
        [4, 'Birden fazla hatta ölçülen kod', new Set(reports[4].rows.map(row => row[0])).size],
        [5, 'Çelişkili kayıt grubu', reports[5].rows.length]].map(([i, label, n]) =>
        <button key={i} className={`text-left p-3 rounded-lg border hover:border-indigo-400 ${index === i ? 'bg-indigo-50 border-indigo-400' : 'bg-slate-50'}`} onClick={() => { setIndex(i); setLimit(100); }}>
          <span className="block text-sm text-slate-600">{label}</span>
          <strong className={i === 5 && n ? 'text-2xl text-amber-700' : 'text-2xl text-slate-900'}>{n.toLocaleString('tr-TR')}</strong>
          {i === repeatIndex && <span className="block text-sm text-indigo-700">{repeat.rows.length.toLocaleString('tr-TR')} dönüş{maxDays && ' · ≤ ' + maxDays + ' gün'}</span>}
        </button>)}
    </div>
    <div className="flex flex-wrap gap-2 border-b pb-3">
      {reports.map((r, i) => <Button key={r.title} size="sm" aria-pressed={index === i} variant={index === i ? 'default' : 'ghost'} onClick={() => { setIndex(i); setLimit(100); }}>{r.title}</Button>)}
    </div>
    {showRepeats && <div className="flex items-center flex-wrap gap-3">
      <div className="inline-flex rounded-lg border bg-slate-50 p-1" role="group" aria-label="Tekrar üretim görünümü">
        {[false, true].map(grouped => <Button key={String(grouped)} size="sm" aria-pressed={showCodes === grouped}
          variant={showCodes === grouped ? 'default' : 'ghost'} onClick={() => { setShowCodes(grouped); setLimit(100); }}>
          {grouped ? 'Kod özeti' : 'Dönüşler'}
        </Button>)}
      </div>
      <label className="flex items-center gap-2 text-sm">Dönüş süresi
        <select className="h-10 rounded-md border bg-white px-3" value={maxDays}
          onChange={e => { setMaxDays(e.target.value); setLimit(100); }}>
          <option value="">Tüm süreler</option>
          {[1, 3, 7, 14, 30, 60, 90].map(n => <option key={n} value={n}>En fazla {n} gün</option>)}
        </select>
      </label>
      <Button className="sm:ml-auto" variant="outline" disabled={!current.rows.length} onClick={() => downloadReport(repeatReport())}>
        <Download className="mr-2 h-4 w-4"/>Tekrar üretim · Excel
      </Button>
      <Button disabled={!current.rows.length} onClick={print}><Printer className="mr-2 h-4 w-4"/>Görünümü yazdır</Button>
    </div>}
    {performance && <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-3 items-center text-sm">
          <select aria-label="Hat seçimi" className="h-10 max-w-full rounded-md border bg-white px-3"
            value={selectedLine} onChange={e => { setSelectedLine(e.target.value); setLimit(100); }}>
            <option value="">Tüm hatlar</option>
            {selectedLine && !lineNames.includes(selectedLine) && <option value={selectedLine}>{selectedLine}</option>}
            {lineNames.map(name => <option key={name} value={name}>{name}</option>)}
          </select>
          <label className="flex items-center gap-2 cursor-pointer">
            <input type="checkbox" className="h-4 w-4 accent-indigo-600" checked={includeSingle}
              onChange={e => { setIncludeSingle(e.target.checked); setLimit(100); }} />
            Tek hatta ölçülen kodları dahil et
          </label>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" disabled={!current.rows.length} onClick={() => downloadReport(lineReport(performance, filters))}>
            <Download className="mr-2 h-4 w-4" />Hat raporu · Excel
          </Button>
          <Button disabled={!current.rows.length} onClick={print}>
            <Printer className="mr-2 h-4 w-4" />Hat raporu al
          </Button>
        </div>
      </div>
      {performance.lines.length > 0 && <LinePerformance performance={performance} />}
    </>}
    <div><h2 className="font-semibold text-lg">{current.title} <span className="text-sm text-slate-500 font-normal">· {current.rows.length} satır</span></h2>
      <p className="mt-1 text-sm text-slate-600">{note || 'Her satır bir robot istasyonundaki kod değişimini gösterir.'}</p>
    </div>
    <div className="overflow-auto max-h-[58vh] rounded-lg border">
      <table className="w-full text-sm text-left whitespace-nowrap tabular-nums">
        <thead className="sticky top-0 bg-slate-100 text-slate-700"><tr>{current.headers.map(h => <th className="px-4 py-3" key={h}>{h}</th>)}</tr></thead>
        <tbody className="divide-y">{current.rows.slice(0, limit).map((row, i) =>
          <tr key={i} className={index === 4 && row[1] === 1 ? 'bg-emerald-50 text-emerald-900' : 'hover:bg-slate-50'}>
            {row.map((cell, j) => <td key={j} className={`px-4 py-3 first:font-semibold ${showRepeats && j >= 4 ? 'whitespace-normal' : ''}`}>
              {showRepeats && showCodes && j === 0
                ? <button className="text-indigo-700 hover:underline" onClick={() => { setSearch(cell); setExact(true); setShowCodes(false); setLimit(100); }}>{cell}</button>
                : typeof cell === 'number' ? cell.toLocaleString('tr-TR') : cell}
            </td>)}
          </tr>)}</tbody>
      </table>
      {!current.rows.length && <p className="py-10 text-center text-sm text-slate-500">{performance && !includeSingle && lineNames.some(name => !selectedLine || name === selectedLine)
        ? 'Bu seçimde ortak kod yok. Tek hatta ölçülen kodları dahil ederek rapor alabilirsiniz.'
        : 'Bu seçim için uygun kayıt yok. Filtreleri değiştirebilirsiniz.'}</p>}
    </div>
    {limit < current.rows.length && <Button variant="outline" onClick={() => setLimit(limit + 100)}>Daha fazla göster</Button>}
  </CardContent></Card>;
}
