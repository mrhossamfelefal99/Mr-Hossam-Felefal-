// طبقة البيانات الحقيقية (Supabase). بتشتغل بس لو SUPABASE_URL و SUPABASE_ANON_KEY متحطين في config.js.
// بتستخدم المفتاح العام (publishable/anon) بس. مفيش service_role هنا ولا في أي مكان في الكود.
// كل الحماية الفعلية (مين يشوف إيه ومين يكتب إيه) بتتنفذ في قاعدة البيانات بسياسات RLS (supabase/schema.sql).
(function(){
const CF=window.CONFIG||{};
if(!CF.SUPABASE_URL||!CF.SUPABASE_ANON_KEY) return;
const URL_=CF.SUPABASE_URL.replace(/\/+$/,""),KEY=CF.SUPABASE_ANON_KEY;
const SK=(CF.STORAGE_KEY||"academy")+"_sb";
const norm=p=>(p||"").replace(/[٠-٩]/g,d=>"٠١٢٣٤٥٦٧٨٩".indexOf(d)).replace(/\D/g,"");
const emailOf=ph=>"p"+ph+"@students.academy-app.net";
const ms=t=>t?new Date(t).getTime():0;
let SES=null;try{SES=JSON.parse(localStorage.getItem(SK))}catch(e){}
let P=null,TEACH=false,loaded=false,ROLE="student";
const MAX_UPLOAD=50*1024*1024,MAX_UPLOAD_MB=50;
// نفس شرط سوبابيز: 8 حروف على الأقل وفيهم حروف إنجليزي وأرقام
const PWRULE=/^(?=.*[A-Za-z])(?=.*[0-9]).{8,}$/;
const PWMSG="الباسورد 8 خانات على الأقل، ولازم يكون فيه حروف إنجليزي وأرقام";
const b64=s=>btoa(unescape(encodeURIComponent(s)));
const KK=SK+"_k";let SKEY=localStorage.getItem(KK)||"";
const newKey=()=>{const u=new Uint8Array(24);crypto.getRandomValues(u);return [...u].map(b=>b.toString(16).padStart(2,"0")).join("")};
const setKey=k=>{SKEY=k||"";if(k)localStorage.setItem(KK,k);else localStorage.removeItem(KK)};
const saveS=s=>{SES=s;if(!s)setKey("");if(s)localStorage.setItem(SK,JSON.stringify(s));else localStorage.removeItem(SK)};
const BADLOGIN="الرقم أو الباسورد غير صحيح";
const SIGNUPFAIL="مش اتعمل الحساب. لو عندك حساب بالرقم ده، سجّل دخول.";
const BANNEDMSG="حسابك موقوف من المنصة. كلّم المدرس لو محتاج ترجع.";
const OFFLINE="مفيش نت، جرب تاني";
const arMsg=m=>{m=String(m||"");
  if(/banned/i.test(m)) return BANNEDMSG;
  if(/already registered|already been registered|user_already_exists|already exists/i.test(m)) return SIGNUPFAIL;
  if(/invalid login|invalid_credentials|invalid_grant|user_not_found|invalid email|email not confirmed/i.test(m)) return BADLOGIN;
  if(/rate limit|too many/i.test(m)) return "محاولات كتير، استنى شوية وجرب تاني";
  if(/password/i.test(m)&&/6|short|weak|characters/i.test(m)) return PWMSG;
  if(/Failed to fetch|NetworkError/i.test(m)) return OFFLINE;
  return m};
/* أي فشل في الدخول بيرجع نفس الرسالة، من غير أي تفصيل عن نوع الحساب أو إن الرقم موجود */
const authFail=e=>{const s=String(e&&e.message?e.message:(e||""));
  if(/موقوف|banned/i.test(s)) return BANNEDMSG;
  if(/مفيش نت|Failed to fetch|NetworkError/i.test(s)) return OFFLINE;
  return BADLOGIN};
async function raw(path,o){
  o=o||{};const h={apikey:KEY,"Content-Type":"application/json"};
  if(SES&&SES.access_token&&!o.anon) h.Authorization="Bearer "+SES.access_token;
  if(o.prefer) h.Prefer=o.prefer;
  if(SKEY&&!o.anon) h["x-session-key"]=SKEY;
  return fetch(URL_+path,{method:o.method||"GET",headers:h,body:o.body===undefined?undefined:JSON.stringify(o.body)});
}
async function refresh(){
  if(!SES||!SES.refresh_token) return false;
  const r=await raw("/auth/v1/token?grant_type=refresh_token",{method:"POST",anon:true,body:{refresh_token:SES.refresh_token}});
  if(!r.ok){saveS(null);P=null;TEACH=false;return false}
  const j=await r.json();saveS({access_token:j.access_token,refresh_token:j.refresh_token,user:j.user});return true;
}
async function api(path,o){
  let r=await raw(path,o);
  if(r.status===401&&SES&&await refresh()) r=await raw(path,o);
  const t=await r.text();let j=null;try{j=t?JSON.parse(t):null}catch(e){}
  if(!r.ok) throw (j&&(j.message||j.msg||j.error_description))||("خطأ "+r.status);
  return j;
}
const q=(t,params)=>api("/rest/v1/"+t+(params?"?"+params:""));
const ins=(t,body,prefer)=>api("/rest/v1/"+t,{method:"POST",body,prefer:prefer||"return=representation"});
const upd=(t,filter,body)=>api("/rest/v1/"+t+"?"+filter,{method:"PATCH",body,prefer:"return=representation"});
const del=(t,filter)=>api("/rest/v1/"+t+"?"+filter,{method:"DELETE"});
const rpc=(f,body)=>api("/rest/v1/rpc/"+f,{method:"POST",body:body||{}});
const eq=v=>"eq."+encodeURIComponent(v);
const pick=(o,keys)=>{const r={};keys.forEach(k=>{if(o[k]!==undefined)r[k]=o[k]});return r};
const course=c=>c&&({...c,desc:c.descr||"",cover:c.cover||""});
const iso=v=>{if(!v)return null;const d=new Date(v);return isNaN(d)?null:d.toISOString()};
const nul=v=>v===""||v===undefined?null:v;

async function loadProfile(){
  loaded=true;P=null;TEACH=false;
  if(!SES||!SES.user) return;
  try{const r=await q("profiles","id="+eq(SES.user.id)+"&select=*");P=r&&r[0]||null;TEACH=!!(P&&P.is_teacher)}catch(e){P=null}
  ROLE=TEACH?"owner":"student";
  if(P&&!TEACH){try{ROLE=(await rpc("my_role"))||"student"}catch(e){ROLE="student"}}
}
async function authCall(path,body){
  const r=await raw(path,{method:"POST",anon:true,body});const j=await r.json().catch(()=>({}));
  if(!r.ok) throw arMsg(j.msg||j.message||j.error_description||j.error_code||j.error);
  return j;
}
async function claim(){const k=newKey();setKey(k);try{await rpc("claim_session",{p_key:k})}catch(e){setKey("");throw "تعذر تسجيل الدخول، جرب تاني"}}
const D={
  demo:false,
  role(){return ROLE},
  isStaff(){return ROLE!=="student"},
  async sessionOk(){if(!SES) return true;try{return !!(await rpc("session_valid"))}catch(e){return true}},
  async me(){
    if(!loaded) await loadProfile();
    if(!P||TEACH) return null;
    return {id:P.id,name:P.name,phone:P.phone,parent_token:P.parent_token,parent_phone:P.parent_phone||'',grade:P.grade||'',governorate:P.governorate||'',created:P.created_at?new Date(P.created_at).getTime():null};
  },
  isTeacher(){return TEACH},
  async sendCode(){return {skip:true}},
  async signup(o){const {name,password}=o;let phone=o.phone;
    phone=norm(phone); if(name.trim().length<3) throw "اكتب اسمك الثلاثي";
    if(!/^01[0125]\d{8}$/.test(phone)) throw "رقم الموبايل غير صحيح (11 رقم)";
    if(!PWRULE.test(password)) throw PWMSG;
    const j=await authCall("/auth/v1/signup",{email:emailOf(phone),password,data:{name:name.trim(),phone}});
    if(!j.access_token) throw "الحساب اتعمل بس محتاج تأكيد. كلم المدرس.";
    saveS({access_token:j.access_token,refresh_token:j.refresh_token,user:j.user});await claim();
    if(o.parent_phone||o.grade){try{await rpc("update_profile",{p_name:name.trim(),p_parent_phone:(o.parent_phone||"").replace(/\D/g,""),p_grade:o.grade||"",p_gov:""})}catch(e){}}
    await loadProfile();return P;
  },
  async login({phone,password}){
    phone=norm(phone);
    let j;try{j=await authCall("/auth/v1/token?grant_type=password",{email:emailOf(phone),password})}catch(e){throw authFail(e)}
    saveS({access_token:j.access_token,refresh_token:j.refresh_token,user:j.user});await claim();await loadProfile();
    /* صفحة دخول الطلبة للطلبة بس: حساب المدرس بيترفض بنفس الرسالة العامة، وبيدخل من صفحة دخول المدرس */
    if(TEACH){await D.logout();throw BADLOGIN}
    return P;
  },
  async teacherLogin(pw,phone){
    phone=norm(phone);
    let j;try{j=await authCall("/auth/v1/token?grant_type=password",{email:emailOf(phone),password:pw})}catch(e){throw authFail(e)}
    saveS({access_token:j.access_token,refresh_token:j.refresh_token,user:j.user});await claim();await loadProfile();
    if(!TEACH){await D.logout();throw BADLOGIN}
  },
  async claimTeacher(){try{const ok=!!(await rpc("claim_teacher"));if(ok)await loadProfile();return ok}catch(e){return false}},
  async logout(){try{if(SES)await raw("/auth/v1/logout",{method:"POST"})}catch(e){}saveS(null);P=null;TEACH=false;ROLE="student";loaded=false},
  async rotateToken(){const t=await rpc("rotate_parent_token");if(P)P.parent_token=t;return t},

  async courses(){return (await q("courses","select=*&order=ord.asc,title.asc")).map(course)},
  async course(id){const r=await q("courses","id="+eq(id)+"&select=*");return course(r[0])},
  async lessons(cid){return q("lessons","course_id="+eq(cid)+"&select=*&order=ord.asc")},
  async lesson(id){const r=await q("lessons","id="+eq(id)+"&select=*");return r[0]},
  async enrolled(sid,cid){
    if(!sid) return false;if(ROLE!=="student") return true;
    const c=await q("courses","id="+eq(cid)+"&select=is_free");if(c[0]&&c[0].is_free) return true;
    return (await q("enrollments","student_id="+eq(sid)+"&course_id="+eq(cid)+"&select=expires_at")).some(e=>!e.expires_at||new Date(e.expires_at)>new Date())},
  async redeem(sid,c){
    try{return await rpc("redeem_code",{p_code:(c||"").trim().toUpperCase()})}
    catch(e){throw (typeof e==="string"?e:"الكود غلط، اتأكد منه")}},
  async quizzesForCourse(cid){return (await rpc("course_quizzes",{p_course:cid})).map(z=>({...z,questions:{length:z.n}}))},
  async quizInfo(id){return rpc("quiz_info",{p_quiz:id})},
  async startQuiz(id){return rpc("start_quiz",{p_quiz:id})},
  async submitQuiz(sid,answers){return rpc("submit_quiz",{p_session:sid,p_answers:answers})},
  async quiz(id){return rpc("quiz_info",{p_quiz:id})},
  async t_quiz(id){const r=await q("quizzes","id="+eq(id)+"&select=*");return r[0]},
  async setDone(sid,lid,done){
    await del("progress","student_id="+eq(sid)+"&lesson_id="+eq(lid));
    if(done) await ins("progress",{student_id:sid,lesson_id:lid},"return=minimal")},
  async progress(sid){return (await q("progress","student_id="+eq(sid)+"&select=*")).map(p=>({...p,at:ms(p.at)}))},
  async submitAttempt(sid,qid,score,total){await ins("attempts",{student_id:sid,quiz_id:qid,score,total},"return=minimal")},
  async attempts(sid){return (await q("attempts","student_id="+eq(sid)+"&select=*&order=at.asc")).map(a=>({...a,at:ms(a.at)}))},
  async ask(sid,lid,text){await ins("questions",{student_id:sid,lesson_id:lid,text},"return=minimal")},
  async myQuestions(sid,lid){return (await q("questions","student_id="+eq(sid)+(lid?"&lesson_id="+eq(lid):"")+"&select=*&order=at.asc")).map(x=>({...x,at:ms(x.at)}))},
  async parentReport(token){return await rpc("parent_report",{p_token:token})},

  // المدرس
  async t_saveCourse(c){
    const b=pick({title:c.title,descr:c.desc,grade:c.grade,subject:c.subject,track:c.track,plans:c.plans||[],price:c.price,old_price:c.old_price,month:c.month,starts:c.starts===""?null:c.starts,is_free:c.is_free,cover:c.cover||""},["title","descr","grade","subject","track","plans","price","old_price","month","starts","is_free","cover"]);
    const r=c.id?await upd("courses","id="+eq(c.id),b):await ins("courses",b);return course(r[0])},
  async t_delCourse(id){await del("courses","id="+eq(id))},
  async t_saveLesson(l){
    const b=pick({...l,release_at:l.release_at?iso(l.release_at):null,files:l.files||[],parts:l.parts||[]},["course_id","title","video","pdf_url","notes","free","file_path","release_at","files","parts"]);
    if(l.id){const r=await upd("lessons","id="+eq(l.id),b);return r[0]}
    const n=(await q("lessons","course_id="+eq(l.course_id)+"&select=id")).length;b.ord=n+1;return (await ins("lessons",b))[0]},
  async t_delLesson(id){await del("lessons","id="+eq(id))},
  async t_saveQuiz(x){
    const b={course_id:x.course_id,lesson_id:nul(x.lesson_id),title:x.title,minutes:x.minutes||0,max_attempts:x.max_attempts||0,pass_mark:x.pass_mark||0,bank_size:x.bank_size||0,opens_at:iso(x.opens_at),closes_at:iso(x.closes_at),questions:x.questions};
    const r=x.id?await upd("quizzes","id="+eq(x.id),b):await ins("quizzes",b);return r[0]},
  async t_delQuiz(id){await del("quizzes","id="+eq(id))},
  async t_makeCodes(cid,n){
    const a="ABCDEFGHJKLMNPQRSTUVWXYZ23456789",rows=[];
    for(let i=0;i<n;i++){const u=new Uint8Array(8);crypto.getRandomValues(u);let s="";for(let k=0;k<8;k++)s+=a[u[k]%a.length];rows.push({code:s.slice(0,4)+"-"+s.slice(4),course_id:cid})}
    const r=await ins("codes",rows);return r.map(k=>({...k,used_by:null,created:ms(k.created_at)}))},
  async t_codes(){return (await q("codes","select=*&order=created_at.desc")).map(k=>({...k,created:ms(k.created_at)}))},
  async t_students(){
    const [ps,en,pr,at]=await Promise.all([rpc("staff_students"),q("enrollments","select=*"),q("progress","select=student_id,lesson_id"),q("attempts","select=*")]);
    return ps.map(s=>({...s,created:s.created_at,enrollments:en.filter(e=>e.student_id===s.id).map(e=>({...e,expires:ms(e.expires_at)})),done:pr.filter(p=>p.student_id===s.id).length,attempts:at.filter(a=>a.student_id===s.id).map(a=>({...a,at:ms(a.at)}))}))},
  // صلاحيات المدرس على حساب الطالب: باسورد، حظر، حذف، وسجل الإجراءات
  async t_setStudentPassword(id,pw){await rpc("teacher_set_student_password",{p_student:id,p_password:String(pw||"")})},
  async t_setStudentBanned(id,banned){await rpc("teacher_set_student_banned",{p_student:id,p_banned:!!banned})},
  async t_deleteStudent(id){await rpc("teacher_delete_student",{p_student:id})},
  async t_actions(sid){return rpc("teacher_actions_log",{p_student:sid||null})},
  // سلة المحذوفات: كل حذف بيتحول لحذف ناعم قابل للرجوع
  async t_trashCourse(id){return rpc("trash_course",{p_course:id})},
  async t_trashLesson(id){return rpc("trash_lesson",{p_lesson:id})},
  async t_trashAnnouncement(id){return rpc("trash_announcement",{p_id:id})},
  async t_trashHomework(id){return rpc("trash_homework",{p_id:id})},
  async t_trashStudent(id){return rpc("trash_student",{p_student:id})},
  async t_trash(){return rpc("trash_list")},
  async t_backup(){return rpc("backup_manifest")},
  // ===== v5: الإشعارات =====
  async notifMine(){return rpc("notifications_for_me")},
  async notifRead(ids){return rpc("notif_mark_read",{p_ids:ids||null})},
  async t_notifSend(title,body,aud,val,link){return rpc("notif_send",{p_title:title,p_body:body,p_audience:aud||"all",p_value:val||"",p_link:link||""})},
  async t_notifSent(){return rpc("notif_sent")},
  async t_notifDelete(id){return rpc("notif_delete",{p_id:id})},
  // ===== v5: دعم الطلاب =====
  async supportMy(){return rpc("support_my")},
  async supportSend(body){return rpc("support_send",{p_body:body})},
  async supportRead(){return rpc("support_read")},
  async t_supportThreads(){return rpc("support_threads_list")},
  async t_supportThread(id){return rpc("support_thread",{p_student:id})},
  async t_supportReply(id,body){return rpc("support_reply",{p_student:id,p_body:body})},
  async t_restore(id){return rpc("trash_restore",{p_id:id})},
  async t_questions(){return rpc("staff_questions")},
  async t_answer(id,text){await upd("questions","id="+eq(id),{answer:text})},

  async settings(){try{const r=await q("settings","id=eq.1&select=data");return (r[0]&&r[0].data)||{}}catch(e){return {}}},
  async t_uploadImage(blob,kind){
    const ext=blob.type==="image/png"?"png":"jpg",name=kind+"-"+Date.now()+"."+ext;
    const go=()=>fetch(URL_+"/storage/v1/object/branding/"+name,{method:"POST",headers:{apikey:KEY,Authorization:"Bearer "+(SES&&SES.access_token),"Content-Type":blob.type,"Cache-Control":"public, max-age=31536000"},body:blob});
    let r=await go();if(r.status===401&&await refresh())r=await go();
    if(!r.ok) throw "تعذر رفع الصورة. تأكد إن التخزين متفعّل (ملف supabase/storage.sql) وإنك داخل بحساب المدرس";
    return URL_+"/storage/v1/object/public/branding/"+name},
  // كفر الكورس: جودة أصلية بدون تصغير. ضغط خفيف جدًا بس لو الملف تقيل (فوق 2.5 ميجا)
  async uploadCover(file){
    const LIMIT=50*1024*1024;
    if(!file) throw "اختار صورة الأول";
    if(!/^image\//.test(file.type||"")) throw "الملف ده مش صورة";
    if(file.size>LIMIT) throw "الصورة "+Math.round(file.size/1048576)+" ميجا، وأقصى حجم للتخزين 50 ميجا. صغّرها شوية وارفعها تاني";
    let blob=file;
    if(file.size>2.5*1024*1024){
      try{
        const bmp=await createImageBitmap(file);
        const cv=document.createElement("canvas");cv.width=bmp.width;cv.height=bmp.height;
        const ctx=cv.getContext("2d");ctx.imageSmoothingEnabled=true;ctx.imageSmoothingQuality="high";
        ctx.drawImage(bmp,0,0);
        const out=await new Promise(r=>cv.toBlob(r,"image/jpeg",0.92));
        if(out&&out.size<blob.size) blob=out;
      }catch(e){}
    }
    const ext=blob.type==="image/png"?"png":blob.type==="image/webp"?"webp":"jpg";
    const name="cover-"+Date.now()+"."+ext;
    const go=()=>fetch(URL_+"/storage/v1/object/branding/"+name,{method:"POST",headers:{apikey:KEY,Authorization:"Bearer "+(SES&&SES.access_token),"Content-Type":blob.type||"image/jpeg","Cache-Control":"public, max-age=31536000"},body:blob});
    let r=await go();if(r.status===401&&await refresh())r=await go();
    if(!r.ok) throw "تعذر رفع الصورة (أقصى حجم للملف على التخزين "+Math.round(LIMIT/1048576)+" ميجا). جرّب صورة أصغر";
    return {url:URL_+"/storage/v1/object/public/branding/"+name,bytes:blob.size,original:file.size,w:0,h:0};
  },
  async changePassword(cur,nw){
    const em=SES&&SES.user&&SES.user.email;if(!em) throw "سجل دخول تاني الأول";
    if(!PWRULE.test(String(nw||""))) throw PWMSG;
    try{await authCall("/auth/v1/token?grant_type=password",{email:em,password:cur})}catch(e){throw "الباسورد الحالي غلط"}
    await api("/auth/v1/user",{method:"PUT",body:{password:nw}});
    // الباسورد اتغير: أي جهاز تاني كان داخل بالحساب بيتشال
    try{await rpc("revoke_other_sessions")}catch(e){}
    try{await rpc("log_security_event",{p_event:"pw_change",p_detail:""})}catch(e){}},

  // تسجيل خروج من كل الأجهزة
  async signOutEverywhere(){
    try{await rpc("revoke_all_my_sessions")}catch(e){}
    try{await rpc("log_security_event",{p_event:"sessions_revoked",p_detail:""})}catch(e){}
    await D.logout()},

  // أحداث أمان بتتسجل في سجل المدرس (محاولات كود غلط، تغيير باسورد، خروج شامل)
  async logSecurity(ev,detail){
    try{if(SES)await rpc("log_security_event",{p_event:String(ev||""),p_detail:String(detail||"").slice(0,120)})}catch(e){}},
  async t_saveSettings(o){await upd("settings","id=eq.1",{data:o})},
  // v2: دفع يدوي، تعليقات، فريق، ملف الطالب
  async requestPayment(cid,ref,amount,note,plan){return rpc("request_payment",{p_course:cid,p_reference:ref,p_amount:amount||"",p_note:[plan,note].filter(Boolean).join(" - ")})},
  async myPayments(){return (await q("payment_requests","select=*&order=created_at.desc")).map(x=>({...x,at:ms(x.created_at)}))},
  async t_payments(){return rpc("staff_payments")},
  async t_decidePayment(id,ok,days){await rpc("decide_payment",{p_id:id,p_approve:ok,p_days:days||0})},
  async t_grant(sid,cid,days){await rpc("grant_access",{p_student:sid,p_course:cid,p_days:days||0})},
  async t_revoke(sid,cid){await rpc("revoke_access",{p_student:sid,p_course:cid})},
  async t_staff(){return rpc("list_staff")},
  async t_addStaff(phone,role){await rpc("add_staff",{p_phone:norm(phone),p_role:role})},
  async t_removeStaff(id){await rpc("remove_staff",{p_user:id})},
  async comments(lid){return rpc("list_comments",{p_lesson:lid})},
  async postComment(lid,body,parent){return rpc("post_comment",{p_lesson:lid,p_body:body,p_parent:parent||null})},
  async moderateComment(id,hidden){await rpc("moderate_comment",{p_id:id,p_hidden:hidden})},
  async updateProfile(o){await rpc("update_profile",{p_name:o.name,p_parent_phone:o.parent_phone||"",p_grade:o.grade||"",p_gov:o.governorate||""});await loadProfile()},
  async announcements(){return (await q("announcements","select=*&order=at.desc")).map(a=>({...a,at:ms(a.at)}))},
  async t_addAnnouncement(text,link){await ins("announcements",{text,link:link||""},"return=minimal")},
  async t_delAnnouncement(id){await del("announcements","id="+eq(id))},
  async leaderboard(){return (await rpc("leaderboard")).map(r=>({id:r.name,name:r.name,points:+r.points}))},
  async logActivity(sid,lid){try{await ins("activity",{student_id:sid,lesson_id:lid},"return=minimal")}catch(e){}},
  async activity(sid){return (await q("activity","student_id="+eq(sid)+"&select=*&order=at.desc&limit=300")).map(a=>({...a,at:ms(a.at)}))},
  async homeworkFor(cid){return (await q("homework","course_id="+eq(cid)+"&select=*&order=at.asc")).map(h=>({...h,desc:h.descr||"",at:ms(h.at)}))},
  async t_saveHomework(h){
    const b={course_id:h.course_id,title:h.title,descr:h.desc||"",due:h.due||""};
    const r=h.id?await upd("homework","id="+eq(h.id),b):await ins("homework",b);return r[0]},
  async t_delHomework(id){await del("homework","id="+eq(id))},
  async submitHomework(sid,hid,text,file_path){
    const ex=await q("submissions","student_id="+eq(sid)+"&homework_id="+eq(hid)+"&select=id");
    if(ex[0]) await upd("submissions","id="+eq(ex[0].id),Object.assign({text,at:new Date().toISOString()},file_path?{file_path}:{}));
    else await ins("submissions",Object.assign({student_id:sid,homework_id:hid,text},file_path?{file_path}:{}),"return=minimal")},
  async mySubmission(sid,hid){const r=await q("submissions","student_id="+eq(sid)+"&homework_id="+eq(hid)+"&select=*");return r[0]?{...r[0],at:ms(r[0].at)}:undefined},
  async t_submissions(){
    const [ss,ps,hs]=await Promise.all([q("submissions","select=*&order=at.asc"),q("profiles","select=id,name,phone"),q("homework","select=id,title")]);
    return ss.map(x=>({...x,at:ms(x.at),student:(ps.find(p=>p.id===x.student_id)||{}).name,phone:(ps.find(p=>p.id===x.student_id)||{}).phone,hw:(hs.find(h=>h.id===x.homework_id)||{}).title}))},
  async t_grade(id,grade,comment){await upd("submissions","id="+eq(id),{grade,comment})},
  // v3: حضور، شهادات، متجر، إحصائيات، ملفات
  async t_attSheet(cid,day){return rpc("attendance_sheet",{p_course:cid,p_day:day})},
  async t_markAtt(cid,day,marks){return rpc("mark_attendance",{p_course:cid,p_day:day,p_marks:marks})},
  async t_attSummary(cid){return rpc("attendance_summary",{p_course:cid})},
  async myAttendance(){return q("attendance","select=course_id,day,status&order=day.desc&limit=200")},
  async issueCert(cid){return rpc("issue_certificate",{p_course:cid})},
  async verifyCert(code){return rpc("verify_certificate",{p_code:code})},
  async myCerts(){return (await q("certificates","select=*&order=issued_at.desc")).map(c=>({...c,at:ms(c.issued_at)}))},
  async products(){return q("products","select=*&order=ord.asc,created_at.desc")},
  async t_saveProduct(p){const b={title:p.title,descr:p.descr||"",price:p.price||"",image:p.image||"",active:p.active!==false};const r=p.id?await upd("products","id="+eq(p.id),b):await ins("products",b);return r[0]},
  async t_delProduct(id){await del("products","id="+eq(id))},
  async placeOrder(pid,phone,address,note){return rpc("place_order",{p_product:pid,p_phone:norm(phone),p_address:address||"",p_note:note||""})},
  async myOrders(){return (await q("orders","select=*&order=created_at.desc")).map(o=>({...o,at:ms(o.created_at)}))},
  async t_orders(){return rpc("staff_orders")},
  async t_setOrder(id,status){return rpc("set_order_status",{p_id:id,p_status:status})},
  async t_analytics(){return rpc("staff_analytics")},
  // أقصى حجم بيرفعه التخزين نفسه (حد المشروع: 50 ميجا). العميل لازم يطابق الرقم ده بالظبط.
  maxUpload(){return MAX_UPLOAD}, maxUploadMb(){return MAX_UPLOAD_MB},
  /* ضغط الصور في المتصفح قبل الرفع: أقصى ضلع 1800px و جودة 0.82 */
  async prepareImage(file){
    const t=String((file&&file.type)||"");
    const orig=file?file.size:0;
    if(!/^image\/(jpeg|png|webp)$/i.test(t)||orig<350*1024) return {file,saved:0,orig};
    try{
      const bmp=await createImageBitmap(file);
      const max=1800, sc=Math.min(1,max/Math.max(bmp.width,bmp.height));
      const w=Math.max(1,Math.round(bmp.width*sc)), h=Math.max(1,Math.round(bmp.height*sc));
      const cv=document.createElement("canvas");cv.width=w;cv.height=h;
      cv.getContext("2d").drawImage(bmp,0,0,w,h);
      const blob=await new Promise(r=>cv.toBlob(r,"image/jpeg",0.82));
      if(!blob||blob.size>=orig) return {file,saved:0,orig};
      const nm=(file.name||"image").replace(/\.[^.]+$/,"")+".jpg";
      const nf=new File([blob],nm,{type:"image/jpeg",lastModified:Date.now()});
      return {file:nf,saved:orig-nf.size,orig};
    }catch(e){ return {file,saved:0,orig} }
  },
  async uploadFile(bucket,folder,file,onProgress){
    if(!file) return "";
    if(file.size>MAX_UPLOAD) throw "أقصى حجم للملف "+MAX_UPLOAD_MB+" ميجا (ده حد التخزين)";
    const safe=(file.name||"file").replace(/[^A-Za-z0-9._-]/g,"_").slice(-60),path=folder+"/"+Date.now()+"-"+safe;
    const single=()=>fetch(URL_+"/storage/v1/object/"+bucket+"/"+path,{method:"POST",headers:Object.assign({apikey:KEY,Authorization:"Bearer "+(SES&&SES.access_token),"Content-Type":file.type||"application/octet-stream"},SKEY?{"x-session-key":SKEY}:{}),body:file});
    // رفع مباشر للتخزين على أجزاء (resumable) - الملف ما بيعديش على أي سيرفر وسيط
    const resumable=async()=>{
      const meta="bucketName "+b64(bucket)+",objectName "+b64(path)+",contentType "+b64(file.type||"application/octet-stream");
      const start=await fetch(URL_+"/storage/v1/upload/resumable",{method:"POST",headers:Object.assign({
        apikey:KEY,Authorization:"Bearer "+(SES&&SES.access_token),"Tus-Resumable":"1.0.0",
        "Upload-Length":String(file.size),"Upload-Metadata":meta,"x-upsert":"true",
        "Content-Type":file.type||"application/octet-stream"},SKEY?{"x-session-key":SKEY}:{})});
      if(start.status!==201){const t=await start.text().catch(()=>"");throw new Error("tus:"+start.status+":"+t.slice(0,120))}
      const loc=start.headers.get("Location")||start.headers.get("location");
      if(!loc) throw new Error("tus:no-location");
      const url=loc.startsWith("http")?loc:URL_+loc;
      const CH=6*1024*1024;let off=0;
      while(off<file.size){
        const chunk=file.slice(off,Math.min(off+CH,file.size));
        let ok=false,lastErr=null;
        for(let attempt=0;attempt<3&&!ok;attempt++){
          try{
            const r=await fetch(url,{method:"PATCH",headers:Object.assign({
              apikey:KEY,Authorization:"Bearer "+(SES&&SES.access_token),"Tus-Resumable":"1.0.0",
              "Upload-Offset":String(off),"Content-Type":"application/offset+octet-stream"},SKEY?{"x-session-key":SKEY}:{}),body:chunk});
            if(r.status===204){ok=true;break}
            lastErr=new Error("tus:"+r.status);
            /* ٤xx يعني الطلب نفسه مرفوض (حجم/صلاحية) - مفيش فايدة من التكرار */
            if(r.status>=400&&r.status<500&&r.status!==423&&r.status!==429) break;
          }catch(e){ lastErr=e }
          await new Promise(r=>setTimeout(r,500*(attempt+1)));
        }
        if(!ok) throw lastErr||new Error("tus:chunk");
        off+=chunk.size;
        if(onProgress){ try{ onProgress(Math.min(1,off/file.size)) }catch(e){} }
      }
      return path;
    };
    try{ return await resumable(); }
    catch(e){
      let r=await single(); if(r.status===401&&await refresh()) r=await single();
      if(r.status===413) throw "التخزين رفض الملف: أقصى حجم "+MAX_UPLOAD_MB+" ميجا";
      if(!r.ok) throw "تعذر رفع الملف (مسموح فقط لو انت مشترك/مدرس والملف في حدود "+MAX_UPLOAD_MB+" ميجا)";
      return path;
    }},
  async fileUrl(bucket,path){
    // رابط موقّع بيخلص بعد 10 دقايق (الحماية الحقيقية في سياسات التخزين)
    const nm=String(path||"").split("/").pop().replace(/^\d+-/,"");
    const sign=()=>fetch(URL_+"/storage/v1/object/sign/"+bucket+"/"+path,{method:"POST",
      headers:Object.assign({apikey:KEY,"Content-Type":"application/json",Authorization:"Bearer "+(SES&&SES.access_token)},SKEY?{"x-session-key":SKEY}:{}),
      body:JSON.stringify({expiresIn:600,download:nm||true})});
    let s=await sign();if(s.status===401&&await refresh())s=await sign();
    if(s.ok){const j=await s.json().catch(()=>null);if(j&&j.signedURL) return URL_+"/storage/v1"+j.signedURL}
    const go=()=>fetch(URL_+"/storage/v1/object/authenticated/"+bucket+"/"+path,{headers:Object.assign({apikey:KEY,Authorization:"Bearer "+(SES&&SES.access_token)},SKEY?{"x-session-key":SKEY}:{})});
    let r=await go();if(r.status===401&&await refresh())r=await go();
    if(!r.ok) throw "مش مسموح لك تفتح الملف";
    return URL.createObjectURL(await r.blob())},
  // ===== v7: الأكواد والمحفظة وبنك الأخطاء والحصص على الجداول =====
  async v4wallet(){
    const rows=await q("wallet_tx","select=*&order=created_at.desc&limit=300");
    const tx=rows.map(r=>({id:r.id,at:ms(r.created_at),amount:r.amount,type:r.amount<0?"out":"in",kind:r.kind,note:r.reference||""}));
    return {bal:tx.reduce((t,x)=>t+x.amount,0),tx};
  },
  async v4mistakes(){
    const rows=await q("mistakes","select=*&order=created_at.desc&limit=500");
    return rows.map(m=>({id:m.id,key:m.qkey,q:m.question,options:m.options||[],correct:m.correct,chosen:m.chosen,explain:m.explanation||"",course_id:m.course_id,lesson_id:m.lesson_id,quiz:m.quiz,at:ms(m.created_at),fixed:m.fixed,times:m.times}));
  },
  async v4saveMistakes(items){
    if(!items||!items.length||!SES) return;
    const rows=items.map(x=>({student_id:SES.user.id,course_id:nul(x.course_id),lesson_id:nul(x.lesson_id),quiz:x.quiz||"",qkey:x.key,question:x.q,options:x.options||[],chosen:x.chosen,correct:x.correct,explanation:x.explain||"",times:x.times||1,fixed:!!x.fixed,updated_at:new Date().toISOString()}));
    await api("/rest/v1/mistakes?on_conflict=student_id,qkey",{method:"POST",body:rows,prefer:"resolution=merge-duplicates,return=minimal"});
  },
  async v4fixMistake(id,fixed){await upd("mistakes","id="+eq(id),{fixed:!!fixed,updated_at:new Date().toISOString()})},
  async v4lives(){
    const rows=await q("live_sessions","select=*&order=starts_at.asc");
    return rows.map(x=>({id:x.id,title:x.title,at:ms(x.starts_at),link:x.join_url||"",course_id:x.course_id||""}));
  },
  async v4addLive(o){const r=await ins("live_sessions",{title:o.title,starts_at:new Date(o.at).toISOString(),join_url:o.link||"",course_id:nul(o.course_id),created_by:SES.user.id});return r[0]},
  async v4delLive(id){await del("live_sessions","id="+eq(id))},
  async v4codes(){
    const rows=await q("codes","select=*&order=created_at.desc&limit=1000");
    return rows.map(c=>({id:c.code,code:c.code,kind:c.kind||"course",course_id:c.course_id||"",plan:c.plan||"",months:c.months||0,amount:c.amount||0,expires_at:ms(c.valid_until),created_at:ms(c.created_at),used_by:c.used_by,used_at:ms(c.used_at)}));
  },
  async v4genCodes(o){
    const AL="ABCDEFGHJKLMNPQRSTUVWXYZ23456789",rows=[],n=Math.min(200,Math.max(1,+o.count||1));
    for(let i=0;i<n;i++){
      const u=new Uint8Array(8);crypto.getRandomValues(u);let t="";for(let k=0;k<8;k++)t+=AL[u[k]%AL.length];
      rows.push({code:(o.kind==="wallet"?"W-":"")+t.slice(0,4)+"-"+t.slice(4),
        course_id:o.kind==="wallet"?null:nul(o.course_id),kind:o.kind||"course",
        months:o.kind==="wallet"?0:(+o.months||0),amount:o.kind==="wallet"?(+o.amount||0):0,
        plan:o.plan||"",valid_until:o.expires_at?new Date(o.expires_at).toISOString():null,
        created_by:SES.user.id});
    }
    return await ins("codes",rows);
  },
  async v4redeem(code){
    const c=(code||"").trim().toUpperCase();
    try{const r=await rpc("redeem_code",{p_code:c});
      if(SES)rpc("log_security_event",{p_event:"code_ok",p_detail:c.slice(0,14)}).catch(()=>{});
      return r||{}}
    catch(e){
      if(SES)rpc("log_security_event",{p_event:"code_fail",p_detail:c.slice(0,14)}).catch(()=>{});
      throw e}},
  async payFromWallet(cid,plan){return rpc("pay_from_wallet",{p_course:cid,p_plan:plan||0})},
  async t_resetDemo(){}
};
window.DB=D;
})();
