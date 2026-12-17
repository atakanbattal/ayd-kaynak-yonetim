import { annualImpact, costAtDate } from './improvementImpact.js';
import { readAllRows } from './readAllRows.js';
import { trainingDate, evaluatedExams } from './trainingStats.js';

export function recordCost(row, line) {
  const costs = line?.costs;
  const price = Array.isArray(costs) ? [...costs].sort((a,b) => new Date(b.validFrom) - new Date(a.validFrom))[0] : costs;
  const estimate = Number(row.quantity) * Number(row.duration_seconds) * Number(price?.totalCostPerSecond);
  return estimate > 0 ? estimate : Number(row.total_cost) || 0;
}

export async function loadManagerReport(db, from, to, startTime, endTime) {
  const get = (table, fields = '*', filter = q => q) =>
    readAllRows(options => filter(db.from(table).select(fields, options)));
  const between = field => q => q.gte(field, from).lte(field, to);
  const created = q => q.gte('created_at', startTime).lte('created_at', endTime);
  const [improvements, scenarios, projectImprovements, fixtureImprovements, wpsList, sessions, entries, certs, tasks,
    auditLogs, lines, robots, employees, manual, repair, totals, scores, costItems, fixtures, daily, lineCounts] = await Promise.all([
    get('improvements', '*, line:lines(name), robot:robots(name), responsible:employees(first_name,last_name)',
      q => between('improvement_date')(q.eq('deleted', false))),
    get('scenarios','*', q => between('scenario_date')(q.eq('deleted', false))),
    get('project_improvements','*',between('improvement_date')),
    get('fixture_improvements','*',between('improvement_date')),
    get('wps','id,created_at,welding_process,position,part1'),
    get('trainings','*,trainer:employees(first_name,last_name)'),
    get('training_participants','id,training_id,participation_status'),
    get('training_certificates','id,training_id'),
    get('tasks','*,assignee:employees(first_name,last_name)',created),
    get('audit_log','id,action,user_name',created),
    get('lines','id,type,name,costs,deleted'), get('robots','id',q=>q.eq('deleted',false).eq('active',true)),
    get('employees','id,first_name,last_name,department,is_active'),
    get('manual_production_records','id,line_id,operator_id,shift,quantity,duration_seconds,total_cost',between('record_date')),
    get('repair_records','id,record_date,source_line_id,repair_line_id,shift,quantity,duration_seconds,total_cost',between('record_date')),
    get('monthly_production_totals','id,year_month,total_production'),
    get('training_exam_results','id,training_id,percentage,status,score'),
    get('cost_items','id'), get('fixtures','id',q=>q.eq('deleted',false)),
    readAllRows(options => between('production_date')(db.from('daily_production_summary').select('*', options)),
      ['production_date', 'production_line_id']),
    get('production_counts', 'id,line_id,year_month,production_qty'),
  ]);
  const lineMap = new Map(lines.map(l => [l.id, l]));
  const getCost = (id, date) => costAtDate(lineMap.get(id), date);
  const staff = new Map(employees.map(e => [e.id, e]));
  const trainings = sessions.filter(t => trainingDate(t) >= from && trainingDate(t) <= to);
  const included = new Set(trainings.filter(t => t.status !== 'İptal Edildi').map(t => t.id));
  const inTraining = r => included.has(r.training_id);
  return {
    improvements: improvements.map(item => ({ ...item, impact: annualImpact(item, getCost) })),
    projectImprovements, fixtureImprovements, wpsList, trainings,
    scenarios: scenarios.map(s => ({ ...s, line: lineMap.get(s.scope?.line_id) })),
    participants: entries.filter(inTraining), certificates: certs.filter(inTraining), tasks, auditLogs,
    dailyProduction: daily, lines, robots, employees,
    manualRecords: manual.map(r => ({ ...r, employee: staff.get(r.operator_id), line: lineMap.get(r.line_id), cost: recordCost(r, lineMap.get(r.line_id)) })),
    repairRecords: repair.map(r => ({ ...r, cost: recordCost(r, lineMap.get(r.repair_line_id)), source: lineMap.get(r.source_line_id)?.name })),
    lineCounts, monthlyTotals: Object.fromEntries(totals.map(t => [t.year_month, t])),
    examResults: evaluatedExams(trainings, scores), costItems, fixtures,
  };
}
