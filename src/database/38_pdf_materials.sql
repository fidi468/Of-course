-- =====================================================================
-- Of Course — 38_pdf_materials.sql
-- Material əlavə etmə — PDF dəstəyi (Feature 6).
--
-- ADDITIVE: mövcud note/link/homework/summary materialları POZULMUR.
--
-- Komponentlər:
--   1. lesson_materials: kind CHECK super-setinə 'pdf' əlavə olunur
--      + file_path / file_name / file_size / file_mime sütunları
--      + PDF tutarlılıq CHECK-i (yalnız kind='pdf' üçün fayl sahələri)
--   2. storage bucket 'lesson-files' — PRIVATE, 10MB, yalnız application/pdf
--   3. storage.objects RLS polisaları:
--      - SELECT: yalnız dərs iştirakçıları (materials sətri + lesson_requests)
--      - INSERT/UPDATE: yalnız müəllif (öz materialına fayl yükləyir)
--      - DELETE: yalnız müəllif
--   4. UPDATE grant-u fayl sütunları ilə genişləndirilir
--
-- Fayl yolu sxemi: '{lesson_request_id}/{material_id}.pdf'
--   → yol server tərəfindən qurulur (müştəri özbaşına ad yaza bilməz),
--     orijinal ad yalnız göstəriş üçün file_name-də saxlanılır
--
-- Zərərli fayl qorunması: MIME + magic bytes klient tərəfində, bucket
-- səviyyəsində mime/ölçü limiti, yol regex polisası server tərəfdə.
-- (Fayllar DB-də deyil, Storage-də saxlanılır → antivirus skan edəni
--  docs/configuration-guide.md-də ayrıca qeyd olunur.)
--
-- Qeyd: storage.objects üzərində policy yaratmaq Supabase SQL editor
-- (postgres rolu) üçün rəsmi dəstəklənən əməliyyatdır. Əgər layihənin
-- rolu bunu qadağan etsə, bu faylı 37-dən AYRI işlədin — 1-ci bölmə
-- (lesson_materials) əksəriyyət üçün kifayətdir və atomik gedişata təsir
-- etmir.
-- =====================================================================

begin;

-- ---------------------------------------------------------------------
-- 1) lesson_materials — yeni sütunlar + kind super-seti
-- ---------------------------------------------------------------------
alter table public.lesson_materials
  add column if not exists file_path text,
  add column if not exists file_name text,
  add column if not exists file_size bigint,
  add column if not exists file_mime text;

-- kind CHECK-inin SUPERSET ilə əvəzlənməsi (migration 30 dərsi:
-- köhnə dəyərlərin hamısı saxlanılır)
do $block$
declare
  v_constraint text;
begin
  select conname into v_constraint
    from pg_constraint
   where conrelid = 'public.lesson_materials'::regclass
     and contype = 'c'
     and pg_get_constraintdef(oid) ilike '%kind%'
   limit 1;

  if v_constraint is not null then
    execute format('alter table public.lesson_materials drop constraint %I', v_constraint);
  end if;
end
$block$;

alter table public.lesson_materials
  drop constraint if exists lesson_materials_kind_check;
alter table public.lesson_materials
  add constraint lesson_materials_kind_check
  check (kind in ('note', 'link', 'homework', 'summary', 'pdf'));

-- PDF sətirləri üçün tutarlılıq:
--  - fayl sahələri dolu olmalı, MIME application/pdf olmalı
--  - ölçü: 1 bayt .. 25MB (DB sərt limiti; frontend konfiqurasiyası 10MB)
--  - file_name: yol ayrıcları və ".." YOXDUR, maks 200 simvol (safe display)
alter table public.lesson_materials
  drop constraint if exists lesson_materials_pdf_consistency;
alter table public.lesson_materials
  add constraint lesson_materials_pdf_consistency
  check (
    kind <> 'pdf'
    or (
      file_path is not null
      and file_name is not null
      and file_size is not null
      and file_mime = 'application/pdf'
      and file_size > 0
      and file_size <= 26214400
      and length(file_name) <= 200
      and file_name !~ '[/\\]'
      and position('..' in file_name) = 0
    )
  );

