-- =====================================================================
-- v7: بنية المميزات الأربعة على القاعدة الحقيقية
-- codes (إضافة أعمدة) + wallet_tx + mistakes + live_sessions + redeem_code
-- آمن لإعادة التشغيل.
-- =====================================================================

-- ---------- 1) codes: الأعمدة اللي الواجهة بتستخدمها ----------
alter table codes add column if not exists months int not null default 0;
alter table codes add column if not exists kind text not null default 'course';
alter table codes add column if not exists amount int not null default 0;
alter table codes add column if not exists plan text default '';
alter table codes add column if not exists created_by uuid;
do $$ begin
  if not exists (select 1 from pg_constraint where conname='codes_kind_chk') then
    alter table codes add constraint codes_kind_chk check (kind in ('course','wallet'));
  end if;
end $$;
create index if not exists codes_valid_until_idx on codes(valid_until);
create index if not exists codes_used_by_idx on codes(used_by);

-- ---------- 2) wallet_tx ----------
create table if not exists wallet_tx(
  id bigserial primary key,
  student_id uuid not null references profiles on delete cascade,
  amount int not null,                       -- المبلغ بإشارة: شحن موجب، خصم سالب
  kind text not null default 'topup' check (kind in ('topup','charge','adjust')),
  reference text default '',
  code text,
  created_at timestamptz not null default now()
);
create index if not exists wallet_tx_student_idx on wallet_tx(student_id, created_at desc);

-- ---------- 3) mistakes (بنك الأخطاء) ----------
create table if not exists mistakes(
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references profiles on delete cascade,
  course_id uuid references courses on delete set null,
  lesson_id uuid references lessons on delete set null,
  quiz text default '',
  qkey text not null,
  question text not null,
  options jsonb not null default '[]',
  chosen int,
  correct int,
  explanation text default '',
  fixed boolean not null default false,
  times int not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(student_id, qkey)
);
create index if not exists mistakes_student_idx on mistakes(student_id, created_at desc);

-- ---------- 4) live_sessions ----------
create table if not exists live_sessions(
  id uuid primary key default gen_random_uuid(),
  course_id uuid references courses on delete cascade,   -- فاضي = لكل الطلاب
  title text not null,
  starts_at timestamptz not null,
  join_url text default '',
  created_by uuid references profiles on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists live_sessions_starts_idx on live_sessions(starts_at);

-- ---------- 5) RLS ----------
alter table wallet_tx enable row level security;
alter table mistakes enable row level security;
alter table live_sessions enable row level security;

drop policy if exists p_wallet_r on wallet_tx;
drop policy if exists p_wallet_t on wallet_tx;
drop policy if exists p_mis_r on mistakes;
drop policy if exists p_mis_i on mistakes;
drop policy if exists p_mis_u on mistakes;
drop policy if exists p_mis_d on mistakes;
drop policy if exists p_live_r on live_sessions;
drop policy if exists p_live_w on live_sessions;

-- المحفظة: الطالب بيقرا حركاته بس. الكتابة من السيرفر (redeem_code) أو المدرس.
create policy p_wallet_r on wallet_tx for select using (student_id=auth.uid() or is_assistant());
create policy p_wallet_t on wallet_tx for all using (is_teacher()) with check (is_teacher());

-- بنك الأخطاء: الطالب بيقرا ويكتب بتاعه بس. المدرس/المساعد بيشوفوا الكل.
create policy p_mis_r on mistakes for select using (student_id=auth.uid() or is_assistant());
create policy p_mis_i on mistakes for insert with check (student_id=auth.uid() or is_assistant());
create policy p_mis_u on mistakes for update using (student_id=auth.uid() or is_assistant()) with check (student_id=auth.uid() or is_assistant());
create policy p_mis_d on mistakes for delete using (student_id=auth.uid() or is_assistant());

-- الحصص اللايف: الطالب بيشوف حصص كورسه (اشتراك ساري) أو حصص "كل الطلاب".
create policy p_live_r on live_sessions for select using (is_assistant() or course_id is null or has_access(course_id));
create policy p_live_w on live_sessions for all using (is_assistant()) with check (is_assistant());

-- ---------- 6) الصلاحيات ----------
grant select, insert, update, delete on wallet_tx, mistakes, live_sessions to authenticated;
grant usage, select on sequence wallet_tx_id_seq to authenticated;

-- ---------- 7) redeem_code: التحقق والتفعيل بسلطة السيرفر ----------
drop function if exists redeem_code(text);
create function redeem_code(p_code text) returns jsonb
language plpgsql security definer set search_path=public as $$
declare
  k codes; n int; exp timestamptz; cid uuid; bal int;
  ids uuid[];
