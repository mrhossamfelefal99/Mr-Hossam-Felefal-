// ===== v4: المميزات الجديدة + صفحاتها =====
(function(){
const A=window.APP, {esc,toast,fdate,C,DB,safeUrl}=A;
const sh=(h,a)=>A.shell(h,a);
const me=()=>A.getMe();
const K=(C.STORAGE_KEY||"acad")+"_v4";
const load=()=>{try{return JSON.parse(localStorage.getItem(K))||{}}catch(e){return {}}};
const save=S=>localStorage.setItem(K,JSON.stringify(S));
function store(){const s=load();s.wallets=s.wallets||{};s.mistakes=s.mistakes||{};s.lives=s.lives||[];s.codes=s.codes||[];return s}

/* ---------- طبقة القاعدة: نفس شكل store() بس البيانات من Supabase ----------
   الكاش المحلي (localStorage) بقى نسخة للعرض بس. المصدر الحقيقي الجداول:
   codes / wallet_tx / mistakes / live_sessions، وredeem_code بيتنفذ على السيرفر. */
const DBX=()=>A.DB||window.DB;
const online=()=>!!(DBX()&&DBX().v4wallet);
let SYNCED=false,SYNCING=null;
async function sync(force){
  const D=DBX();
  if(!online()) return false;
  if(SYNCED&&!force) return true;
  if(SYNCING) return SYNCING;
  SYNCING=(async()=>{
    try{
      const m=me();
      const [w,mis,lv]=await Promise.all([D.v4wallet(),D.v4mistakes(),D.v4lives()]);
      const s=store();
      if(m) s.wallets[m.id]={bal:w.bal,tx:w.tx};
      if(m) s.mistakes[m.id]=mis||[];
      s.lives=lv||[];
      const staff=!!(D.isStaff&&D.isStaff())||!!(m&&m.is_teacher);
      if(staff) s.codes=(await D.v4codes())||[];
      save(s);SYNCED=true;return true;
    }catch(e){return false}
    finally{SYNCING=null}
  })();
  return SYNCING;
}
async function addLive(o){
  const D=DBX();
  if(online()&&D.v4addLive) await D.v4addLive(o);
  await sync(true);
}
async function delLive(id){
  const D=DBX();
  if(online()&&D.v4delLive) await D.v4delLive(id);
  await sync(true);
}
const uid=()=>Math.random().toString(36).slice(2,9);
const money=n=>Number(n||0).toLocaleString("ar-EG")+" ج";
const num=v=>{const m=String(v||"").replace(/[٠-٩]/g,d=>"٠١٢٣٤٥٦٧٨٩".indexOf(d)).match(/\d+/);return m?+m[0]:0};
const dstr=t=>new Date(t).toLocaleDateString("ar-EG",{day:"numeric",month:"long",year:"numeric"});
const dshort=t=>new Date(t).toLocaleDateString("ar-EG",{day:"numeric",month:"short"});

/* ---------- المحفظة ---------- */
function wallet(sid){const s=store();s.wallets[sid]=s.wallets[sid]||{bal:0,tx:[]};return s.wallets[sid]}
function walletAdd(sid,amount,note,type){
  const s=store();const w=s.wallets[sid]=s.wallets[sid]||{bal:0,tx:[]};
  const amt=Math.round(Number(amount)||0); if(type==="out"&&amt>w.bal) throw "الرصيد مش كافي";
  w.bal+=type==="out"?-amt:amt; w.tx.unshift({at:Date.now(),amount:amt,type:type||"in",note:note||""}); save(s); return w.bal;
}
async function walletPage(){
  const m=me(); if(!m){location.hash="#/login";return}
  await sync();
  const w=wallet(m.id);
  const tx=w.tx.slice(0,20).map(x=>`<div class="rowcard"><span class="av" style="background:${x.type==="out"?"rgba(255,107,94,.12)":"rgba(47,207,139,.12)"};border-color:${x.type==="out"?"rgba(255,107,94,.3)":"rgba(47,207,139,.3)"};color:${x.type==="out"?"var(--bad)":"var(--ok)"}">${x.type==="out"?"−":"+"}</span><div class="rt"><b>${esc(x.note||"عملية")}</b><span>${dshort(x.at)}</span></div><b style="font-size:14px;color:${x.type==="out"?"var(--bad)":"var(--ok)"}">${x.type==="out"?"−":"+"}${money(x.amount)}</b></div>`).join("")||`<p class="mini">لسه مفيش عمليات.</p>`;
  sh(`<main class="page"><div class="wrap" style="max-width:760px">
   <h1 class="pt">محفظتي</h1><div class="crumb">رصيدك في المنصة. بتشحن بكود من المدرس، والاشتراك بيتخصم منه.</div>
   <div class="wallet"><div class="lbl">الرصيد المتاح</div><div class="bal">${money(w.bal)}</div>
     <div class="chips" style="margin-top:10px"><span class="chip-s g">مدفوعات بالكود فقط</span><span class="chip-s">بدون كارت أو محفظة إلكترونية</span></div></div>
   <div class="card" style="margin-top:12px"><h3 style="font-size:15px;margin-bottom:8px">شحن الرصيد بكود</h3>
     <form id="tf" class="row"><input class="inp sp" id="tc" dir="ltr" placeholder="WALLET-XXXX" style="text-transform:uppercase"><button class="btn">شحن</button></form><div id="tm"></div>
     <p class="mini" style="margin-top:8px">الكود بتجيبه من المدرس أو من السنتر. كل كود بيتستخدم مرة واحدة.</p></div>
   <h3 class="sec-title">سجل العمليات<span></span></h3><div style="display:grid;gap:7px">${tx}</div>
   <div class="card" style="margin-top:14px"><h3 style="font-size:15px;margin-bottom:6px">إزاي بتشتغل؟</h3>
     <p class="mini">المدرس بيطلع أكواد فتح للكورسات، وكل كود بيفتح الكورس لمدة الباقة. الكود بيتكتب في صفحة الكورس. المحفظة اختيارية: لو المدرس فعّلها، بتشحن رصيد وتخصم منه الاشتراك.</p></div>
  </div></main>`,"me");
  const tf=document.getElementById("tf"); if(tf) tf.onsubmit=async e=>{e.preventDefault();const box=document.getElementById("tm");
    try{const r=await V4.redeemCode(m.id,document.getElementById("tc").value);toast("تم شحن "+money(r.amount));walletPage()}catch(x){box.innerHTML=`<div class="err">${esc(String(x))}</div>`}};
}

/* ---------- بنك الأخطاء ---------- */
function recordMistakes(info,qs,ans,res){
  const m=me(); if(!m||!res||!res.review) return;
  const s=store(); const list=s.mistakes[m.id]=s.mistakes[m.id]||[];
  const touched=[];
  qs.forEach((q,i)=>{
    const rv=res.review[i]||{}; const correct=rv.correct;
    if(correct==null||ans[i]===correct) return;
    const key=String(q.q).slice(0,80);
    const old=list.find(x=>x.key===key);
    const item={id:old?old.id:uid(),key,q:q.q,options:q.options,correct,chosen:ans[i],explain:rv.explanation||"",course_id:info.course_id,lesson_id:info.lesson_id||null,quiz:info.title,at:Date.now(),fixed:false,times:old?(old.times||1)+1:1};
    if(old) Object.assign(old,item); else list.unshift(item);
    touched.push(item);
  });
  save(s);
  const D=DBX();
  if(online()&&D.v4saveMistakes&&touched.length) D.v4saveMistakes(touched).catch(()=>{});
}
async function mistakesPage(){
  const m=me(); if(!m){location.hash="#/login";return}
  await sync();
  const s=store(); const list=(s.mistakes[m.id]||[]);
  const courses=await DB.courses(); const lessons=await DB.lessons("*").catch(()=>[]);
  const byCourse={}; list.forEach(x=>{(byCourse[x.course_id]=byCourse[x.course_id]||[]).push(x)});
  const body=Object.keys(byCourse).map(cid=>{
    const c=courses.find(x=>x.id===cid)||{title:"كورس"};
    return `<div class="resgrp"><h4>${esc(c.title)} - ${byCourse[cid].length} غلطة</h4>${byCourse[cid].map(x=>`
      <div class="mistake"><div class="row" style="margin-bottom:6px"><span class="chip-s bad">غلطتها ${x.times>1?"×"+x.times:""}</span><span class="sp"></span><span class="mini">${dshort(x.at)}</span></div>
      <div class="q">${esc(x.q)}</div>
      <div class="opts">${(x.options||[]).map((o,j)=>`<div class="op ${j===x.correct?"good":j===x.chosen?"bad":""}">${j===x.correct?"✓ ":j===x.chosen?"✕ ":""}${esc(o)}</div>`).join("")}</div>
      ${x.explain?`<p class="mini" style="margin-top:8px">${esc(x.explain)}</p>`:""}
      <div class="row" style="margin-top:8px">${x.lesson_id?`<a class="btn sm ghost" href="#/lesson/${x.lesson_id}">راجع الدرس</a>`:""}<span class="sp"></span><button class="btn sm dark" data-fix="${x.id}">${x.fixed?"خلصتها":"علّم إنك فهمتها"}</button></div></div>`).join("")}</div>`;
  }).join("")||`<div class="card empty-state"><b>مفيش غلطات مسجلة</b><p class="mini" style="margin-top:6px">أي سؤال تغلط فيه في أي كويز بيتسجل هنا تلقائي، وترجعله وقت ما تحب.</p><a class="btn" style="margin-top:12px" href="#/courses">ابدأ كويز</a></div>`;
  sh(`<main class="page"><div class="wrap" style="max-width:760px"><h1 class="pt">بنك الأخطاء</h1>
   <div class="crumb">كل سؤال غلطت فيه، بإجابتك والإجابة الصح. ${list.length?`عندك ${list.length} سؤال.`:""}</div>
   ${list.length?`<div class="stats2" style="margin-bottom:12px"><div class="stat2"><b>${list.length}</b><span>سؤال غلطت فيه</span></div><div class="stat2"><b>${list.filter(x=>x.fixed).length}</b><span>خلصتهم</span></div></div>`:""}
   ${body}</div></main>`,"err");
  document.querySelectorAll("[data-fix]").forEach(b=>b.onclick=async()=>{const s2=store();const it=(s2.mistakes[m.id]||[]).find(x=>x.id===b.dataset.fix);
    if(it){it.fixed=!it.fixed;save(s2);const D=DBX();if(online()&&D.v4fixMistake) D.v4fixMistake(it.id,it.fixed).catch(()=>{})}
    mistakesPage()});
}

/* ---------- ترتيبك ---------- */
async function rankPage(){
  const m=me(); if(!m){location.hash="#/login";return}
  const courses=await DB.courses(); let rows=[];
  try{
    const all=await DB.t_students();
    const mine=all.map(s=>{
      const done=s.done||0;const at=s.attempts||[];
      const avg=at.length?at.reduce((t,x)=>t+x.score/Math.max(x.total,1),0)/at.length:0;
      return {id:s.id,name:s.name,done,avg,points:done*10+Math.round(avg*100)};
    }).sort((a,b)=>b.points-a.points);
    const myIdx=mine.findIndex(x=>x.id===m.id);
    const cohort=mine.length;
    const my=mine[myIdx]||{points:0,done:0};
    const ahead=myIdx;
    const better=cohort>1?Math.round((1-myIdx/cohort)*100):100;
    rows=[`<div class="rank-hero"><div><div class="pos">${myIdx<0?"-":"#"+(myIdx+1)}</div><div class="mini">من ${cohort} طالب على المنصة</div></div>
      <div style="flex:1"><div class="mini" style="margin-bottom:4px">أنت أفضل من ${better}% من زمايلك</div><div class="progline"><i style="width:${better}%"></i></div>
      <div class="mini" style="margin-top:6px">${my.done} درس و${my.points} نقطة${ahead>0?` - باقي ${ahead} طالب قدامك`:""}</div></div></div>`];
    const top=mine.slice(0,3);
    rows.push(`<div class="podium">${top.map((x,i)=>`<div class="${i===0?"p1":""}"><b>${esc(String(x.name).split(" ").slice(0,2).join(" "))}</b><span>${x.points} نقطة</span></div>`).join("")}</div>`);
    const near=mine.slice(Math.max(0,myIdx-2),myIdx+3);
    if(near.length) rows.push(`<div class="resgrp"><h4>حواليك</h4>${near.map((x,i)=>`<div class="rowcard" style="${x.id===m.id?"border-color:var(--line2);background:rgba(232,184,74,.06)":""}"><span class="av">${Math.max(0,mine.findIndex(y=>y.id===x.id))+1}</span><div class="rt"><b>${x.id===m.id?"أنت":esc(x.name)}</b><span>${x.done} درس</span></div><b style="font-size:13px;color:var(--gold)">${x.points}</b></div>`).join("")}</div>`);
  }catch(e){ rows=[`<div class="card empty-state">الترتيب بيظهر بعد ما تحل أول كويز.</div>`] }
  sh(`<main class="page"><div class="wrap" style="max-width:760px"><h1 class="pt">شوف أنت فين</h1>
   <div class="crumb">ترتيبك بين زمايلك على المنصة. مفيش أسماء كاملة ولا أرقام - الاسم الأول بس.</div>
   ${rows.join("")}</div></main>`,"rank");
}

/* ---------- الحصص اللايف ---------- */
function lives(){return store().lives.slice().sort((a,b)=>a.at-b.at)}
async function livePage(){
  const m=me(); await sync(); const s=store(); const all=lives(); const now=Date.now();
  const next=all.find(x=>x.at>now-30*60000);
  const courses=await DB.courses();
  const card=(x,big)=>{
    const c=courses.find(y=>y.id===x.course_id);
    const live=now>=x.at-10*60000&&now<=x.at+120*60000;
    return `<div class="${big?"live-card":"card"}" style="${big?"":"margin-bottom:8px"}">
      <div class="row"><span class="chip-s ${live?"bad":"g"}">${live?`<i class="live-dot"></i> لايف دلوقتي`:"قادمة"}</span><span class="sp"></span><span class="mini">${new Date(x.at).toLocaleString("ar-EG",{weekday:"long",hour:"2-digit",minute:"2-digit"})}</span></div>
      <h3 style="font-size:16px;margin:8px 0 2px">${esc(x.title)}</h3>
      ${c?`<p class="mini">${esc(c.title)}</p>`:""}
      ${big?`<div class="countdown" id="cd" data-at="${x.at}"><div><b>--</b><span>يوم</span></div><div><b>--</b><span>ساعة</span></div><div><b>--</b><span>دقيقة</span></div><div><b>--</b><span>ثانية</span></div></div>`:""}
      <div class="row" style="margin-top:10px">${safeUrl(x.link)?`<a class="btn ${live?"":"ghost"}" target="_blank" rel="noopener" href="${esc(safeUrl(x.link))}">${live?"ادخل الحصة":"لينك الحصة"}</a>`:`<span class="chip-s">اللينك هينزل قبل الميعاد</span>`}${m?`<span class="sp"></span><button class="btn sm dark" data-rem="${x.id}">${s.rem&&s.rem[m.id]&&s.rem[m.id][x.id]?"هيفكرني":"فكرني"}</button>`:""}</div></div>`;
  };
  sh(`<main class="page"><div class="wrap" style="max-width:760px"><h1 class="pt">الحصص اللايف</h1>
   <div class="crumb">مواعيد الحصص المباشرة. المدرس بينزل اللينك قبل الميعاد.</div>
   ${next?card(next,true):`<div class="card empty-state">مفيش حصة قادمة دلوقتي.</div>`}
   <h3 class="sec-title" style="margin-top:18px">باقي المواعيد<span></span></h3>
   ${all.filter(x=>x!==next).slice(0,10).map(x=>card(x,false)).join("")||`<p class="mini">مفيش مواعيد تانية.</p>`}
  </div></main>`,"live");
  const cd=document.getElementById("cd");
  if(cd){const at=+cd.dataset.at;const tick=()=>{const d=Math.max(0,at-Date.now());const dd=Math.floor(d/864e5),hh=Math.floor(d%864e5/36e5),mm=Math.floor(d%36e5/6e4),ss=Math.floor(d%6e4/1e3);
    const bs=cd.querySelectorAll("b");if(bs.length>=4){bs[0].textContent=dd;bs[1].textContent=hh;bs[2].textContent=mm;bs[3].textContent=ss}};tick();setInterval(tick,1000)}
  document.querySelectorAll("[data-rem]").forEach(b=>b.onclick=()=>{const s2=store();s2.rem=s2.rem||{};s2.rem[m.id]=s2.rem[m.id]||{};s2.rem[m.id][b.dataset.rem]=!s2.rem[m.id][b.dataset.rem];save(s2);toast(s2.rem[m.id][b.dataset.rem]?"هنفكرك":"اتلغى");livePage()});
}

/* ---------- البحث ---------- */
async function searchPage(){
  const q=(decodeURIComponent((location.hash.split("?q=")[1]||"")).trim());
  const courses=await DB.courses();
  let lessons=[]; for(const c of courses){ const ls=await DB.lessons(c.id); lessons.push(...ls.map(l=>({...l,course:c.title,cid:c.id}))) }
  let quizzes=[]; for(const c of courses){ const qz=await DB.quizzesForCourse(c.id); quizzes.push(...qz.map(x=>({...x,course:c.title,cid:c.id}))) }
  const m=me(); const mis=m?(store().mistakes[m.id]||[]):[];
  const hit=(t)=>!q||String(t||"").toLowerCase().includes(q.toLowerCase());
  const L=lessons.filter(l=>hit(l.title)||hit(l.notes)).slice(0,20);
  const Q=quizzes.filter(x=>hit(x.title)).slice(0,10);
  const Kq=mis.filter(x=>hit(x.q)).slice(0,10);
  const Cs=courses.filter(c=>hit(c.title)||hit(c.desc));
  sh(`<main class="page"><div class="wrap" style="max-width:760px">
   <h1 class="pt">بحث</h1>
   <form id="sf"><div class="searchbar"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg><input id="sq" value="${esc(q)}" placeholder="اكتب اسم درس أو كويز أو سؤال" autofocus></div></form>
   ${!q?`<p class="mini">اكتب حاجة، أو اختار من اللي تحت.</p><div class="chips" style="margin-top:10px">${lessons.slice(0,8).map(l=>`<a class="chip-s" href="#/lesson/${l.id}">${esc(l.title)}</a>`).join("")}</div>`:`
   ${Cs.length?`<div class="resgrp"><h4>كورسات</h4>${Cs.map(c=>`<a class="rowcard" href="#/course/${c.id}" style="margin-bottom:6px"><span class="av">▶</span><div class="rt"><b>${esc(c.title)}</b><span>${esc(c.grade||"")}</span></div></a>`).join("")}</div>`:""}
   ${L.length?`<div class="resgrp"><h4>دروس (${L.length})</h4>${L.map(l=>`<a class="rowcard" href="#/lesson/${l.id}" style="margin-bottom:6px"><span class="av">▤</span><div class="rt"><b>${esc(l.title)}</b><span>${esc(l.course)}</span></div></a>`).join("")}</div>`:""}
   ${Q.length?`<div class="resgrp"><h4>كويزات (${Q.length})</h4>${Q.map(x=>`<a class="rowcard" href="#/quiz/${x.id}" style="margin-bottom:6px"><span class="av">?</span><div class="rt"><b>${esc(x.title)}</b><span>${esc(x.course)}</span></div></a>`).join("")}</div>`:""}
   ${Kq.length?`<div class="resgrp"><h4>من بنك أخطائك (${Kq.length})</h4>${Kq.map(x=>`<div class="mistake"><div class="q">${esc(x.q)}</div></div>`).join("")}</div>`:""}
   ${(!Cs.length&&!L.length&&!Q.length&&!Kq.length)?`<div class="card empty-state">مفيش نتايج لـ "${esc(q)}". جرب كلمة تانية.</div>`:""}`}
  </div></main>`,"search");
  const sf=document.getElementById("sf"); if(sf) sf.onsubmit=e=>{e.preventDefault();const v=document.getElementById("sq").value.trim();location.hash="#/search?q="+encodeURIComponent(v)};
}

/* ---------- الدعم ---------- */
const SUP=()=>C.SUPPORT||{};
function supportPage(){
  const s=SUP(); const wa=C.WHATSAPP;
  const items=[];
  if(wa) items.push(`<a class="sup wa2" target="_blank" rel="noopener" href="${esc(A.wa(wa,"أهلاً "+C.TEACHER_NAME+"، عندي استفسار"))}"><i>✆</i><div>واتساب<div class="mini">أسرع طريقة للرد</div></div></a>`);
  if(s.HOTLINE) items.push(`<a class="sup" dir="ltr" href="tel:${esc(s.HOTLINE)}"><i>☎</i><div dir="rtl">الخط الساخن<div class="mini">${esc(s.HOTLINE)}</div></div></a>`);
  if(safeUrl(s.FACEBOOK)) items.push(`<a class="sup" target="_blank" rel="noopener" href="${esc(safeUrl(s.FACEBOOK))}"><i>f</i><div>صفحة الفيسبوك<div class="mini">آخر الأخبار</div></div></a>`);
  if(safeUrl(s.GROUP)) items.push(`<a class="sup" target="_blank" rel="noopener" href="${esc(safeUrl(s.GROUP))}"><i>◎</i><div>جروب الطلاب<div class="mini">أسئلة ومناقشات</div></div></a>`);
  sh(`<main class="page"><div class="wrap" style="max-width:760px"><h1 class="pt">الدعم والمساعدة</h1>
   <div class="crumb">لو واقف في حاجة، كلّمنا من أي قناة من دول.</div>
   ${items.length?`<div class="support-grid">${items.join("")}</div>`:`<div class="card"><b>بيانات التواصل لسه مش متضافة</b><p class="mini" style="margin-top:6px">المدرس بيضيف رقم الواتساب والخط الساخن من الإعدادات، وهتظهر هنا للطلاب.</p></div>`}
   <div class="card" style="margin-top:12px"><h3 style="font-size:15px;margin-bottom:6px">أسئلة شائعة</h3>
     ${[["الكود مش بيفتح الكورس","اتأكد إن الكود مكتوب صح ومن غير مسافات، وإنه لنفس الكورس. لو الكود مستخدم قبل كده هتقولك المنصة."],["نسيت الباسورد","كلّم المدرس على واتساب وهو بيظبطه لك."],["الدرس مقفول","الدروس بتفتح في ميعادها. الميعاد مكتوب جنب اسم الدرس."]].map(x=>`<div class="kv"><span>${x[0]}</span><b style="font-weight:600;max-width:60%;text-align:start">${x[1]}</b></div>`).join("")}</div>
  </div></main>`,"support");
}
/* ---------- أكواد الاشتراك ---------- */
const CA="ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
function mkCode(kind){let s="";for(let i=0;i<8;i++)s+=CA[Math.floor(Math.random()*CA.length)];return (kind==="wallet"?"W-":"")+s.slice(0,4)+"-"+s.slice(4)}
function codes(){return store().codes}
function codeState(c){if(c.used_by)return "used";if(c.expires_at&&+c.expires_at<Date.now())return "expired";return "new"}
const CST={new:["متاح","ok"],used:["مستخدم",""],expired:["منتهي","bad"]};
async function genCodes(o){
  const D=DBX();
  if(online()&&D.v4genCodes){
    await D.v4genCodes(o);
    await sync(true);
    return V4.codes().slice(0,Math.min(200,Math.max(1,+o.count||1)));
  }
  const s=store();const out=[];for(let i=0;i<(o.count||1);i++){const c={id:uid(),code:mkCode(o.kind),kind:o.kind||"course",course_id:o.course_id||"",plan:o.plan||"",months:+o.months||0,amount:+o.amount||0,expires_at:o.expires_at||null,created_at:Date.now(),used_by:null,used_at:null};s.codes.push(c);out.push(c)}save(s);return out}
async function redeemCode(sid,raw){
  const val=String(raw||"").trim().toUpperCase().replace(/\s+/g,"");
  if(!val)throw "اكتب الكود الأول";
  const D=DBX();
  if(online()&&D.v4redeem){
    const r=await D.v4redeem(val);
    await sync(true);
    if(r&&r.kind==="wallet") return {amount:r.amount,balance:r.balance};
    return {course_id:r&&r.course_id,months:r&&r.months,expires_at:r&&r.expires_at};
  }
  const s=store();
  const c=s.codes.find(x=>String(x.code).toUpperCase()===val);
  if(!c)throw "الكود غلط، اتأكد منه";
  const st=codeState(c);
  if(st==="used")throw "الكود ده اتستخدم قبل كده";
  if(st==="expired")throw "الكود ده انتهت صلاحيته"+(c.expires_at?" في "+dshort(c.expires_at):"");
  c.used_by=sid;c.used_at=Date.now();save(s);
  if(c.kind==="wallet"){walletAdd(sid,c.amount,"شحن بكود "+c.code,"in");return {amount:c.amount}}
  const days=c.months?Math.round(c.months*30):0;
  Promise.resolve(DB.t_grant(sid,c.course_id,days)).catch(()=>{});
  return {course_id:c.course_id,months:c.months};
}
function exportCodes(list,label){
  const rows=[["الكود","النوع","الكورس","الباقة","المدة","القيمة","الحالة","تاريخ الإصدار","ينتهي","استخدمه","تاريخ الاستخدام"]];
  list.forEach(c=>rows.push([c.code,c.kind==="wallet"?"رصيد":"كورس",c.course_title||c.course_id||"",c.plan||"",c.months?c.months+" شهر":"",c.amount||"",CST[codeState(c)][0],dstr(c.created_at),c.expires_at?dstr(c.expires_at):"",c.used_by||"",c.used_at?dstr(c.used_at):""]));
  const csv="\ufeff"+rows.map(r=>r.map(v=>'"'+String(v).replace(/"/g,'""')+'"').join(",")).join("\n");
  const a=document.createElement("a");a.href=URL.createObjectURL(new Blob([csv],{type:"text/csv;charset=utf-8"}));a.download="codes-"+label+"-"+new Date().toISOString().slice(0,10)+".csv";document.body.appendChild(a);a.click();a.remove();
}


/* ---------- مكتبة المراجعات المجانية: فيديو + PDF لكل مراجعة ---------- */
async function revisionsPage(){
  let cs=[];try{cs=await DB.courses()}catch(e){}
  const rows=[];
  for(const c of cs){let ls=[];try{ls=await DB.lessons(c.id)}catch(e){}
    (ls||[]).filter(l=>l.free).forEach(l=>rows.push({...l,course:c.title}))}
  const card=l=>`<div class="card" style="margin-bottom:10px">
      <div class="row"><b>${esc(l.title)}</b><span class="sp"></span><span class="mini">${esc(l.course||"")}</span></div>
      <div class="row" style="margin-top:10px">
        ${l.video?`<a class="btn sm" href="#/lesson/${esc(l.id)}">اتفرج على الشرح</a>`:`<span class="mini">الفيديو هيتضاف قريب</span>`}
        ${l.pdf_url?`<a class="btn sm ghost" target="_blank" rel="noopener" href="${esc(safeUrl(l.pdf_url))}">نزّل الـ PDF</a>`:""}
      </div></div>`;
  sh(`<main class="page"><div class="wrap">
    <div class="sh"><span class="eyebrow">مجاني للجميع</span><h2>مكتبة المراجعات</h2>
      <p class="sub">كل مراجعة بفيديو وملف PDF تحمّله وتذاكر منه، من غير ما تعمل حساب.</p></div>
    ${rows.length?rows.map(card).join(""):`<div class="card empty-state"><h3>المراجعات لسه بتترفع</h3><p class="mini">أول ما تنزل مراجعة هتلاقيها هنا: فيديو الشرح ومعاه ملف PDF.</p><a class="btn" href="#/courses">شوف الكورسات</a></div>`}
  </div></main>`,"");
}


/* ---------- المواعيد: جدول الحصص الأسبوعي + المحاضرات اللي نازلة قريب ---------- */
async function schedulePage(){
  const wk=(C.SCHEDULE||[]);
  let soon=[];
  try{
    const cs=await DB.courses();
    for(const c of cs){
      let ls=[];try{ls=await DB.lessons(c.id)}catch(e){}
      (ls||[]).filter(l=>l.release_at&&new Date(l.release_at)>new Date()).forEach(l=>soon.push({...l,course:c.title,grade:c.grade}));
    }
    soon.sort((a,b)=>new Date(a.release_at)-new Date(b.release_at));
  }catch(e){}
  const day=t=>{try{return new Date(t).toLocaleDateString("ar-EG",{weekday:"long",day:"numeric",month:"long"})}catch(e){return t}};
  sh(`<main class="page"><div class="wrap">
    <div class="sh"><span class="eyebrow">المواعيد</span><h2>ميعاد كل حصة</h2>
      <p class="sub">الحصص الأسبوعية والمحاضرات اللي نازلة قريب، حسب الصف.</p></div>
    <div class="card" style="margin-bottom:12px"><h3>الحصص الأسبوعية</h3>
      ${wk.length?wk.map(r=>`<div class="row" style="padding:9px 0;border-bottom:1px solid var(--line)">
        <b>${esc(r[0]||"")}</b><span class="mini">${esc(r[1]||"")}</span><span class="sp"></span>
        <span class="chip-s">${esc(r[2]||"")}</span>${r[3]?`<span class="mini">${esc(r[3])}</span>`:""}</div>`).join(""):
        `<p class="mini">المواعيد الأسبوعية هتنزل هنا أول ما المستر يحددها.</p>`}
    </div>
    <div class="card"><h3>نازل قريب</h3>
      ${soon.length?soon.map(l=>`<div class="row" style="padding:9px 0;border-bottom:1px solid var(--line)">
        <div class="rt"><b>${esc(l.title)}</b><span class="mini">${esc(l.course||"")}${l.grade?" - "+esc(l.grade):""}</span></div>
        <span class="sp"></span><span class="chip-s g">${esc(day(l.release_at))}</span></div>`).join(""):
        `<p class="mini">مفيش محاضرات محددة بميعاد نزول دلوقتي.</p>`}
    </div>
  </div></main>`,"");
}

window.V4={schedulePage,revisionsPage,wallet,walletAdd,walletPage,recordMistakes,mistakesPage,rankPage,livePage,searchPage,supportPage,lives,store,save,uid,money,num,dstr,codes,codeState,genCodes,redeemCode,exportCodes,sync,addLive,delLive,wire:null};
})();
// ===== v4: تبويبات المدرس الجديدة =====
(function(){
const A=window.APP,{esc,toast,fdate,C,DB,safeUrl}=A;const V=window.V4;const $=id=>document.getElementById(id);
const ACTN={password:"تغيير باسورد",ban:"حظر من المنصة",unban:"رفع الحظر",delete:"حذف الحساب",
  code_ok:"فتح كورس بكود",code_fail:"محاولة كود غلط",pw_change:"تغيير باسورد من الحساب",
  sessions_revoked:"خروج من كل الأجهزة",role_change:"تغيير صلاحية حساب"};
const oldTabs=window.AdminTabs;
window.AdminTabs=role=>{
  const base=oldTabs?oldTabs(role):[["home","نظرة عامة"]];
  const extra=[["live","الحصص اللايف"],["trash","المحذوفات"]];
  const allow={owner:null,assistant:null,moderator:[]}[role];
  const add=allow===null||allow?extra:[];
  const out=base.slice();const i=out.findIndex(t=>t[0]==="codes");
  out.splice(i<0?out.length:i+1,0,...add);return out;
};
window.XT=window.XT||{};

/* ---- أكواد الاشتراك ---- */
XT.codes=async(arg,cs)=>{
  await V.sync();
  const list=V.codes().slice().reverse();
  const now=Date.now();
  const cnt={new:0,used:0,expired:0};list.forEach(c=>cnt[V.codeState(c)]++);
  const cname=id=>(cs.find(c=>c.id===id)||{}).title||"-";
  const f=(window.__cf||{});
  const planOpts=c=>{const p=(cs.find(x=>x.id===c)||{}).plans||[];return p.map((x,i)=>`<option value="${i}">${esc(x.label)} - ${esc(x.price||"")}</option>`).join("")};
  const card=c=>{const st=V.codeState(c);return `<div class="codecard"><div class="l1"><span class="codechip">${esc(c.code)}</span><span class="chip-s ${CST2[st][1]}">${CST2[st][0]}</span>${c.kind==="wallet"?`<span class="chip-s g">رصيد ${esc(c.amount)} ج</span>`:`<span class="chip-s">${esc(cname(c.course_id))}</span>`}${c.months?`<span class="chip-s">${c.months} شهر</span>`:""}<span class="sp" style="flex:1"></span><button class="btn sm dark" data-cp="${esc(c.code)}">نسخ</button></div>
    <div class="l2"><span>اتعمل ${fdate(c.created_at)}</span>${c.expires_at?`<span>ينتهي ${fdate(c.expires_at)}</span>`:""}${c.used_at?`<span>اتستخدم ${fdate(c.used_at)}</span>`:""}</div></div>`};
  const CST2={new:["متاح","ok"],used:["مستخدم",""],expired:["منتهي","bad"]};
  return `<div class="stats2" style="margin-bottom:12px"><div class="stat2"><b>${cnt.new}</b><span>كود متاح</span></div><div class="stat2"><b>${cnt.used}</b><span>مستخدم</span></div><div class="stat2"><b>${cnt.expired}</b><span>منتهي</span></div><div class="stat2"><b>${list.length}</b><span>الإجمالي</span></div></div>
  <div class="card" style="margin-bottom:12px"><h3 style="font-size:15px;margin-bottom:8px">أكواد جديدة</h3>
   <div class="grid" style="gap:8px">
    <div><label class="f" style="margin-top:0">النوع</label><select class="inp" id="ktype"><option value="course">فتح كورس</option><option value="wallet">شحن رصيد</option></select></div>
    <div id="kcourseWrap"><label class="f" style="margin-top:0">الكورس</label><select class="inp" id="kc">${cs.map(c=>`<option value="${c.id}">${esc(c.title)}</option>`).join("")}</select></div>
    <div><label class="f" style="margin-top:0">المدة</label><select class="inp" id="km"><option value="1">شهر</option><option value="3">3 شهور</option><option value="6">6 شهور (ترم)</option><option value="9">9 شهور (سنة)</option><option value="0">مفتوح بدون انتهاء</option></select></div>
    <div id="kamtWrap" style="display:none"><label class="f" style="margin-top:0">قيمة الشحن (جنيه)</label><input class="inp" id="kamt" type="number" min="1" value="250"></div>
    <div><label class="f" style="margin-top:0">صلاحية الكود</label><input class="inp" id="kexp" type="date" value="${new Date(now+30*864e5).toISOString().slice(0,10)}"></div>
    <div><label class="f" style="margin-top:0">العدد</label><input class="inp" id="kn" type="number" min="1" max="200" value="10"></div>
   </div>
   <div class="row" style="margin-top:10px"><button class="btn" id="kgo">اطلع الأكواد</button></div>
   <p class="mini" style="margin-top:8px">الكود بيستخدم مرة واحدة. لو انتهت صلاحيته قبل الاستخدام، الطالب هيعرف من الرسالة إن الكود منتهي.</p></div>
  <div id="kgout"></div>
  <div class="row" style="margin:0 0 10px"><h3 style="font-size:15px">كل الأكواد (${list.length})</h3><span class="sp"></span><button class="btn sm ghost" id="kexp2">تصدير CSV</button><button class="btn sm ghost" id="kcp">نسخ المتاح</button></div>
  <div class="tabs" id="kfilter"><a href="javascript:void 0" data-kf="all" class="on">الكل</a><a href="javascript:void 0" data-kf="new">متاح</a><a href="javascript:void 0" data-kf="used">مستخدم</a><a href="javascript:void 0" data-kf="expired">منتهي</a></div>
  <div id="klist">${list.map(card).join("")||`<div class="empty-state">لسه مفيش أكواد. اطلع أول دفعة من فوق.</div>`}</div>`;
};

/* ---- الحصص اللايف ---- */
XT.live=async(arg,cs)=>{
  await V.sync();
  const all=V.lives().slice().sort((a,b)=>b.at-a.at);
  const fmt=t=>new Date(t).toLocaleString("ar-EG",{weekday:"long",day:"numeric",month:"long",hour:"2-digit",minute:"2-digit"});
  return `<div class="card" style="margin-bottom:12px"><h3 style="font-size:15px;margin-bottom:8px">حصة لايف جديدة</h3>
   <div class="grid" style="gap:8px">
    <div><label class="f" style="margin-top:0">عنوان الحصة</label><input class="inp" id="lvT" placeholder="مراجعة الوحدة الأولى"></div>
    <div><label class="f" style="margin-top:0">الكورس</label><select class="inp" id="lvC"><option value="">كل الطلاب</option>${cs.map(c=>`<option value="${c.id}">${esc(c.title)}</option>`).join("")}</select></div>
    <div><label class="f" style="margin-top:0">الميعاد</label><input class="inp" id="lvAt" type="datetime-local"></div>
    <div><label class="f" style="margin-top:0">لينك الحصة (يوتيوب/زوم/ميت)</label><input class="inp" id="lvL" dir="ltr" placeholder="https://"></div>
   </div>
   <div class="row" style="margin-top:10px"><button class="btn" id="lvAdd">أضف الحصة</button></div>
   <p class="mini" style="margin-top:8px">الطلاب بيشوفوا الحصة بعداد تنازلي ولينك. مفيش بث جوّه المنصة.</p></div>
  <h3 style="font-size:15px;margin-bottom:8px">الحصص (${all.length})</h3>
  ${all.map(x=>`<div class="rowcard" style="margin-bottom:7px"><span class="av">${x.at>Date.now()?"▶":"✓"}</span><div class="rt"><b>${esc(x.title)}</b><span>${fmt(x.at)}${x.course_id?" - "+(cs.find(c=>c.id===x.course_id)||{}).title:""}</span></div><button class="btn sm red" data-lvd="${x.id}">حذف</button></div>`).join("")||`<div class="empty-state">مفيش حصص مضافة.</div>`}`;
};

/* ---- الطلاب: قائمة + سجل كامل ---- */
XT.students=async(arg,cs)=>{
  const st=await DB.t_students();
  const att=await DB.t_attSummary?[]:[];
  if(arg){
    const s=st.find(x=>x.id===arg); if(!s) return `<div class="empty-state">الطالب مش موجود.</div>`;
    const a=s.attempts||[];const avg=a.length?Math.round(a.reduce((t,x)=>t+x.score/Math.max(x.total,1),0)/a.length*100):null;
    let subs=[];try{subs=(await DB.t_submissions()).filter(x=>x.student_id===s.id)}catch(e){}
    const codes=V.codes().filter(c=>c.used_by===s.id);
    let acts=[];try{acts=await DB.t_actions(s.id)}catch(e){}
    let attRows=[];try{for(const e of s.enrollments){const sum=await DB.t_attSummary(e.course_id);const mine=sum.find(x=>x.student_id===s.id);if(mine)attRows.push({...mine,course:(cs.find(c=>c.id===e.course_id)||{}).title})}}catch(e){}
    const lastAct=(s.attempts||[]).length?Math.max(...a.map(x=>x.at)):0;
    const daysAgo=lastAct?Math.round((Date.now()-lastAct)/864e5):null;
    const behind=daysAgo===null||daysAgo>14;
    const quizzes=[];for(const c of cs){const qz=await DB.quizzesForCourse(c.id);quizzes.push(...qz)}
    return `<div class="crumb"><a href="#/teacher/students">كل الطلاب</a> / ${esc(s.name)}</div>
    <div class="card" style="margin-bottom:10px"><div class="row" style="align-items:center;gap:10px"><div class="stu" style="border:0;padding:0;margin:0;flex:1;background:none"><span class="av">${esc(s.name.slice(0,1))}</span><div class="nm"><b>${esc(s.name)}</b><span dir="ltr">${esc(s.phone||"")}</span></div></div>
      ${s.phone?`<a class="btn sm" target="_blank" rel="noopener" href="${A.wa(A.intl(s.phone),"أهلاً "+s.name+"، معاك "+C.TEACHER_NAME)}">واتساب</a>`:""}</div>
      <div class="hr"></div>
      <div class="kv"><span>موبايل ولي الأمر</span><b dir="ltr">${esc(s.parent_phone||"غير مسجل")}</b></div>
      <div class="kv"><span>الصف</span><b>${esc(s.grade||"غير محدد")}</b></div>
      <div class="kv"><span>تاريخ التسجيل</span><b>${s.created?fdate(s.created):"-"}</b></div>
      <div class="kv"><span>آخر نشاط</span><b>${lastAct?fdate(lastAct)+(daysAgo>0?" ("+daysAgo+" يوم)":""):"مفيش نشاط"}</b></div>
      <div class="kv"><span>آخر دخول</span><b>${s.last_sign_in?fdate(s.last_sign_in):"مسجلش دخول"}</b></div>
      <div class="kv"><span>حالة الحساب</span><b>${s.banned?`<span class="chip-s bad">موقوف</span>`:`<span class="chip-s ok">نشط</span>`}</b></div>
      ${s.parent_token?`<div class="kv"><span>لينك ولي الأمر</span><b><a class="btn sm ghost" target="_blank" href="#/parent/${s.parent_token}">فتح التقرير</a></b></div>`:""}
    </div>
    ${behind?`<div class="alert">الطالب محتاج متابعة - مفيش نشاط من ${daysAgo===null?"أول ما سجل":daysAgo+" يوم"}.</div>`:`<div class="alert ok">الطالب منتظم - آخر نشاط ${daysAgo===0?"النهاردة":"من "+daysAgo+" يوم"}.</div>`}
    <div class="stats2" style="margin-bottom:10px"><div class="stat2"><b>${s.done}</b><span>درس خلصه</span></div><div class="stat2"><b>${a.length}</b><span>كويز</span></div><div class="stat2"><b>${avg===null?"-":avg+"%"}</b><span>متوسط الدرجات</span></div><div class="stat2"><b>${s.enrollments.length}</b><span>اشتراك</span></div></div>
    <h3 class="sec-title">الاشتراكات<span></span></h3>
    ${s.enrollments.map(e=>{const c=cs.find(x=>x.id===e.course_id)||{};const code=codes.find(k=>k.course_id===e.course_id);const dead=e.expires&&e.expires<Date.now();
      return `<div class="codecard"><div class="l1"><b style="font-size:13.5px">${esc(c.title||"")}</b><span class="chip-s ${dead?"bad":"ok"}">${dead?"منتهي":"نشط"}</span><span style="flex:1"></span><button class="btn sm red" data-rev="${e.course_id}">سحب</button></div>
      <div class="l2"><span>من ${e.since?fdate(e.since):"-"}</span><span>${e.expires?"لحد "+fdate(e.expires):"مفتوح"}</span>${code?`<span>كود ${esc(code.code)}</span>`:""}</div></div>`}).join("")||`<p class="mini">مشترك في مفيش كورس.</p>`}
    <form id="gf" class="row" style="margin:10px 0"><select class="inp sp" id="gc">${cs.filter(c=>!c.is_free).map(c=>`<option value="${c.id}">${esc(c.title)}</option>`).join("")}</select><select class="inp" id="gd" style="width:auto"><option value="0">مفتوح</option><option value="30">30 يوم</option><option value="90">90 يوم</option><option value="180">180 يوم</option><option value="365">سنة</option></select><button class="btn">تفعيل</button></form>
    <h3 class="sec-title">الكويزات<span></span></h3>
    ${a.slice().reverse().map(x=>{const q=quizzes.find(y=>y.id===x.quiz_id)||{};return `<div class="kv"><span>${esc(q.title||"كويز")} - ${fdate(x.at)}</span><b>${x.score}/${x.total}</b></div>`}).join("")||`<p class="mini">مفيش محاولات.</p>`}
    <h3 class="sec-title">الواجبات<span></span></h3>
    ${subs.map(x=>`<div class="kv"><span>${esc(x.hw||"واجب")} - ${fdate(x.at)}</span><b>${esc(x.grade||"مصححش")}</b></div>`).join("")||`<p class="mini">مفيش تسليمات.</p>`}
    <h3 class="sec-title">الحضور<span></span></h3>
    ${attRows.map(x=>`<div class="kv"><span>${esc(x.course||"")}</span><b>حضر ${x.present} · اتأخر ${x.late} · غاب ${x.absent}</b></div>`).join("")||`<p class="mini">مفيش حضور مسجل.</p>`}
    <h3 class="sec-title">أكواد استخدمها<span></span></h3>
    ${codes.map(c=>`<div class="kv"><span><span class="codechip">${esc(c.code)}</span></span><b>${fdate(c.used_at)}</b></div>`).join("")||`<p class="mini">مفيش أكواد.</p>`}
    ${DB.role()==="owner"?`<h3 class="sec-title">إدارة الحساب<span></span></h3>
    <div class="card" style="margin-bottom:10px">
      <div class="row" style="flex-wrap:wrap;gap:8px">
        <button class="btn sm dark" data-pw="${s.id}" data-name="${esc(s.name)}">تغيير باسورد الطالب</button>
        ${s.banned?`<button class="btn sm" data-unban="${s.id}" data-name="${esc(s.name)}">رفع الحظر</button>`:`<button class="btn sm red" data-ban="${s.id}" data-name="${esc(s.name)}">حظر من المنصة</button>`}
      </div>
      <p class="mini" style="margin-top:8px">${s.banned?"الطالب موقوف دلوقتي: مش هيقدر يدخل المنصة لحد ما ترفع الحظر.":"الحظر بيمنع الطالب من الدخول للمنصة، وبيتشال في أي وقت."}</p>
      <div id="pwb" style="display:none;margin-top:10px">
        <label class="f">باسورد جديد للطالب</label><input class="inp" id="pwn" dir="ltr" autocomplete="new-password" placeholder="8 خانات على الأقل، حروف وأرقام">
        <label class="f">تأكيد الباسورد</label><input class="inp" id="pwc" dir="ltr" autocomplete="new-password">
        <div class="row" style="margin-top:8px"><button class="btn sm" id="pwsave">حفظ الباسورد</button><span class="mini" id="pwmsg"></span></div>
        <p class="mini" style="margin-top:6px">اكتب الباسورد للطالب بعد الحفظ. مش هيتعرض تاني.</p>
      </div>
    </div>
    <div class="card" style="margin-top:18px;border-color:rgba(220,70,70,.45);background:var(--surface2)">
      <h3 style="color:#d9534f;font-size:15px">منطقة خطر</h3>
      <p class="mini" style="margin:6px 0 12px;line-height:1.8">حساب «${esc(s.name)}» هيتوقف عن الدخول ويروح صفحة المحذوفات، ومعاه اشتراكاته ودرجاته. ترجعه من هناك في أي وقت.</p>
      <label class="f">اكتب «${esc(s.name)}» بالحرف علشان التأكيد</label>
      <input class="inp" id="sdel-in" autocomplete="off" dir="auto" placeholder="${esc(s.name)}">
      <div class="row" style="margin-top:10px"><button type="button" class="btn sm red" id="sdel" data-name="${esc(s.name)}" disabled>احذف حساب الطالب نهائيًا</button></div>
    </div>`:""}
    <h3 class="sec-title">سجل إجراءات الحساب<span></span></h3>
    ${acts.map(a=>`<div class="kv"><span>${esc(ACTN[a.action]||a.action)}${a.detail?" - "+esc(a.detail):""}</span><b>${fdate(a.at)}</b></div>`).join("")||`<p class="mini">مفيش إجراءات مسجلة.</p>`}`;
  }
  let recent=[];try{recent=await DB.t_actions(null)}catch(e){}
  const grades=[...new Set(st.map(s=>s.grade).filter(Boolean))];
  const rows=st.map(s=>{const a=s.attempts||[];const avg=a.length?Math.round(a.reduce((t,x)=>t+x.score/Math.max(x.total,1),0)/a.length*100):null;
    const last=a.length?Math.max(...a.map(x=>x.at)):0;const days=last?Math.round((Date.now()-last)/864e5):null;
    return `<a class="stu" href="#/teacher/students/${s.id}" data-s="${esc((s.name||"")+" "+(s.phone||"")+" "+(s.grade||""))}" data-grade="${esc(s.grade||"")}" data-st="${days===null||days>14?"behind":"ok"}"><span class="av">${esc((s.name||"?").slice(0,1))}</span><div class="nm"><b>${esc(s.name)}</b><span dir="ltr">${esc(s.phone||"")}</span></div>
      <div style="text-align:center;flex:none"><b style="font-size:13px">${s.done}</b><div class="mini" style="font-size:10px">درس</div></div>
      <div style="text-align:center;flex:none;min-width:44px"><b style="font-size:13px">${avg===null?"-":avg+"%"}</b><div class="mini" style="font-size:10px">متوسط</div></div>
      ${s.banned?`<span class="chip-s bad" style="flex:none">موقوف</span>`:""}${days===null||days>14?`<span class="chip-s bad" style="flex:none">متأخر</span>`:""}</a>`}).join("");
  return `<div class="row" style="margin-bottom:10px"><h3 style="font-size:15px">الطلاب (${st.length})</h3><span class="sp"></span><button class="btn sm ghost" id="sxp">تصدير CSV</button></div>
  <div class="filters"><input class="inp" id="sq" placeholder="ابحث بالاسم أو الموبايل" style="flex:1;min-width:150px"><select class="inp" id="sg"><option value="">كل الصفوف</option>${grades.map(g=>`<option>${esc(g)}</option>`).join("")}</select><select class="inp" id="ss"><option value="">الكل</option><option value="behind">محتاجين متابعة</option></select></div>
  <div id="slist">${rows||`<div class="empty-state">لسه مفيش طلاب.</div>`}</div>
  ${DB.role()==="owner"&&recent.length?`<h3 class="sec-title">سجل إجراءات الحسابات<span></span></h3><div class="card">${recent.slice(0,20).map(a=>`<div class="kv"><span>${esc(a.student_name)} - ${esc(ACTN[a.action]||a.action)}</span><b>${fdate(a.at)}</b></div>`).join("")}</div>`:""}`;
};

/* ---- ربط الأزرار ---- */
/* ---- المحذوفات: كل حذف قابل للرجوع ---- */
const TRK={course:"كورس",lesson:"درس",announcement:"إعلان",homework:"واجب",student:"حساب طالب"};
/* ---- النسخة الاحتياطية: تجميع الملفات في ZIP من غير أي مكتبة خارجية ---- */
const CRCT=(()=>{const t=new Uint32Array(256);for(let n=0;n<256;n++){let c=n;for(let k=0;k<8;k++)c=c&1?0xEDB88320^(c>>>1):c>>>1;t[n]=c>>>0}return t})();
function crc32(u8){let c=0xFFFFFFFF;for(let i=0;i<u8.length;i++)c=CRCT[(c^u8[i])&0xFF]^(c>>>8);return (c^0xFFFFFFFF)>>>0}
function zipStore(files){
  const enc=new TextEncoder(),parts=[],central=[];let off=0;
  const dt=new Date();
  const time=((dt.getHours()<<11)|(dt.getMinutes()<<5)|Math.floor(dt.getSeconds()/2))&0xFFFF;
  const date=(((dt.getFullYear()-1980)<<9)|((dt.getMonth()+1)<<5)|dt.getDate())&0xFFFF;
  files.forEach(f=>{
    const nm=enc.encode(f.name),crc=crc32(f.u8),sz=f.u8.length;
    const lh=new Uint8Array(30+nm.length),dv=new DataView(lh.buffer);
    dv.setUint32(0,0x04034b50,true);dv.setUint16(4,20,true);dv.setUint16(6,0x0800,true);dv.setUint16(8,0,true);
    dv.setUint16(10,time,true);dv.setUint16(12,date,true);dv.setUint32(14,crc,true);dv.setUint32(18,sz,true);dv.setUint32(22,sz,true);
    dv.setUint16(26,nm.length,true);dv.setUint16(28,0,true);lh.set(nm,30);
    parts.push(lh,f.u8);
    const ch=new Uint8Array(46+nm.length),cv=new DataView(ch.buffer);
    cv.setUint32(0,0x02014b50,true);cv.setUint16(4,20,true);cv.setUint16(6,20,true);cv.setUint16(8,0x0800,true);cv.setUint16(10,0,true);
    cv.setUint16(12,time,true);cv.setUint16(14,date,true);cv.setUint32(16,crc,true);cv.setUint32(20,sz,true);cv.setUint32(24,sz,true);
    cv.setUint16(28,nm.length,true);cv.setUint16(30,0,true);cv.setUint16(32,0,true);cv.setUint16(34,0,true);cv.setUint16(36,0,true);
    cv.setUint32(38,0,true);cv.setUint32(42,off,true);ch.set(nm,46);
    central.push(ch);off+=lh.length+sz;
  });
  let csz=0;central.forEach(c=>csz+=c.length);
  const eocd=new Uint8Array(22),ev=new DataView(eocd.buffer);
  ev.setUint32(0,0x06054b50,true);ev.setUint16(8,files.length,true);ev.setUint16(10,files.length,true);
  ev.setUint32(12,csz,true);ev.setUint32(16,off,true);
  return new Blob([...parts,...central,eocd],{type:"application/zip"});
}
function saveBlob(blob,name){
  const a=document.createElement("a"),u=URL.createObjectURL(blob);
  a.href=u;a.download=name;document.body.appendChild(a);a.click();
  setTimeout(()=>{URL.revokeObjectURL(u);a.remove()},4000);
}
function humanSize(n){n=+n||0;if(n<1024)return n+" بايت";if(n<1048576)return (n/1024).toFixed(0)+" كيلو";if(n<1073741824)return (n/1048576).toFixed(1)+" ميجا";return (n/1073741824).toFixed(2)+" جيجا"}
function bkFlat(m){const out=[];(m&&m.buckets||[]).forEach(b=>(b.list||[]).forEach(f=>out.push({bucket:b.bucket,name:f.name,size:f.size,hash:f.hash,updated:f.updated})));return out}
XT.trash=async()=>{
  let list=[];try{list=await DB.t_trash()}catch(e){return `<div class="err">${esc(String(e))}</div>`}
  let bk=null;try{bk=await DB.t_backup()}catch(e){}
  const bfiles=bkFlat(bk),bsize=bfiles.reduce((t,f)=>t+(+f.size||0),0);
  const bkInfo=bk?`${bfiles.length} ملف مرفوع · ${humanSize(bsize)} من 1 جيجا (الحد المجاني)`:"البيان مش متاح دلوقتي";
  return `<div class="card" style="margin-bottom:14px"><h3>المحذوفات</h3><p class="mini" style="margin-top:6px">أي حذف في المنصة بييجي هنا الأول: الكورسات والدروس والإعلانات والواجبات وحسابات الطلاب. اضغط «رجّعه» ويرجع زي ما كان، بتاريخ الحذف ومين اللي حذفه. مفيش حذف نهائي من الواجهة.</p></div>
  ${list.length?list.map(x=>`<div class="rowcard" style="margin-bottom:8px"><span class="av">${x.kind==="course"?"▦":x.kind==="lesson"?"▤":x.kind==="student"?"◍":"✎"}</span><div class="rt"><b>${esc(x.label||"(بدون اسم)")}</b><span>${esc(TRK[x.kind]||x.kind)}${x.items?" · "+esc(x.items):""} · اتحذف ${fdate(x.deleted_at)}${x.by?" · "+esc(x.by):""}</span></div><button class="btn sm" data-restore="${x.id}">رجّعه</button></div>`).join(""):`<div class="empty-state">مفيش حاجة محذوفة. أي حذف هيظهر هنا.</div>`}
  <div class="card" style="margin-top:14px"><h3>نسخة احتياطية من الملفات</h3><p class="mini" style="margin-top:6px">الملفات المرفوعة (الملازم والصور وواجبات الطلاب) بتتحفظ في تخزين المنصة، ومفيش نسخة تلقائية على الخطة المجانية. من هنا تنزّل بيان بالملفات كلها (الاسم والحجم والبصمة) ومعاه نسخة كاملة من الملفات نفسها على جهازك، وتقدر تبعتها لـ Instinct بتاعك.</p><div class="kv" style="margin-top:8px"><span>حجم الملفات</span><b id="bkSize">${bkInfo}</b></div><div class="row" style="margin-top:8px"><button class="btn sm" id="bkJson">نزّل بيان النسخة (JSON)</button><button class="btn sm ghost" id="bkZip">نزّل كل الملفات (ZIP)</button></div><div class="mini" id="bkMsg" style="margin-top:6px"></div></div>`;
};

V.wire=function(tab,arg,cs){
  if(tab==="codes"){
    const ty=$("ktype");
    if(ty)ty.onchange=()=>{$("kcourseWrap").style.display=ty.value==="wallet"?"none":"";$("kamtWrap").style.display=ty.value==="wallet"?"":"none"};
    const go=$("kgo");
    if(go)go.onclick=async()=>{
      const kind=$("ktype").value;const n=Math.min(200,Math.max(1,+$("kn").value||1));
      let out=[];try{out=await V.genCodes({kind,course_id:kind==="wallet"?"":$("kc").value,months:+$("km").value,amount:kind==="wallet"?+$("kamt").value:0,expires_at:$("kexp").value?new Date($("kexp").value+"T23:59:59").getTime():null,count:n})}catch(e){toast(String(e));return}
      toast("اتعملت "+n+" كود");window.APP.route();
      const box=$("kgout");if(box)box.innerHTML=`<div class="card" style="border-color:var(--line2)"><b style="font-size:13px">آخر دفعة (${out.length})</b><div class="chips" style="margin-top:8px">${out.map(c=>`<span class="codechip">${esc(c.code)}</span>`).join("")}</div><div class="row" style="margin-top:8px"><button class="btn sm" id="kgcopy">انسخ الدفعة</button><button class="btn sm ghost" id="kgexp">تصدير ملف</button></div></div>`;
      const cp=$("kgcopy");if(cp)cp.onclick=()=>{navigator.clipboard.writeText(out.map(c=>c.code).join("\n")).then(()=>toast("اتنسخت")).catch(()=>toast("النسخ مش متاح"))};
      const ex=$("kgexp");if(ex)ex.onclick=()=>{V.exportCodes(out.map(c=>({...c,course_title:(cs.find(x=>x.id===c.course_id)||{}).title})),"batch")};
    };
    document.querySelectorAll("[data-cp]").forEach(b=>b.onclick=()=>{navigator.clipboard.writeText(b.dataset.cp).then(()=>toast("اتنسخ")).catch(()=>toast("النسخ مش متاح"))});
    const ex2=$("kexp2");if(ex2)ex2.onclick=()=>V.exportCodes(V.codes().map(c=>({...c,course_title:(cs.find(x=>x.id===c.course_id)||{}).title})),"all");
    const cpall=$("kcp");if(cpall)cpall.onclick=()=>{const t=V.codes().filter(c=>V.codeState(c)==="new").map(c=>c.code).join("\n");navigator.clipboard.writeText(t).then(()=>toast("اتنسخت "+t.split("\n").length+" كود")).catch(()=>toast("النسخ مش متاح"))};
    document.querySelectorAll("[data-kf]").forEach(a=>a.onclick=()=>{
      document.querySelectorAll("[data-kf]").forEach(x=>x.classList.remove("on"));a.classList.add("on");
      const f=a.dataset.kf;document.querySelectorAll("#klist .codecard").forEach((el,i)=>{const c=V.codes().slice().reverse()[i];el.style.display=(f==="all"||V.codeState(c)===f)?"":"none"});
    });
  }
  if(tab==="live"){
    const add=$("lvAdd");
    if(add)add.onclick=async()=>{
      const t=$("lvT").value.trim();const at=$("lvAt").value;
      if(!t){toast("اكتب عنوان الحصة");return}
      if(!at){toast("اختار الميعاد");return}
      try{await V.addLive({title:t,at:new Date(at).getTime(),link:$("lvL").value.trim(),course_id:$("lvC").value||""})}catch(e){toast(String(e));return}
      toast("اتضافت الحصة");window.APP.route();
    };
    document.querySelectorAll("[data-lvd]").forEach(b=>b.onclick=async()=>{try{await V.delLive(b.dataset.lvd)}catch(e){toast(String(e));return}toast("اتشالت");window.APP.route()});
  }
  if(tab==="trash"){
    const bj=$("bkJson"),bz=$("bkZip"),bmsg=$("bkMsg");
    if(bj)bj.onclick=async()=>{
      bj.disabled=true;const t=bj.textContent;bj.textContent="بنجهز...";
      try{
        const m=await DB.t_backup();
        const fl=bkFlat(m);
        const doc={
          platform:"Mr. Hossam Felefal — منصة تعليمية",
          site:"https://mrhossamfelefal99.github.io/Mr-Hossam-Felefal-/",
          repo:"https://github.com/mrhossamfelefal99/Mr-Hossam-Felefal-",
          generated_at:m&&m.generated_at,
          storage:{provider:"Supabase Storage",buckets:(m&&m.buckets)||[],files:fl.length,bytes:fl.reduce((x,f)=>x+(+f.size||0),0)},
          tables:(m&&m.tables)||{},
          how_to_restore:"الملفات نفسها بتترجع من نسخة ZIP اللي اتنزلت مع البيان (أو من نسخة الاستضافة لو اترفعت لها). الكود بيرجع من git في الريبو. المحذوفات بترجع من تبويب المحذوفات في لوحة المدرس."
        };
        saveBlob(new Blob([JSON.stringify(doc,null,2)],{type:"application/json"}),"felefal-backup-manifest-"+new Date().toISOString().slice(0,10)+".json");
        if(bmsg)bmsg.textContent="البيان اتنزل: "+fl.length+" ملف · "+humanSize(doc.storage.bytes);
        toast("البيان اتنزل");
      }catch(e){toast(String(e))}
      bj.textContent=t;bj.disabled=false;
    };
    if(bz)bz.onclick=async()=>{
      bz.disabled=true;const t=bz.textContent;bz.textContent="بنجمع الملفات...";
      try{
        const m=await DB.t_backup();
        const fl=bkFlat(m);
        if(!fl.length){if(bmsg)bmsg.textContent="مفيش ملفات مرفوعة لسه — البيان بس هو المطلوب";toast("مفيش ملفات");bz.textContent=t;bz.disabled=false;return}
        const total=fl.reduce((x,f)=>x+(+f.size||0),0);
        if(total>500*1024*1024){if(bmsg)bmsg.textContent="الملفات "+humanSize(total)+" — أكبر من 500 ميجا، نزّل البيان بس وكمّل النسخة على الكمبيوتر";toast("الملفات كبيرة على المتصفح");bz.textContent=t;bz.disabled=false;return}
        const out=[];let done=0;
        for(const f of fl){
          if(bmsg)bmsg.textContent="بنجهز "+(done+1)+" من "+fl.length+" — "+humanSize(total);
          try{
            const url=await DB.fileUrl(f.bucket,f.name);
            const r=await fetch(url);
            if(!r.ok) throw new Error("http "+r.status);
            out.push({name:f.bucket+"/"+f.name,u8:new Uint8Array(await r.arrayBuffer())});
          }catch(e){/* ملف اتشال أو مش مسموح — بنكمّل الباقي */}
          done++;
        }
        if(!out.length)throw new Error("مفيش ملف اتنزل — جرّب تاني");
        out.push({name:"manifest.json",u8:new TextEncoder().encode(JSON.stringify({generated_at:m&&m.generated_at,files:fl,tables:(m&&m.tables)||{}},null,2))});
        saveBlob(zipStore(out),"felefal-files-"+new Date().toISOString().slice(0,10)+".zip");
        if(bmsg)bmsg.textContent="النسخة اتنزلت: "+out.length+" ملف · "+humanSize(out.reduce((x,f)=>x+f.u8.length,0));
        toast("النسخة اتنزلت");
      }catch(e){toast(String(e));if(bmsg)bmsg.textContent=String(e)}
      bz.textContent=t;bz.disabled=false;
    };
    document.querySelectorAll("[data-restore]").forEach(b=>b.onclick=async()=>{
      if(!confirm("هيرجع زي ما كان. تمام؟"))return;
      b.disabled=true;const t=b.textContent;b.textContent="بيرجع...";
      try{await DB.t_restore(b.dataset.restore);toast("رجع");window.APP.route()}catch(x){b.textContent=t;b.disabled=false;toast(String(x))}
    });
  }
  if(tab==="students"&&arg){
    const go=()=>window.APP.route();
    const pwb=$("pwb");
    document.querySelectorAll("[data-pw]").forEach(b=>b.onclick=()=>{if(pwb)pwb.style.display=pwb.style.display==="none"?"":"none"});
    const ps=$("pwsave");
    if(ps)ps.onclick=async()=>{
      const p1=$("pwn").value,p2=$("pwc").value,msg=$("pwmsg");
      const nm=(document.querySelector("[data-ban],[data-unban],[data-pw]")||{}).dataset.name||"الطالب";
      if(!p1||!/^(?=.*[A-Za-z])(?=.*[0-9]).{8,}$/.test(p1)){msg.textContent="8 خانات على الأقل، ولازم فيه حروف إنجليزي وأرقام";return}
      if(p1!==p2){msg.textContent="الباسوردين مش زي بعض";return}
      if(!confirm("هتغيّر باسورد "+nm+". هيدخل بالباسورد الجديد من دلوقتي. تمام؟"))return;
      ps.disabled=true;msg.textContent="";
      try{await DB.t_setStudentPassword(arg,p1);toast("اتغيّر الباسورد");setTimeout(()=>location.reload(),400)}catch(x){msg.textContent=String(x);ps.disabled=false}
    };
    document.querySelectorAll("[data-ban]").forEach(b=>b.onclick=async()=>{
      const nm=b.dataset.name||"الطالب";
      if(!confirm("هتحظر "+nm+" من المنصة. مش هيقدر يدخل لحد ما ترفع الحظر. تمام؟"))return;
      b.disabled=true;
      try{await DB.t_setStudentBanned(arg,true);toast("اتحظر من المنصة");setTimeout(()=>location.reload(),400)}catch(x){b.disabled=false;toast(String(x))}
    });
    document.querySelectorAll("[data-unban]").forEach(b=>b.onclick=async()=>{
      const nm=b.dataset.name||"الطالب";
      if(!confirm("هترفع الحظر عن "+nm+" ويرجع يدخل المنصة؟"))return;
      b.disabled=true;
      try{await DB.t_setStudentBanned(arg,false);toast("اترفع الحظر");setTimeout(()=>location.reload(),400)}catch(x){b.disabled=false;toast(String(x))}
    });
    const delb=$("sdel"),din=$("sdel-in");
    if(delb&&din){
      const need=String(delb.dataset.name||"").trim();
      const chk=()=>{delb.disabled=!need||din.value.trim()!==need};din.oninput=chk;chk();
      delb.onclick=async()=>{
        if(delb.disabled)return;
        if(!confirm("آخر تأكيد: هيتشال حساب "+need+" نهائيًا ومعاه كل بياناته. مفيش رجوع."))return;
        delb.disabled=true;const t=delb.textContent;delb.textContent="بيتحذف...";
        try{await DB.t_trashStudent(arg);toast("راح المحذوفات — تقدر ترجعه");location.hash="#/teacher/students"}catch(x){delb.textContent=t;delb.disabled=false;toast(String(x))}
      };
    }
  }
  if(tab==="students"&&!arg){
    const q=$("sq"),g=$("sg"),ss=$("ss");
    const filt=()=>{const v=(q.value||"").toLowerCase(),gv=g.value,sv=ss.value;
      document.querySelectorAll("#slist .stu").forEach(el=>{
        const ok=(!v||el.dataset.s.toLowerCase().includes(v))&&(!gv||el.dataset.grade===gv)&&(!sv||el.dataset.st===sv);
        el.style.display=ok?"":"none";
      })};
    if(q)q.oninput=filt;if(g)g.onchange=filt;if(ss)ss.onchange=filt;
    const xp=$("sxp");if(xp)xp.onclick=()=>{
      const rows=[["الاسم","الموبايل","الصف","دروس","كويزات"]];
      document.querySelectorAll("#slist .stu").forEach(a=>{const t=a.querySelectorAll("b");rows.push([a.querySelector(".nm b").textContent,a.querySelector(".nm span").textContent,"","",""])});
      const csv="\ufeff"+rows.map(r=>r.map(v=>'"'+v+'"').join(",")).join("\n");
      const el=document.createElement("a");el.href=URL.createObjectURL(new Blob([csv],{type:"text/csv"}));el.download="students.csv";document.body.appendChild(el);el.click();el.remove();
    };
  }
};
})();
