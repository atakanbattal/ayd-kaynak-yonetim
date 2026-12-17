import React, { useMemo, useState } from 'react';
import { Download, Printer, ChevronRight } from 'lucide-react';
import { ComposedChart, ReferenceLine, Bar, Line, XAxis, YAxis, Tooltip, CartesianGrid, ResponsiveContainer, Legend } from 'recharts';
import { format } from 'date-fns';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { useToast } from '@/components/ui/use-toast';
import { openPrintWindow, formatCurrency } from '@/lib/utils';
import { downloadReport } from '@/lib/reportWorkbook';
import { decimal, percent, points, lineRepairRates, repairAnalysis, repairGroups, monthEnd, offsetMonth, repairSections, groupSection } from '@/lib/repairAnalysis';

const whole = n => decimal(n, 0);
const groups = ['Kaynak hat', 'Tamir hattı', 'Vardiya', 'Parça kodu', 'Operatör', 'Gün'];
function RateTooltip({ active, payload }) {
  const r = payload?.[0]?.payload;
  if (!active || !r) return null;
  return <div className="rounded-lg border bg-white p-3 shadow-md text-sm space-y-1">
    <strong>{r.month}</strong><div>Üretim {whole(r.production)}{r.fallback && ' (hat toplamı)'}</div><div>Tamir {whole(r.repairs)}</div>
    <div className="font-semibold text-orange-800">{r.rate == null ? r.status : 'Oran ' + percent(r.rate)}</div>
    <div>Önceki aya fark {points(r.delta)} puan</div>
  </div>;
}

