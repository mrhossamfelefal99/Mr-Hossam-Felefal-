// =====================================================================
// check-seo.mjs — بيفحص الصفحات المولّدة قبل النشر: عنوان ووصف وcanonical
// وبيانات منظمة، وإن الكورس الفاضي مش بيفهرس، وإن كل لينك في الـ sitemap له ملف.
// التشغيل: node scripts/check-seo.mjs   (بيرجع كود 1 لو فيه مشكلة)
// =====================================================================
import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve(new URL("..", import.meta.url).pathname);
const BASE = "https://mrhossamfelefal99.github.io/Mr-Hossam-Felefal-/";
const problems = [];
const ok = [];

function read(rel) { return fs.readFileSync(path.join(ROOT, rel), "utf8"); }
function has(rel) { return fs.existsSync(path.join(ROOT, rel)); }

function checkPage(rel, url, { noindex = false } = {}) {
  if (!has(rel)) { problems.push(`${rel}: الملف مش موجود`); return; }
  const h = read(rel);
  const title = (h.match(/<title>([^<]*)<\/title>/) || [])[1] || "";
  const desc = (h.match(/<meta name="description" content="([^"]*)"/) || [])[1] || "";
  const canon = (h.match(/<link rel="canonical" href="([^"]*)"/) || [])[1] || "";
  const robots = (h.match(/<meta name="robots" content="([^"]*)"/) || [])[1] || "";

  if (!title.trim()) problems.push(`${rel}: مفيش عنوان`);
  if (title.length > 65) problems.push(`${rel}: العنوان طويل (${title.length} حرف)`);
  if (desc.trim().length < 50) problems.push(`${rel}: الوصف قصير (${desc.length} حرف)`);
  if (desc.length > 165) problems.push(`${rel}: الوصف طويل (${desc.length} حرف)`);
  if (url && canon !== url) problems.push(`${rel}: canonical غلط (${canon})`);
  if (!/<html lang="ar" dir="rtl">/.test(h)) problems.push(`${rel}: مش مضبوط عربي RTL`);
  if (noindex) {
    if (!robots.includes("noindex")) problems.push(`${rel}: المفروض noindex`);
  } else if (!robots.includes("index")) problems.push(`${rel}: المفروض index`);

  for (const m of h.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)) {
    try { JSON.parse(m[1]); } catch (e) { problems.push(`${rel}: JSON-LD مش سليم (${e.message})`); }
  }
  ok.push(`${rel}: عنوان ${title.length} حرف، وصف ${desc.length} حرف`);
}

// الرئيسية + الصفحات الثابتة
checkPage("index.html", BASE);
checkPage("courses/index.html", BASE + "courses/");
checkPage("revisions/index.html", BASE + "revisions/");
checkPage("404.html", BASE, { noindex: true });

// صفحات الكورسات + الـ sitemap
const sm = read("sitemap.xml");
const locs = [...sm.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
if (!locs.length) problems.push("sitemap.xml: فاضي");
if (new Set(locs).size !== locs.length) problems.push("sitemap.xml: فيه لينكات مكررة");

const courseDirs = fs.existsSync(path.join(ROOT, "course"))
  ? fs.readdirSync(path.join(ROOT, "course")).filter((d) => has(`course/${d}/index.html`))
  : [];

for (const d of courseDirs) {
  const url = `${BASE}course/${d}/`;
  const h = read(`course/${d}/index.html`);
  const noindex = /<meta name="robots" content="noindex/.test(h);
  checkPage(`course/${d}/index.html`, url, { noindex });
  if (!noindex && !locs.includes(url)) problems.push(`course/${d}/: مفهرس بس مش في الـ sitemap`);
  if (noindex && locs.includes(url)) problems.push(`course/${d}/: noindex بس موجود في الـ sitemap`);
}

for (const loc of locs) {
  const rel = loc.replace(BASE, "");
  const file = rel === "" ? "index.html" : path.join(rel, "index.html");
  if (!has(file)) problems.push(`sitemap: ${loc} مالوش ملف (${file})`);
}

// robots
const rb = read("robots.txt");
if (!rb.includes(`Sitemap: ${BASE}sitemap.xml`)) problems.push("robots.txt: سطر الـ sitemap ناقص");
if (!/Disallow: \/supabase\//.test(rb)) problems.push("robots.txt: مفيش منع لمجلد قاعدة البيانات");

// مفتاح IndexNow
const keyFile = fs.readdirSync(ROOT).find((f) => /^[a-f0-9]{32}\.txt$/.test(f));
if (!keyFile) problems.push("مفيش ملف مفتاح IndexNow على الجذر");
else if (read(keyFile).trim() !== keyFile.replace(/\.txt$/, "")) problems.push("ملف مفتاح IndexNow: المحتوى مش مطابق للاسم");

console.log(ok.join("\n"));
if (problems.length) {
  console.error(`\nمشاكل (${problems.length}):`);
  problems.forEach((p) => console.error(" - " + p));
  process.exit(1);
}
console.log(`\nكل حاجة سليمة: ${ok.length} صفحة + ${locs.length} لينك في الـ sitemap.`);
