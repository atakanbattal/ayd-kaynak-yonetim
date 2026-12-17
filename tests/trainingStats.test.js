import test from 'node:test';
import assert from 'node:assert/strict';
import { employeeTrainingHistory, evaluatedExams, hasExam, normalizeSearch, sortTrainings } from '../src/lib/trainingStats.js';

const courses = [
  { id:1, name:'A', planned_date:'2026-01-02', actual_date:'2026-04-01', duration_minutes:60, passing_grade:80 },
  { id:2, name:'B', planned_date:'2026-03-01', exam_required:false, passing_grade:80 },
  { id:3, name:'C', planned_date:'2026-04-20', status:'İptal Edildi', duration_minutes:45 }
];

test('Liste gerçek tarih, plan tarihi ve ters sırayı destekler', () => {
  assert.deepEqual(sortTrainings(courses).map(t=>t.id),[3,1,2]);
  assert.deepEqual(sortTrainings(courses,'oldest').map(t=>t.id),[2,1,3]);
  assert.deepEqual(sortTrainings(courses,'planned').map(t=>t.id),[3,2,1]);
  assert.equal(normalizeSearch(' İŞÇİ IŞIK '),'isci isik');
});

test('Sınavsız eğitim sınav oranına girmez ve eski geçme notu desteklenir', () => {
  assert.equal(hasExam(courses[0]),true);
  assert.equal(hasExam(courses[1]),false);
  assert.equal(hasExam({passing_grade:null}),false);
  const results = evaluatedExams(courses,[{training_id:1,percentage:80},{training_id:2,percentage:50}]);
  assert.equal(results.length,1);
  assert.equal(results[0].status,'Başarılı');
});

test('Tekrarlı katılım, iptal ve bekleyenler süreyi artırmaz, pasif ve eğitimsiz kişiler listelenir', () => {
  const people = employeeTrainingHistory([{id:1,first_name:'Ali',is_active:false},{id:2,first_name:'Zeynep'}], courses, [
    ...[1,2,3,1].map(training_id=>({employee_id:1,training_id,participation_status:'Katıldı'})),
    {employee_id:2,training_id:1,participation_status:'Bekleniyor'},
  ]);
  assert.deepEqual(people.map(p=>[p.history.length,p.minutes,p.missing]),[[2,60,1],[0,0,0]]);
});
