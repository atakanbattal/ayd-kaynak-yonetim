import React, { useState, useMemo } from 'react';
import { format } from 'date-fns';
import { Search, Download } from 'lucide-react';
import * as XLSX from 'xlsx';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { formatCurrency } from '@/lib/utils';

const normalized = value => String(value || '').trim().toUpperCase().replace(/[\s-]/g, '');
const headers = ['Üretim tarihi', 'Vardiya', 'Operatör', 'Sicil', 'Parça kodu', 'Tür', 'Hat', 'Adet', 'Süre (sn)', 'Maliyet (₺)', 'Kayıt zamanı', 'Açıklama'];

export default function WeldHistory({ open, onOpenChange, manual, repairs, employees, lines, manualCost, repairCost, loading }) {
  const [input, setInput] = useState('');
  const [term, setTerm] = useState('');
  const [exact, setExact] = useState(false);
  const [limit, setLimit] = useState(100);
  const result = useMemo(() => {
    if (!term || !open) return [];
    const byId = new Map(employees.map(e => [e.id, e]));
    const names = new Map(lines.map(l => [l.id, l.name]));
    function collect(records, repair) {
      return records.flatMap(r => {
        const code = normalized(r.part_code);
        const match = exact ? term === code : code.includes(term);
        const note = !exact && repair && !code && normalized(r.description).includes(term);
        if (!match && !note) return [];
        const operator = byId.get(r.operator_id);
        const line = repair ? (names.get(r.source_line_id) || '—') + ' → ' + (names.get(r.repair_line_id) || '—') : names.get(r.line_id);
        return [{ record: r, row: [
          format(new Date(r.record_date), 'dd.MM.yyyy'), r.shift ? r.shift + '. vardiya' : '—',
          operator ? operator.first_name + ' ' + operator.last_name : 'Bilinmiyor', operator?.registration_number || '—',
          note ? 'Açıklamada geçti' : r.part_code, repair ? 'Tamir' : 'Manuel', line || '—', Number(r.quantity) || 0,
          r.duration_seconds ?? '—', repair ? repairCost(r) : manualCost(r),
          r.created_at ? format(new Date(r.created_at), 'dd.MM.yyyy HH:mm') : '—', r.description || '—'
        ] }];
      });
    }
    return [...collect(manual, false), ...collect(repairs, true)].sort((a, b) =>
      b.record.record_date.localeCompare(a.record.record_date) || String(b.record.created_at).localeCompare(String(a.record.created_at)));
  }, [term, exact, open, manual, repairs, employees, lines, manualCost, repairCost]);
  function download() {
    const book = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(book, XLSX.utils.aoa_to_sheet([headers, ...result.map(r => r.row)]), 'Kaynak geçmişi');
    XLSX.writeFile(book, 'kaynak_gecmisi.xlsx');
  }
  const total = result.reduce((sum, item) => sum + item.row[7], 0);
  const cost = result.reduce((sum, item) => sum + item.row[9], 0);
  return <Dialog open={open} onOpenChange={onOpenChange}>
    <DialogContent className="max-w-[96vw] xl:max-w-7xl gap-0">
      <DialogHeader><DialogTitle>Parça kaynak geçmişi</DialogTitle>
        <DialogDescription className="px-0">Tüm tarihlerdeki manuel ve tamir kayıtları. Üretim günü ve vardiya esas alınır. Kayıt zamanı verinin girildiği andır.</DialogDescription>
      </DialogHeader>
      <div className="p-5 space-y-4 modal-body-scroll">
        <form className="flex flex-wrap items-center gap-3" onSubmit={e => { e.preventDefault(); setLimit(100); setTerm(normalized(input)); }}>
          <Input autoFocus aria-label="Parça numarası" className="min-w-44 flex-1" placeholder="Parça numarası yazın" value={input} onChange={e => { setInput(e.target.value); setTerm(''); }} />
          <label className="text-sm flex items-center gap-2"><input type="checkbox" checked={exact} onChange={e => setExact(e.target.checked)} />Tam kod</label>
          <Button disabled={loading || !normalized(input)}><Search className="mr-2 w-4 h-4"/>{loading ? 'Yükleniyor…' : 'Ara'}</Button>
          <Button type="button" variant="outline" disabled={!result.length} onClick={download}><Download className="mr-2 w-4 h-4"/>Excel</Button>
        </form>
        {term && !result.length && <p className="py-6 text-center text-slate-500">Eşleşen kaynak kaydı yok.</p>}
        {!!result.length && <>
          <div className="rounded-lg bg-indigo-50 text-sm p-3 text-indigo-950">{result.length} kayıt · {new Set(result.map(r => r.record.operator_id).filter(Boolean)).size} operatör · {new Set(result.map(r => r.record.record_date)).size} gün · {total.toLocaleString('tr-TR')} adet · {formatCurrency(cost)}</div>
          <div className="overflow-auto max-h-[50vh] rounded-lg border">
            <table className="text-sm whitespace-nowrap text-left w-full">
              <thead className="sticky top-0 bg-slate-100"><tr>{headers.map(h => <th key={h} className="p-3">{h}</th>)}</tr></thead>
              <tbody className="divide-y">{result.slice(0, limit).map(({record, row}) => <tr key={row[5] + record.id} className="hover:bg-slate-50">
                {row.map((v, i) => <td className={i === 2 ? 'p-3 font-semibold text-indigo-800' : 'p-3'} key={i}>{i === 9 ? formatCurrency(v) : v}</td>)}
              </tr>)}</tbody>
            </table>
          </div>
          {limit < result.length && <Button variant="outline" onClick={() => setLimit(limit + 100)}>Daha fazla göster</Button>}
        </>}
      </div>
    </DialogContent>
  </Dialog>;
}
