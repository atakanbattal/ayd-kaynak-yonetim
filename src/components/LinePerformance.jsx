import React from 'react';
import { lineNote } from '@/lib/lineReport';

const number = value => value.toLocaleString('tr-TR');

function RateBar({ value, numerator, denominator, color }) {
  if (value == null) return <span className="block text-slate-500">—</span>;
  return <div className="space-y-1">
    <div className="flex items-baseline justify-between gap-3">
      <strong>%{number(value)}</strong>
      <span className="text-xs text-slate-500">{number(numerator)} / {number(denominator)}</span>
    </div>
    <div className="h-2 rounded-full bg-slate-100 overflow-hidden" aria-hidden="true">
      <div className={'h-full rounded-full ' + color} style={{ width: value + '%' }} />
    </div>
  </div>;
}

export default function LinePerformance({ performance }) {
  return <div className="rounded-xl border overflow-hidden tabular-nums">
    <dl className="grid grid-cols-2 sm:grid-cols-5 gap-3 bg-slate-900 text-white p-4">
      {performance.kpiCards.map(card => <div key={card.title}>
        <dt className="text-xs text-slate-300">{card.title}</dt>
        <dd className="text-xl font-semibold">{card.value}</dd>
      </div>)}
    </dl>
    <div className="overflow-x-auto">
      <table className="block w-full text-sm text-left md:table md:whitespace-nowrap" aria-label="Hat performansı">
        <thead className="hidden md:table-header-group text-slate-600 bg-slate-50"><tr>
          <th className="px-4 py-3">Hat</th>
          <th className="px-3 text-right">Ölçüm</th>
          <th className="px-3 text-right">Ort. sn</th>
          <th className="px-4 min-w-[190px] text-emerald-800">IFS başarısı</th>
          <th className="px-4 min-w-[190px] text-indigo-800">Birincilik oranı</th>
        </tr></thead>
        <tbody className="block divide-y md:table-row-group">{performance.lines.map(line =>
          <tr key={line.name} className="grid grid-cols-[1fr_auto_auto] items-center gap-3 p-4 md:table-row md:p-0">
            <th className="break-words md:px-4 md:py-3" scope="row">{line.name}</th>
            <td className="text-right md:px-3">{number(line.count)}<span className="md:hidden"> ölçüm</span></td>
            <td className="text-right md:px-3">{number(line.mean)}<span className="md:hidden"> sn</span></td>
            <td className="col-span-3 md:px-4 md:py-3">
              <span className="md:hidden text-xs font-medium text-emerald-800">IFS başarısı</span>
              <RateBar value={line.success} numerator={line.onTarget} denominator={line.comparable} color="bg-emerald-700" />
            </td>
            <td className="col-span-3 md:px-4 md:py-3">
              <span className="md:hidden text-xs font-medium text-indigo-800">Birincilik oranı</span>
              <RateBar value={line.leadership} numerator={line.wins} denominator={line.shared} color="bg-indigo-600" />
            </td>
          </tr>)}</tbody>
      </table>
    </div>
    <p className="border-t px-4 py-3 text-xs leading-relaxed text-slate-600">{lineNote}</p>
  </div>;
}
