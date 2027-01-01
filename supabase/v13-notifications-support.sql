-- =====================================================================
-- v13: الإشعارات (الجرس) + دعم الطلاب (شات بين المدرس والطالب)
-- آمن لإعادة التشغيل.
-- =====================================================================

-- ================= الإشعارات =================
create table if not exists notifications(
  id uuid primary key default gen_random_uuid(),
  title text not null default '',
  body text not null default '',
  kind text not null default 'manual',      -- manual | course | lesson | reply | support
  audience text not null default 'all',     -- all | grade | course | user
  audience_value text not null default '',  -- اسم الصف | id الكورس | id الطالب
  link text not null default '',
  created_by uuid,
  created_by_name text not null default '',
  created_at timestamptz not null default now()
);
create index if not exists notif_at_idx on notifications(created_at desc);

create table if not exists notification_reads(
  notification_id uuid not null references notifications on delete cascade,
  user_id uuid not null references profiles on delete cascade,
  read_at timestamptz not null default now(),
  primary key(notification_id,user_id)
);

alter table notifications enable row level security;
alter table notification_reads enable row level security;
drop policy if exists p_notif_r on notifications;
create policy p_notif_r on notifications for select using (is_teacher());
drop policy if exists p_nr_own on notification_reads;
create policy p_nr_own on notification_reads for all using (user_id=auth.uid()) with check (user_id=auth.uid());
revoke all on notifications from anon, authenticated;
revoke all on notification_reads from anon, authenticated;
grant select on notifications to authenticated;
grant select, insert on notification_reads to authenticated;

-- المدرس: يبعت إشعار
create or replace function notif_send(p_title text, p_body text, p_audience text default 'all', p_value text default '', p_link text default '')
returns uuid language plpgsql security definer set search_path=public as $$
declare nid uuid;
begin
  if not is_teacher() then raise exception 'مش مسموح'; end if;
  if coalesce(trim(p_title),'')='' and coalesce(trim(p_body),'')='' then raise exception 'اكتب عنوان أو نص الإشعار'; end if;
  insert into notifications(title,body,kind,audience,audience_value,link,created_by,created_by_name)
  values (coalesce(p_title,''),coalesce(p_body,''),'manual',
          case when p_audience in ('all','grade','course') then p_audience else 'all' end,
          coalesce(p_value,''),coalesce(p_link,''),auth.uid(),_me_name())
  returning id into nid;
  return nid;
end $$;

-- المدرس: الإشعارات اللي بعتها + كم واحد قراها
create or replace function notif_sent() returns jsonb
language sql security definer set search_path=public as $$
  select case when not is_teacher() then '[]'::jsonb else coalesce(jsonb_agg(jsonb_build_object(
    'id',n.id,'title',n.title,'body',n.body,'kind',n.kind,'audience',n.audience,
    'audience_value',n.audience_value,'at',n.created_at,'by',n.created_by_name,
    'reads',(select count(*) from notification_reads r where r.notification_id=n.id),
    'targets',(select count(*) from profiles p where not coalesce(p.is_teacher,false)
               and case n.audience
                 when 'all' then true
                 when 'grade' then p.grade=n.audience_value
                 when 'course' then exists(select 1 from enrollments e where e.student_id=p.id and e.course_id::text=n.audience_value)
                 when 'user' then p.id::text=n.audience_value
                 else false end)
  ) order by n.created_at desc),'[]'::jsonb) end
  from notifications n limit 200
$$;

create or replace function notif_delete(p_id uuid) returns void
language plpgsql security definer set search_path=public as $$
begin
  if not is_teacher() then raise exception 'مش مسموح'; end if;
  delete from notifications where id=p_id;
end $$;

-- الطالب: إشعاراته
create or replace function notifications_for_me() returns jsonb
language plpgsql security definer set search_path=public as $$
declare me uuid := auth.uid(); mygrade text; out jsonb;
begin
  if me is null then return '[]'::jsonb; end if;
  select grade into mygrade from profiles where id=me;
  select coalesce(jsonb_agg(jsonb_build_object(
    'id',n.id,'title',n.title,'body',n.body,'kind',n.kind,'link',n.link,
    'at',n.created_at,'read',(r.user_id is not null)
  ) order by n.created_at desc),'[]'::jsonb) into out
  from notifications n
  left join notification_reads r on r.notification_id=n.id and r.user_id=me
  where
    n.audience='all'
    or (n.audience='user' and n.audience_value=me::text)
    or (n.audience='grade' and coalesce(mygrade,'')<>'' and n.audience_value=mygrade)
    or (n.audience='course' and exists(select 1 from enrollments e where e.student_id=me and e.course_id::text=n.audience_value));
  return out;
end $$;