-- Storage polisalarının alt sorğusu üçün indeks
create index if not exists lesson_materials_file_path_idx
  on public.lesson_materials (file_path)
  where file_path is not null;

-- UPDATE grant — fayl sahələri əlavə olundu (müəllif polisası artıq var)
grant update (title, content, url, file_path, file_name, file_size, file_mime)
  on public.lesson_materials to authenticated;

-- ---------------------------------------------------------------------
-- 2) Storage bucket — PRIVATE
-- ---------------------------------------------------------------------
do $block$
declare
  v_has_mime boolean;
begin
  -- köhnə layihələrdə allowed_mime_types sütunu olmaya bilər
  select exists (
    select 1 from information_schema.columns
     where table_schema = 'storage'
       and table_name   = 'buckets'
       and column_name  = 'allowed_mime_types'
  ) into v_has_mime;

  if v_has_mime then
    insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
    values ('lesson-files', 'lesson-files', false, 10485760, array['application/pdf'])
    on conflict (id) do update
      set public            = false,
          file_size_limit   = excluded.file_size_limit,
          allowed_mime_types = excluded.allowed_mime_types;
  else
    insert into storage.buckets (id, name, public, file_size_limit)
    values ('lesson-files', 'lesson-files', false, 10485760)
    on conflict (id) do update
      set public          = false,
          file_size_limit = excluded.file_size_limit;
  end if;
end
$block$;

-- ---------------------------------------------------------------------
-- 3) storage.objects — RLS polisaları (yalnız lesson-files bucket)
--    Bütün yoxlamalar DB sətirləri üzərindən gedir: fayl yalnız O
--    dərsin materials sətrinə bağlıdırsa görünür; sətir yalnız dərsin
--    iştirakçısı üçün görünür → ikili qoruma.
-- ---------------------------------------------------------------------
drop policy if exists "lesson_files_select_participants" on storage.objects;
create policy "lesson_files_select_participants" on storage.objects
  for select to authenticated
  using (
    bucket_id = 'lesson-files'
    and exists (
      select 1
        from public.lesson_materials m
        join public.lesson_requests lr on lr.id = m.lesson_request_id
       where m.file_path = storage.objects.name
         and auth.uid() in (lr.requester_id, lr.teacher_id)
    )
  );

drop policy if exists "lesson_files_insert_author" on storage.objects;
create policy "lesson_files_insert_author" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'lesson-files'
    -- yol: {lessonId}/{uuid}.pdf — klient tərəfli uuid (app axını ilə uyğun);
    -- yalnız təhlükəsiz simvollar, nöqtə YOX → traversal mümkün deyil
    and name ~ '^[0-9]+/[A-Za-z0-9][A-Za-z0-9_-]{0,63}\.pdf$'
    and exists (
      select 1
        from public.lesson_materials m
        join public.lesson_requests lr on lr.id = m.lesson_request_id
       where m.file_path = storage.objects.name
         and m.kind = 'pdf'
         and m.author_id = auth.uid()
         and auth.uid() in (lr.requester_id, lr.teacher_id)
    )
  );

drop policy if exists "lesson_files_update_author" on storage.objects;
create policy "lesson_files_update_author" on storage.objects
  for update to authenticated
  using (
    bucket_id = 'lesson-files'
    and exists (
      select 1
        from public.lesson_materials m
       where m.file_path = storage.objects.name
         and m.author_id = auth.uid()
    )
  )
  with check (
    bucket_id = 'lesson-files'
    and exists (
      select 1
        from public.lesson_materials m
       where m.file_path = storage.objects.name
         and m.author_id = auth.uid()
    )
  );

drop policy if exists "lesson_files_delete_author" on storage.objects;
create policy "lesson_files_delete_author" on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'lesson-files'
    and exists (
      select 1
        from public.lesson_materials m
       where m.file_path = storage.objects.name
         and m.author_id = auth.uid()
    )
  );

commit;

-- =====================================================================
-- Doğrulama:
--   select * from storage.buckets where id = 'lesson-files';
--   select policyname, cmd from pg_policies
--    where schemaname='storage' and tablename='objects'
--    and policyname like 'lesson_files%';
--   select constraint_name from pg_constraint
--    where conrelid='public.lesson_materials'::regclass and contype='c';
-- =====================================================================
