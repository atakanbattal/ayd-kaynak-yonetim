export const trainingDate = t => t.actual_date || t.planned_date || '';
export const hasExam = t => t.exam_required ?? (Number(t.passing_grade) > 0);
export const normalizeSearch = text => String(text ?? '').trim().toLocaleLowerCase('tr-TR')
  .replace(/ı/g, 'i').normalize('NFD').replace(/[\u0300-\u036f]/g, '');

export function sortTrainings(items, order = 'newest') {
  return [...items].sort((a, b) => {
    const date = t => order === 'planned' ? t.planned_date || '' : trainingDate(t);
    return (order === 'oldest' ? 1 : -1) * date(a).localeCompare(date(b))
      || a.name.localeCompare(b.name, 'tr');
  });
}

export function employeeTrainingHistory(employees, trainings, participants) {
  const sessions = new Map(trainings.filter(t => t.status !== 'İptal Edildi').map(t => [t.id, t]));
  const attendance = new Map();
  for (const entry of participants) {
    const session = sessions.get(entry.training_id);
    if (!session || entry.participation_status !== 'Katıldı') continue;
    if (!attendance.has(entry.employee_id)) attendance.set(entry.employee_id, new Map());
    attendance.get(entry.employee_id).set(session.id, session);
  }
  return employees.map(emp => {
    const history = sortTrainings(attendance.get(emp.id)?.values() ?? []);
    const minutes = history.reduce((sum, t) => sum + (Number(t.duration_minutes) || 0), 0);
    const missing = history.filter(t => !t.duration_minutes).length;
    return { ...emp, fullName: [emp.first_name, emp.last_name].filter(Boolean).join(' '), history, minutes, missing };
  }).sort((a, b) => a.fullName.localeCompare(b.fullName, 'tr'));
}

export function evaluatedExams(trainings, results) {
  const exams = new Map(trainings.filter(t => t.status !== 'İptal Edildi' && hasExam(t)).map(t => [t.id, t]));
  return results.filter(r => exams.has(r.training_id)).map(r => {
    const grade = exams.get(r.training_id).passing_grade;
    if (r.percentage == null || grade == null) return r;
    return { ...r, status: Number(r.percentage) >= Number(grade) ? 'Başarılı' : 'Başarısız' };
  });
}
