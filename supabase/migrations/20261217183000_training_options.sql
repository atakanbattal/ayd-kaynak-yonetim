begin;
set local lock_timeout = '5s';
alter table public.trainings
  add column if not exists duration_minutes integer check (duration_minutes > 0),
  add column if not exists exam_required boolean;
-- Eski kayıtların sınav ayarı boş kalır. Uygulama eski geçme notunu dikkate alır.
alter table public.trainings alter column exam_required set default false;
notify pgrst, 'reload schema';
commit;