create or replace function notif_mark_read(p_ids uuid[] default null) returns int
language plpgsql security definer set search_path=public as $$
declare me uuid:=auth.uid(); n int:=0;
begin
  if me is null then return 0; end if;
  if p_ids is null then
    insert into notification_reads(notification_id,user_id)
      select n.id, me from notifications n
      where (n.audience='all'
        or (n.audience='user' and n.audience_value=me::text)
        or (n.audience='grade' and n.audience_value=(select coalesce(grade,'') from profiles where id=me))
        or (n.audience='course' and exists(select 1 from enrollments e where e.student_id=me and e.course_id::text=n.audience_value)))
      on conflict do nothing;
  else
    insert into notification_reads(notification_id,user_id)
      select unnest(p_ids), me on conflict do nothing;
  end if;
  get diagnostics n = row_count;
  return n;
end $$;

-- ================= إشعارات تلقائية =================
create or replace function _notif_new_course() returns trigger
language plpgsql security definer set search_path=public as $$
begin
  if coalesce(new.grade,'')<>'' then
    insert into notifications(title,body,kind,audience,audience_value,link,created_by_name)
    values ('كورس جديد: '||coalesce(new.title,''),
            coalesce(nullif(new.descr,''),'كورس جديد في '+new.grade),
            'course','grade',new.grade,'#/course/'||new.id,'النظام');
  end if;
  return new;
end $$;
drop trigger if exists trg_notif_course on courses;
create trigger trg_notif_course after insert on courses for each row execute function _notif_new_course();

create or replace function _notif_new_lesson() returns trigger
language plpgsql security definer set search_path=public as $$
declare cname text;
begin
  select title into cname from courses where id=new.course_id;
  insert into notifications(title,body,kind,audience,audience_value,link,created_by_name)
  values ('درس جديد: '||coalesce(new.title,''),
          coalesce(nullif(cname,''),'درس جديد')||' — الدرس اتضاف وفاتح ليك',
          'lesson','course',new.course_id::text,'#/lesson/'||new.id,'النظام');
  return new;
end $$;
drop trigger if exists trg_notif_lesson on lessons;
create trigger trg_notif_lesson after insert on lessons for each row execute function _notif_new_lesson();

create or replace function _notif_answer() returns trigger
language plpgsql security definer set search_path=public as $$
begin
  if coalesce(new.answer,'')<>'' and coalesce(old.answer,'')='' and new.student_id is not null then
    insert into notifications(title,body,kind,audience,audience_value,link,created_by_name)
    values ('تم الرد على استفسارك', left(new.answer,400), 'reply','user',new.student_id::text,
            case when new.lesson_id is not null then '#/lesson/'||new.lesson_id else '#/me' end,'');
  end if;
  return new;
end $$;
drop trigger if exists trg_notif_answer on questions;
create trigger trg_notif_answer after update on questions for each row execute function _notif_answer();

create or replace function _notif_submission() returns trigger
language plpgsql security definer set search_path=public as $$
begin
  if new.student_id is not null and (coalesce(new.grade,'')<>coalesce(old.grade,'') or coalesce(new.comment,'')<>coalesce(old.comment,'')) then
    insert into notifications(title,body,kind,audience,audience_value,link,created_by_name)
    values ('تم تصحيح واجبك',
            coalesce(nullif(new.comment,''),case when coalesce(new.grade,'')<>'' then 'درجتك: '||new.grade else 'راجع الواجب' end),
            'reply','user',new.student_id::text,'#/homework/'||new.homework_id,'');
  end if;
  return new;
end $$;
drop trigger if exists trg_notif_submission on submissions;
create trigger trg_notif_submission after update on submissions for each row execute function _notif_submission();

-- ================= دعم الطلاب (شات) =================
create table if not exists support_threads(
  student_id uuid primary key references profiles on delete cascade,
  last_at timestamptz not null default now(),
  last_body text not null default '',
  last_from text not null default 'student',
  teacher_unread int not null default 0,
  student_unread int not null default 0
);
create table if not exists support_messages(
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references profiles on delete cascade,
  sender text not null check (sender in ('student','teacher')),
  body text not null check (length(body) between 1 and 2000),
  at timestamptz not null default now()
);
create index if not exists smsg_idx on support_messages(student_id, at);
alter table support_threads enable row level security;
alter table support_messages enable row level security;
drop policy if exists p_st_r on support_threads;
create policy p_st_r on support_threads for select using (is_teacher() or student_id=auth.uid());
drop policy if exists p_sm_r on support_messages;
create policy p_sm_r on support_messages for select using (is_teacher() or student_id=auth.uid());
revoke all on support_threads from anon, authenticated;
revoke all on support_messages from anon, authenticated;
grant select on support_threads to authenticated;
grant select on support_messages to authenticated;

