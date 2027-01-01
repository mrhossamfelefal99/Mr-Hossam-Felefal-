-- =====================================================================
-- v9: تحصين الأمان (بدون أي تكلفة)
-- 1) تقفيل الدوال اللي مش المفروض تتنادى من برّه  2) فحص الصلاحية جوه الكويزات
-- 3) الحظر بيتطبق على الجلسات القديمة  4) إنهاء الجلسات عند تغيير الباسورد
-- 5) سجل أمان في سجل المدرس  6) سياسات كتابة أضيق  7) حارس على خانة المدرس
-- آمن لإعادة التشغيل.
-- =====================================================================

-- ---------- 1) دوال التريجر: مش بتنادى من الـ API ----------
revoke all on function guard_teacher_fields() from public, anon, authenticated;
revoke all on function guard_question_answer() from public, anon, authenticated;
revoke all on function handle_new_user() from public, anon, authenticated;

-- ---------- 2) لوحة المتصدرين: للطلاب الداخلين بس (كانت مفتوحة للكل) ----------
revoke all on function leaderboard() from public, anon;
grant execute on function leaderboard() to authenticated;

create or replace function leaderboard() returns table(name text, points bigint)
language plpgsql stable security definer set search_path=public as $$
begin
  if auth.uid() is null or not session_ok() then return; end if;
  return query
    select split_part(p.name,' ',1)||' '||split_part(p.name,' ',2),
           (coalesce(a.s,0)+coalesce(g.c,0)*10)::bigint
    from profiles p
    left join (select student_id,sum(best) s from (select student_id,quiz_id,max(round(100.0*score/nullif(total,0))) best from attempts group by 1,2) x group by 1) a on a.student_id=p.id
    left join (select student_id,count(*) c from progress group by 1) g on g.student_id=p.id
    where p.is_teacher=false and (coalesce(a.s,0)+coalesce(g.c,0))>0
    order by 2 desc limit 10;
end $$;

-- ---------- 3) توكن ولي الأمر: لازم تكون داخل ----------
revoke all on function rotate_parent_token() from public, anon;
grant execute on function rotate_parent_token() to authenticated;

-- ---------- 4) الكويزات: مفيش بيانات كويز من غير اشتراك في الكورس ----------
create or replace function course_quizzes(p_course uuid) returns jsonb
language plpgsql stable security definer set search_path=public as $$
begin
  if auth.uid() is null or not has_access(p_course) then return '[]'::jsonb; end if;
  return (select coalesce(jsonb_agg(jsonb_build_object('id',z.id,'title',z.title,'lesson_id',z.lesson_id,'course_id',z.course_id,'minutes',z.minutes,
    'n',jsonb_array_length(z.questions),'max_attempts',z.max_attempts) order by z.title),'[]')
    from quizzes z where z.course_id=p_course);
end $$;

create or replace function quiz_info(p_quiz uuid) returns jsonb
language plpgsql security definer set search_path=public as $$
declare z quizzes; used int;
begin
  select * into z from quizzes where id=p_quiz; if not found then return null; end if;
  if auth.uid() is null or not has_access(z.course_id) then return null; end if;
  select count(*) into used from quiz_sessions where quiz_id=p_quiz and student_id=auth.uid() and submitted_at is not null;
  return jsonb_build_object('id',z.id,'title',z.title,'course_id',z.course_id,'lesson_id',z.lesson_id,'minutes',z.minutes,
    'questions',case when z.bank_size>0 and z.bank_size<jsonb_array_length(z.questions) then z.bank_size else jsonb_array_length(z.questions) end,
    'max_attempts',z.max_attempts,'attempts_used',used,'pass_mark',z.pass_mark,
    'opens_at',(extract(epoch from z.opens_at)*1000)::bigint,'closes_at',(extract(epoch from z.closes_at)*1000)::bigint,'access',has_access(z.course_id));
end $$;

revoke all on function course_quizzes(uuid), quiz_info(uuid) from public, anon;
grant execute on function course_quizzes(uuid), quiz_info(uuid) to authenticated;

-- ---------- 5) الحظر بيمنع الوصول فوراً (مش بعد ما التوكن يخلص) ----------
create or replace function has_access(cid uuid) returns boolean
language plpgsql stable security definer set search_path=public as $$
begin
  if is_staff() then return true; end if;
  if auth.uid() is null or not session_ok() then return false; end if;
  if exists(select 1 from profiles p where p.id=auth.uid() and coalesce(p.banned,false)) then return false; end if;
  return exists(select 1 from courses c where c.id=cid and c.is_free)
      or exists(select 1 from enrollments e where e.student_id=auth.uid() and e.course_id=cid and (e.expires_at is null or e.expires_at>now()));
end $$;

