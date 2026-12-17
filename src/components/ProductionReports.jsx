import React, { useMemo, useState } from 'react';
import { format, startOfMonth, endOfMonth } from 'date-fns';
import { Download, Printer } from 'lucide-react';
import * as XLSX from 'xlsx';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent } from '@/components/ui/card';
import { DateRangePicker } from '@/components/ui/date-range-picker';
import { useToast } from '@/components/ui/use-toast';
import { openPrintWindow } from '@/lib/utils';
import { productionReports } from '@/lib/productionReports';

export default function ProductionReports({ records }) {
  const [period, setPeriod] = useState(() => ({ from: startOfMonth(new Date()), to: endOfMonth(new Date()) }));
  const [search, setSearch] = useState('');
  const [index, setIndex] = useState(0);
  const [limit, setLimit] = useState(100);
  const { toast } = useToast();
  const from = period.from ? format(period.from, 'yyyy-MM-dd') : '1900-01-01';
  const to = period.to ? format(period.to, 'yyyy-MM-dd') : '9999-12-31';
  const reports = useMemo(() => productionReports(records, from, to, search), [records, from, to, search]);
  const current = reports[index];
  const exportWorkbook = () => {
    const book = XLSX.utils.book_new();
    for (const section of reports) {
      const sheet = XLSX.utils.aoa_to_sheet([section.headers, ...section.rows]);
      sheet['!cols'] = section.headers.map(name => ({ wch: Math.max(18, name.length + 3) }));
      XLSX.utils.book_append_sheet(book, sheet, section.title);
    }
    XLSX.writeFile(book, 'uretim_raporlari_' + from + '_' + to + '.xlsx');
  };
  const print = () => openPrintWindow({
    title: current.title, landscape: true, reportId: 'UR-' + Date.now(),
    filters: { Dönem: period.from ? format(period.from, 'dd.MM.yyyy') + ' – ' + format(period.to || period.from, 'dd.MM.yyyy') : 'Tümü',
      'Parça kodu': search.trim() || 'Tümü', Hesaplama: current.note },
    sections: [{ title: current.title, headers: current.headers, rows: current.rows }],
  }, toast);

  return <Card><CardContent className="pt-6 space-y-5">
    <div className="flex flex-wrap gap-3">
      <DateRangePicker placeholder="Tüm tarihler" value={period} onChange={p => { setPeriod(p?.from ? { from: p.from, to: p.to || p.from } : {}); setLimit(100); }} />
      <Input className="sm:w-60" placeholder="Parça kodu ara" aria-label="Parça kodu ara" value={search} onChange={e => { setSearch(e.target.value); setLimit(100); }} />
      <Button variant="outline" onClick={() => { setSearch(''); setPeriod({}); setLimit(100); }}>Tüm geçmiş</Button>
      <Button className="sm:ml-auto" variant="outline" disabled={!current.rows.length} onClick={print}><Printer className="mr-2 h-4 w-4"/>Raporu yazdır</Button>
      <Button disabled={!reports.some(r => r.rows.length)} onClick={exportWorkbook}><Download className="mr-2 h-4 w-4"/>Tüm raporlar · Excel</Button>
    </div>
    <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
      {[[1, 'İstasyonlarda kod değişimi', reports[1].rows.length], [2, 'Aynı istasyona dönüş', reports[2].rows.length],
        [4, 'Birden fazla hatta ölçülen kod', new Set(reports[4].rows.map(row => row[0])).size],
        [5, 'Çelişkili kayıt grubu', reports[5].rows.length]].map(([i, label, n]) =>
        <button key={i} className="text-left p-3 rounded-lg border hover:border-indigo-400 bg-slate-50" onClick={() => { setIndex(i); setLimit(100); }}>
          <span className="block text-sm text-slate-600">{label}</span>
          <strong className={i === 5 && n ? 'text-2xl text-amber-700' : 'text-2xl text-slate-900'}>{n.toLocaleString('tr-TR')}</strong>
        </button>)}
    </div>
    <div className="flex flex-wrap gap-2 border-b pb-3">
      {reports.map((r, i) => <Button key={r.title} size="sm" aria-pressed={index === i} variant={index === i ? 'default' : 'ghost'} onClick={() => { setIndex(i); setLimit(100); }}>{r.title}</Button>)}
    </div>
    <div><h2 className="font-semibold text-lg">{current.title} <span className="text-sm text-slate-500 font-normal">· {current.rows.length} satır</span></h2>
      <p className="mt-1 text-sm text-slate-600">{current.note || 'Her satır bir robot istasyonundaki kod değişimini gösterir.'}</p>
    </div>
    <div className="overflow-auto max-h-[58vh] rounded-lg border">
      <table className="w-full text-sm text-left whitespace-nowrap tabular-nums">
        <thead className="sticky top-0 bg-slate-100 text-slate-700"><tr>{current.headers.map(h => <th className="px-4 py-3" key={h}>{h}</th>)}</tr></thead>
        <tbody className="divide-y">{current.rows.slice(0, limit).map((row, i) =>
          <tr key={i} className={index === 4 && row[1] === 1 ? 'bg-emerald-50 text-emerald-900' : 'hover:bg-slate-50'}>
            {row.map((cell, j) => <td key={j} className="px-4 py-3 first:font-semibold">{typeof cell === 'number' ? cell.toLocaleString('tr-TR') : cell}</td>)}
          </tr>)}</tbody>
      </table>
      {!current.rows.length && <p className="py-10 text-center text-sm text-slate-500">Bu dönem ve kod için uygun kayıt yok. Daha geniş bir aralık seçebilirsiniz.</p>}
    </div>
    {limit < current.rows.length && <Button variant="outline" onClick={() => setLimit(limit + 100)}>Daha fazla göster</Button>}
  </CardContent></Card>;
}
