-- =====================================================================
-- v10: سلة المحذوفات — أي حذف بيتحوّل لحذف ناعم قابل للرجوع
-- آمن لإعادة التشغيل.
-- =====================================================================

create table if not exists trash(
  id uuid primary key default gen_random_uuid(),
  kind text not null,
  label text not null default '',
  payload jsonb not null default '{}'::jsonb,
  deleted_at timestamptz not null default now(),
  deleted_by uuid,
  deleted_by_name text not null default ''
);
create index if not exists trash_at_idx on trash(deleted_at desc);

alter table trash enable row level security;
drop policy if exists p_trash_r on trash;
create policy p_trash_r on trash for select using (is_teacher());
revoke all on trash from anon, authenticated;
grant select on trash to authenticated;

-- عمود الحذف الناعم للطلاب
alter table profiles add column if not exists deleted_at timestamptz;
alter table profiles add column if not exists deleted_by uuid;

-- ---------- helpers ----------
create or replace function _me_name() returns text language sql stable security definer set search_path=public as $$
  select coalesce((select name from profiles where id=auth.uid()),'')
$$;

-- ---------- الكورس: بياخد معاه الدروس والكويزات والأكواد والاشتراكات والواجبات ----------
create or replace function trash_course(p_course uuid) returns uuid
language plpgsql security definer set search_path=public as $$
declare nm text; bundle jsonb; tid uuid;
begin
  if not is_teacher() then raise exception 'مش مسموح'; end if;
  select title into nm from courses where id=p_course;
  if nm is null then raise exception 'الكورس مش موجود'; end if;
  bundle := jsonb_build_object(
    'course',(select to_jsonb(c) from courses c where c.id=p_course),
    'lessons',(select coalesce(jsonb_agg(to_jsonb(l) order by l.ord),'[]') from lessons l where l.course_id=p_course),
    'quizzes',(select coalesce(jsonb_agg(to_jsonb(q)),'[]') from quizzes q where q.course_id=p_course),
    'codes',(select coalesce(jsonb_agg(to_jsonb(k)),'[]') from codes k where k.course_id=p_course),
    'enrollments',(select coalesce(jsonb_agg(to_jsonb(e)),'[]') from enrollments e where e.course_id=p_course),
    'homework',(select coalesce(jsonb_agg(to_jsonb(h)),'[]') from homework h where h.course_id=p_course)
  );
  insert into trash(kind,label,payload,deleted_by,deleted_by_name)
    values ('course',nm,bundle,auth.uid(),_me_name()) returning id into tid;
  delete from courses where id=p_course;
  return tid;
end $$;

-- ---------- درس ----------
create or replace function trash_lesson(p_lesson uuid) returns uuid
language plpgsql security definer set search_path=public as $$
declare nm text; bundle jsonb; tid uuid;
begin
  if not is_teacher() then raise exception 'مش مسموح'; end if;
  select title into nm from lessons where id=p_lesson;
  if nm is null then raise exception 'الدرس مش موجود'; end if;
  bundle := jsonb_build_object(
    'lesson',(select to_jsonb(l) from lessons l where l.id=p_lesson),
    'quizzes',(select coalesce(jsonb_agg(to_jsonb(q)),'[]') from quizzes q where q.lesson_id=p_lesson)
  );
  insert into trash(kind,label,payload,deleted_by,deleted_by_name)
    values ('lesson',nm,bundle,auth.uid(),_me_name()) returning id into tid;
  delete from lessons where id=p_lesson;
  return tid;
end $$;

-- ---------- إعلان ----------
create or replace function trash_announcement(p_id uuid) returns uuid
language plpgsql security definer set search_path=public as $$
declare nm text; bundle jsonb; tid uuid;
begin
  if not is_teacher() then raise exception 'مش مسموح'; end if;
  select left(coalesce(text,''),80) into nm from announcements where id=p_id;
  if nm is null then raise exception 'الإعلان مش موجود'; end if;
  bundle := jsonb_build_object('announcement',(select to_jsonb(a) from announcements a where a.id=p_id));
  insert into trash(kind,label,payload,deleted_by,deleted_by_name)
    values ('announcement',nm,bundle,auth.uid(),_me_name()) returning id into tid;
  delete from announcements where id=p_id;
  return tid;
end $$;

-- ---------- واجب ----------
create or replace function trash_homework(p_id uuid) returns uuid
language plpgsql security definer set search_path=public as $$
declare nm text; bundle jsonb; tid uuid;
begin
  if not is_teacher() then raise exception 'مش مسموح'; end if;
  select title into nm from homework where id=p_id;
  if nm is null then raise exception 'الواجب مش موجود'; end if;
  bundle := jsonb_build_object(
    'homework',(select to_jsonb(h) from homework h where h.id=p_id),
    'submissions',(select coalesce(jsonb_agg(to_jsonb(s)),'[]') from submissions s where s.homework_id=p_id)
  );
  insert into trash(kind,label,payload,deleted_by,deleted_by_name)
    values ('homework',nm,bundle,auth.uid(),_me_name()) returning id into tid;
  delete from homework where id=p_id;
  return tid;