-- ---------- 6) إنهاء الجلسات ----------
create or replace function revoke_other_sessions() returns int
language plpgsql security definer set search_path=public as $$
declare sid text; n int;
begin
  if auth.uid() is null then raise exception 'سجل دخول الأول'; end if;
  begin sid := nullif(current_setting('request.jwt.claims',true),'')::jsonb->>'session_id'; exception when others then sid:=null; end;
  delete from auth.sessions s where s.user_id=auth.uid() and (sid is null or s.id::text<>sid);
  get diagnostics n = row_count;
  return n;
end $$;

create or replace function revoke_all_my_sessions() returns int
language plpgsql security definer set search_path=public as $$
declare n int;
begin
  if auth.uid() is null then raise exception 'سجل دخول الأول'; end if;
  delete from auth.sessions s where s.user_id=auth.uid();
  get diagnostics n = row_count;
  return n;
end $$;

revoke all on function revoke_other_sessions(), revoke_all_my_sessions() from public, anon;
grant execute on function revoke_other_sessions(), revoke_all_my_sessions() to authenticated;

-- ---------- 7) سجل أمان (بيظهر في سجل المدرس) ----------
create or replace function log_security_event(p_event text, p_detail text default '') returns void
language plpgsql security definer set search_path=public as $$
declare nm text; recent int;
begin
  if auth.uid() is null then return; end if;
  if coalesce(p_event,'') not in ('code_ok','code_fail','pw_change','sessions_revoked','login_fail') then return; end if;
  -- سقف: 30 حدث لكل حساب في 10 دقايق (محدش يقدر يغرق السجل)
  select count(*) into recent from teacher_actions
   where actor=auth.uid() and at > now()-interval '10 minutes';
  if recent >= 30 then return; end if;
  select p.name into nm from profiles p where p.id=auth.uid();
  insert into teacher_actions(actor,student_id,student_name,action,detail)
  values (auth.uid(),auth.uid(),coalesce(nm,''),p_event,left(coalesce(p_detail,''),120));
end $$;

revoke all on function log_security_event(text,text) from public, anon;
grant execute on function log_security_event(text,text) to authenticated;

-- ---------- 8) حارس على خانة المدرس في البروفايل + تسجيل أي تغيير ----------
create or replace function guard_profile_privileges() returns trigger
language plpgsql security definer set search_path=public as $$
begin
  if new.is_teacher is distinct from old.is_teacher then
    if auth.uid() is not null and not is_teacher() then
      raise exception 'غير مسموح';
    end if;
    insert into teacher_actions(actor,student_id,student_name,action,detail)
    values (auth.uid(),new.id,coalesce(new.name,''),'role_change',
            case when new.is_teacher then 'teacher=on' else 'teacher=off' end);
  end if;
  return new;
end $$;

drop trigger if exists zz_guard_profile_privileges on profiles;
create trigger zz_guard_profile_privileges before update on profiles
for each row execute function guard_profile_privileges();

-- ---------- 9) باسورد الطالب: 8 خانات + طرد أي جهاز داخل ----------
create or replace function teacher_set_student_password(p_student uuid, p_password text)
returns void language plpgsql security definer set search_path=public, extensions as $$
declare nm text;
begin
  if not is_teacher() then raise exception 'مش مسموح'; end if;
  nm := student_target(p_student);
  if length(coalesce(p_password,'')) < 8 then raise exception 'الباسورد 8 خانات على الأقل'; end if;
  update auth.users
     set encrypted_password = extensions.crypt(p_password, extensions.gen_salt('bf')),
         updated_at = now()
   where id = p_student;
  if not found then raise exception 'الطالب مش موجود'; end if;
  delete from auth.sessions where user_id=p_student;   -- أي جهاز داخل بالحساب بيتطرد
  insert into teacher_actions(actor,student_id,student_name,action) values (auth.uid(),p_student,nm,'password');
end $$;

revoke all on function teacher_set_student_password(uuid,text) from public, anon;
grant execute on function teacher_set_student_password(uuid,text) to authenticated;

-- ---------- 10) سياسات كتابة أضيق: مفيش كتابة على كورس مش مشترك فيه ----------
drop policy if exists p_prog_w on progress;
create policy p_prog_w on progress for insert with check (
  student_id=auth.uid() and exists(select 1 from lessons l where l.id=lesson_id
    and (l.course_id is null or l.free or has_access(l.course_id))));

drop policy if exists p_q_w on questions;
create policy p_q_w on questions for insert with check (
  student_id=auth.uid() and exists(select 1 from lessons l where l.id=lesson_id
    and (l.course_id is null or l.free or has_access(l.course_id))));

drop policy if exists p_sub_w on submissions;
create policy p_sub_w on submissions for insert with check (
  student_id=auth.uid() and exists(select 1 from homework h where h.id=homework_id
    and (h.course_id is null or has_access(h.course_id))));

drop policy if exists p_act_w on activity;
create policy p_act_w on activity for insert with check (
  student_id=auth.uid() and (lesson_id is null or exists(select 1 from lessons l where l.id=lesson_id
    and (l.course_id is null or l.free or has_access(l.course_id)))));
