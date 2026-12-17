import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Download, Printer, ChevronDown } from 'lucide-react';
import * as XLSX from 'xlsx';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useToast } from '@/components/ui/use-toast';
import { openPrintWindow } from '@/lib/utils';
import { employeeTrainingHistory, normalizeSearch, trainingDate } from '@/lib/trainingStats';

const day = t => trainingDate(t).split('-').reverse().join('.') + (t.actual_date ? '' : ' (plan)');
const total = p => p.missing && !p.minutes ? 'Bilinmiyor' : p.minutes;
export default function EmployeeTrainingHistory({ employees, trainings, participants }) {
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('all');
  const { toast } = useToast();
  const people = useMemo(() => employeeTrainingHistory(employees, trainings, participants), [employees, trainings, participants]);
  const filtered = people.filter(p =>
    normalizeSearch([p.registration_number, p.fullName, p.department].join(' ')).includes(normalizeSearch(search)) &&
    (status === 'all' || (status === 'active' && p.is_active) || (status === 'none' && !p.history.length) ||
      (status === 'attended' && p.history.length) || (status === 'missing' && p.missing)));
  const knownMinutes = filtered.reduce((sum, p) => sum + p.minutes, 0);
  const missing = filtered.reduce((sum, p) => sum + p.missing, 0);
  const sections = () => [
    { title: 'Personel özeti', headers: ['Sicil', 'Ad soyad', 'Bölüm', 'Eğitim', 'Bilinen dk', 'Süresi eksik'],
      rows: filtered.map(p => [p.registration_number, p.fullName, p.department || '—', p.history.length, total(p), p.missing]) },
    { title: 'Katıldığı eğitimler', headers: ['Sicil', 'Ad soyad', 'Tarih', 'Eğitim', 'Eğitmen', 'Dakika'],
      rows: filtered.flatMap(p => p.history.map(t => [p.registration_number, p.fullName, day(t), t.name, t.trainer_name, t.duration_minutes ?? 'Eksik'])) },
  ];
  const download = () => {
    const book = XLSX.utils.book_new();
    for (const s of sections()) {
      const sheet = XLSX.utils.aoa_to_sheet([s.headers, ...s.rows]);
      sheet['!cols'] = [14, 30, 24, 45, 30, 18].map(wch => ({ wch }));
      XLSX.utils.book_append_sheet(book, sheet, s.title);
    }
    XLSX.writeFile(book, 'personel_egitim_gecmisi.xlsx');
  };
  const print = () => openPrintWindow({ title: 'Personel eğitim geçmişi', reportId: 'EG-' + Date.now(),
    filters: { Kapsam: 'Katıldı işaretli eğitimler. Süresi girilmeyenler toplama dahil edilmez.' },
    sections: sections(), landscape: true }, toast);

  return <div className="space-y-4">
    <div className="flex flex-wrap gap-2">
      <Input className="flex-1 min-w-52" placeholder="Ad, sicil veya bölüm ara" value={search} onChange={e => setSearch(e.target.value)} />
      <select className="rounded-md border bg-white px-3 h-10 text-sm" aria-label="Personel filtresi" value={status} onChange={e => setStatus(e.target.value)}>
        <option value="all">Tüm personel</option><option value="active">Aktif personel</option>
        <option value="attended">Eğitim alanlar</option><option value="none">Katılımı olmayanlar</option><option value="missing">Süresi eksik olanlar</option>
      </select>
      <Button variant="outline" disabled={!filtered.length} onClick={print}><Printer className="mr-2 h-4 w-4"/>Yazdır</Button>
      <Button onClick={download} disabled={!filtered.length}><Download className="mr-2 h-4 w-4"/>Excel</Button>
    </div>
    <div className="rounded-lg bg-slate-50 p-4 text-sm text-slate-600">
      <p className="font-semibold text-slate-900 mb-1">{filtered.length} personel · {filtered.filter(p => p.history.length).length} kişi eğitim aldı · {!knownMinutes && missing ? 'Süreler henüz girilmedi' : knownMinutes.toLocaleString('tr-TR') + ' kişi-dakika'}{missing > 0 && ' · ' + missing + ' katılımın süresi eksik'}</p>
      Yalnızca “Katıldı” işaretlenen eğitimlerin süreleri toplanır. İptaller ve eksik süreler toplama girmez. Eğitimleri görmek için personel satırını açın.
    </div>
    <div className="rounded-lg border divide-y max-h-[60vh] overflow-auto">
      {filtered.map(p => <details key={p.id} className="group">
        <summary className="flex cursor-pointer flex-wrap items-center gap-3 px-4 py-3 text-sm hover:bg-slate-50">
          <ChevronDown className="w-4 h-4 group-open:rotate-180"/><span className="w-20 text-slate-500">{p.registration_number}</span>
          <span className="font-semibold flex-1 min-w-40">{p.fullName}{!p.is_active && ' (pasif)'}</span>
          <span className="text-slate-500">{p.department}</span>
          {p.missing > 0 && <span className="text-amber-800 bg-amber-50 px-2 rounded">{p.missing} süre eksik</span>}
          <span className="w-20 text-right">{p.history.length} eğitim</span>
          <span className="text-indigo-800 font-semibold w-28 text-right">{total(p) === 'Bilinmiyor' ? 'Süre eksik' : p.minutes + ' dk'}</span>
        </summary>
        <div className="bg-slate-50 px-6 py-2 text-sm">
          {p.history.map(t => <Link to={'/trainings/' + t.id} key={t.id} className="flex flex-wrap gap-4 py-2 border-b last:border-0">
            <span>{day(t)}</span><span className="flex-1 min-w-40 text-indigo-700 hover:underline">{t.name}</span>
            <span>{t.trainer_name}</span><strong>{t.duration_minutes ? t.duration_minutes + ' dk' : 'Süre eksik'}</strong>
          </Link>)}
          {!p.history.length && 'Katılım kaydı yok.'}
        </div>
      </details>)}
      {!filtered.length && <p className="p-6 text-center text-slate-500">Personel bulunamadı.</p>}
    </div>
  </div>;
}