end $$;

-- ---------- طالب: بيتشال من الشغل وبيتوقف عن الدخول، وبيترجع بكلمة ----------
create or replace function trash_student(p_student uuid) returns uuid
language plpgsql security definer set search_path=public as $$
declare nm text; bundle jsonb; tid uuid;
begin
  if not is_teacher() then raise exception 'مش مسموح'; end if;
  if p_student = auth.uid() then raise exception 'مش ممكن تحذف حسابك'; end if;
  select p.name into nm from profiles p where p.id=p_student and p.is_teacher=false
    and not exists(select 1 from staff s where s.user_id=p_student);
  if nm is null then raise exception 'الحساب ده مش حساب طالب'; end if;
  bundle := jsonb_build_object(
    'profile',(select to_jsonb(p) from profiles p where p.id=p_student),
    'enrollments',(select coalesce(jsonb_agg(to_jsonb(e)),'[]') from enrollments e where e.student_id=p_student),
    'progress',(select coalesce(jsonb_agg(to_jsonb(pr)),'[]') from progress pr where pr.student_id=p_student),
    'attempts',(select coalesce(jsonb_agg(to_jsonb(a)),'[]') from attempts a where a.student_id=p_student),
    'submissions',(select coalesce(jsonb_agg(to_jsonb(s)),'[]') from submissions s where s.student_id=p_student)
  );
  insert into trash(kind,label,payload,deleted_by,deleted_by_name)
    values ('student',nm,bundle,auth.uid(),_me_name()) returning id into tid;
  update profiles set deleted_at=now(), deleted_by=auth.uid(), banned=true where id=p_student;
  update auth.users set banned_until = timestamptz '2999-12-31 00:00:00+00' where id=p_student;
  delete from auth.sessions where user_id=p_student;
  return tid;
end $$;

-- ---------- الاسترجاع ----------
create or replace function trash_restore(p_id uuid) returns void
language plpgsql security definer set search_path=public as $$
declare r trash; k text;
begin
  if not is_teacher() then raise exception 'مش مسموح'; end if;
  select * into r from trash where id=p_id;
  if r.id is null then raise exception 'العنصر مش موجود في المحذوفات'; end if;
  k := r.kind;

  if k='course' then
    insert into courses select * from jsonb_populate_record(null::courses, r.payload->'course');
    insert into lessons select * from jsonb_populate_recordset(null::lessons, r.payload->'lessons');
    insert into quizzes select * from jsonb_populate_recordset(null::quizzes, r.payload->'quizzes');
    insert into codes   select * from jsonb_populate_recordset(null::codes, r.payload->'codes');
    insert into homework select * from jsonb_populate_recordset(null::homework, r.payload->'homework');
    insert into enrollments select * from jsonb_populate_recordset(null::enrollments, r.payload->'enrollments');
  elsif k='lesson' then
    insert into lessons select * from jsonb_populate_record(null::lessons, r.payload->'lesson');
    insert into quizzes select * from jsonb_populate_recordset(null::quizzes, r.payload->'quizzes');
  elsif k='announcement' then
    insert into announcements select * from jsonb_populate_record(null::announcements, r.payload->'announcement');
  elsif k='homework' then
    insert into homework select * from jsonb_populate_record(null::homework, r.payload->'homework');
    insert into submissions select * from jsonb_populate_recordset(null::submissions, r.payload->'submissions');
  elsif k='student' then
    update profiles set deleted_at=null, deleted_by=null, banned=false where id=(r.payload->'profile'->>'id')::uuid;
    update auth.users set banned_until=null where id=(r.payload->'profile'->>'id')::uuid;
  else
    raise exception 'نوع مش معروف';
  end if;

  delete from trash where id=p_id;
end $$;

-- ---------- القايمة ----------
create or replace function trash_list() returns jsonb
language plpgsql stable security definer set search_path=public as $$
begin
  if not is_teacher() then raise exception 'مش مسموح'; end if;
  return (select coalesce(jsonb_agg(jsonb_build_object(
      'id',t.id,'kind',t.kind,'label',t.label,
      'deleted_at',(extract(epoch from t.deleted_at)*1000)::bigint,
      'by',t.deleted_by_name,
      'items',case t.kind
        when 'course' then jsonb_array_length(coalesce(t.payload->'lessons','[]'))::text||' درس'
        else '' end
    ) order by t.deleted_at desc),'[]') from trash t);
end $$;

revoke all on function trash_course(uuid), trash_lesson(uuid), trash_announcement(uuid), trash_homework(uuid), trash_student(uuid), trash_restore(uuid), trash_list() from public, anon;
grant execute on function trash_course(uuid), trash_lesson(uuid), trash_announcement(uuid), trash_homework(uuid), trash_student(uuid), trash_restore(uuid), trash_list() to authenticated;