begin
  if auth.uid() is null then raise exception 'سجل دخول الأول'; end if;
  select count(*) into n from code_attempts where user_id=auth.uid() and at>now()-interval '1 hour';
  if n>=10 then raise exception 'محاولات كتير، جرب بعد ساعة'; end if;

  select * into k from codes where code=upper(trim(p_code)) for update;
  if not found then
    insert into code_attempts(user_id) values(auth.uid());
    raise exception 'الكود غلط، اتأكد منه';
  end if;
  if k.used_by is not null then raise exception 'الكود ده اتستخدم قبل كده'; end if;
  if k.valid_until is not null and k.valid_until<now() then raise exception 'الكود ده انتهت صلاحيته'; end if;

  -- كود شحن رصيد
  if k.kind='wallet' then
    if coalesce(k.amount,0)<=0 then raise exception 'الكود مش متظبط، كلم المدرس'; end if;
    update codes set used_by=auth.uid(), used_at=now() where code=k.code;
    insert into wallet_tx(student_id,amount,kind,reference,code)
    values(auth.uid(),k.amount,'topup','شحن بكود '||k.code,k.code);
    select coalesce(sum(amount),0) into bal from wallet_tx where student_id=auth.uid();
    return jsonb_build_object('ok',true,'kind','wallet','amount',k.amount,'balance',bal,'code',k.code);
  end if;

  -- كود فتح كورس
  ids := array[k.course_id] || coalesce(k.extra_courses,'{}'::uuid[]);
  if coalesce(array_length(ids,1),0)=0 then raise exception 'الكود مش مربوط بكورس'; end if;
  exp := case
           when coalesce(k.months,0)>0 then now()+make_interval(months=>k.months)
           when coalesce(k.days,0)>0 then now()+make_interval(days=>k.days)
           else null end;

  update codes set used_by=auth.uid(), used_at=now() where code=k.code;

  foreach cid in array ids loop
    continue when cid is null;
    insert into enrollments(student_id,course_id,expires_at) values(auth.uid(),cid,exp)
    on conflict(student_id,course_id) do update set expires_at =
      case when enrollments.expires_at is null or excluded.expires_at is null then null
           else greatest(enrollments.expires_at, excluded.expires_at) end;
  end loop;

  return jsonb_build_object('ok',true,'kind','course','course_id',k.course_id,
    'courses',to_jsonb(ids),'months',coalesce(k.months,0),'expires_at',exp,'code',k.code);
end $$;

revoke all on function redeem_code(text) from public;
revoke all on function redeem_code(text) from anon;
grant execute on function redeem_code(text) to authenticated;
-- v7b: الدفع من رصيد المحفظة (خصم + تفعيل في خطوة واحدة على السيرفر)
create or replace function pay_from_wallet(p_course uuid, p_plan int default 0) returns jsonb
language plpgsql security definer set search_path=public as $$
declare c courses; price int; m int; bal int; exp timestamptz; pl jsonb;
begin
  if auth.uid() is null then raise exception 'سجل دخول الأول'; end if;
  select * into c from courses where id=p_course;
  if not found then raise exception 'الكورس مش موجود'; end if;
  if jsonb_typeof(coalesce(c.plans,'[]'::jsonb))='array' and jsonb_array_length(coalesce(c.plans,'[]'::jsonb))>0 then
    pl := c.plans->coalesce(p_plan,0);
    price := coalesce(nullif(regexp_replace(coalesce(pl->>'price',''),'[^0-9]','','g'),'')::int,0);
    m := coalesce(nullif(regexp_replace(coalesce(pl->>'months',''),'[^0-9]','','g'),'')::int,0);
  else
    price := coalesce(nullif(regexp_replace(coalesce(c.price,''),'[^0-9]','','g'),'')::int,0);
    m := 0;
  end if;
  if price<=0 then raise exception 'الكورس مش متسعر، كلم المدرس'; end if;
  select coalesce(sum(amount),0) into bal from wallet_tx where student_id=auth.uid();
  if bal<price then raise exception 'الرصيد مش كافي'; end if;
  insert into wallet_tx(student_id,amount,kind,reference) values(auth.uid(),-price,'charge','اشتراك '||c.title);
  exp := case when m>0 then now()+make_interval(months=>m) else now()+interval '30 days' end;
  insert into enrollments(student_id,course_id,expires_at) values(auth.uid(),p_course,exp)
  on conflict(student_id,course_id) do update set expires_at=
    case when enrollments.expires_at is null or excluded.expires_at is null then null
         else greatest(enrollments.expires_at,excluded.expires_at) end;
  select coalesce(sum(amount),0) into bal from wallet_tx where student_id=auth.uid();
  return jsonb_build_object('ok',true,'paid',price,'balance',bal,'months',m,'expires_at',exp);
end $$;
revoke all on function pay_from_wallet(uuid,int) from public;
revoke all on function pay_from_wallet(uuid,int) from anon;
grant execute on function pay_from_wallet(uuid,int) to authenticated;
