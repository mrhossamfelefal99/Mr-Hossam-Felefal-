-- v6: جدول الحصص + ملفات الدرس + أجزاء الحصة + باقات الأسعار + المسار
-- شغّل الملف ده مرة واحدة على أي قاعدة بيانات اتعملت من نسخة أقدم.
-- (النسخ الجديدة من setup-all.sql فيها نفس الأعمدة جاهزة، فالملف مش محتاج.)

alter table courses add column if not exists track text default '';
alter table courses add column if not exists plans jsonb not null default '[]';
alter table lessons add column if not exists release_at timestamptz;
alter table lessons add column if not exists files jsonb not null default '[]';
alter table lessons add column if not exists parts jsonb not null default '[]';

-- ملاحظة أمنية: release_at بيخفي الدرس في الواجهة قبل ميعاده، لكنه مش حماية للفيديو.
-- الفيديو نفسه (يوتيوب Unlisted) مش محمي، وده مذكور في SECURITY.md.
