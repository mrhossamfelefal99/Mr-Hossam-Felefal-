-- =====================================================================
-- v8: صلاحيات المدرس على حسابات الطلاب
-- تفاصيل أوسع للطالب + تغيير الباسورد + حظر + حذف + سجل إجراءات.
-- آمن لإعادة التشغيل (if not exists / or replace).
-- =====================================================================

-- ---------- 1) عمود الحظر على البروفايل (للعرض في اللوحة) ----------
alter table profiles add column if not exists banned boolean not null default false;

-- ---------- 2) سجل إجراءات المدرس على الحسابات ----------
-- student_id من غير foreign key عن قصد: السطر بيفضل في السجل بعد حذف الحساب.
create table if not exists teacher_actions(
  id bigserial primary key,
  actor uuid,
  student_id uuid,
  student_name text not null default '',
  action text not null,
  detail text not null default '',
  at timestamptz not null default now()
);
create index if not exists teacher_actions_student_idx on teacher_actions(student_id, at desc);

alter table teacher_actions enable row level security;
drop policy if exists p_ta_r on teacher_actions;
create policy p_ta_r on teacher_actions for select using (is_assistant());
revoke all on teacher_actions from anon, authenticated;
grant select on teacher_actions to authenticated;

-- ---------- 3) قايمة الطلاب: نضيف الحظر وآخر دخول ----------
create or replace function staff_students() returns jsonb language plpgsql stable security definer set search_path=public as $$
begin
  if not is_assistant() then raise exception 'مش مسموح'; end if;
  return (select coalesce(jsonb_agg(jsonb_build_object(
    'id',p.id,'name',p.name,'phone',p.phone,'parent_phone',p.parent_phone,
    'grade',p.grade,'governorate',p.governorate,
    'created_at',(extract(epoch from p.created_at)*1000)::bigint,
    'banned',coalesce(p.banned,false),
    'last_sign_in',(extract(epoch from u.last_sign_in_at)*1000)::bigint
  ) order by p.created_at desc),'[]')
  from profiles p left join auth.users u on u.id=p.id
  where p.is_teacher=false and not exists(select 1 from staff s where s.user_id=p.id));
end $$;

-- ---------- 4) مساعد: بيتأكد إن الهدف حساب طالب حقيقي ويرجع اسمه ----------
create or replace function student_target(p_student uuid) returns text language plpgsql stable security definer set search_path=public as $$
declare nm text;
begin
  if p_student is null then raise exception 'اختار طالب'; end if;
  if p_student = auth.uid() then raise exception 'مش ممكن تعمل ده على حسابك'; end if;
  select p.name into nm from profiles p
   where p.id=p_student and p.is_teacher=false
     and not exists(select 1 from staff s where s.user_id=p_student);
  if nm is null then raise exception 'الحساب ده مش حساب طالب'; end if;
  return nm;
end $$;

-- ---------- 5) تغيير باسورد الطالب ----------
create or replace function teacher_set_student_password(p_student uuid, p_password text)
returns void language plpgsql security definer set search_path=public, extensions as $$
declare nm text;
begin
  if not is_teacher() then raise exception 'مش مسموح'; end if;
  nm := student_target(p_student);
  if length(coalesce(p_password,'')) < 6 then raise exception 'الباسورد 6 حروف أو أرقام على الأقل'; end if;
  update auth.users
     set encrypted_password = extensions.crypt(p_password, extensions.gen_salt('bf')),
         updated_at = now()
   where id = p_student;
  if not found then raise exception 'الطالب مش موجود'; end if;
  insert into teacher_actions(actor,student_id,student_name,action) values (auth.uid(),p_student,nm,'password');
end $$;

-- ---------- 6) حظر / رفع حظر ----------
create or replace function teacher_set_student_banned(p_student uuid, p_banned boolean)
returns void language plpgsql security definer set search_path=public as $$
declare nm text;
begin
  if not is_teacher() then raise exception 'مش مسموح'; end if;
  nm := student_target(p_student);
  update profiles set banned=coalesce(p_banned,false) where id=p_student;
  if coalesce(p_banned,false) then
    -- GoTrue بيرفض الدخول وتجديد الجلسة لحد ما banned_until يعدي
    update auth.users set banned_until = timestamptz '2999-12-31 00:00:00+00' where id=p_student;
    delete from auth.sessions where user_id=p_student;
  else
    update auth.users set banned_until = null where id=p_student;
  end if;
  insert into teacher_actions(actor,student_id,student_name,action)
    values (auth.uid(),p_student,nm,case when coalesce(p_banned,false) then 'ban' else 'unban' end);
end $$;

-- ---------- 7) حذف حساب الطالب ----------
-- الأكواد اللي استخدمها بتتشال معاه (used_by مش عليه cascade)، وباقي بياناته بتتشال بالـ cascade من profiles.
create or replace function teacher_delete_student(p_student uuid)
returns void language plpgsql security definer set search_path=public as $$
declare nm text;
begin
  if not is_teacher() then raise exception 'مش مسموح'; end if;
  nm := student_target(p_student);
  delete from codes where used_by=p_student;
  delete from profiles where id=p_student;
  delete from auth.users where id=p_student;
  insert into teacher_actions(actor,student_id,student_name,action) values (auth.uid(),p_student,nm,'delete');
end $$;

-- ---------- 8) سجل الإجراءات ----------
create or replace function teacher_actions_log(p_student uuid default null, p_limit int default 50)
returns jsonb language plpgsql stable security definer set search_path=public as $$
begin
  if not is_assistant() then raise exception 'مش مسموح'; end if;
  return (select coalesce(jsonb_agg(jsonb_build_object(
      'id',a.id,'student_id',a.student_id,'student_name',a.student_name,
      'action',a.action,'detail',a.detail,
      'at',(extract(epoch from a.at)*1000)::bigint) order by a.at desc),'[]')
    from (select * from teacher_actions
           where p_student is null or student_id=p_student
           order by at desc
           limit greatest(1,least(coalesce(p_limit,50),200))) a);
end $$;

-- ---------- 9) الصلاحيات ----------
revoke all on function teacher_set_student_password(uuid,text), teacher_set_student_banned(uuid,boolean),
  teacher_delete_student(uuid), teacher_actions_log(uuid,int), student_target(uuid) from public, anon, authenticated;
grant execute on function teacher_set_student_password(uuid,text), teacher_set_student_banned(uuid,boolean),
  teacher_delete_student(uuid), teacher_actions_log(uuid,int) to authenticated;
