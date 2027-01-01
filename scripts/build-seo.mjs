// =====================================================================
// build-seo.mjs — بيبني صفحات HTML ثابتة للصفحات العامة + sitemap + robots
// بيشتغل بـ node من غير أي مكتبات:  node scripts/build-seo.mjs
// بيقرأ الكورسات والدروس من Supabase (قراءة عامة) ويكتب الملفات في جذر الريبو.
// =====================================================================
import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve(new URL("..", import.meta.url).pathname);
const BASE = "https://mrhossamfelefal99.github.io/Mr-Hossam-Felefal-/";
const SB = "https://wggtgqvgkwxdjsjiuims.supabase.co";
const KEY = "sb_publishable_qHyW-rEycuVNpUz2lVgxqg_zUhylXlA";
const BRAND = "Mr. Hossam Felefal";
const TEACHER = "Mr. Hossam Felefal";
const TAGLINE = "شرح وتدريبات ومراجعات في اللغة الإنجليزية";
const BIO = "قواعد وكلمات وقطع وترجمة بشرح مبسط خطوة بخطوة، كويزات بتتصحح فوراً، ملازم وواجبات، وتقرير متابعة لولي الأمر.";
const TODAY = new Date().toISOString().slice(0, 10);

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const strip = (s) => String(s ?? "").replace(/\s+/g, " ").trim();
const clip = (s, n) => { const t = strip(s); return t.length > n ? t.slice(0, n - 1).trim() + "…" : t; };

async function rest(pathq) {
  const r = await fetch(`${SB}/rest/v1/${pathq}`, { headers: { apikey: KEY, Authorization: `Bearer ${KEY}` } });
  if (!r.ok) throw new Error(`supabase ${r.status} ${pathq}`);
  return r.json();
}

const CSS = `
:root{--bg:#070b14;--surface:#0e1525;--line:rgba(255,255,255,.09);--gold:#e8b84a;--text:#eef1f8;--head:#fff;--mute:#93a0ba}
*{box-sizing:border-box;margin:0;padding:0}
body{font-family:'Cairo',system-ui,Tahoma,sans-serif;background:var(--bg);color:var(--text);line-height:1.85;font-size:16px;
background-image:radial-gradient(900px 500px at 85% -5%,rgba(232,184,74,.10),transparent 60%)}
a{color:inherit;text-decoration:none}
.wrap{max-width:960px;margin:0 auto;padding:0 20px}
header{border-bottom:1px solid var(--line);background:rgba(7,11,20,.85)}
header .wrap{display:flex;align-items:center;gap:12px;height:64px}
header img{width:36px;height:36px;border-radius:50%}
header b{font-size:17px}
header nav{margin-inline-start:auto;display:flex;gap:16px;font-size:14px;color:var(--mute)}
header nav a:hover{color:var(--gold)}
main{padding:34px 0 60px}
h1{font-size:30px;line-height:1.4;margin-bottom:10px;color:var(--head)}
h2{font-size:20px;margin:26px 0 10px;color:var(--head)}
p{color:var(--text)}
.lead{color:var(--mute);font-size:16px;margin-bottom:18px}
.card{background:var(--surface);border:1px solid var(--line);border-radius:16px;padding:18px;margin-bottom:14px}
.meta{display:flex;flex-wrap:wrap;gap:10px;margin:14px 0}
.tag{font-size:13px;color:var(--gold);border:1px solid rgba(232,184,74,.35);border-radius:999px;padding:3px 12px}
.btn{display:inline-block;background:var(--gold);color:#12161f;font-weight:700;border-radius:12px;padding:11px 22px;margin:6px 6px 0 0}
.btn.ghost{background:transparent;color:var(--gold);border:1px solid rgba(232,184,74,.45)}
ul{list-style:none}
li.lesson{display:flex;gap:10px;align-items:center;padding:9px 0;border-bottom:1px solid var(--line);font-size:15px}
li.lesson:last-child{border-bottom:0}
li.lesson span.free{font-size:12px;color:#2fcf8b;border:1px solid rgba(47,207,139,.4);border-radius:999px;padding:1px 9px}
.coverbox{margin:12px 0 16px;border-radius:16px;overflow:hidden;border:1px solid var(--line);background:#0e1525}
.coverbox img{display:block;width:100%;height:auto}
.grid{display:grid;gap:14px;grid-template-columns:repeat(auto-fill,minmax(260px,1fr))}
.grid h3{font-size:18px;margin-bottom:6px;color:var(--head)}
.mini{font-size:13px;color:var(--mute)}
footer{border-top:1px solid var(--line);padding:22px 0;color:var(--mute);font-size:13px}
`;