-- الطالب: يبعت استفسار
create or replace function support_send(p_body text) returns jsonb
language plpgsql security definer set search_path=public as $$
declare me uuid:=auth.uid(); m support_messages;
begin
  if me is null then raise exception 'سجل دخول الأول'; end if;
  if coalesce(trim(p_body),'')='' then raise exception 'اكتب رسالتك الأول'; end if;
  insert into support_messages(student_id,sender,body) values (me,'student',left(trim(p_body),2000)) returning * into m;
  insert into support_threads(student_id,last_at,last_body,last_from,teacher_unread,student_unread)
  values (me,now(),m.body,'student',1,0)
  on conflict (student_id) do update set last_at=now(),last_body=m.body,last_from='student',teacher_unread=support_threads.teacher_unread+1;
  return to_jsonb(m);
end $$;

-- الطالب: رسايلي + عدّاد الردود الجديدة
create or replace function support_my() returns jsonb
language sql security definer set search_path=public as $$
  select case when auth.uid() is null then '{}'::jsonb else jsonb_build_object(
    'unread', coalesce((select student_unread from support_threads where student_id=auth.uid()),0),
    'messages', coalesce((select jsonb_agg(jsonb_build_object('id',id,'sender',sender,'body',body,'at',at) order by at)
      from support_messages where student_id=auth.uid()),'[]'::jsonb)
  ) end
$$;

-- الطالب: يعلّم إنه قرأ ردود المدرس
create or replace function support_read() returns void
language sql security definer set search_path=public as $$
  update support_threads set student_unread=0 where student_id=auth.uid()
$$;

-- المدرس: قايمة المحادثات
create or replace function support_threads_list() returns jsonb
language sql security definer set search_path=public as $$
  select case when not is_teacher() then '[]'::jsonb else coalesce(jsonb_agg(jsonb_build_object(
    'student_id',t.student_id,
    'name',coalesce(p.name,'طالب'),
    'grade',coalesce(p.grade,''),
    'last',t.last_body,'last_from',t.last_from,'at',t.last_at,
    'unread',t.teacher_unread,
    'courses',coalesce((select jsonb_agg(c.title) from enrollments e join courses c on c.id=e.course_id where e.student_id=t.student_id),'[]'::jsonb)
  ) order by t.last_at desc),'[]'::jsonb) end
  from support_threads t left join profiles p on p.id=t.student_id
$$;

-- المدرس: محادثة طالب
create or replace function support_thread(p_student uuid) returns jsonb
language plpgsql security definer set search_path=public as $$
declare out jsonb;
begin
  if not is_teacher() then raise exception 'مش مسموح'; end if;
  select jsonb_build_object(
    'student_id',p_student,
    'name',coalesce((select name from profiles where id=p_student),'طالب'),
    'grade',coalesce((select grade from profiles where id=p_student),''),
    'courses',coalesce((select jsonb_agg(c.title) from enrollments e join courses c on c.id=e.course_id where e.student_id=p_student),'[]'::jsonb),
    'messages',coalesce((select jsonb_agg(jsonb_build_object('id',id,'sender',sender,'body',body,'at',at) order by at)
      from support_messages where student_id=p_student),'[]'::jsonb)
  ) into out;
  update support_threads set teacher_unread=0 where student_id=p_student;
  return out;
end $$;

-- المدرس: يرد
create or replace function support_reply(p_student uuid, p_body text) returns jsonb
language plpgsql security definer set search_path=public as $$
declare m support_messages;
begin
  if not is_teacher() then raise exception 'مش مسموح'; end if;
  if coalesce(trim(p_body),'')='' then raise exception 'اكتب الرد الأول'; end if;
  insert into support_messages(student_id,sender,body) values (p_student,'teacher',left(trim(p_body),2000)) returning * into m;
  insert into support_threads(student_id,last_at,last_body,last_from,teacher_unread,student_unread)
  values (p_student,now(),m.body,'teacher',0,1)
  on conflict (student_id) do update set last_at=now(),last_body=m.body,last_from='teacher',student_unread=support_threads.student_unread+1;
  insert into notifications(title,body,kind,audience,audience_value,link,created_by_name)
  values ('تم الرد على استفسارك', left(m.body,400),'support','user',p_student::text,'#/support','');
  return to_jsonb(m);
end $$;

grant execute on function support_send(text) to authenticated;
grant execute on function support_my() to authenticated;
grant execute on function support_read() to authenticated;
grant execute on function support_threads_list() to authenticated;
grant execute on function support_thread(p_student uuid) to authenticated;
grant execute on function support_reply(p_student uuid, p_body text) to authenticated;
grant execute on function notif_send(text,text,text,text,text) to authenticated;
grant execute on function notif_sent() to authenticated;
grant execute on function notif_delete(uuid) to authenticated;
grant execute on function notifications_for_me() to authenticated;
grant execute on function notif_mark_read(uuid[]) to authenticated;
