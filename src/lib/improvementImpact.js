import { parseISO } from 'date-fns';

export function costAtDate(line, date) {
  if (!Array.isArray(line?.costs) || !line.costs.length) return null;
  const dated = line.costs.filter(c => c.validFrom).sort((a,b) => parseISO(a.validFrom) - parseISO(b.validFrom));
  const day = parseISO(date);
  return dated.filter(c => parseISO(c.validFrom) <= day).at(-1) || dated[0] || line.costs[0];
}

export function annualImpact(item, getCost) {
  if (!item?.improvement_date || !item.line_id) return 0;
  const cost = item.cost_snapshot?.totalCostPerSecond !== undefined
    ? item.cost_snapshot : getCost(item.line_id, item.improvement_date);
  const seconds = (Number(item.prev_time) || 0) - (Number(item.new_time) || 0);
  return Math.max(0, seconds) * (Number(item.annual_quantity) || 0) * (Number(cost?.totalCostPerSecond) || 0);
}
