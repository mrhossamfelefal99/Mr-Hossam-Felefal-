/* =====================================================================
   v5: الإشعارات (الجرس) + دعم الطلاب (شات بين المدرس والطالب)
   بند مستقل تمامًا عن «الإعلانات» — الإعلانات زي ما هي.
   ===================================================================== */
(function(){
const A=window.APP,{esc,toast,fdate,C,DB,shell}=A;
const $=id=>document.getElementById(id);
const XT=window.XT=window.XT||{};
const me=()=>{try{return A.getMe?A.getMe():null}catch(e){return null}};
const isTeacher=()=>{const m=me();return !!(m&&m.is_teacher)};
const hhmm=t=>{try{const d=new Date(t);return d.toLocaleString("ar-EG",{day:"numeric",month:"short",hour:"2-digit",minute:"2-digit"})}catch(e){return ""}};

/* ---------- بنود اللوحة ---------- */
const oldTabs=window.AdminTabs;
window.AdminTabs=role=>{
  const arr=(oldTabs?oldTabs(role):[["home","نظرة عامة"]]).slice();
  const extra=[["notifications","الإشعارات"],["support","دعم الطلاب"]];
  const allow={owner:null,assistant:null,moderator:[]}[role];
  if(allow) return arr.concat(extra.filter(t=>allow.includes(t[0])));
  const out=[];
  let done=false;
  arr.forEach(t=>{out.push(t);if(t[0]==="announce"){extra.forEach(x=>out.push(x));done=true}});
  if(!done) extra.forEach(x=>out.push(x));
  return out;
};

/* ---------- المدرس: الإشعارات ---------- */
XT.notifications=async(arg,cs)=>{
  let sent=[];try{sent=await DB.t_notifSent()}catch(e){sent=[]}
  const grades=[...new Set([...(C.GRADES||[]),...cs.map(c=>c.grade).filter(Boolean)])].filter(Boolean);
  const aud=n=>n.audience==="all"?"كل الطلاب":n.audience==="grade"?"صف "+esc(n.audience_value):n.audience==="course"?"كورس محدد":n.audience==="user"?"طالب محدد":"";
  return `<div class="card" style="margin-bottom:14px"><h3>إشعار جديد</h3>
    <p class="mini" style="margin:4px 0 10px">الإشعار بيوصل للطلاب في الجرس. اختار مين يشوفه.</p>
    <label class="f">العنوان</label><input class="inp" id="nt" maxlength="120" placeholder="مثال: حصة مراجعة الخميس 8 مساءً">
    <label class="f">النص</label><textarea class="inp" id="nb" maxlength="900" placeholder="اكتب التفاصيل اللي عايز الطالب يشوفها"></textarea>
    <div class="grid g3" style="gap:10px;margin-top:10px">
      <div><label class="f">لمين</label><select class="inp" id="na"><option value="all">كل الطلاب</option><option value="grade">صف معين</option><option value="course">كورس معين</option></select></div>
      <div id="ngw" hidden><label class="f">الصف</label><select class="inp" id="ng">${grades.map(g=>`<option>${esc(g)}</option>`).join("")||`<option value="">مفيش صفوف</option>`}</select></div>
      <div id="ncw" hidden><label class="f">الكورس</label><select class="inp" id="nc2">${cs.map(c=>`<option value="${c.id}">${esc(c.title)}</option>`).join("")}</select></div>
    </div>
    <div class="row" style="margin-top:12px;gap:10px"><button class="btn" id="nsend">ابعت الإشعار</button><span class="mini" id="nmsg"></span></div></div>
    <div class="row" style="margin-bottom:8px"><h3>الإشعارات اللي بعتها (${sent.length})</h3></div>
    ${sent.map(n=>`<div class="rowcard" style="margin-bottom:8px"><span class="av">🔔</span><div class="rt"><b>${esc(n.title||"(بدون عنوان)")}</b><span>${esc(String(n.body||"").slice(0,90))} · ${aud(n)} · ${hhmm(n.at)} · اتقرأ ${n.reads}/${n.targets}</span></div><button class="btn sm red" data-ndel="${n.id}">حذف</button></div>`).join("")||`<div class="empty-state">مفيش إشعارات مبعوتة لسه.</div>`}`;
};

/* ---------- المدرس: دعم الطلاب ---------- */
XT.support=async(arg)=>{
  if(arg){
    const t=await DB.t_supportThread(arg);
    const msgs=(t.messages||[]);
    return `<div class="crumb"><a href="#/teacher/support">كل المحادثات</a> / ${esc(t.name)}</div>
      <div class="card" style="margin-bottom:12px"><div class="row" style="align-items:center;gap:10px"><span class="av" style="background:linear-gradient(135deg,var(--gold),var(--gold2));color:#12161f;font-weight:800">${esc((t.name||"ط").slice(0,1))}</span><div class="rt"><b>${esc(t.name)}</b><span>${esc(t.grade||"")}${t.grade?" · ":""}${(t.courses||[]).map(esc).join(" · ")||"مش مشترك في كورس"}</span></div></div></div>
      <div class="chat" id="chatbox">${msgs.length?msgs.map(m=>`<div class="bubble ${m.sender==="teacher"?"me":"them"}">${esc(m.body)}<i>${hhmm(m.at)}</i></div>`).join(""):`<div class="empty-state">مفيش رسايل لسه.</div>`}</div>
      <div class="chatbar"><textarea class="inp" id="creply" rows="1" maxlength="2000" placeholder="اكتب ردك للطالب..."></textarea><button class="btn" id="csend">إرسال</button></div>`;
  }
  let list=[];try{list=await DB.t_supportThreads()}catch(e){list=[]}
  const unread=list.reduce((t,x)=>t+(+x.unread||0),0);
  return `<div class="card" style="margin-bottom:14px"><div class="row"><h3>دعم الطلاب</h3><span class="sp"></span>${unread?`<span class="pill gold">${unread} رسالة جديدة</span>`:`<span class="mini">مفيش جديد</span>`}</div><p class="mini" style="margin-top:6px">كل طالب في محادثة لوحده. الرد بيوصل للطالب في شاتّه وفي الجرس.</p></div>
    ${list.map(x=>`<a class="thread" href="#/teacher/support/${x.student_id}"><span class="av">${esc((x.name||"ط").slice(0,1))}</span><div class="rt"><b>${esc(x.name)}</b><span>${x.last_from==="teacher"?"أنت: ":""}${esc(String(x.last||"").slice(0,60))}</span></div><div class="tm"><i>${hhmm(x.at)}</i>${x.unread?`<b class="badge">${x.unread}</b>`:""}</div></a>`).join("")||`<div class="empty-state">مفيش محادثات لسه. أول ما طالب يبعت استفسار هيظهر هنا.</div>`}`;
};

/* ---------- الطالب: شاشة الدعم (شات) ---------- */
const oldSupport=window.V4&&window.V4.supportPage;
if(window.V4){
  window.V4.supportPage=async function(){
    let data={messages:[],unread:0};
    try{data=await DB.supportMy()||data}catch(e){}
    try{await DB.supportRead()}catch(e){}
    setBadge(0);
    const wa=C.WHATSAPP;
    const msgs=(data.messages||[]);
    shell(`<main class="page"><div class="wrap" style="max-width:760px">
      <h1 class="pt">دعم الطلاب</h1><div class="crumb">ابعت استفسارك للمستر من هنا، والرد بيوصلك في نفس المكان وفي الجرس.</div>
      <div class="card" style="margin-bottom:12px"><div class="row" style="align-items:center;gap:10px"><span class="av" style="background:linear-gradient(135deg,var(--gold),var(--gold2));color:#12161f;font-weight:800">${esc((C.TEACHER_NAME||"م").slice(0,1))}</span><div class="rt"><b>${esc(C.TEACHER_NAME||"المدرس")}</b><span>بيرد عليك هنا</span></div></div></div>
      <div class="chat" id="chatbox">${msgs.length?msgs.map(m=>`<div class="bubble ${m.sender==="student"?"me":"them"}">${esc(m.body)}<i>${hhmm(m.at)}</i></div>`).join(""):`<div class="empty-state">اكتب استفسارك الأول وهيوصل للمستر على طول.</div>`}</div>
      <div class="chatbar"><textarea class="inp" id="creply" rows="1" maxlength="2000" placeholder="اكتب استفسارك..."></textarea><button class="btn" id="csend">إرسال</button></div>
      ${wa?`<div class="card" style="margin-top:14px"><div class="row"><span class="mini">لو مستعجل، كلّمه على واتساب كمان</span><span class="sp"></span><a class="btn sm ghost" target="_blank" rel="noopener" href="${esc(A.wa(wa,"أهلاً "+C.TEACHER_NAME+"، عندي استفسار"))}">واتساب</a></div></div>`:""}
    </div></main>`,"support");
    wireChat("student",null);
  };
}

/* ---------- الشات: ربط مشترك ---------- */
function wireChat(role,studentId){
  const box=$("chatbox"),ta=$("creply"),btn=$("csend");
  if(box) box.scrollTop=box.scrollHeight;
  const send=async()=>{
    const v=(ta&&ta.value||"").trim(); if(!v)return;
    if(btn){btn.disabled=true;btn.textContent="بيتبعت..."}
    try{
      if(role==="student") await DB.supportSend(v);
      else await DB.t_supportReply(studentId,v);
      ta.value="";
      if(role==="student") await window.V4.supportPage();
      else{const h="#/teacher/support/"+studentId;if(location.hash!==h)location.hash=h;else if(window.APP&&APP.route)APP.route();}
    }catch(e){toast(String(e&&e.message?e.message:e))}
    if(btn){btn.disabled=false;btn.textContent="إرسال"}
  };
  if(btn)btn.onclick=send;
  if(ta)ta.onkeydown=e=>{if(e.key==="Enter"&&!e.shiftKey){e.preventDefault();send()}};
}

/* ---------- جرس الطالب ---------- */
function badgeEl(){
  const fab=$("fabSup");
  if(fab&&!fab.dataset.nw){
    fab.dataset.nw="1";
    fab.addEventListener("click",e=>{
      if(!me()){e.preventDefault();try{sessionStorage.setItem("after_login","support")}catch(x){};location.hash="#/login";return}
      try{sessionStorage.removeItem("after_login")}catch(x){}
    });
  }
  if(fab&&!fab._t){fab._t=setInterval(updateFab,45000);updateFab()}
  const bell=$("bell"); if(!bell) return null;
  let b=bell.querySelector(".ncount");
  if(!b){b=document.createElement("b");b.className="ncount";b.hidden=true;bell.appendChild(b)}
  return b;
}
function setBadge(n){
  const b=badgeEl(); if(!b)return;
  b.textContent=n>99?"99+":String(n);
  b.hidden=!n;
  const d=$("beldot"); if(d&&n) d.hidden=true;
}
async function loadNotifs(){
  const m=me(); if(!m||m.is_teacher) return [];
  try{const list=await DB.notifMine();return Array.isArray(list)?list:[]}catch(e){return []}
}
async function updateFab(){
  const fab=$("fabSup"); if(!fab) return;
  const m=me(); if(!m||m.is_teacher){const d=$("fabDot");if(d)d.hidden=true;return}
  try{
    const s=await DB.supportMy();
    const n=(s&&s.unread)||0;
    const d=$("fabDot"); if(!d) return;
    d.textContent=n>9?"9+":String(n); d.hidden=!n;
  }catch(e){}
}
async function refreshNotifBadge(){
  const list=await loadNotifs();
  const unread=list.filter(x=>!x.read).length;
  setBadge(unread);
  return list;
}

const ICON={course:"▦",lesson:"▶",reply:"✎",support:"✉",manual:"🔔"};
function notifModal(list){
  const old=document.getElementById("nmodal"); if(old)old.remove();
  if(!list.length) return;
  const wrap=document.createElement("div");
  wrap.id="nmodal";wrap.className="nmodal";
  wrap.innerHTML=`<div class="nbox"><div class="nhead"><b>الإشعارات</b><span class="sp"></span><button class="x" id="nx">✕</button></div>
    <div class="nlist">${list.slice(0,20).map(n=>`<a class="nrow ${n.read?"":"new"}" href="${esc(n.link||"#/new")}"><span class="ni">${ICON[n.kind]||"🔔"}</span><div class="nt"><b>${esc(n.title||"إشعار")}</b><span>${esc(String(n.body||"").slice(0,140))}</span><i>${hhmm(n.at)}</i></div></a>`).join("")}</div>
    <div class="nfoot"><button class="btn sm ghost" id="nread">علّم الكل كمقروء</button></div></div>`;
  document.body.appendChild(wrap);
  const close=()=>wrap.remove();
  wrap.addEventListener("click",e=>{if(e.target===wrap)close()});
  const x=$("nx"); if(x)x.onclick=close;
  const rd=$("nread");
  const markAll=async()=>{try{await DB.notifRead(null)}catch(e){}setBadge(0);wrap.querySelectorAll(".nrow").forEach(r=>r.classList.remove("new"))};
  if(rd)rd.onclick=markAll;
  wrap.querySelectorAll(".nrow").forEach(r=>r.addEventListener("click",()=>setTimeout(close,150)));
  // أول ما يفتح: بيتعلّم مقروء بعد لحظة (زي باقي المنصات) والعداد بينقص
  setTimeout(markAll,1600);
}

function bootStudent(){
  const m=me(); if(!m||m.is_teacher) return;
  refreshNotifBadge();
  // أول ما يسجل دخوله: صندوق الإشعارات الجديدة قدامه
  const KEY="nf_shown_"+(m.id||"");
  const done=sessionStorage.getItem(KEY);
  if(!done){
    loadNotifs().then(list=>{
      const fresh=list.filter(x=>!x.read);
      if(fresh.length){sessionStorage.setItem(KEY,"1");notifModal(fresh)}
      else sessionStorage.setItem(KEY,"1");
    });
  }
  const bell=$("bell");
  if(bell&&!bell.dataset.nw){
    bell.dataset.nw="1";
    bell.addEventListener("click",e=>{
      e.preventDefault();
      loadNotifs().then(list=>notifModal(list.length?list:[{title:"مفيش إشعارات جديدة",body:"كل حاجة قرأتها.",kind:"manual",read:true,at:Date.now()}]));
    });
  }
  setInterval(()=>{if(document.visibilityState==="visible")refreshNotifBadge()},60000);
  document.addEventListener("visibilitychange",()=>{if(document.visibilityState==="visible")refreshNotifBadge()});
}

/* ---------- ربط أزرار اللوحة ---------- */
const oldWire=window.XT.wire;
window.XT.wire=function(tab,arg,cs){
  try{if(oldWire)oldWire(tab,arg,cs)}catch(e){}
  if(tab==="notifications"){
    const na=$("na"),ngw=$("ngw"),ncw=$("ncw");
    const sync=()=>{if(!na)return;const v=na.value;if(ngw)ngw.hidden=v!=="grade";if(ncw)ncw.hidden=v!=="course"};
    if(na){na.onchange=sync;sync()}
    const send=$("nsend");
    if(send)send.onclick=async()=>{
      const t=$("nt").value.trim(),b=$("nb").value.trim();
      const aud=na?na.value:"all";
      const val=aud==="grade"?($("ng")||{}).value:aud==="course"?($("nc2")||{}).value:"";
      const msg=$("nmsg");
      if(!t&&!b){if(msg)msg.textContent="اكتب عنوان أو نص الأول";return}
      send.disabled=true;const o=send.textContent;send.textContent="بيبعت...";
      try{await DB.t_notifSend(t,b,aud,val,"");toast("الإشعار اتبعت");location.hash="#/teacher/notifications";window.APP.route()}
      catch(e){if(msg)msg.textContent=String(e&&e.message?e.message:e)}
      send.disabled=false;send.textContent=o;
    };
    document.querySelectorAll("[data-ndel]").forEach(b=>b.onclick=async()=>{
      if(!confirm("تمسح الإشعار ده؟"))return;
      b.disabled=true;
      try{await DB.t_notifDelete(b.dataset.ndel);toast("اتمسح");window.APP.route()}catch(e){b.disabled=false;toast(String(e))}
    });
  }
  if(tab==="support"){
    if(arg) wireChat("teacher",arg);
  }
};

/* ---------- تشغيل ---------- */
document.addEventListener("DOMContentLoaded",()=>{
  setTimeout(bootStudent,900);
  setTimeout(()=>{try{const f=sessionStorage.getItem("after_login");if(f&&me()){sessionStorage.removeItem("after_login");location.hash="#/support"}}catch(e){}},1400);
  // أي صفحة بتترسم: نضبط الجرس (بعد الدخول/الخروج)
  let last="";
  setInterval(()=>{
    const m=me();const k=m?("u"+(m.id||"")+(m.is_teacher?"t":"s")):"out";
    const fab=document.getElementById("fabSup");
    if(fab) fab.hidden=!!(m&&m.is_teacher);
    if(k!==last){last=k;if(m&&!m.is_teacher)setTimeout(bootStudent,600);else setBadge(0)}
  },2000);
});
window.V5={refreshNotifBadge,notifModal,setBadge,updateFab};
})();