function page({ title, desc, canonical, jsonld, body, noindex, crumbs }) {
  return `<!doctype html>
<html lang="ar" dir="rtl">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(desc)}">
<link rel="canonical" href="${esc(canonical)}">
<meta name="robots" content="${noindex ? "noindex,follow" : "index,follow,max-image-preview:large"}">
<meta name="theme-color" content="#070b14">
<meta property="og:type" content="website">
<meta property="og:site_name" content="${esc(BRAND)}">
<meta property="og:locale" content="ar_EG">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(desc)}">
<meta property="og:url" content="${esc(canonical)}">
<meta property="og:image" content="${BASE}assets/og.jpg">
<meta name="twitter:card" content="summary_large_image">
<link rel="icon" href="${BASE}icons/icon.svg" type="image/svg+xml">
<link rel="apple-touch-icon" href="${BASE}icons/icon-192.png">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Cairo:wght@400;600;700;800&display=swap" rel="stylesheet">
<style>${CSS}</style>
${jsonld ? `<script type="application/ld+json">${JSON.stringify(jsonld)}</script>` : ""}
</head>
<body>
<header><div class="wrap">
  <a href="${BASE}"><img src="${BASE}icons/icon-192.png" alt="${esc(BRAND)}" width="36" height="36"></a>
  <b><a href="${BASE}">${esc(BRAND)}</a></b>
  <nav>
    <a href="${BASE}courses/">الكورسات</a>
    <a href="${BASE}revisions/">المراجعات المجانية</a>
    <a href="${BASE}#/signup">سجل دلوقتي</a>
  </nav>
</div></header>
<main><div class="wrap">
${crumbs || ""}
${body}
</div></main>
<footer><div class="wrap">${esc(BRAND)} — ${esc(TAGLINE)} · <a href="${BASE}">الموقع الرئيسي</a></div></footer>
</body>
</html>`;
}

const org = {
  "@type": "EducationalOrganization",
  "@id": BASE + "#org",
  name: BRAND,
  alternateName: "منصة Mr. Hossam Felefal التعليمية",
  url: BASE,
  logo: BASE + "icons/icon-192.png",
  image: BASE + "assets/og.jpg",
  description: BIO,
  areaServed: "EG",
  inLanguage: "ar",
};
const teacher = {
  "@type": "Person",
  "@id": BASE + "#teacher",
  name: TEACHER,
  jobTitle: "معلم أول لغة إنجليزية",
  worksFor: { "@id": BASE + "#org" },
  knowsLanguage: ["ar", "en"],
  url: BASE,
};

const courses = await rest("courses?select=id,title,descr,grade,subject,price,old_price,is_free,ord,cover&order=ord");
const lessons = await rest("lessons?select=id,course_id,title,ord,free&order=ord");
const byCourse = (id) => lessons.filter((l) => l.course_id === id);
const usable = (c) => strip(c.title) && (strip(c.descr) || byCourse(c.id).length > 0);

function writeFile(rel, content) {
  const full = path.join(ROOT, rel);
  fs.mkdirSync(path.dirname(full), { recursive: true });
  fs.writeFileSync(full, content);
  console.log("wrote", rel, content.length);
}

// ---------- /courses/ ----------
const cards = courses.map((c) => {
  const ls = byCourse(c.id);
  const ok = usable(c);
  return `<a class="card" href="${BASE}course/${c.id}/"${ok ? "" : ' rel="nofollow"'}>
    <h3>${esc(c.title)}</h3>
    <p class="mini">${esc(clip(c.descr || (c.grade ? "كورس " + c.grade : "كورس في اللغة الإنجليزية"), 110))}</p>
    <div class="meta">${c.grade ? `<span class="tag">${esc(c.grade)}</span>` : ""}${ls.length ? `<span class="tag">${ls.length} درس</span>` : ""}${c.price ? `<span class="tag">${esc(c.price)} جنيه</span>` : c.is_free ? `<span class="tag">مجاني</span>` : ""}</div>
  </a>`;
}).join("");

