// بيبلّغ محركات البحث (IndexNow: Bing + Yandex) بلينكات الـ sitemap.
// التشغيل: node scripts/indexnow.mjs
import fs from "node:fs";
import path from "node:path";
const ROOT = path.resolve(new URL("..", import.meta.url).pathname);
const BASE = "https://mrhossamfelefal99.github.io/Mr-Hossam-Felefal-/";
const HOST = "mrhossamfelefal99.github.io";
const key = fs.readFileSync(path.join(ROOT, "scripts/.indexnow-key"), "utf8").trim();
const xml = fs.readFileSync(path.join(ROOT, "sitemap.xml"), "utf8");
const urlList = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
const body = { host: HOST, key, keyLocation: `${BASE}${key}.txt`, urlList };
const r = await fetch("https://api.indexnow.org/indexnow", {
  method: "POST",
  headers: { "Content-Type": "application/json; charset=utf-8" },
  body: JSON.stringify(body),
});
console.log("IndexNow", r.status, r.status === 200 || r.status === 202 ? "تم الإرسال" : await r.text().catch(() => ""));
console.log(urlList.join("\n"));