export default function RepairAnalysis({ repairs, totals, lineCounts, lineNames, staff, costOf, editMonth, editLines, loading, error }) {
  const today = format(new Date(), 'yyyy-MM');
  const [from, setFrom] = useState(today.slice(0, 4) + '-01');
  const [to, setTo] = useState(today);
  const [threshold, setThreshold] = useState('');
  const [detail, setDetail] = useState('');
  const [group, setGroup] = useState(0);
  const { toast } = useToast();
  const target = threshold === '' ? null : Number(threshold.replace(',', '.'));
  const invalidTarget = target !== null && (!Number.isFinite(target) || target < 0 || !threshold.trim());
  const valid = from && to && from <= to && from >= '1900-01' && to <= today && from.length === 7 && to.length === 7;
  const period = useMemo(() => valid ? repairAnalysis(repairs, totals, from + '-01', monthEnd(to), costOf, lineCounts) : null,
    [valid, from, to, repairs, totals, costOf, lineCounts]);
  const rates = useMemo(() => period ? lineRepairRates(repairs, lineCounts, period.rows, lineNames) : [],
    [period, repairs, lineCounts, lineNames]);
  const differences = period?.rows.filter(r => r.difference) || [];
  const automatic = period?.rows.filter(r => r.fallback) || [];
  const data = useMemo(() => {
    if (!period) return [];
    const rows = repairs.filter(r => {
      const m = r.record_date?.slice(0,7);
      return detail ? m === detail : m >= from && m <= to;
    });
    const keys = [r => lineNames.get(r.source_line_id), r => lineNames.get(r.repair_line_id),
      r => r.shift ? r.shift + '. vardiya' : '', r => r.part_code?.trim().toUpperCase(),
      r => staff.get(r.operator_id), r => r.record_date];
    return keys.map(fn => repairGroups(rows, fn, costOf));
  }, [period, repairs, from, to, detail, lineNames, staff, costOf]);
  const change = (a, b) => { setFrom(a); setTo(b); setDetail(''); };
  const year = Number(today.slice(0, 4));
  const drill = period?.rows.find(r => r.key === detail);
  const scope = drill?.month || 'Seçili dönem';
  const createReport = () => ({
    title: 'Tamir analizi ve aylık üretim', reportId: 'TAMIR-' + from + '-' + to + '-' + Date.now(), landscape: true,
    filters: { Dönem: from + ' – ' + to, 'Dağılımların dönemi': scope, 'Hedef oran': percent(target),
      'Üretim kaynağı': period.rows.some(r => r.fallback) ? 'Aylık giriş, eksik ayda otomatik hat toplamı' : 'Aylık üretim girişleri', 'Rapor tarihi': format(new Date(), 'dd.MM.yyyy HH:mm') },
    kpiCards: [{ title: 'Toplam tamir', value: whole(period.repairs) }, { title: 'Orana giren tamir', value: whole(period.covered) },
      { title: 'Kapsanan üretim', value: whole(period.production) }, { title: 'Ağırlıklı oran', value: percent(period.rate) },
      { title: 'Hesaplanan ay', value: period.valid + ' / ' + period.rows.length },
      { title: 'Tamir maliyeti', value: formatCurrency(period.cost) }],
    sections: [...repairSections(period, target),
      { title: 'Hat ve ay bazında tamir oranları', headers: ['Ay', 'Kaynak hat', 'Hat üretimi', 'Tamir', 'Oran (%)'],
        rows: rates.map(r => [r.month, r.name, r.production, r.repairs, r.rate == null ? null : Number(r.rate.toFixed(4))]) },
      ...data.map((rows, i) => groupSection(groups[i] + ' dağılımı · ' + scope, rows))],
  });
  const breakdown = data[group] || [];
  if (loading) return <p className="p-8 text-center">Üretim ve tamir kayıtları yükleniyor…</p>;
  if (error) return <p role="alert" className="p-6 text-red-700">{error}</p>;
  return <div className="space-y-4">
    <Card><CardContent className="pt-5 space-y-4">
      <div className="flex justify-between items-center gap-3 flex-wrap">
        <div><h2 className="font-bold text-xl">Aylık tamir analizi</h2>
          <p className="text-slate-600 text-sm">Tamir adedi ÷ aynı ayın toplam üretimi × 100</p></div>
        <div className="flex gap-2 flex-wrap">
          <Button disabled={!period || invalidTarget} variant="outline" onClick={() => downloadReport(createReport())}><Download className="w-4 h-4 mr-2"/>Excel</Button>
          <Button disabled={!period || invalidTarget} onClick={() => openPrintWindow(createReport(), toast)}><Printer className="w-4 h-4 mr-2"/>Tamir raporu</Button>
        </div>
      </div>
      <div className="flex flex-wrap items-end gap-3 text-sm">
        <label>Başlangıç<Input type="month" value={from} min="1900-01" max={today} onChange={e => change(e.target.value,to)}/></label>
        <label>Bitiş<Input type="month" value={to} min="1900-01" max={today} onChange={e => change(from,e.target.value)}/></label>
        <label>Hedef (%)<Input className="w-32" placeholder="İsteğe bağlı" inputMode="decimal" value={threshold} onChange={e => setThreshold(e.target.value)}/></label>
        <Button variant="outline" onClick={() => change(year + '-01', today)}>Bu yıl</Button>
        <Button variant="outline" onClick={() => change((year-1) + '-01', (year-1) + '-12')}>Geçen yıl</Button>
        <Button variant="outline" onClick={() => change(offsetMonth(today, -11), today)}>Son 12 ay</Button>
      </div>
      {automatic.length > 0 && <div className="text-sm text-blue-900 rounded-lg bg-blue-50 p-3">
        <strong>Hat toplamı otomatik kullanıldı.</strong> {automatic.map(r => r.month + ' · ' + whole(r.lines)).join(', ')}
        <p className="text-xs mt-1">Aylık üretim girildiğinde o değer esas alınır. Eksik hat varsa oran yüksek çıkabilir.</p>
      </div>}
      {differences.length > 0 && <details className="text-sm text-amber-950 rounded-lg border border-amber-200 bg-amber-50 p-3">
        <summary className="cursor-pointer font-medium">{differences.length} ayda hat toplamı aylık girişten farklı. Hesapta aylık giriş kullanıldı.</summary>
        {differences.map(r => <div key={r.key} className="mt-2 pt-2 border-t border-amber-200">
          <p><strong>{r.month}</strong> · Aylık {whole(r.plant)} · Hatlar {whole(r.lines)} · Fark {r.difference > 0 ? '+' : ''}{whole(r.difference)}</p>
          <p className="text-xs mt-1">{lineCounts.filter(c => c.year_month === r.key && c.production_qty > 0)
            .map(c => (lineNames.get(c.line_id) || 'Diğer') + ' ' + whole(Number(c.production_qty))).join(' · ')}</p>
          <div className="flex flex-wrap gap-2 mt-2">
            <Button size="sm" variant="outline" onClick={() => editLines(r.key)}>Hatları düzenle</Button>
            <Button size="sm" variant="outline" onClick={() => editMonth(r.key)}>Aylık girişi düzenle</Button>
          </div>
        </div>)}
      </details>}
      {!valid && <p role="alert">Geçerli bir başlangıç ve bitiş ayı seçin.</p>}
      {invalidTarget && <p role="alert">Hedef için sıfır veya pozitif bir sayı girin.</p>}
    </CardContent></Card>
    {period && <>
      <div className="grid grid-cols-2 xl:grid-cols-4 gap-3">
        {[
          ['Ağırlıklı tamir oranı', percent(period.rate), whole(period.covered) + ' tamir / ' + whole(period.production) + ' üretim'],
          ['Toplam tamir', whole(period.repairs), formatCurrency(period.cost) + ' tahmini maliyet'],
          ['En yüksek oran', percent(period.worst?.rate), period.worst?.month || 'Üretim eksik'],
          ['En düşük oran', percent(period.best?.rate), period.best?.month || 'Üretim eksik'],
        ].map(([title,value,note],i) => <div key={title} className={'rounded-xl border p-4 ' + (i === 0 ? 'bg-slate-900 text-white' : 'bg-white')}>
          <p className="text-sm opacity-80">{title}</p><p className="text-2xl font-bold my-1 tabular-nums">{value}</p><p className="text-xs opacity-80">{note}</p>
        </div>)}
      </div>
      {period.valid < period.rows.length && <div className="p-4 text-sm border rounded-lg border-amber-200 bg-amber-50 text-amber-950">
        <strong>{period.valid} / {period.rows.length} ay için oran hesaplandı. </strong>
        {period.rows.filter(r => r.rate == null).map(r => r.month).join(', ')} için üretim girilmedi veya sıfır. Bu aylardaki {whole(period.excluded)} tamir toplam adette gösterildi, oran dışında bırakıldı.
      </div>}
      <Card><CardContent className="pt-5">
        <h3 className="font-semibold text-lg">Tamir adedi ve üretime oranı</h3>
        <p className="text-sm text-slate-500 mb-4">Sütunlar sol eksende adedi, çizgi sağ eksende oranı gösterir. Ayrıntılar için ayı seçin.</p>
        <div className="overflow-x-auto"><div style={{minWidth: Math.max(460, period.rows.length * 70)}}>
          <ResponsiveContainer width="100%" height={325}>
            <ComposedChart data={period.rows} margin={{ top: 16, right: 4, bottom: 6, left: 0 }}>
              <CartesianGrid vertical={false} strokeDasharray="4 4" stroke="#e2e8f0"/>
              <XAxis dataKey="month" tick={{fontSize:11}} tickLine={false} axisLine={false}/>
              <YAxis yAxisId="count" tickFormatter={whole} width={58} tick={{fontSize:11}} axisLine={false} tickLine={false}/>
              <YAxis yAxisId="rate" orientation="right" tickFormatter={v => '%' + decimal(v)} tick={{fontSize:11}} width={65} axisLine={false} tickLine={false}/>
              <Tooltip content={<RateTooltip/>}/><Legend wrapperStyle={{fontSize:13}}/>
              <Bar isAnimationActive={false} yAxisId="count" dataKey="repairs" name="Tamir adedi" fill="#2563eb" radius={[5,5,0,0]} maxBarSize={44} cursor="pointer" onClick={r => setDetail(r.key || r.payload?.key || '')}/>
              <Line isAnimationActive={false} yAxisId="rate" dataKey="rate" name="Tamir oranı (%)" stroke="#c2410c" strokeWidth={3} dot={{ r:4,fill:'#fff' }} connectNulls={false}/>
              {target != null && !invalidTarget && <ReferenceLine yAxisId="rate" y={target} stroke="#047857" strokeDasharray="6 4" ifOverflow="extendDomain" label={'Hedef ' + percent(target)}/>}
            </ComposedChart>
          </ResponsiveContainer>
        </div></div>
        <p className="text-xs text-slate-500">Bir parçanın tekrarlanan tamirleri ayrı sayılır. Üretimi girilmiş ancak tamir kaydı olmayan aylar sıfır tamirle hesaplanır.</p>
        <div className="overflow-auto max-h-[470px] border rounded-lg mt-4">
          <table className="w-full text-right text-sm whitespace-nowrap tabular-nums">
            <thead className="sticky top-0 bg-slate-100"><tr>{['Ay','Üretim','Tamir','Oran','Fark (puan)','1.000 adette','Tamir günü','Tahmini maliyet','Durum'].map(h => <th key={h} className="p-3 first:text-left">{h}</th>)}</tr></thead>
            <tbody className="divide-y">{period.rows.map(r => <tr key={r.key} className={detail === r.key ? 'bg-blue-50' : 'hover:bg-slate-50'}>
              <td className="px-3 text-left"><button onClick={() => setDetail(r.key)} className="text-blue-700 font-semibold py-3">{r.month}<ChevronRight className="inline w-4 h-4"/></button></td>
              <td className="px-3">{r.fallback && <span className="mr-2">{whole(r.lines)} (hatlar)</span>}{r.plant ? whole(r.plant) : <button className="text-blue-700 underline" onClick={() => editMonth(r.key)}>Üretim gir</button>}</td>
              <td className="px-3">{whole(r.repairs)}</td><td className="px-3 font-bold">{percent(r.rate)}</td>
              <td className={r.delta > 0 ? 'px-3 text-red-700' : r.delta < 0 ? 'px-3 text-emerald-700' : 'px-3'}>{points(r.delta)}</td>
              <td className="px-3">{decimal(r.perThousand)}</td><td className="px-3">{r.days}</td><td className="px-3">{formatCurrency(r.cost)}</td>
              <td className="px-3">{r.rate != null && target != null && !invalidTarget ? (r.rate > target ? 'Hedef üstü' : 'Hedefte') : r.status}</td>
            </tr>)}</tbody>
          </table>
        </div>
      </CardContent></Card>
      <Card><CardContent className="pt-5 space-y-4">
        <div className="flex flex-wrap justify-between items-center gap-2">
          <h3 className="text-lg font-semibold">Tamir dağılımı · {scope}</h3>
          <select aria-label="Dağılım ayı" className="border rounded-md text-sm p-2" value={detail} onChange={e=>setDetail(e.target.value)}>
            <option value="">Seçili dönemin tamamı</option>{period.rows.map(r=><option key={r.key} value={r.key}>{r.month}</option>)}
          </select>
        </div>
        <details className="rounded-lg bg-slate-50 border p-3 text-sm">
          <summary className="font-semibold cursor-pointer">Hat üretimine göre aylık tamir oranları</summary>
          <p className="my-2 text-slate-600">Her kaynak hattın tamir adedi aynı hat ve ayın üretimine bölünür. Hat üretimi olmadan oran hesaplanmaz.</p>
          <div className="max-h-80 overflow-auto">
            <table className="w-full text-right tabular-nums whitespace-nowrap">
              <thead className="bg-slate-100 sticky top-0"><tr>{['Ay','Kaynak hat','Hat üretimi','Tamir','Oran'].map(h => <th key={h} className="p-2 first:text-left">{h}</th>)}</tr></thead>
              <tbody>{rates.filter(r => !detail || detail === r.month).map(r => <tr className="border-t" key={r.key}>
                <td className="text-left p-2">{r.month}</td><td>{r.name}</td><td>{whole(r.production)}</td><td>{whole(r.repairs)}</td><td className="p-2 font-semibold">{percent(r.rate)}</td>
              </tr>)}</tbody>
            </table>
          </div>
        </details>
        <div className="flex gap-2 flex-wrap">{groups.map((g,i) => <Button key={g} size="sm" variant={group === i ? 'default' : 'outline'} onClick={() => setGroup(i)}>{g}</Button>)}</div>
        <p className="text-sm text-slate-600">Paylar toplam tamir adedine göredir. Birikimli pay, en yüksek adetten başlayarak ilk grupların toplam etkisini gösterir.</p>
        <div className="border rounded-lg overflow-auto max-h-96">
          <table className="w-full text-right text-sm tabular-nums whitespace-nowrap">
            <thead className="bg-slate-100 sticky top-0"><tr>{[groups[group],'Tamir adedi','Kayıt','Pay','Birikimli pay','Tahmini maliyet'].map(h => <th className="p-3 first:text-left" key={h}>{h}</th>)}</tr></thead>
            <tbody className="divide-y">{breakdown.map(g => <tr key={g.name}>
              <td className="text-left font-medium p-3">{g.name}</td><td className="p-3">{whole(g.quantity)}</td><td className="p-3">{g.count}</td>
              <td className="p-3"><span className="inline-block w-20 mr-3 h-2 bg-blue-50 rounded"><span className="block bg-blue-600 h-full rounded" style={{width:g.share+'%'}}/></span>{percent(g.share)}</td>
              <td className="p-3">{percent(g.cumulative)}</td><td className="p-3">{formatCurrency(g.cost)}</td></tr>)}</tbody>
          </table>
          {!breakdown.length && <p className="text-center text-sm p-6">Bu dönemde tamir kaydı yok.</p>}
        </div>
      </CardContent></Card>
    </>}
  </div>;
}