writeFile("courses/index.html", page({
  title: `الكورسات | ${BRAND}`,
  desc: `كل كورسات اللغة الإنجليزية عند ${TEACHER}: شرح منظم، كويزات بتتصحح فوراً، ملازم وواجبات، ومتابعة لولي الأمر.`,
  canonical: BASE + "courses/",
  crumbs: `<p class="mini"><a href="${BASE}">الرئيسية</a> / الكورسات</p>`,
  jsonld: {
    "@context": "https://schema.org",
    "@type": "CollectionPage",
    name: `الكورسات | ${BRAND}`,
    url: BASE + "courses/",
    inLanguage: "ar",
    isPartOf: { "@id": BASE + "#org" },
    mainEntity: {
      "@type": "ItemList",
      itemListElement: courses.map((c, i) => ({
        "@type": "ListItem", position: i + 1, name: c.title, url: `${BASE}course/${c.id}/`,
      })),
    },
  },
  body: `<h1>كورسات اللغة الإنجليزية</h1>
  <p class="lead">${esc(BIO)}</p>
  <div class="grid">${cards || `<div class="card">الكورسات لسه بتترفع. <a href="${BASE}#/signup">سجل وهتلاقي كل جديد</a>.</div>`}</div>
  <p style="margin-top:22px"><a class="btn" href="${BASE}#/signup">سجل دلوقتي مجانا</a><a class="btn ghost" href="${BASE}">افتح المنصة</a></p>`,
}));

// ---------- /course/<id>/ ----------
let indexed = 0;
for (const c of courses) {
  const ls = byCourse(c.id);
  const ok = usable(c);
  const url = `${BASE}course/${c.id}/`;
  const desc = clip(strip(c.descr) || `${c.title} مع ${TEACHER}: ${TAGLINE}.`, 155);
  const priceNum = String(c.price || "").replace(/[^\d.]/g, "");
  const jsonld = {
    "@context": "https://schema.org",
    "@type": "Course",
    name: c.title,
    description: strip(c.descr) || `${c.title} — ${TAGLINE}`,
    url,
    inLanguage: "ar",
    provider: { "@id": BASE + "#org" },
    ...(c.grade ? { educationalLevel: c.grade } : {}),
    ...(priceNum ? { offers: { "@type": "Offer", price: priceNum, priceCurrency: "EGP", category: c.is_free ? "Free" : "Paid", url } } : {}),
    hasCourseInstance: {
      "@type": "CourseInstance",
      courseMode: "online",
      courseWorkload: "P1W",
      instructor: { "@id": BASE + "#teacher" },
    },
  };
  writeFile(`course/${c.id}/index.html`, page({
    title: `${c.title} | ${BRAND}`,
    desc,
    canonical: url,
    noindex: !ok,
    jsonld,
    crumbs: `<p class="mini"><a href="${BASE}">الرئيسية</a> / <a href="${BASE}courses/">الكورسات</a> / ${esc(c.title)}</p>`,
    body: `<h1>${esc(c.title)}</h1>
    ${c.cover ? `<div class="coverbox"><img src="${esc(c.cover)}" alt="${esc(c.title)}" loading="eager"></div>` : ""}
    <div class="meta">${c.grade ? `<span class="tag">${esc(c.grade)}</span>` : ""}${c.subject ? `<span class="tag">${esc(c.subject)}</span>` : ""}${c.price ? `<span class="tag">${esc(c.price)} جنيه</span>` : c.is_free ? `<span class="tag">مجاني</span>` : ""}${ls.length ? `<span class="tag">${ls.length} درس</span>` : ""}</div>
    <p class="lead">${esc(strip(c.descr) || `${c.title} مع ${TEACHER}.`)}</p>
    ${ls.length ? `<h2>الدروس</h2><div class="card"><ul>${ls.map((l) => `<li class="lesson"><b>${esc(l.title)}</b>${l.free ? '<span class="free">مجاني</span>' : ""}</li>`).join("")}</ul></div>` : ""}
    <h2>إيه اللي بتاخده في الكورس</h2>
    <div class="card"><p>دروس فيديو بشرح مبسط خطوة بخطوة، ملازم وواجبات تقدر تنزّلها، كويزات بتتصحح فوراً وبتجمّع غلطاتك في بنك الأخطاء، وتقرير متابعة لولي الأمر بلينك خاص.</p></div>
    <p style="margin-top:18px"><a class="btn" href="${BASE}#/course/${c.id}">افتح الكورس على المنصة</a><a class="btn ghost" href="${BASE}#/signup">سجل دلوقتي مجانا</a></p>`,
  }));
  if (ok) indexed++;
}

