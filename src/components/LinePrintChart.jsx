import React from 'react';

// Safari yazdırma sırasında sayfa genişliğini değiştirebilir. Çubuklar
// ekran ölçülerine bağlı kalmadan hücrenin baskı genişliğine uyum sağlar.
export default function LinePrintChart({ section }) {
  const { data, config, title } = section;
  const percent = config.yAxisFormat === 'percent';
  const max = percent ? 100 : data.reduce((largest, point) =>
    Math.max(largest, ...config.bars.map(bar => point[bar.key] ?? 0)), 1);

  return <div className="rounded-md border bg-white break-inside-avoid">
    <h3 className="border-l-4 border-blue-900 bg-slate-50 px-3 py-2 font-bold text-blue-900 text-xs">{title}</h3>
    <table aria-label={title} className="w-full table-fixed text-left text-[8pt]">
      <thead>
        <tr>
          <th className="w-1/5 px-3 py-1.5">Hat</th>
          {config.bars.map(bar => <th key={bar.key} className="px-3 py-1.5">{bar.name}</th>)}
        </tr>
      </thead>
      <tbody>{data.map(point => <tr key={point.name} className="border-t border-slate-100">
        <th scope="row" className="break-words px-3 py-1.5 font-semibold">{point.name}</th>
        {config.bars.map(bar => {
          const value = point[bar.key];
          return <td key={bar.key} className="px-3 py-1.5">
            <div className="flex items-center gap-2 tabular-nums">
              <div aria-hidden="true" className="h-2 flex-1 rounded-sm bg-slate-100">
                {value != null && <div className="h-full rounded-sm" style={{ background: bar.color, width: (100 * value / max) + '%' }} />}
              </div>
              <span className="min-w-[52px] shrink-0 whitespace-nowrap text-right font-medium">
                {value == null ? '—' : (percent ? '%' : '') + value.toLocaleString('tr-TR')}
              </span>
            </div>
          </td>;
        })}
      </tr>)}</tbody>
    </table>
  </div>;
}
