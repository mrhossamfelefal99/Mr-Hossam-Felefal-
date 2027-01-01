-- =====================================================================
-- v11: نسخة احتياطية — بيان بكل الملفات المرفوعة (الاسم والحجم والبصمة)
-- آمن لإعادة التشغيل.
-- =====================================================================

create or replace function backup_manifest() returns jsonb
language plpgsql security definer set search_path=public,storage as $$
declare out jsonb;
begin
  if not is_teacher() then raise exception 'مش مسموح'; end if;
  select jsonb_build_object(
    'generated_at', now(),
    'buckets', (
      select coalesce(jsonb_agg(b order by b->>'bucket'),'[]') from (
        select jsonb_build_object(
          'bucket', bucket_id,
          'files', count(*),
          'bytes', coalesce(sum(coalesce((metadata->>'size')::bigint,0)),0),
          'list', jsonb_agg(jsonb_build_object(
            'name', name,
            'size', coalesce((metadata->>'size')::bigint,0),
            'hash', coalesce(metadata->>'eTag',''),
            'updated', updated_at
          ) order by name)
        ) as b
        from storage.objects
        where bucket_id in ('materials','submissions','branding')
        group by bucket_id
      ) s
    ),
    'tables', jsonb_build_object(
      'courses',(select count(*) from courses),
      'lessons',(select count(*) from lessons),
      'quizzes',(select count(*) from quizzes),
      'announcements',(select count(*) from announcements),
      'homework',(select count(*) from homework),
      'students',(select count(*) from profiles where coalesce(is_teacher,false)=false),
      'trash',(select count(*) from trash)
    )
  ) into out;
  return out;
end $$;

grant execute on function backup_manifest() to authenticated;