// ---------- /revisions/ ----------
const free = lessons.filter((l) => l.free);
writeFile("revisions/index.html", page({
  title: `مكتبة المراجعات المجانية | ${BRAND}`,
  desc: "مراجعات لغة إنجليزية مجانية بفيديو وملف PDF تقدر تذاكر منها من غير ما تعمل حساب.",
  canonical: BASE + "revisions/",
  crumbs: `<p class="mini"><a href="${BASE}">الرئيسية</a> / المراجعات المجانية</p>`,
  body: `<h1>مكتبة المراجعات المجانية</h1>
  <p class="lead">مراجعات بفيديو وملف PDF، مفتوحة للجميع من غير حساب.</p>
  ${free.length ? `<div class="card"><ul>${free.map((l) => {
    const c = courses.find((x) => x.id === l.course_id);
    return `<li class="lesson"><b>${esc(l.title)}</b><span class="free">مجاني</span><span class="mini">${esc(c ? c.title : "")}</span></li>`;
  }).join("")}</ul></div>` : `<div class="card">أول ما تنزل مراجعة هتلاقيها هنا.</div>`}
  <p style="margin-top:18px"><a class="btn" href="${BASE}#/revisions">افتح المراجعات على المنصة</a></p>`,
}));

// ---------- تنظيف صفحات الكورسات اللي اتشالت (عشان مايفضلش محتوى قديم) ----------
const liveIds = new Set(courses.map((c) => c.id));
const courseDir = path.join(ROOT, "course");
if (fs.existsSync(courseDir)) {
  for (const d of fs.readdirSync(courseDir)) {
    if (!liveIds.has(d)) {
      fs.rmSync(path.join(courseDir, d), { recursive: true, force: true });
      console.log("removed stale", `course/${d}`);
    }
  }
}

// ---------- sitemap ----------
const urls = [
  { loc: BASE, pri: "1.0" },
  { loc: BASE + "courses/", pri: "0.9" },
  { loc: BASE + "revisions/", pri: "0.8" },
  ...courses.filter(usable).map((c) => ({ loc: `${BASE}course/${c.id}/`, pri: "0.8" })),
];
writeFile("sitemap.xml", `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.map((u) => `  <url>\n    <loc>${u.loc}</loc>\n    <lastmod>${TODAY}</lastmod>\n    <changefreq>weekly</changefreq>\n    <priority>${u.pri}</priority>\n  </url>`).join("\n")}
</urlset>
`);

// ---------- robots ----------
writeFile("robots.txt", `# ${BRAND}
User-agent: *
Allow: /
# ملفات قاعدة البيانات والسكربتات وصفحات داخلية — مش للفهرسة
Disallow: /supabase/
Disallow: /scripts/
Disallow: /onboard.html

Sitemap: ${BASE}sitemap.xml
`);

// ---------- 404 ----------
writeFile("404.html", page({
  title: `الصفحة مش موجودة | ${BRAND}`,
  desc: "الصفحة اللي بتدور عليها مش موجودة على منصة Mr. Hossam Felefal. ارجع للرئيسية أو شوف الكورسات المتاحة.",
  canonical: BASE,
  noindex: true,
  body: `<h1>الصفحة مش موجودة</h1>
  <p class="lead">يمكن اللينك قديم أو مكتوب غلط.</p>
  <p><a class="btn" href="${BASE}">الرئيسية</a><a class="btn ghost" href="${BASE}courses/">الكورسات</a></p>`,
}));

console.log(`\nصفحات مفهرسة: ${indexed} كورس + ${urls.length} لينك في الـ sitemap`);
