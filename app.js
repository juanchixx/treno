{
const $app=document.getElementById('app'),$sh=document.getElementById('sheetHost');
const GROUPS=['Tren superior','Tren inferior','Piernas','Pecho','Espalda','Hombros','Brazos','Core','Glúteos','Cardio','Full body','Movilidad'];
const COLS=['users','slots','bookings','changes','payments','logs','plans','settings','enrollments','links'];
const D={},RAW={};COLS.forEach(c=>{D[c]=[];RAW[c]=[]});
const LEGACY_T='';
const SCOPED=['slots','bookings','changes','payments','plans','enrollments'];
const tidOf=x=>x.trainerId===null?null:(x.trainerId||LEGACY_T);
const isPersonal=l=>!!l.personal||(!l.trainerId&&l.by==='student');
const S={me:null,view:'home',sub:null,studentTab:'ficha',calMonth:null,payMonth:null,loaded:false,authMode:'login',regStep:1,reg:{}};
let db=null;

const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const iso=d=>d.toLocaleDateString('sv');
const today=()=>iso(new Date());
const addDays=(s,n)=>{const d=new Date(s+'T12:00');d.setDate(d.getDate()+n);return iso(d)};
const monthKey=s=>(s||today()).slice(0,7);
const DOW=['Dom','Lun','Mar','Mié','Jue','Vie','Sáb'];
const MON=['enero','febrero','marzo','abril','mayo','junio','julio','agosto','septiembre','octubre','noviembre','diciembre'];
const fDate=s=>{const d=new Date(s+'T12:00');return DOW[d.getDay()]+' '+d.getDate()+' de '+MON[d.getMonth()]};
const fShort=s=>{const d=new Date(s+'T12:00');return DOW[d.getDay()]+' '+d.getDate()+'/'+(d.getMonth()+1)};
const fMonth=k=>{const [y,m]=k.split('-');return MON[+m-1][0].toUpperCase()+MON[+m-1].slice(1)+' '+y};
const shiftMonth=(k,n)=>{const [y,m]=k.split('-').map(Number);const d=new Date(y,m-1+n,1);return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')};
const relDay=s=>{const t=today();if(s===t)return 'Hoy';if(s===addDays(t,1))return 'Mañana';return fDate(s)};
const initials=n=>(n||'?').split(/\s+/).slice(0,2).map(w=>w[0]).join('').toUpperCase();
const waNum=n=>String(n||'').replace(/\D/g,'');
// Teléfonos de Argentina: el +549 va fijo y se edita solo el resto (código de área sin 0 y número sin 15).
const TEL='+549';
const telLocal=n=>{let d=waNum(n);if(d.startsWith('549'))d=d.slice(3);else if(d.startsWith('54'))d=d.slice(2);return d.replace(/^0+/,'')};
const telIn=(id,v,ph,req)=>'<span class="tel"><span class="pre">'+TEL+'</span><input id="'+id+'" type="tel" inputmode="numeric" autocomplete="tel-national" placeholder="'+(ph||'11 5555 1234')+'"'+(req?' required':'')+' value="'+esc(telLocal(v))+'"></span>';
const telVal=id=>{const el=document.getElementById(id);if(!el)return '';const d=telLocal(el.value);return d?TEL+d:''};
const waLink=(n,txt)=>'https://wa.me/'+waNum(n)+(txt?'?text='+encodeURIComponent(txt):'');
const userById=id=>RAW.users.find(u=>u.id===id);
const linkOf=(t,sid)=>RAW.links.find(l=>l.trainerId===t&&l.studentId===sid);
function myLinks(){return S.me?RAW.links.filter(l=>l.studentId===S.me.id):[]}
function myTrainers(){return myLinks().filter(l=>l.status==='active').map(l=>{const u=userById(l.trainerId);return u&&{...u,link:l}}).filter(Boolean).sort((a,b)=>(a.name||'').localeCompare(b.name||''))}
function ctxT(){if(!S.me)return null;if(S.me.role==='trainer')return S.me.id;const ts=myTrainers();if(!ts.some(t=>t.id===S.ctxT))S.ctxT=ts[0]?ts[0].id:null;return S.ctxT}
function rescope(){['users','links','settings','logs'].forEach(c=>D[c]=RAW[c]);const t=ctxT();SCOPED.forEach(c=>D[c]=RAW[c].filter(x=>tidOf(x)===t))}
const tName=t=>(userById(t)||{}).name||'Profe';
const students=()=>RAW.links.filter(l=>l.trainerId===(S.me&&S.me.id)&&(l.status==='active'||l.status==='inactive')).map(l=>{const u=userById(l.studentId);return u&&{...u,active:l.status!=='inactive',fee:l.fee||(l.trainerId===LEGACY_T?u.fee:0),link:l}}).filter(Boolean).sort((a,b)=>(a.name||'').localeCompare(b.name||''));
const payId=(sid,m)=>ctxT()+'_'+sid+'_'+m;
const payOfT=(t,sid,m)=>RAW.payments.find(p=>tidOf(p)===t&&p.studentId===sid&&p.month===m);
const payOf=(sid,m)=>payOfT(ctxT(),sid,m);
const activeB=b=>b.status==='pending'||b.status==='confirmed';
const slotTaken=sl=>RAW.bookings.filter(b=>b.slotId===sl.id&&activeB(b)).length;
const byDT=(a,b)=>(a.date+a.time).localeCompare(b.date+b.time);
const validId=e=>/^[a-z0-9._\-~:@+]+$/.test(e);

const IC={
home:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 11l9-7 9 7"/><path d="M5 10v10h14V10"/></svg>',
book:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><rect x="3" y="5" width="18" height="16" rx="3"/><path d="M3 10h18M8 3v4M16 3v4M9 15l2 2 4-4"/></svg>',
cal:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><rect x="3" y="5" width="18" height="16" rx="3"/><path d="M3 10h18M8 3v4M16 3v4"/><circle cx="8" cy="15" r="1"/><circle cx="12" cy="15" r="1"/><circle cx="16" cy="15" r="1"/></svg>',
plan:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M6 4v16M18 4v16M3 8v8M21 8v8M6 12h12"/></svg>',
user:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="8" r="4"/><path d="M4 21c1-4 4-6 8-6s7 2 8 6"/></svg>',
users:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="9" cy="8" r="3.5"/><path d="M2 20c.8-3.5 3.5-5 7-5s6.2 1.5 7 5"/><path d="M16 4.5a3.5 3.5 0 010 7M18 15c2 .6 3.4 2.2 4 5"/></svg>',
pay:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><rect x="2" y="6" width="20" height="13" rx="3"/><path d="M2 10h20M6 15h4"/></svg>',
pen:'<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 20h4L19 9l-4-4L4 16z"/><path d="M14 6l4 4"/></svg>',
wa:'<svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor"><path d="M12 2a10 10 0 00-8.6 15.1L2 22l5-1.3A10 10 0 1012 2zm0 18.2a8.2 8.2 0 01-4.2-1.2l-.3-.2-3 .8.8-2.9-.2-.3A8.2 8.2 0 1112 20.2zm4.5-6.1c-.2-.1-1.5-.7-1.7-.8s-.4-.1-.6.1-.7.8-.8 1-.3.2-.5.1a6.7 6.7 0 01-3.3-2.9c-.3-.4.3-.4.7-1.3.1-.2 0-.3 0-.4l-.8-1.8c-.2-.5-.4-.4-.6-.4h-.5a1 1 0 00-.7.3 3 3 0 00-.9 2.2 5.2 5.2 0 001.1 2.7 11.9 11.9 0 004.6 4c1.7.7 2.4.8 3.2.7a2.8 2.8 0 001.8-1.3 2.3 2.3 0 00.2-1.3c-.1-.1-.3-.2-.5-.3z"/></svg>'
};

/* ---------- data ---------- */
function toast(t){const el=document.createElement('div');el.className='toast';el.textContent=t;document.body.appendChild(el);setTimeout(()=>el.remove(),2400)}
async function put(col,id,data){ntMine(col,id,data);if(NT.WATCH.includes(col)&&S.me)data={...data,_by:S.me.id};if(SCOPED.includes(col)&&!('trainerId' in data))data={...data,trainerId:ctxT()};if(col==='logs'&&!('trainerId' in data))data={...data,trainerId:S.me.role==='trainer'?S.me.id:null};try{await db.collection(col).doc(id).set(data);return true}catch(e){toast(e&&e.code==='quota_exceeded'?'Base de datos llena':'No se pudo guardar');console.error(e);return false}}
async function patch(col,id,data){ntMine(col,id,data);if(NT.WATCH.includes(col)&&S.me)data={...data,_by:S.me.id};try{await db.collection(col).doc(id).update(data);return true}catch(e){toast('No se pudo guardar');console.error(e);return false}}
async function del(col,id){ntMine(col,id);try{await db.collection(col).doc(id).delete();return true}catch(e){toast('No se pudo borrar');return false}}
const newId=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,7);

let pending=new Set(),slowT=null,unwatch=null,rT=null;
const softRender=()=>{if(rT)return;rT=requestAnimationFrame(()=>{rT=null;render()})};
function clearData(){NT.base={};if(unwatch){unwatch();unwatch=null}COLS.forEach(c=>{RAW[c]=[];D[c]=[]});clearTimeout(slowT);S.slow=false;S.err=null}
function subscribe(){
  clearData();pending=new Set(COLS);
  slowT=setTimeout(()=>{if(pending.size){S.slow=true;render()}},10000);
  unwatch=FB.watch(S.me.id,S.me.role,(c,docs,fromCache)=>{
    RAW[c]=docs;
    if(!fromCache)pending.delete(c);
    if(!pending.size){clearTimeout(slowT);S.slow=false}
    ntCheck(c);
    if(c==='users'&&S.me){const u=userById(S.me.id);if(u)S.me=u}
    softRender();
  },(c,e)=>{pending.delete(c);console.error(c,e);S.err='No se pudieron cargar los datos ('+(e.code||'error')+').';softRender()});
}
async function startSession(email){
  const u=await db.collection('users').doc(email).get().then(x=>x.exists?{id:x.id,...x.data()}:null).catch(e=>{console.error(e);return null});
  if(!u)return false;
  S.me=u;S.view='home';subscribe();render();ntPush();return true;
}
const authMsg=e=>({'auth/invalid-credential':'Email o contraseña incorrectos.','auth/wrong-password':'Email o contraseña incorrectos.','auth/user-not-found':'Email o contraseña incorrectos.','auth/invalid-email':'Ese email no es válido.','auth/email-already-in-use':'Ya existe una cuenta con ese email.','auth/weak-password':'La contraseña tiene que tener al menos 6 caracteres.','auth/too-many-requests':'Demasiados intentos. Probá de nuevo en un rato.','auth/network-request-failed':'Sin conexión. Revisá internet.','auth/popup-blocked':'El navegador bloqueó la ventana de Google. Permití ventanas emergentes y probá de nuevo.','auth/account-exists-with-different-credential':'Ese email ya tiene cuenta con contraseña. Entrá con tu email.','auth/unauthorized-domain':'Este sitio no está autorizado en Firebase.'}[e&&e.code]||'No se pudo completar. Probá de nuevo.');
async function createAccount(email,pass,u){
  S.registering=true;
  try{if(FB.email()!==email)await FB.signUp(email,pass)}catch(e){S.registering=false;return authMsg(e)}
  const ok=await put('users',email,u);S.registering=false;
  if(!ok)return 'No se pudo guardar tu perfil. Probá de nuevo.';
  S.me={id:email,...u};S.reg={};S.view='home';subscribe();render();return null;
}

/* ---------- session ---------- */
function saveSession(){}

/* ---------- notifications ---------- */
const NT={push:false,base:{},recent:new Map(),WATCH:['bookings','enrollments','changes','payments','links']};
const ntDef={on:true,turnos:true,pagos:true,vinculos:true,rec:60};
const ntPrefs=()=>({...ntDef,...((S.me&&S.me.notif)||{})});
const ntSupported=()=>'Notification' in window;
const ntPerm=()=>ntSupported()?Notification.permission:'unsupported';
function ntMine(c,id,d){NT.recent.set(c+'/'+id,{t:Date.now(),st:d&&d.status,paid:d&&d.paid})}
function ntWasMine(c,id,d){const r=NT.recent.get(c+'/'+id);return !!r&&Date.now()-r.t<15000&&(r.st===undefined||r.st===d.status)&&(r.paid===undefined||r.paid===d.paid)}
async function ntShow(title,body,tag){
  const p=ntPrefs();if(!p.on)return;
  if(document.visibilityState==='visible'){toast(title+(body?' · '+body:''));return}
  if(ntPerm()!=='granted'||NT.push)return;
  const o={body,tag:tag||undefined,icon:'icons/icon-192.png',badge:'icons/icon-192.png',lang:'es'};
  try{const r=navigator.serviceWorker&&await navigator.serviceWorker.getRegistration();if(r){await r.showNotification(title,o);return}}catch(e){}
  try{new Notification(title,o)}catch(e){}
}
function ntCheck(c){
  if(!NT.WATCH.includes(c)||pending.has(c))return;
  const cur=new Map(RAW[c].map(d=>[d.id,d])),prev=NT.base[c];
  NT.base[c]=cur;if(!prev||!S.me)return;
  const me=S.me.id,tr=S.me.role==='trainer',p=ntPrefs(),out=[];
  const nm=id=>{const u=userById(id);return u&&u.name?u.name.split(' ')[0]:'Alguien'};
  const when=d=>fShort(d.date)+' '+d.time;
  cur.forEach((d,id)=>{
    if(ntWasMine(c,id,d))return;
    const o=prev.get(id),was=o&&o.status,st=d.status,isNew=!o;
    if(c==='bookings'&&p.turnos){
      if(tr&&tidOf(d)===me){
        if(isNew&&st==='pending'&&!d.enrollmentId)out.push(['bk-new','Nueva reserva',nm(d.studentId)+' · '+when(d)]);
        else if(was&&activeB(o)&&st==='cancelled')out.push(['bk-can','Clase cancelada',nm(d.studentId)+' canceló '+when(d)]);
      }else if(!tr&&d.studentId===me){
        if(isNew&&st==='confirmed'&&d.assignedBy==='trainer')out.push(['bk-asg','Tu profe te asignó una clase',when(d)+' con '+tName(tidOf(d))]);
        else if(was==='pending'&&st==='confirmed'&&!d.enrollmentId)out.push(['bk-ok','Clase confirmada',when(d)+' con '+tName(tidOf(d))]);
        else if(was==='pending'&&st==='rejected'&&!d.enrollmentId)out.push(['bk-no','Reserva rechazada',when(d)]);
        else if(was==='confirmed'&&st==='cancelled')out.push(['bk-can','Se canceló tu clase',when(d)+' con '+tName(tidOf(d))]);
      }
    }
    if(c==='enrollments'&&p.turnos){
      const mo=d.month?fMonth(d.month):'';
      if(tr&&tidOf(d)===me&&isNew&&st==='pending')out.push(['en-new','Nuevo plan para confirmar',nm(d.studentId)+' · '+(d.classes||'')+' clases en '+mo]);
      if(!tr&&d.studentId===me&&was==='pending'&&st==='confirmed')out.push(['en-ok','Plan confirmado','Tu plan de '+mo+' con '+tName(tidOf(d))+' está confirmado']);
      if(!tr&&d.studentId===me&&was==='pending'&&st==='rejected')out.push(['en-no','Plan rechazado','Tu profe no pudo confirmar el plan de '+mo]);
    }
    if(c==='changes'&&p.turnos){
      if(tr&&tidOf(d)===me&&isNew&&st==='pending')out.push(['ch-new','Pedido de cambio de horario',nm(d.studentId)+' quiere pasar a '+fShort(d.newDate)+' '+d.newTime]);
      if(!tr&&d.studentId===me&&was==='pending'&&st==='approved')out.push(['ch-ok','Cambio de horario aprobado','Tu clase pasa a '+fShort(d.newDate)+' '+d.newTime]);
      if(!tr&&d.studentId===me&&was==='pending'&&st==='rejected')out.push(['ch-no','Cambio de horario rechazado','Tu clase queda en el horario original']);
    }
    if(c==='payments'&&p.pagos&&!tr&&d.studentId===me&&d.paid&&!(o&&o.paid))out.push(['pay','Pago registrado',tName(tidOf(d))+' registró tu pago de '+(d.month?fMonth(d.month):'')]);
    if(c==='links'&&p.vinculos){
      if(tr&&d.trainerId===me&&isNew&&st==='pending')out.push(['ln-new','Nueva solicitud',nm(d.studentId)+' quiere ser tu alumno']);
      if(!tr&&d.studentId===me&&st==='active'&&(was==='pending'||(isNew&&d.requestedBy==='trainer')))out.push(['ln-ok','Nuevo profe',tName(d.trainerId)+(isNew?' te sumó como alumno':' aceptó tu solicitud')]);
    }
  });
  const by={};out.forEach(x=>(by[x[0]]=by[x[0]]||[]).push(x));
  Object.values(by).forEach(g=>{if(g.length===1)ntShow(g[0][1],g[0][2],g[0][0]);else ntShow(g[0][1]+' ('+g.length+')',g.slice(0,3).map(x=>x[2]).join(' · ')+(g.length>3?'…':''),g[0][0])});
}
function ntRemind(){
  if(!S.me)return;const p=ntPrefs();if(!p.on||!p.rec)return;
  let done;try{done=JSON.parse(localStorage.getItem('treno_rem')||'[]')}catch(e){done=[]}
  const now=Date.now(),tr=S.me.role==='trainer';
  const list=(tr?RAW.bookings.filter(b=>tidOf(b)===S.me.id):RAW.bookings.filter(b=>b.studentId===S.me.id)).filter(b=>b.status==='confirmed');
  const due={};
  list.forEach(b=>{const t=new Date(b.date+'T'+b.time).getTime(),k=(tr?'t':'s')+b.date+b.time+(tr?'':tidOf(b));if(t-now>0&&t-now<=p.rec*60000&&!done.includes(k))(due[k]=due[k]||[]).push(b)});
  Object.entries(due).forEach(([k,bs])=>{done.push(k);const b=bs[0],mins=Math.round((new Date(b.date+'T'+b.time)-now)/60000);
    const inT=mins>=60?'en '+Math.round(mins/60)+' h':'en '+mins+' min';
    ntShow('Clase '+inT,tr?b.time+' · '+bs.length+' alumno'+(bs.length>1?'s':''):b.time+' con '+tName(tidOf(b)),'rem-'+k)});
  try{localStorage.setItem('treno_rem',JSON.stringify(done.slice(-200)))}catch(e){}
}
setInterval(ntRemind,30000);
function ntStatusLine(){const s=ntPerm(),p=ntPrefs();
  if(!p.on)return 'Desactivadas';
  if(s==='granted')return 'Activadas en este dispositivo';
  if(s==='denied')return 'Bloqueadas en este navegador';
  if(s==='unsupported')return 'Solo dentro de la app';
  return 'Falta activarlas en este dispositivo'}
function ntSheet(){
  const draw=()=>{const p=ntPrefs(),s=ntPerm(),tr=S.me.role==='trainer';
    const sw=(k,l,sub)=>'<label class="chk" style="align-items:center;margin-bottom:12px"><input type="checkbox" data-nk="'+k+'" '+(p[k]?'checked':'')+(p.on||k==='on'?'':' disabled')+'><span>'+l+(sub?'<br><span class="xs mut">'+sub+'</span>':'')+'</span></label>';
    let h='<h2>Notificaciones</h2><p class="mut sm" style="margin:6px 0 16px">'+ntStatusLine()+'</p>';
    if(p.on&&s==='default')h+='<button class="btn full" style="margin-bottom:14px" data-nt="perm">Activar en este dispositivo</button>';
    if(p.on&&s==='denied')h+='<p class="xs" style="color:var(--warn);margin:-6px 0 14px">Las bloqueaste para este sitio. Habilitalas desde la configuración del navegador (el candado al lado de la dirección) y volvé a abrir Treno.</p>';
    if(p.on&&s==='unsupported')h+='<p class="xs mut" style="margin:-6px 0 14px">Este navegador no muestra avisos del sistema; los vas a ver dentro de Treno. En iPhone, instalá Treno desde Compartir → Agregar a inicio para recibirlos.</p>';
    h+=sw('on','Recibir notificaciones')+
      sw('turnos',tr?'Reservas y pedidos':'Mis clases',tr?'Reservas nuevas, planes para confirmar, cancelaciones y cambios de horario':'Confirmaciones, clases asignadas, cancelaciones y cambios de horario')+
      (tr?'':sw('pagos','Pagos','Cuando tu profe registra un pago'))+
      sw('vinculos',tr?'Solicitudes de alumnos':'Profes','Cuando '+(tr?'alguien quiere ser tu alumno':'un profe te acepta o te suma'))+
      '<label class="f">Recordarme cada clase<select data-nk="rec"'+(p.on?'':' disabled')+'>'+[[0,'No recordar'],[30,'30 minutos antes'],[60,'1 hora antes'],[120,'2 horas antes'],[1440,'El día anterior']].map(([v,l])=>'<option value="'+v+'"'+(+p.rec===v?' selected':'')+'>'+l+'</option>').join('')+'</select></label>'+
      '<p class="xs mut" style="margin-bottom:14px">'+(NT.push?'Te llegan aunque Treno esté cerrada.':'Los avisos llegan mientras Treno esté abierta o en segundo plano.')+'</p><button class="btn g full" data-close>Listo</button>';
    document.getElementById('ntS').innerHTML=h};
  sheet('<div id="ntS"></div>');draw();
  const box=$sh.querySelector('.sheet');
  box.onchange=async e=>{const k=e.target.dataset.nk;if(!k)return;const v=k==='rec'?+e.target.value:e.target.checked;
    const n={...ntPrefs(),[k]:v};S.me={...S.me,notif:n};draw();
    if(k==='on'&&v&&ntPerm()==='default')await ntAsk(draw);
    if(k==='on'){if(v)ntPush();else{NT.push=false;FB.pushDisable&&FB.pushDisable()}}
    await patch('users',S.me.id,{notif:n})};
  box.onclick=async e=>{if(e.target.closest('[data-nt=perm]'))await ntAsk(draw)};
}
async function ntPush(){if(S.me&&ntPrefs().on&&ntPerm()==='granted'&&FB.pushEnable){try{NT.push=!!(await FB.pushEnable(S.me.id))}catch(e){console.warn('push',e)}}}
async function ntAsk(after){
  if(!ntSupported())return;
  try{const r=await Notification.requestPermission();if(r==='granted'){ntPush();toast('Notificaciones activadas');try{const g=navigator.serviceWorker&&await navigator.serviceWorker.getRegistration();g&&g.showNotification('Treno',{body:'Así te van a llegar los avisos.',icon:'icons/icon-192.png'})}catch(e){}}}catch(e){}
  after&&after();
}

/* ---------- render ---------- */
function render(){
  rescope();
  if(!db){$app.innerHTML='<div class="wrap"><div class="card"><h2>No se puede conectar</h2><p class="mut" style="margin-top:8px">No se pudo iniciar Firebase. Revisá los datos de firebase-config.js.</p></div></div>';return}
  if(!S.authReady){$app.innerHTML='<div class="tload" role="status" aria-label="Cargando Treno"><svg class="tl" width="96" height="96" viewBox="251 258 1000 1000" aria-hidden="true"><path pathLength="1" d="M616 1135 C615 1135 615 1134 616 1134 C617 1133 648 1034 674 945 C681 921 707 835 724 780 C728 765 735 742 739 730 C760 660 764 650 776 630 C789 608 809 586 826 572 C830 569 833 566 833 566 C833 565 834 565 834 565 C835 565 838 563 841 561 C868 543 901 531 934 528 C940 528 972 527 1005 527 C1071 527 1074 527 1090 521 C1109 514 1128 498 1139 480 C1143 472 1148 460 1161 414 C1168 392 1170 384 1169 383 C1168 380 937 381 916 383 C846 392 787 418 732 464 C720 474 690 503 691 504 C692 504 690 506 688 508 C682 514 666 536 658 549 C636 584 627 608 607 672 C588 735 582 756 572 788 C566 806 556 841 548 866 C541 890 530 927 524 948 C517 968 511 991 509 997 C507 1003 500 1026 493 1048 C469 1126 468 1132 468 1134 L467 1136 L542 1136 C586 1136 616 1136 616 1135 Z"/><path pathLength="1" d="M610 526 C610 526 615 518 621 510 C643 476 669 446 697 424 C702 419 707 415 708 414 C708 413 709 413 710 413 C710 413 712 412 714 410 C716 408 718 407 718 407 C718 407 724 403 731 398 C739 393 747 388 749 387 C751 386 753 384 753 383 C753 381 748 381 592 381 L432 382 L424 384 C396 392 370 413 360 439 C356 449 332 524 333 526 C333 527 607 528 610 526 Z"/><path pathLength="1" d="M696 1120 C726 1103 750 1074 759 1043 C763 1031 771 1004 780 973 C785 959 792 935 796 920 C801 905 809 878 814 860 C820 843 834 794 847 753 C860 712 872 672 874 666 C875 660 881 642 886 626 C896 592 896 592 886 597 C860 610 832 639 818 667 C808 688 810 680 760 845 C750 880 736 927 729 949 C722 971 710 1012 702 1040 C693 1068 684 1099 681 1108 C677 1121 676 1127 676 1127 C678 1128 689 1124 696 1120 Z"/></svg><div>Cargando Treno…</div></div>';return}
  if(!S.me){ if(S.authDrawn&&document.activeElement&&$app.contains(document.activeElement))return; renderAuth();return}
  S.authDrawn=false;
  const tr=S.me.role==='trainer';
  const tabs=tr?[['home','Hoy','home'],['students','Alumnos','users'],['agenda','Agenda','book'],['payments','Pagos','pay'],['plans','Planes','plan']]
               :[['home','Hoy','home'],['book','Reservar','book'],['cal','Calendario','cal'],['plans','Planes','plan'],['me','Perfil','user']];
  if(!tabs.some(t=>t[0]===S.view)&&S.view!=='student'&&S.view!=='assign')S.view='home';
  let body='';
  if(S.slow)body+='<div class="pill warn" style="margin-bottom:12px">Conexión lenta: los datos pueden estar desactualizados</div>';
  if(S.err)body+='<div class="err">'+esc(S.err)+'</div>';
  body+=(tr?TV:SV)[S.view]();
  const badge={};
  if(tr){badge.students=RAW.links.filter(l=>l.trainerId===S.me.id&&l.status==='pending').length;const pe=new Set(D.enrollments.filter(e=>e.status==='pending').map(e=>e.id));badge.agenda=pe.size+D.bookings.filter(b=>b.status==='pending'&&b.date>=today()&&!pe.has(b.enrollmentId)).length+D.changes.filter(c=>c.status==='pending').length}
  $app.innerHTML='<div class="wrap app">'+body+'</div><nav class="nav"><div class="in">'+tabs.map(t=>'<button data-tab="'+t[0]+'" class="'+(S.view===t[0]||(t[0]==='students'&&(S.view==='student'||S.view==='assign'))?'on':'')+'">'+IC[t[2]]+t[1]+(badge[t[0]]?'<span class="badge">'+badge[t[0]]+'</span>':'')+'</button>').join('')+'</div></nav>';
}
function top(title,sub){
  return '<div class="top"><div><div class="hello">'+esc(sub||'')+'</div><h1>'+title+'</h1></div><div class="av" data-act="logoutAsk" title="Cuenta">'+esc(initials(S.me.name))+'</div></div>';
}

/* ---------- auth ---------- */
function renderAuth(){
  S.authDrawn=true;
  const logo='<div class="logo"><svg class="tm" width="40" height="40" viewBox="251 258 1000 1000" aria-hidden="true"><path fill="currentColor" d="M610 526 C610 526 615 518 621 510 C643 476 669 446 697 424 C702 419 707 415 708 414 C708 413 709 413 710 413 C710 413 712 412 714 410 C716 408 718 407 718 407 C718 407 724 403 731 398 C739 393 747 388 749 387 C751 386 753 384 753 383 C753 381 748 381 592 381 L432 382 L424 384 C396 392 370 413 360 439 C356 449 332 524 333 526 C333 527 607 528 610 526 Z M616 1135 C615 1135 615 1134 616 1134 C617 1133 648 1034 674 945 C681 921 707 835 724 780 C728 765 735 742 739 730 C760 660 764 650 776 630 C789 608 809 586 826 572 C830 569 833 566 833 566 C833 565 834 565 834 565 C835 565 838 563 841 561 C868 543 901 531 934 528 C940 528 972 527 1005 527 C1071 527 1074 527 1090 521 C1109 514 1128 498 1139 480 C1143 472 1148 460 1161 414 C1168 392 1170 384 1169 383 C1168 380 937 381 916 383 C846 392 787 418 732 464 C720 474 690 503 691 504 C692 504 690 506 688 508 C682 514 666 536 658 549 C636 584 627 608 607 672 C588 735 582 756 572 788 C566 806 556 841 548 866 C541 890 530 927 524 948 C517 968 511 991 509 997 C507 1003 500 1026 493 1048 C469 1126 468 1132 468 1134 L467 1136 L542 1136 C586 1136 616 1136 616 1135 Z M696 1120 C726 1103 750 1074 759 1043 C763 1031 771 1004 780 973 C785 959 792 935 796 920 C801 905 809 878 814 860 C820 843 834 794 847 753 C860 712 872 672 874 666 C875 660 881 642 886 626 C896 592 896 592 886 597 C860 610 832 639 818 667 C808 688 810 680 760 845 C750 880 736 927 729 949 C722 971 710 1012 702 1040 C693 1068 684 1099 681 1108 C677 1121 676 1127 676 1127 C678 1128 689 1124 696 1120 Z"/></svg><b>Treno</b></div>';
  if(S.authMode==='login'){
    $app.innerHTML='<div class="wrap auth">'+logo+'<h1>Tu entrenamiento,<br>con tus profes y por tu cuenta</h1><p class="mut" style="margin:10px 0 22px">Clases, pagos, rutinas, tu racha y todo lo que entrenás en un solo lugar.</p>'+
    '<button type="button" class="btn g full gbtn" data-act="google"><svg width="18" height="18" viewBox="0 0 48 48"><path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z"/><path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"/><path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-7.9l-6.5 5C9.5 39.6 16.2 44 24 44z"/><path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z"/></svg>Continuar con Google</button><div class="or"><span>o con tu email</span></div>'+
    '<form id="loginF" class="card"><div id="lerr" class="err" hidden></div><label class="f">Email<input id="lEmail" type="email" autocomplete="username" required></label><label class="f">Contraseña<input id="lPass" type="password" autocomplete="current-password" required></label><button class="btn full">Ingresar</button><button type="button" class="btn g sm full" style="margin-top:10px" data-act="forgot">Olvidé mi contraseña</button></form>'+
    '<button class="btn g full" data-act="goReg">Crear cuenta</button>'+
    '<p class="mut xs" style="text-align:center;margin-top:18px"><a href="privacidad.html" style="color:inherit">Privacidad</a> · <a href="terminos.html" style="color:inherit">Términos</a></p>'+
    '</div>';
    return;
  }
  const r=S.reg;
  if(S.regStep===1){
    $app.innerHTML='<div class="wrap auth">'+logo+'<div class="pill acc" style="align-self:flex-start;margin-bottom:10px">'+(r.role==='trainer'?'Cuenta de profe':'Paso 1 de 2')+'</div><h1>Creá tu cuenta</h1><p class="mut" style="margin:8px 0 14px">¿Cómo vas a usar Treno?</p><div class="seg"><button type="button" data-act="regRole" data-r="student" class="'+(r.role!=='trainer'?'on':'')+'">Entreno</button><button type="button" data-act="regRole" data-r="trainer" class="'+(r.role==='trainer'?'on':'')+'">Soy profe</button></div>'+
    '<form id="reg1" class="card"><div id="rerr" class="err" hidden></div>'+
    '<label class="f">Nombre y apellido<input id="rName" required value="'+esc(r.name)+'"></label>'+
    '<label class="f">Email<input id="rEmail" type="email" required value="'+esc(r.email)+'"'+(r.linked?' readonly':'')+'></label>'+
    '<label class="f">WhatsApp (código de área sin 0 y sin 15)'+telIn('rWa',r.whatsapp,'',1)+'</label>'+
    (r.linked?'':'<label class="f">Contraseña<input id="rPass" type="password" minlength="6" required autocomplete="new-password"></label>')+
    '<label class="chk"><input type="checkbox" required><span>Acepto los <a href="terminos.html" target="_blank" style="color:var(--acc)">términos</a> y la <a href="privacidad.html" target="_blank" style="color:var(--acc)">política de privacidad</a>.</span></label>'+(r.role==='trainer'?'<label class="f">Qué das (opcional)<input id="rBio" placeholder="Ej. Funcional y running" value="'+esc(r.bio)+'"></label><button class="btn full">Crear cuenta de profe</button>':'<button class="btn full">Siguiente: ficha médica</button>')+'</form><button class="btn g full" data-act="goLogin">Ya tengo cuenta</button></div>';
  }else{
    $app.innerHTML='<div class="wrap auth" style="justify-content:flex-start">'+logo+'<div class="pill acc" style="align-self:flex-start;margin-bottom:10px">Paso 2 de 2</div><h1>Ficha médica</h1><p class="mut" style="margin:8px 0 18px">Tu entrenador la usa para cuidarte. Completá con la verdad.</p>'+
    '<form id="reg2" class="card"><div id="rerr" class="err" hidden></div>'+medFields({})+
    '<label class="chk"><input type="checkbox" id="mDecl" required><span>Declaro que los datos son verdaderos, presto mi consentimiento expreso para que Treno guarde esta información de salud y la compartan solo los profes que yo acepte, y voy a informar cualquier cambio.</span></label>'+
    '<div class="grid2"><button type="button" class="btn g" data-act="regBack">Atrás</button><button class="btn">Crear cuenta</button></div></form></div>';
  }
}
function medFields(m){
  return '<div class="grid2"><label class="f">Fecha de nacimiento<input id="mBirth" type="date" value="'+esc(m.birth)+'" required></label><label class="f">Peso (kg)<input id="mWeight" inputmode="decimal" value="'+esc(m.weight)+'"></label></div>'+
  '<div class="grid2"><label class="f">Altura (cm)<input id="mHeight" inputmode="numeric" value="'+esc(m.height)+'"></label><label class="f">Grupo sanguíneo<input id="mBlood" value="'+esc(m.blood)+'" placeholder="Ej. 0+"></label></div>'+
  '<label class="f">Obra social / prepaga<input id="mIns" value="'+esc(m.insurance)+'"></label>'+
  '<label class="f">Enfermedades o condiciones (cardíacas, presión, diabetes, asma…)<textarea id="mCond">'+esc(m.conditions)+'</textarea></label>'+
  '<label class="f">Lesiones u operaciones<textarea id="mInj">'+esc(m.injuries)+'</textarea></label>'+
  '<label class="f">Medicación actual<input id="mMeds" value="'+esc(m.meds)+'"></label>'+
  '<label class="f">Alergias<input id="mAll" value="'+esc(m.allergies)+'"></label>'+
  '<div class="grid2"><label class="f">Contacto de emergencia<input id="mEName" value="'+esc(m.emName)+'" required></label><label class="f">Teléfono emergencia'+telIn('mEPhone',m.emPhone,'11 5555 0000',1)+'</label></div>'+
  '<label class="chk"><input type="checkbox" id="mApto" '+(m.apto?'checked':'')+'><span>Tengo apto físico (certificado médico) vigente</span></label>';
}
function readMed(){const g=id=>document.getElementById(id);return{birth:g('mBirth').value,weight:g('mWeight').value.trim(),height:g('mHeight').value.trim(),blood:g('mBlood').value.trim(),insurance:g('mIns').value.trim(),conditions:g('mCond').value.trim(),injuries:g('mInj').value.trim(),meds:g('mMeds').value.trim(),allergies:g('mAll').value.trim(),emName:g('mEName').value.trim(),emPhone:telVal('mEPhone'),apto:g('mApto').checked,updatedAt:new Date().toISOString()}}

/* ---------- student views ---------- */
const myB=()=>D.bookings.filter(b=>b.studentId===S.me.id);
const myAllB=()=>RAW.bookings.filter(b=>b.studentId===S.me.id);
const myPlans=()=>{const ts=new Set(myTrainers().map(t=>t.id));return RAW.plans.filter(p=>ts.has(tidOf(p))&&(p.studentId===S.me.id||p.studentId==='all'))};
function ctxPicker(label){const ts=myTrainers();if(!ts.length)return '';const c=ctxT();
  return '<div class="ctx"><span class="xs mut">'+(label||'Profe')+'</span><div class="chips">'+ts.map(t=>'<span class="chip'+(t.id===c?' on':'')+'" data-act="setCtx" data-id="'+esc(t.id)+'">'+esc(t.name)+'</span>').join('')+'</div></div>'}
function noTrainerCard(msg){return '<div class="card"><h3>Todavía no tenés profe</h3><p class="mut sm" style="margin:6px 0 12px">'+(msg||'Vinculate con tu profe para reservar clases, ver tus planes y tus pagos.')+'</p><button class="btn sm" data-act="addTrainer">Agregar profe</button></div>'}
const SV={
home(){
  const t=today(),me=S.me,mk=monthKey(),ts=myTrainers();
  const all=myAllB();
  const tb=all.filter(b=>b.date===t&&activeB(b)).sort(byDT);
  const next=all.filter(b=>b.date>t&&activeB(b)).sort(byDT)[0];
  const todayPlan=myPlans().find(p=>p.date===t);
  let h=top('Hola, '+esc((me.name||'').split(' ')[0]),fDate(t));
  if(tb.length){
    const b=tb[0];
    h+='<div class="card hero"><div class="between"><span class="mut sm">Hoy entrenás</span>'+statusPill(b.status)+'</div><div class="big" style="margin:10px 0 6px">'+esc(b.time)+'</div><p class="mut sm">con <b style="color:var(--ink)">'+esc(tName(tidOf(b)))+'</b> · '+(b.status==='confirmed'?'confirmado':'esperando confirmación')+'</p>'+
    (tb.length>1?'<p class="sm" style="margin-top:6px">También: '+tb.slice(1).map(x=>esc(x.time)+' con '+esc(tName(tidOf(x)))).join(', ')+'</p>':'')+
    '<div class="row" style="margin-top:14px">'+(b.status==='confirmed'?'<button class="btn sm g" data-act="askChange" data-id="'+b.id+'">Pedir cambio de horario</button>':'')+changeBadge(b)+'</div></div>';
  }else{
    h+='<div class="card"><span class="mut sm">Hoy</span><h2 style="margin:6px 0 4px">No tenés clase hoy</h2>'+(next?'<p class="mut">Próxima: <b style="color:var(--ink)">'+esc(relDay(next.date))+' a las '+esc(next.time)+'</b> con '+esc(tName(tidOf(next)))+'</p>':'<p class="mut">No tenés clases reservadas.</p>')+'<div class="row" style="margin-top:14px">'+(ts.length?'<button class="btn sm" data-tab="book">Reservar clase</button>':'')+'<button class="btn sm g" data-act="day" data-d="'+t+'" data-s="'+esc(me.id)+'">+ Entrenamiento personal</button></div></div>';
  }
  h+=streakCard(me.id);
  if(!ts.length)h+=noTrainerCard('Podés usar Treno solo para registrar tus entrenamientos. Si entrenás con un profe, vinculate para reservar clases y ver tus pagos.');
  ts.forEach(tr=>{const pay=payOfT(tr.id,me.id,mk),x=expectedForT(tr.id,me,mk);
    h+='<div class="card"><div class="between"><div><span class="mut sm">Cuota de '+fMonth(mk)+' · '+esc(tr.name)+'</span><h3 style="margin-top:4px">'+(pay&&pay.paid?'Pagada':'Pendiente')+'</h3></div>'+(pay&&pay.paid?'<span class="pill ok"><span class="dot"></span>Al día</span>':'<span class="pill warn"><span class="dot"></span>Sin pagar</span>')+'</div>'+
    (pay&&pay.paid?'<p class="mut sm" style="margin-top:6px">Registrado el '+esc(fShort(pay.paidAt||t))+(pay.amount?' · '+money(pay.amount):'')+'</p>':x?'<p class="sm" style="margin-top:6px">A abonar <b>'+money(x.amount)+'</b> <span class="mut">· '+esc(x.detail)+'</span></p>':'<p class="mut sm" style="margin-top:6px">Todavía no armaste tu plan del mes.</p><button class="btn sm" style="margin-top:10px" data-act="setCtx" data-id="'+esc(tr.id)+'" data-go="book">Armar mi plan</button>')+
    (tr.whatsapp?'<a class="btn sm wa" style="margin-top:12px" target="_blank" rel="noopener" href="'+esc(waLink(tr.whatsapp,'Hola '+(tr.name||'')+', soy '+me.name))+'">'+IC.wa+'Escribirle</a>':'')+'</div>'});
  if(todayPlan)h+='<div class="card"><span class="pill blue">Plan para hoy · '+esc(tName(tidOf(todayPlan)))+'</span><h3 style="margin:10px 0 8px">'+esc(todayPlan.title)+'</h3><button class="btn sm g" data-act="openPlan" data-id="'+todayPlan.id+'">Ver rutina</button></div>';
  const lastLogs=RAW.logs.filter(l=>l.studentId===me.id).sort((a,b)=>b.date.localeCompare(a.date)).slice(0,4);
  h+='<div class="sec">Últimos entrenamientos</div><div class="card list">'+(lastLogs.length?lastLogs.map(l=>logItem(l)).join(''):'<div class="empty">Todavía no hay entrenamientos cargados.</div>')+'<button class="btn sm g" style="margin-top:10px" data-act="day" data-d="'+t+'" data-s="'+esc(me.id)+'">+ Registrar entrenamiento personal</button></div>';
  return h;
},
book(){
  const t=today(),mine=myB();
  const up=mine.filter(b=>b.date>=t&&b.status!=='cancelled'&&b.status!=='rejected').sort(byDT);
  let h=top('Reservar','Armá tu mes de entrenamiento');
  if(!ctxT())return h+noTrainerCard();
  h+=ctxPicker('Reservar con');
  h+='<div class="seg"><button data-act="bkMode" data-m="month" class="'+(S.bookMode!=='week'?'on':'')+'">Plan mensual</button><button data-act="bkMode" data-m="week" class="'+(S.bookMode==='week'?'on':'')+'">Grilla semanal</button></div>';
  h+=S.bookMode==='week'?weekView():monthPlanView();
  h+=pricesCard();
  h+='<div class="sec">Mis próximas clases</div>'+(up.length?up.slice(0,12).map(b=>'<div class="slot"><div><div class="t">'+esc(b.time)+'</div><div class="sm mut">'+esc(relDay(b.date))+'</div></div><div style="text-align:right" class="stack">'+statusPill(b.status)+changeBadge(b)+'<div class="row" style="justify-content:flex-end">'+(b.status==='confirmed'&&!pendingChange(b)?'<button class="btn sm g" data-act="askChange" data-id="'+b.id+'">Cambiar hora</button>':'')+'<button class="btn sm w" data-act="cancelB" data-id="'+b.id+'">Cancelar</button></div></div></div>').join('')+(up.length>12?'<p class="mut sm">Y '+(up.length-12)+' clases más.</p>':''):'<div class="card empty">No tenés reservas próximas.</div>');
  return h;
},
cal(){return top('Calendario','Lo que entrenaste')+calendarBlock(S.me.id)},
plans(){
  const t=today(),ps=myPlans().sort((a,b)=>(a.date||'9').localeCompare(b.date||'9'));
  const up=ps.filter(p=>!p.date||p.date>=t),past=ps.filter(p=>p.date&&p.date<t).reverse();
  let h=top('Planes','Rutinas de tus profes');
  if(!myTrainers().length)h+=noTrainerCard();
  h+=up.length?up.map(planCard).join(''):'<div class="card empty">No hay planes cargados por ahora.</div>';
  if(past.length)h+='<div class="sec">Anteriores</div>'+past.map(planCard).join('');
  return h;
},
me(){
  const m=S.me.medical||{},mk=monthKey();
  let h=top('Perfil',S.me.email);
  h+='<div class="card"><h3>'+esc(S.me.name)+'</h3><p class="mut sm" style="margin-top:4px">'+esc(S.me.email)+' · WhatsApp '+esc(S.me.whatsapp)+'</p><button class="btn sm g" style="margin-top:12px" data-act="editMe">Editar datos</button></div>';
  h+='<div class="card"><div class="between"><h3>Ficha médica</h3><button class="btn sm g" data-act="editMed">Editar</button></div>'+medView(m)+'</div>';
  const ls=myLinks().filter(l=>l.status!=='rejected');
  h+='<div class="card"><div class="between"><div><h3>Notificaciones</h3><p class="mut sm" style="margin-top:4px">'+ntStatusLine()+'</p></div><button class="btn sm g" data-act="ntOpen">Configurar</button></div></div>';
  h+='<div class="card"><div class="between"><h3>Mis profes</h3><button class="btn sm" data-act="addTrainer">+ Agregar</button></div><div class="list" style="margin-top:8px">'+(ls.length?ls.map(l=>{const u=userById(l.trainerId)||{};return '<div class="item"><div class="av">'+esc(initials(u.name))+'</div><div class="grow"><b>'+esc(u.name||l.trainerId)+'</b><div class="xs mut">'+(l.status==='pending'?'Solicitud enviada':l.status==='inactive'?'Inactivo':'Vinculado')+'</div></div>'+(u.whatsapp?'<a class="btn sm wa" aria-label="WhatsApp" target="_blank" rel="noopener" href="'+esc(waLink(u.whatsapp))+'">'+IC.wa+'</a>':'')+'<button class="btn sm w" data-act="unlinkTrainer" data-id="'+esc(l.id)+'">'+(l.status==='pending'?'Cancelar':'Desvincular')+'</button></div>'}).join(''):'<div class="empty">Sin profes vinculados.</div>')+'</div></div>';
  const cl=linkOf(ctxT(),S.me.id),since=cl&&cl.createdAt?cl.createdAt.slice(0,7):'';
  const hist=[0,1,2,3,4,5].map(i=>shiftMonth(mk,-i)).filter((k,i)=>!i||!since||k>=since);
  if(ctxT())h+='<div class="card"><h3 style="margin-bottom:8px">Historial de pagos</h3>'+ctxPicker()+'<div class="list">'+hist.map(k=>{const p=payOf(S.me.id,k);return '<div class="item"><span class="grow">'+fMonth(k)+'</span>'+(p&&p.paid?'<span class="pill ok">Pagado</span>':'<span class="pill warn">Pendiente</span>')+'</div>'}).join('')+'</div></div>';
  h+='<button class="btn g full" data-act="logout">Cerrar sesión</button>';
  return h;
}
};

function statusPill(s){return {pending:'<span class="pill warn"><span class="dot"></span>Pendiente</span>',confirmed:'<span class="pill ok"><span class="dot"></span>Confirmada</span>',rejected:'<span class="pill">Rechazada</span>',cancelled:'<span class="pill">Cancelada</span>'}[s]||''}
const pendingChange=b=>RAW.changes.find(c=>c.bookingId===b.id&&c.status==='pending');
function changeBadge(b){const c=pendingChange(b);return c?'<span class="pill blue">Cambio pedido: '+esc(fShort(c.newDate))+' '+esc(c.newTime)+'</span>':''}
function logItem(l,extra){const P=isPersonal(l);return '<div class="item"><div class="grow"><div class="sm mut">'+esc(fDate(l.date))+' · '+(P?'<span style="color:var(--vio)">Personal'+(l.kind?' · '+esc(l.kind):'')+(l.minutes?' · '+esc(l.minutes)+' min':'')+'</span>':'Clase con '+esc(tName(tidOf(l))))+'</div><div class="chips" style="margin-top:6px">'+(l.groups||[]).map(g=>'<span class="tag">'+esc(g)+'</span>').join('')+'</div>'+(l.notes?'<p class="sm" style="margin-top:6px">'+esc(l.notes)+'</p>':'')+'</div>'+(extra||'')+'</div>'}
function planCard(p){
  const ex=(p.exercises||'').split('\n').filter(x=>x.trim());
  const tr=S.me.role==='trainer',st=p.studentId==='all'?'Todos los alumnos':(userById(p.studentId)||{}).name||'Alumno';
  return '<div class="card"><div class="between"><span class="pill blue">'+(p.date?esc(relDay(p.date)):'Sin fecha')+'</span>'+(tr?'<span class="xs mut">'+esc(st)+'</span>':'<span class="xs mut">'+esc(tName(tidOf(p)))+'</span>')+'</div><h3 style="margin:10px 0 6px">'+esc(p.title)+'</h3>'+
  '<div>'+ex.map((x,i)=>'<div class="ex"><span>'+(i+1)+'</span><span>'+esc(x)+'</span></div>').join('')+'</div>'+(p.notes?'<p class="mut sm" style="margin-top:8px">'+esc(p.notes)+'</p>':'')+
  (tr?'<div class="row" style="margin-top:12px"><button class="btn sm g" data-act="editPlan" data-id="'+p.id+'">Editar</button><button class="btn sm w" data-act="delPlan" data-id="'+p.id+'">Borrar</button></div>':'')+'</div>';
}
function medView(m){
  const rows=[['Nacimiento',m.birth?fShort(m.birth)+'/'+m.birth.slice(0,4):''],['Peso / altura',(m.weight?m.weight+' kg':'')+(m.height?' · '+m.height+' cm':'')],['Grupo sanguíneo',m.blood],['Obra social',m.insurance],['Condiciones',m.conditions],['Lesiones',m.injuries],['Medicación',m.meds],['Alergias',m.allergies],['Emergencia',(m.emName||'')+(m.emPhone?' · '+m.emPhone:'')],['Apto físico',m.apto?'Sí':'No informado']];
  return '<div class="list" style="margin-top:8px">'+rows.map(r=>'<div class="item" style="align-items:flex-start"><span class="mut sm" style="width:130px;flex:none">'+r[0]+'</span><span class="grow sm">'+(esc(r[1])||'<span class="mut">—</span>')+'</span></div>').join('')+'</div>';
}
function calendarBlock(sid){
  const mk=S.calMonth||monthKey();
  const [y,m]=mk.split('-').map(Number);
  const first=new Date(y,m-1,1),days=new Date(y,m,0).getDate(),off=(first.getDay()+6)%7;
  const logs=RAW.logs.filter(l=>l.studentId===sid);
  const bk=(S.me.role==='trainer'?D:RAW).bookings.filter(b=>b.studentId===sid&&b.status==='confirmed');
  const t=today(),sel=S.calDay&&S.calDay.startsWith(mk)?S.calDay:(mk===monthKey()?t:null);
  let cells=['L','M','M','J','V','S','D'].map(x=>'<div class="h">'+x+'</div>').join('');
  for(let i=0;i<off;i++)cells+='<div class="d x"></div>';
  for(let d=1;d<=days;d++){
    const ds=mk+'-'+String(d).padStart(2,'0'),dl=logs.filter(l=>l.date===ds),hasC=dl.some(l=>!isPersonal(l)),hasP=dl.some(isPersonal),has=dl.length>0,hasB=bk.some(b=>b.date===ds);
    cells+='<div class="d'+(hasC?' has':hasP?' pers':'')+(ds===t?' today':'')+(ds===sel?' sel':'')+'" data-act="calDay" data-d="'+ds+'">'+d+'<span class="m">'+(hasC?'<i></i>':'')+(hasP?'<i class="p"></i>':'')+(hasB&&!has?'<i class="b"></i>':'')+'</span><span class="dt">'+esc([...new Set(dl.flatMap(l=>isPersonal(l)&&l.kind?[l.kind,...(l.groups||[])]:(l.groups||[])))].slice(0,3).join(', ')||bk.filter(b=>b.date===ds).map(b=>b.time).join(' '))+'</span></div>';
  }
  const ml=logs.filter(l=>l.date.startsWith(mk));
  const cnt={};ml.forEach(l=>(l.groups||[]).forEach(g=>cnt[g]=(cnt[g]||0)+1));
  const top3=Object.entries(cnt).sort((a,b)=>b[1]-a[1]);
  return '<div class="card wide"><div class="between" style="margin-bottom:12px"><button class="btn sm g" data-act="calNav" data-n="-1" aria-label="Mes anterior">‹</button><h3>'+fMonth(mk)+'</h3><button class="btn sm g" data-act="calNav" data-n="1" aria-label="Mes siguiente">›</button></div><div class="cal">'+cells+'</div>'+
  '<div class="row xs mut" style="margin-top:12px"><span class="row" style="gap:5px"><i class="dot" style="color:var(--acc)"></i>Clase</span><span class="row" style="gap:5px"><i class="dot" style="color:var(--vio)"></i>Personal</span><span class="row" style="gap:5px"><i class="dot" style="color:var(--blue)"></i>Clase reservada</span><span>Tocá un día para ver el detalle</span></div></div>'+dayCard(sel,sid)+
  '<div class="card"><div class="between"><h3>'+ml.length+' entrenamiento'+(ml.length===1?'':'s')+' en '+MON[m-1]+'</h3></div><p class="xs mut" style="margin-top:4px">'+ml.filter(l=>!isPersonal(l)).length+' con profe · <span style="color:var(--vio)">'+(n=>n+' personal'+(n===1?'':'es'))(ml.filter(isPersonal).length)+'</span></p>'+(top3.length?'<div style="margin-top:12px">'+top3.map(([g,n])=>'<div class="between sm" style="margin-bottom:6px"><span style="width:110px">'+esc(g)+'</span><span class="grow" style="flex:1;height:8px;border-radius:4px;background:var(--s2);overflow:hidden"><span style="display:block;height:100%;width:'+(n/top3[0][1]*100)+'%;background:var(--acc)"></span></span><span style="width:24px;text-align:right">'+n+'</span></div>').join('')+'</div>':'<p class="mut sm" style="margin-top:6px">Sin cargas este mes.</p>')+
  '<button class="btn full" style="margin-top:14px" data-act="day" data-d="'+t+'" data-s="'+esc(sid)+'">'+(S.me.role==='trainer'?'Cargar clase de hoy':'+ Registrar entrenamiento de hoy')+'</button></div>';
}

/* ---------- pricing ---------- */
const DEF_TIERS=[{over:0,solo:25000,duo:20000},{over:4,solo:20000,duo:15000},{over:8,solo:18000,duo:12500},{over:12,solo:15000,duo:12500}];
const money=n=>'$'+Math.round(Number(n)||0).toLocaleString('es-AR');
function prices(){const t=ctxT();const p=D.settings.find(x=>x.id==='prices_'+t)||(t===LEGACY_T&&D.settings.find(x=>x.id==='prices'))||{};
  if(Array.isArray(p.tiers)&&p.tiers.length)return p.tiers.slice().sort((a,b)=>a.over-b.over);
  if(Array.isArray(p.solo))return DEF_TIERS.map((t,i)=>({over:t.over,solo:p.solo[Math.min(i,p.solo.length-1)]||t.solo,duo:(p.duo||[])[Math.min(i,(p.duo||[]).length-1)]||t.duo}));
  return DEF_TIERS}
function tierIdx(n){const t=prices();let i=0;t.forEach((x,k)=>{if(n>x.over)i=k});return i}
function pricePer(n,duo){if(!n)return 0;const t=prices()[tierIdx(n)];return duo?t.duo:t.solo}
const offPct=v=>{const base=prices()[0].solo;return base?Math.round((1-v/base)*100):0};
const offTag=v=>{const o=offPct(v);return o>0?' <span class="off">-'+o+'%</span>':''};
const tierName=(t,i)=>i===0?'Hasta '+(prices()[1]?prices()[1].over:'∞')+' clases':'Más de '+t.over+' clases';
function nextTierHint(n,duo){const t=prices(),i=tierIdx(n);if(!n||i>=t.length-1)return '';const need=t[i+1].over+1-n;return 'Con '+need+' clase'+(need>1?'s':'')+' más en el mes, cada clase pasa a '+money(duo?t[i+1].duo:t[i+1].solo)+'.'}
function pricesCard(){
  const t=prices();
  const rows=t.map((x,i)=>'<tr><td class="mut">'+tierName(x,i)+(i===0?' <span class="xs">(base)</span>':'')+'</td><td>'+money(x.solo)+offTag(x.solo)+'</td><td>'+money(x.duo)+offTag(x.duo)+'</td></tr>').join('');
  return '<div class="card"><div class="between"><h3>Precios por clase</h3>'+(S.me.role==='trainer'?'<button class="btn sm g" data-act="editPrices">Editar</button>':'')+'</div><p class="mut xs" style="margin:4px 0 10px">El precio de cada clase baja según cuántas clases tengas en el mes. La cuota es la cantidad de clases por ese precio. El % off es contra el precio base.</p>'+
  '<div class="scroll"><table class="pt"><thead><tr><th>Clases en el mes</th><th>Solo</th><th>Compartida <span class="mut xs">c/u</span></th></tr></thead><tbody>'+rows+'</tbody></table></div></div>';
}
const enrollOfT=(t,sid,mk)=>RAW.enrollments.find(e=>tidOf(e)===t&&e.studentId===sid&&e.month===mk&&e.status!=='cancelled'&&e.status!=='rejected');
const enrollOf=(sid,mk)=>enrollOfT(ctxT(),sid,mk);
function expectedForT(t,u,mk){const e=enrollOfT(t,u.id,mk);if(e)return{amount:e.total,detail:e.classes+' clases × '+money(e.pricePerClass)+(e.companion?' (compartida)':'')};const l=linkOf(t,u.id)||{},fee=l.fee||(t===LEGACY_T?u.fee:0);return fee?{amount:fee,detail:'Cuota fija'}:null}
function expectedFor(u,mk){return expectedForT(ctxT(),u,mk)}
const WD=[1,2,3,4,5,6,0];
const dowOf=s=>new Date(s+'T12:00').getDay();
function patternLabel(pat){const byT={};(pat||[]).forEach(p=>(byT[p.time]=byT[p.time]||[]).push(p.dow));return Object.entries(byT).sort().map(([t,ds])=>ds.sort((a,b)=>WD.indexOf(a)-WD.indexOf(b)).map(d=>DOW[d]).join(', ')+' '+t).join(' · ')}

/* ---------- weekly grid ---------- */
const nowHM=()=>new Date().toTimeString().slice(0,5);
const isFuture=s=>s.date>today()||(s.date===today()&&s.time>nowHM());
function gridTable(cols,times,cell){
  return '<div class="scroll"><table class="wg"><thead><tr><th></th>'+cols.map(c=>'<th>'+c.head+'</th>').join('')+'</tr></thead><tbody>'+times.map(tm=>'<tr><th class="tm">'+esc(tm)+'</th>'+cols.map(c=>'<td>'+cell(c,tm)+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>';
}
function weekView(){
  const ws=S.wk||weekStart(today()),we=addDays(ws,6),mine=myB();
  const slots=D.slots.filter(s=>s.date>=ws&&s.date<=we);
  const times=[...new Set(slots.map(s=>s.time))].sort();
  const cols=[0,1,2,3,4,5,6].map(i=>addDays(ws,i)).filter((d,i)=>i<5||slots.some(s=>s.date===d)).map(d=>({d,head:DOW[dowOf(d)]+'<br><span class="'+(d===today()?'acc':'mut')+'">'+(+d.slice(8))+'</span>'}));
  let h='<div class="card wide"><div class="between" style="margin-bottom:12px"><button class="btn sm g" data-act="wkNav" data-n="-1" aria-label="Semana anterior" '+(ws<=weekStart(today())?'disabled':'')+'>‹</button><h3>'+(+ws.slice(8))+' '+MON[+ws.slice(5,7)-1].slice(0,3)+' – '+(+we.slice(8))+' '+MON[+we.slice(5,7)-1].slice(0,3)+'</h3><button class="btn sm g" data-act="wkNav" data-n="1" aria-label="Semana siguiente">›</button></div>';
  if(!times.length)return h+'<div class="empty">No hay horarios publicados esta semana.</div></div>';
  h+=gridTable(cols,times,(c,tm)=>{const s=slots.find(x=>x.date===c.d&&x.time===tm);if(!s)return '<span class="gc no"></span>';
    const mb=mine.find(b=>b.slotId===s.id&&activeB(b));if(mb)return '<span class="gc mine">'+(mb.status==='confirmed'?'Tuya':'Pedida')+'</span>';
    const left=(s.capacity||1)-slotTaken(s);if(!isFuture(s))return '<span class="gc no">–</span>';if(left<=0)return '<span class="gc full">Lleno</span>';
    return '<button class="gc av" data-act="bookSlot" data-id="'+s.id+'"><b>'+left+'</b><small>lib.</small></button>'});
  return h+'<p class="xs mut" style="margin-top:10px">Tocá un horario para reservar una clase suelta. El número es la cantidad de lugares libres.</p></div>';
}

/* ---------- monthly plan ---------- */
function pmSel(mk,sid){
  const mine=D.bookings.filter(b=>b.studentId===sid&&activeB(b)),has=id=>mine.some(b=>b.slotId===id);
  const pool=D.slots.filter(s=>s.date.startsWith(mk)&&isFuture(s));
  const picks=[];S.pm.forEach(k=>{const [w,tm]=k.split('|');pool.filter(s=>s.time===tm&&dowOf(s.date)===+w).forEach(s=>picks.push(s))});
  picks.sort(byDT);
  const ok=picks.filter(s=>!S.pmEx.has(s.id)&&slotTaken(s)<(s.capacity||1)&&!has(s.id)).map(s=>({id:s.id,date:s.date,time:s.time}));
  (S.pmAdd||new Map()).forEach(x=>{if(x.date.startsWith(mk)&&!ok.some(o=>o.id&&o.id===x.id)&&!(x.id&&has(x.id))&&!ok.some(o=>o.date===x.date&&o.time===x.time))ok.push(x)});
  ok.sort(byDT);
  return {picks,ok,full:picks.filter(s=>slotTaken(s)>=(s.capacity||1)).length};
}
function pmDaySheet(d){
  const mk=d.slice(0,7),sid=S.pmSid||S.me.id,past=d<today();
  const snap={add:new Map(S.pmAdd),ex:new Set(S.pmEx)};
  const sl=()=>D.slots.filter(s=>s.date===d).sort((a,b)=>a.time.localeCompare(b.time));
  const mineDay=()=>D.bookings.filter(b=>b.studentId===sid&&b.date===d&&activeB(b));
  const draw=()=>{
    const {ok}=pmSel(mk,sid),mine=mineDay(),added=ok.filter(x=>x.date===d);
    let h='<div class="between"><h2>'+esc(fDate(d))+'</h2>'+(past?'<span class="pill">Ya pasó</span>':'')+'</div>';
    if(mine.length)h+='<p class="sm" style="margin-top:10px;color:var(--blue)">Ya tenés reservada'+(mine.length>1?'s':'')+' '+mine.map(b=>esc(b.time)).join(', ')+'.</p>';
    if(past){
      if(added.length)h+='<p class="sm" style="margin-top:12px">Sumaste a tu plan:</p><div class="chips" style="margin-top:6px">'+added.map(x=>'<span class="chip on" data-pd="rm" data-k="'+esc(x.id||('c|'+x.date+'|'+x.time))+'">'+esc(x.time)+' ✕</span>').join('')+'</div>';
      const times=sl().map(s=>s.time).filter(t=>!added.some(x=>x.time===t)&&!mine.some(b=>b.time===t));
      h+='<div class="card" style="background:var(--s2);margin-top:14px"><h3>¿'+(added.length?'Fuiste a otra clase':'Fuiste a entrenar')+' este día?</h3><p class="mut sm" style="margin:4px 0 12px">Si ya asististe, sumá la clase para que cuente en el plan del mes.</p>'+
        (times.length?'<div class="chips" style="margin-bottom:10px">'+times.map((t,i)=>'<span class="chip'+(i?'':' on')+'" data-pd="pick" data-t="'+esc(t)+'">'+esc(t)+'</span>').join('')+'</div>':'')+
        '<label class="f" style="margin-bottom:0">¿A qué hora?<input id="pdTime" type="time" value="'+esc(times[0]||'18:00')+'"></label></div>'+
        '<div class="grid2" style="margin-top:16px"><button class="btn g" data-pd="cancel">Cancelar</button><button class="btn" data-pd="add">Sí, sumar clase</button></div>'+
        (added.length?'<button class="btn g full sm" style="margin-top:10px" data-close>Listo, no sumo más</button>':'');
    }else{
      const chips=sl().map(s=>{const on=ok.some(x=>x.id===s.id),bk=mine.some(b=>b.slotId===s.id),left=(s.capacity||1)-slotTaken(s);
        if(bk)return '';
        if(left<=0&&!on)return '<span class="chip" style="opacity:.5">'+esc(s.time)+' · lleno</span>';
        return '<span class="chip'+(on?' on':'')+'" data-pd="slot" data-id="'+s.id+'">'+esc(s.time)+' <span class="xs" style="opacity:.7">'+left+' lib.</span></span>'}).join('');
      h+='<p class="mut sm" style="margin:6px 0 14px">Tocá un horario para sumarlo o sacarlo de tu plan.</p><div class="chips">'+(chips||'<span class="mut sm">No hay horarios libres este día.</span>')+'</div>'+
        '<div class="grid2" style="margin-top:18px"><button class="btn g" data-pd="cancel">Cancelar</button><button class="btn" data-close>Listo</button></div>';
    }
    document.getElementById('pmDS').innerHTML=h;
  };
  sheet('<div id="pmDS"></div>');draw();
  $sh.querySelector('.sheet').onclick=e=>{const b=e.target.closest('[data-pd]');if(!b)return;const k=b.dataset.pd;
    if(k==='cancel'){S.pmAdd=snap.add;S.pmEx=snap.ex;close();render();return}
    if(k==='pick'){document.getElementById('pdTime').value=b.dataset.t;$sh.querySelectorAll('[data-pd=pick]').forEach(x=>x.classList.toggle('on',x===b));return}
    if(k==='slot'){const s=D.slots.find(x=>x.id===b.dataset.id);if(!s)return;const isPat=S.pm.has(dowOf(s.date)+'|'+s.time)&&isFuture(s);
      const on=pmSel(mk,sid).ok.some(x=>x.id===s.id);
      if(isPat){on?S.pmEx.add(s.id):S.pmEx.delete(s.id);if(!on)S.pmAdd.delete(s.id)}
      else if(on)S.pmAdd.delete(s.id);else S.pmAdd.set(s.id,{id:s.id,date:s.date,time:s.time});}
    if(k==='rm')S.pmAdd.delete(b.dataset.k);
    if(k==='add'){const tm=document.getElementById('pdTime').value;if(!tm){toast('Elegí la hora');return}
      if(mineDay().some(x=>x.time===tm)){toast('Ya tenés esa clase reservada');return}
      const s0=D.slots.find(s=>s.date===d&&s.time===tm);
      if(s0)S.pmAdd.set(s0.id,{id:s0.id,date:d,time:tm});else S.pmAdd.set('c|'+d+'|'+tm,{id:null,date:d,time:tm});
      close();render();toast('Clase del '+fShort(d)+' sumada al plan');return}
    draw();render()};
}
function monthPlanView(sid){
  sid=sid||S.me.id;const trv=S.me.role==='trainer';S.pmSid=sid;
  const mk=S.pmMonth||monthKey(),me={id:sid},mine=D.bookings.filter(b=>b.studentId===sid);
  const nav='<div class="between" style="margin-bottom:12px"><button class="btn sm g" data-act="pmNav" data-n="-1" aria-label="Mes anterior" '+(mk<=monthKey()?'disabled':'')+'>‹</button><h3>'+fMonth(mk)+'</h3><button class="btn sm g" data-act="pmNav" data-n="1" aria-label="Mes siguiente">›</button></div>';
  const en=enrollOf(me.id,mk);
  if(en){
    const pay=payOf(me.id,mk);
    return '<div class="card hero">'+nav+'<div class="between"><span class="mut sm">'+(trv?'Plan del mes':'Tu plan del mes')+'</span>'+(en.status==='confirmed'?'<span class="pill ok"><span class="dot"></span>Confirmado</span>':'<span class="pill warn"><span class="dot"></span>Esperando confirmación</span>')+'</div>'+
    '<h2 style="margin:8px 0 2px">'+(en.perWeek?en.perWeek+' '+(en.perWeek===1?'vez':'veces')+' por semana':en.classes+' clases elegidas')+'</h2><p class="mut sm">'+esc(patternLabel(en.pattern))+(en.companion?' · acompañado'+(en.companionName?' con '+esc(en.companionName):''):'')+'</p>'+
    '<div class="row" style="margin-top:14px;align-items:flex-end;gap:14px"><div class="big" style="font-size:56px">'+money(en.total)+'</div><div class="sm mut" style="padding-bottom:6px">'+en.classes+' clases × '+money(en.pricePerClass)+(en.companion?'<br>por persona':'')+'</div></div>'+
    '<p class="sm" style="margin-top:8px">'+(pay&&pay.paid?'<span style="color:var(--ok)">Pagado</span>':'<span style="color:var(--warn)">Pendiente de pago</span>')+'</p>'+
    '<button class="btn sm w" style="margin-top:14px" data-act="pmCancel" data-id="'+en.id+'">Cancelar plan y volver a armarlo</button></div>';
  }
  const pool=D.slots.filter(s=>s.date.startsWith(mk)&&isFuture(s));
  const times=[...new Set(pool.map(s=>s.time))].sort();
  if(!times.length)return '<div class="card">'+nav+'<div class="empty">Tu entrenador todavía no publicó horarios para '+MON[+mk.slice(5)-1]+'.</div></div>';
  if(S.pmFor!==mk+'|'+sid){S.pm=new Set();S.pmEx=new Set();S.pmAdd=new Map();S.pmDuo=false;S.pmDuoName='';S.pmFor=mk+'|'+sid}
  const dows=WD.filter(w=>pool.some(s=>dowOf(s.date)===w));
  const cols=dows.map(w=>({w,head:DOW[w]}));
  const cnt=(w,tm)=>pool.filter(s=>s.time===tm&&dowOf(s.date)===w).length;
  const grid=gridTable(cols,times,(c,tm)=>{const n=cnt(c.w,tm);if(!n)return '<span class="gc no"></span>';const k=c.w+'|'+tm,on=S.pm.has(k);return '<button class="gc '+(on?'sel':'av')+'" data-act="pmCell" data-k="'+k+'" aria-pressed="'+on+'">'+(on?'<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12l5 5 9-10"/></svg>':'<b>'+n+'</b><small>clases</small>')+'</button>'});
  // resulting dates
  const {picks,ok,full}=pmSel(mk,sid);
  const per=S.pm.size,duo=!!S.pmDuo,pp=pricePer(ok.length,duo),total=pp*ok.length;
  let h='<div class="card wide">'+nav+'<div class="sec" style="margin-top:0">'+(trv?'1. Marcá los turnos que viene cada semana':'1. Marcá los días y horarios que venís cada semana')+'</div>'+grid+
  '<div class="sec">'+(trv?'2. ¿Viene acompañado?':'2. ¿Venís con alguien?')+'</div><label class="chk" style="align-items:center"><input type="checkbox" id="pmDuo" data-act="pmDuo" '+(duo?'checked':'')+'><span>'+(trv?'Viene acompañado/a':'Vengo acompañado/a')+' <span class="mut xs">(precio por persona)</span></span></label>'+
  (duo?'<label class="f"><input id="pmDuoName" placeholder="Nombre de tu acompañante (opcional)" value="'+esc(S.pmDuoName||'')+'"></label>':'');
  {
    const [y,m]=mk.split('-').map(Number),first=new Date(y,m-1,1),nd=new Date(y,m,0).getDate(),off=(first.getDay()+6)%7;
    let cells=['L','M','M','J','V','S','D'].map(x=>'<div class="h">'+x+'</div>').join('');
    for(let i=0;i<off;i++)cells+='<div class="d x"></div>';
    for(let d=1;d<=nd;d++){const ds=mk+'-'+String(d).padStart(2,'0'),inc=ok.filter(x=>x.date===ds),exc=!inc.length&&picks.some(s=>s.date===ds),had=mine.some(b=>b.date===ds&&activeB(b));
      cells+='<div class="d bk'+(inc.length?' sel':exc?' av':' off')+(ds===today()?' today':'')+'" data-act="pmDay" data-d="'+ds+'" role="button">'+d+(had&&!inc.length?'<i class="dot" style="color:var(--blue);position:absolute;bottom:4px"></i>':'')+'<span class="dt">'+esc(inc.map(x=>x.time).join(' '))+'</span></div>'}
    h+='<div class="sec">'+(trv?'3. Revisá sus clases del mes':'3. Revisá tus clases del mes')+'</div><div class="cal">'+cells+'</div><p class="xs mut" style="margin-top:8px">Tocá un día para sumar o sacar clases, también días que ya pasaron.'+(full?' '+full+' clase(s) ya están completas y no se cuentan.':'')+'</p>';
  }
  h+='<div class="sum"><div><div class="xs mut">'+(ok.length?ok.length+' clases en el mes · '+money(pp)+' c/u'+offTag(pp):'Elegí al menos un horario o un día')+'</div><div class="disp" style="font-size:34px;color:var(--acc)">'+money(total)+'<span class="sm mut" style="font-family:Inter"> '+(duo?'por persona':'el mes')+'</span></div>'+(duo&&per?'<div class="xs mut">Total para los dos: '+money(total*2)+'</div>':'')+'</div>'+
  (ok.length&&nextTierHint(ok.length,duo)?'<p class="xs" style="color:var(--blue);flex-basis:100%;margin-top:-4px">'+nextTierHint(ok.length,duo)+'</p>':'')+'<button class="btn" data-act="pmGo" '+(ok.length?'':'disabled')+'>'+(trv?'Asignar mes':'Reservar mes')+'</button></div></div>';
  return h;
}

/* ---------- trainer month scheduler ---------- */
function monthDates(mk){const [y,m]=mk.split('-').map(Number),n=new Date(y,m,0).getDate();return [...Array(n)].map((_,i)=>mk+'-'+String(i+1).padStart(2,'0'))}
function tmInit(mk){
  const t=today(),ms=D.slots.filter(s=>s.date.startsWith(mk));
  const cells=new Set(ms.map(s=>dowOf(s.date)+'|'+s.time));
  const times=[...new Set(ms.map(s=>s.time))];
  if(!times.length){const prev=D.slots.filter(s=>s.date.startsWith(shiftMonth(mk,-1)));prev.forEach(s=>{cells.add(dowOf(s.date)+'|'+s.time);times.push(s.time)})}
  const caps=ms.map(s=>s.capacity||1);
  const closed=new Set(monthDates(mk).filter(d=>d>=t&&[...cells].some(k=>+k.split('|')[0]===dowOf(d))&&!ms.some(s=>s.date===d)&&ms.length));
  S.tm={mk,cells,times:[...new Set(times)].sort(),closed,cap:caps.length?Math.max(...caps):4};S.tmFor=mk;
}
function tmPlan(){
  const {mk,cells,closed,cap}=S.tm,t=today(),want=[];
  monthDates(mk).forEach(d=>{if(d<t||closed.has(d))return;cells.forEach(k=>{const [w,tm]=k.split('|');if(+w===dowOf(d))want.push({date:d,time:tm})})});
  const ex=D.slots.filter(s=>s.date.startsWith(mk)&&s.date>=t);
  const add=want.filter(w=>!ex.some(s=>s.date===w.date&&s.time===w.time));
  const rem=ex.filter(s=>!want.some(w=>w.date===s.date&&w.time===s.time));
  const remBooked=rem.filter(s=>D.bookings.some(b=>b.slotId===s.id&&activeB(b)));
  const capChg=ex.filter(s=>(s.capacity||1)!==cap&&want.some(w=>w.date===s.date&&w.time===s.time));
  return{want,add,rem,remBooked,capChg};
}
function monthScheduler(){
  const mk=S.tmMonth||monthKey();
  if(S.tmFor!==mk)tmInit(mk);
  const {cells,times,closed,cap}=S.tm,t=today();
  const cols=[1,2,3,4,5,6,0].map(w=>({w,head:DOW[w]}));
  const grid=times.length?gridTable(cols,times,(c,tm)=>{const k=c.w+'|'+tm,on=cells.has(k);return '<button class="gc '+(on?'sel':'av')+'" data-act="tmCell" data-k="'+k+'" aria-pressed="'+on+'" aria-label="'+DOW[c.w]+' '+esc(tm)+'">'+(on?'<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12l5 5 9-10"/></svg>':'')+'</button>'}):'<div class="empty">Agregá un horario para empezar.</div>';
  const [y,m]=mk.split('-').map(Number),off=(new Date(y,m-1,1).getDay()+6)%7;
  let cal=['L','M','M','J','V','S','D'].map(x=>'<div class="h">'+x+'</div>').join('');
  for(let i=0;i<off;i++)cal+='<div class="d x"></div>';
  monthDates(mk).forEach(d=>{const n=[...cells].filter(k=>+k.split('|')[0]===dowOf(d)).length,past=d<t,cl=closed.has(d);
    cal+='<div class="d bk'+(past||!n?' off':cl?' closed':' sel')+(d===t?' today':'')+'"'+(!past&&n?' data-act="tmDay" data-d="'+d+'" role="button" aria-pressed="'+!cl+'"':'')+'>'+(+d.slice(8))+(!past&&n&&!cl?'<span class="xs mob" style="font-size:10px;font-weight:600">'+n+'</span><span class="dt">'+esc([...cells].filter(k=>+k.split('|')[0]===dowOf(d)).map(k=>k.split('|')[1]).sort().join(' '))+'</span>':cl?'<span class="dt">Cerrado</span>':'')+'</div>'});
  const p=tmPlan(),changes=p.add.length+p.rem.length+p.capChg.length;
  return '<div class="card wide"><div class="between" style="margin-bottom:12px"><button class="btn sm g" data-act="tmNav" data-n="-1" aria-label="Mes anterior" '+(mk<=monthKey()?'disabled':'')+'>‹</button><h3>'+fMonth(mk)+'</h3><button class="btn sm g" data-act="tmNav" data-n="1" aria-label="Mes siguiente">›</button></div>'+
  '<div class="sec" style="margin-top:0">1. Marcá qué turnos das cada semana</div>'+grid+
  '<div class="row" style="margin-top:10px"><input id="tmNewTime" type="time" value="20:00" style="background:var(--bg);border:1px solid var(--line);border-radius:12px;padding:8px 10px;color:var(--ink);font-size:16px"><button class="btn sm g" data-act="tmAddTime">+ Agregar horario</button></div>'+
  '<div class="sec">2. Tocá los días que no das clase (feriados, vacaciones)</div><div class="cal">'+cal+'</div>'+
  '<div class="row xs mut" style="margin-top:10px"><span class="row" style="gap:5px"><i class="dot" style="color:var(--acc)"></i>Con clases (cuántos horarios das ese día)</span><span class="row" style="gap:5px"><i class="dot" style="color:var(--warn)"></i>Cerrado</span></div>'+
  '<div class="sec">3. Cupo: alumnos por horario</div><div class="row"><button class="btn sm g" data-act="tmCap" data-n="-1" aria-label="Menos cupo">−</button><b class="disp" style="font-size:26px;min-width:40px;text-align:center">'+cap+'</b><button class="btn sm g" data-act="tmCap" data-n="1" aria-label="Más cupo">+</button><span class="mut sm">alumnos como máximo en cada horario</span></div>'+
  '<div class="sum"><div><div class="disp" style="font-size:30px;color:var(--acc)">'+p.want.length+' turnos</div><div class="xs mut">'+(changes?[p.add.length?'+'+p.add.length+' nuevos':'',p.rem.length?'−'+p.rem.length+' se quitan':'',p.capChg.length?p.capChg.length+' cambian cupo':''].filter(Boolean).join(' · '):'Sin cambios para guardar')+'</div></div><button class="btn" data-act="tmSave" '+(changes?'':'disabled')+'>Publicar mes</button></div></div>';
}

/* ---------- assign-classes modal (trainer) ---------- */
function openAssign(sid){S.am={step:sid?2:1,sid:sid||null,mk:monthKey(),sel:new Set(),custom:new Set(),day:null,duo:null};drawAssign(true)}
function amCounts(sid,mk){const bs=D.bookings.filter(b=>b.studentId===sid&&b.date.startsWith(mk)&&b.status==='confirmed');const t=today();return{all:bs.length,done:bs.filter(b=>b.date<t||(b.date===t&&b.time<=nowHM())).length,pend:D.bookings.filter(b=>b.studentId===sid&&b.date.startsWith(mk)&&b.status==='pending').length,bs}}
function amPrice(sid,mk,extra){
  const c=amCounts(sid,mk),en=enrollOf(sid,mk),total=c.all+c.pend+extra;
  const weeks=monthDates(mk).length/7,per=Math.max(1,Math.round(total/weeks));
  const duo=S.am.duo!=null?S.am.duo:!!(en&&en.companion),pp=pricePer(total,duo);
  return{total,per,duo,pp,amount:pp*total};
}
function drawAssign(reset){
  const A0=S.am,box=$sh.querySelector('.sheet'),top0=box&&!reset?box.scrollTop:0;
  let h='';
  if(A0.step===1){
    const st=students().filter(u=>u.active!==false),q=(A0.q||'').toLowerCase();
    h='<h2>Asignar clases</h2><p class="mut" style="margin:4px 0 14px">1. Seleccioná el alumno</p><label class="f"><input id="amQ" placeholder="Buscar alumno" value="'+esc(A0.q||'')+'"></label><div class="list">'+
      (st.filter(u=>!q||(u.name||'').toLowerCase().includes(q)).map(u=>{const c=amCounts(u.id,monthKey());return '<div class="item" data-am="pick" data-id="'+esc(u.id)+'" style="cursor:pointer"><div class="av">'+esc(initials(u.name))+'</div><div class="grow"><b>'+esc(u.name)+'</b><div class="xs mut">'+c.all+' clase'+(c.all===1?'':'s')+' en '+MON[+monthKey().slice(5)-1]+'</div></div><span class="mut">›</span></div>'}).join('')||'<div class="empty">No hay alumnos.</div>')+'</div>';
  }else{
    const u=userById(A0.sid)||{},mk=A0.mk,c=amCounts(A0.sid,mk),t=today();
    const mine=new Map(D.bookings.filter(b=>b.studentId===A0.sid&&activeB(b)&&b.date.startsWith(mk)).map(b=>[b.slotId,b]));
    const free=D.slots.filter(s=>s.date.startsWith(mk)&&!mine.has(s.id)&&slotTaken(s)<(s.capacity||1));
    const nNew=A0.sel.size+A0.custom.size,pr=amPrice(A0.sid,mk,nNew);
    h='<div class="row" style="margin-bottom:6px"><button class="btn sm g" data-am="back">‹ Alumno</button><b class="grow" style="flex:1">'+esc(u.name)+'</b></div>'+
    '<div class="between" style="margin:10px 0"><button class="btn sm g" data-am="mk" data-n="-1" aria-label="Mes anterior">‹</button><h3>'+fMonth(mk)+'</h3><button class="btn sm g" data-am="mk" data-n="1" aria-label="Mes siguiente">›</button></div>'+
    '<div class="grid2" style="margin-bottom:6px"><div class="card" style="margin:0;padding:12px 14px"><div class="big" style="font-size:44px">'+c.done+'</div><div class="xs mut">clases tomadas en '+MON[+mk.slice(5)-1]+'</div></div><div class="card" style="margin:0;padding:12px 14px"><div class="big" style="font-size:44px;color:var(--ink)">'+(c.all-c.done)+'</div><div class="xs mut">clases por venir'+(c.pend?' (+'+c.pend+' pendientes)':'')+'</div></div></div>';
    const [y,m]=mk.split('-').map(Number),off=(new Date(y,m-1,1).getDay()+6)%7;
    let cal=['L','M','M','J','V','S','D'].map(x=>'<div class="h">'+x+'</div>').join('');
    for(let i=0;i<off;i++)cal+='<div class="d x"></div>';
    monthDates(mk).forEach(d=>{const has=[...mine.values()].some(b=>b.date===d),nsel=free.filter(s=>s.date===d&&A0.sel.has(s.id)).length+[...A0.custom].filter(k=>k.startsWith(d)).length,canAdd=true;
      const cls=nsel?' sel':has?' mine':canAdd?' av':' off';
      cal+='<div class="d bk'+cls+(d<t&&!nsel&&!has?' pastd':'')+(d===t?' today':'')+(A0.day===d?' pick':'')+'"'+(canAdd||has?' data-am="day" data-d="'+d+'" role="button"':'')+'>'+(+d.slice(8))+(nsel||has?'<span class="m">'+(has?'<i class="b"></i>':'')+(nsel?'<i style="background:var(--accInk)"></i>':'')+'</span>':'')+'<span class="dt">'+esc([...[...mine.values()].filter(b=>b.date===d).map(b=>b.time),...free.filter(s=>s.date===d&&A0.sel.has(s.id)).map(s=>'+'+s.time),...[...A0.custom].filter(k=>k.startsWith(d)).map(k=>'+'+k.slice(11))].join(' '))+'</span></div>'});
    h+='<div class="sec">2. Tocá un día y elegí el horario</div><div class="cal">'+cal+'</div>'+
    '<div class="row xs mut" style="margin-top:8px"><span class="row" style="gap:5px"><i class="dot" style="color:var(--acc)"></i>A asignar</span><span class="row" style="gap:5px"><i class="dot" style="color:var(--blue)"></i>Ya tiene clase</span><span class="row" style="gap:5px"><i class="dot" style="color:var(--ink)"></i>Hay lugar</span></div>';
    if(A0.day){const d=A0.day,ex=[...mine.values()].filter(b=>b.date===d),fs=free.filter(s=>s.date===d).sort(byDT);
      h+='<div class="card" style="background:var(--s2);margin-top:12px"><b>'+esc(fDate(d))+'</b><div class="chips" style="margin-top:10px">'+
      ex.map(b=>'<span class="chip" style="color:var(--blue);border-color:#22385a;cursor:default">'+esc(b.time)+' · ya asignada</span>').join('')+
      fs.map(s=>'<span class="chip'+(A0.sel.has(s.id)?' on':'')+'" data-am="slot" data-id="'+s.id+'">'+esc(s.time)+' <span class="xs" style="opacity:.7">'+((s.capacity||1)-slotTaken(s))+' lib.</span></span>').join('')+
      [...A0.custom].filter(k=>k.startsWith(d)).map(k=>'<span class="chip on" data-am="uncustom" data-k="'+esc(k)+'">'+esc(k.slice(11))+' ✕</span>').join('')+'</div>'+
      '<div class="row" style="margin-top:10px"><input id="amT" type="time" value="'+(fs[0]?esc(fs[0].time):'18:00')+'" style="background:var(--bg);border:1px solid var(--line);border-radius:12px;padding:7px 10px;color:var(--ink);font-size:16px"><button class="btn sm g" data-am="custom">+ Otro horario</button></div>'+
      (d<t?'<p class="xs mut" style="margin-top:6px">Día pasado: la clase se carga como ya tomada.</p>':'')+
      (fs.some(s=>A0.sel.has(s.id))&&true?'<div class="row" style="margin-top:10px">'+fs.filter(s=>A0.sel.has(s.id)).map(s=>'<button class="btn sm g" data-am="allDow" data-t="'+esc(s.time)+'">Repetir todos los '+DOW[dowOf(d)].toLowerCase()+' a las '+esc(s.time)+'</button>').join('')+'</div>':'<p class="xs mut" style="margin-top:8px">Tocá un horario para asignarlo.</p>')+'</div>';
    }
    h+='<div class="sec">3. Cuota del mes</div><label class="chk" style="align-items:center"><input type="checkbox" data-am="duo" '+(pr.duo?'checked':'')+'><span>Viene acompañado/a</span></label>'+
    '<div class="sum" style="margin-top:4px;border-top:0;padding-top:0"><div><div class="xs mut">'+pr.total+' clases en el mes · '+money(pr.pp)+' c/u'+offTag(pr.pp)+'</div>'+(nextTierHint(pr.total,pr.duo)?'<div class="xs" style="color:var(--blue)">'+nextTierHint(pr.total,pr.duo)+'</div>':'')+'<div class="disp" style="font-size:32px;color:var(--acc)">'+money(pr.amount)+'</div></div></div>'+
    '<div class="grid2" style="margin-top:14px"><button class="btn g" data-close>Cerrar</button><button class="btn" data-am="save" '+(nNew?'':'disabled')+'>Asignar '+(nNew||'')+' clase'+(nNew===1?'':'s')+'</button></div>';
  }
  sheet(h);
  const nb=$sh.querySelector('.sheet');if(nb)nb.scrollTop=top0;
  const q=document.getElementById('amQ');if(q&&A0.qFocus){q.focus();q.setSelectionRange(q.value.length,q.value.length)}
}
$sh.addEventListener('input',e=>{if(e.target.id==='amQ'){S.am.q=e.target.value;S.am.qFocus=true;drawAssign()}});
$sh.addEventListener('click',async e=>{
  const el=e.target.closest('[data-am]');if(!el||!S.am)return;const A0=S.am,k=el.dataset.am;
  if(k==='duo'){A0.duo=el.checked;drawAssign();return}
  e.preventDefault();
  if(k==='pick'){A0.sid=el.dataset.id;A0.step=2;A0.sel=new Set();A0.custom=new Set();A0.day=null;A0.duo=null;A0.qFocus=false;drawAssign(true)}
  if(k==='back'){A0.step=1;drawAssign(true)}
  if(k==='mk'){A0.mk=shiftMonth(A0.mk,+el.dataset.n);A0.sel=new Set();A0.custom=new Set();A0.day=null;A0.duo=null;drawAssign()}
  if(k==='day'){A0.day=A0.day===el.dataset.d?null:el.dataset.d;drawAssign()}
  if(k==='custom'){const tm=(document.getElementById('amT')||{}).value;if(!tm||!A0.day)return;
    const sl=D.slots.find(s=>s.date===A0.day&&s.time===tm);
    if(D.bookings.some(b=>b.studentId===A0.sid&&b.date===A0.day&&b.time===tm&&activeB(b))){toast('Ya tiene clase a esa hora');return}
    if(sl&&slotTaken(sl)<(sl.capacity||1))A0.sel.add(sl.id);else A0.custom.add(A0.day+'|'+tm);drawAssign()}
  if(k==='uncustom'){A0.custom.delete(el.dataset.k);drawAssign()}
  if(k==='slot'){const id=el.dataset.id;A0.sel.has(id)?A0.sel.delete(id):A0.sel.add(id);drawAssign()}
  if(k==='allDow'){const w=dowOf(A0.day),tm=el.dataset.t,taken=new Set(D.bookings.filter(b=>b.studentId===A0.sid&&activeB(b)).map(b=>b.slotId));
    const ids=D.slots.filter(s=>s.date.startsWith(A0.mk)&&dowOf(s.date)===w&&s.time===tm&&!taken.has(s.id)&&slotTaken(s)<(s.capacity||1)).map(s=>s.id);
    const all=ids.every(i=>A0.sel.has(i));ids.forEach(i=>all?A0.sel.delete(i):A0.sel.add(i));drawAssign()}
  if(k==='save'){el.disabled=true;const sid=A0.sid,mk=A0.mk;let n=0;
    for(const id of A0.sel){const s=D.slots.find(x=>x.id===id);if(!s||slotTaken(s)>=(s.capacity||1))continue;
      if(await put('bookings',newId(),{studentId:sid,slotId:s.id||null,date:s.date,time:s.time,status:'confirmed',assignedBy:'trainer',createdAt:new Date().toISOString()}))n++}
    for(const k of A0.custom){const [d,tm]=k.split('|');if(await put('bookings',newId(),{studentId:sid,slotId:null,date:d,time:tm,status:'confirmed',assignedBy:'trainer',createdAt:new Date().toISOString()}))n++}
    const pr=amPrice(sid,mk,0),en=enrollOf(sid,mk),eid=en?en.id:ctxT()+'_'+sid+'_'+mk;
    const base={...(en||{})};delete base.id;
    await put('enrollments',eid,{...base,studentId:sid,month:mk,pattern:(en&&en.pattern)||[],perWeek:pr.per,companion:pr.duo,companionName:(en&&en.companionName)||'',pricePerClass:pr.pp,classes:pr.total,total:pr.amount,status:'confirmed',updatedAt:new Date().toISOString(),createdAt:(en&&en.createdAt)||new Date().toISOString()});
    close();S.am=null;toast(n+' clase'+(n===1?'':'s')+' asignada'+(n===1?'':'s')+' a '+((userById(sid)||{}).name||'alumno'));}
});

/* ---------- trainer agenda calendar (occupancy) ---------- */
function agendaCal(){
  const mk=S.agMonth||monthKey(),t=today(),day=S.agDay&&S.agDay.startsWith(mk)?S.agDay:(mk===monthKey()?t:mk+'-01');
  const [y,m]=mk.split('-').map(Number),off=(new Date(y,m-1,1).getDay()+6)%7;
  const bm=D.bookings.filter(b=>b.date.startsWith(mk)&&activeB(b));
  const max=Math.max(1,...monthDates(mk).map(d=>bm.filter(b=>b.date===d).length));
  let cal=['L','M','M','J','V','S','D'].map(x=>'<div class="h">'+x+'</div>').join('');
  for(let i=0;i<off;i++)cal+='<div class="ad x"></div>';
  monthDates(mk).forEach(d=>{const bs=bm.filter(b=>b.date===d),n=bs.filter(b=>b.status==='confirmed').length,p=bs.length-n,sl=D.slots.some(s=>s.date===d);
    const a=bs.length?.18+.62*bs.length/max:0;
    cal+='<button class="ad'+(d===day?' on':'')+(d===t?' today':'')+(d<t?' past':'')+(!sl&&!bs.length?' none':'')+'" data-act="agDay" data-d="'+d+'" style="--a:'+a.toFixed(2)+'"><span class="n">'+(+d.slice(8))+'</span>'+(bs.length?'<span class="c">'+bs.length+'</span>':'')+(p?'<i class="pd"></i>':'')+'<span class="dt">'+[...new Set(bs.map(b=>b.time))].sort().map(tm=>esc(tm)+' · '+bs.filter(b=>b.time===tm).length).join('<br>')+'</span></button>'});
  // day detail
  const ds=D.slots.filter(s=>s.date===day).sort(byDT),db=D.bookings.filter(b=>b.date===day&&activeB(b));
  const times=[...new Set([...ds.map(s=>s.time),...db.map(b=>b.time)])].sort();
  const pendN=db.filter(b=>b.status==='pending').length;
  let det='<div class="between" style="margin:16px 0 8px"><h3>'+esc(relDay(day))+'</h3><span class="xs mut">'+db.length+' alumno'+(db.length===1?'':'s')+(pendN?' · <span style="color:#ffb347">'+pendN+' por confirmar</span>':'')+'</span></div>';
  if(!times.length)det+='<div class="empty" style="padding:12px">No hay turnos este día.</div>';
  times.forEach(tm=>{const sl=ds.find(s=>s.time===tm),bs=db.filter(b=>b.time===tm),cap=sl?(sl.capacity||1):bs.length;
    det+='<div class="agt"><div class="between"><span class="disp" style="font-size:24px">'+esc(tm)+'</span><span class="xs mut">'+bs.length+'/'+cap+(sl&&bs.length<cap?' · <button class="lnk" data-act="assignSlot" data-id="'+sl.id+'">+ asignar</button>':'')+'</span></div>'+
    (bs.length?bs.map(b=>{const u=userById(b.studentId)||{};return '<div class="between agr"><div class="row" style="gap:8px;flex-wrap:nowrap"><span class="av" style="width:30px;height:30px;font-size:12px">'+esc(initials(u.name))+'</span><span class="sm">'+esc(u.name||'Alumno')+'</span></div><div class="row" style="gap:6px;flex-wrap:nowrap">'+
      (b.status==='pending'?'<button class="btn sm w" data-act="rejectB" data-id="'+b.id+'">Rechazar</button><button class="btn sm" data-act="confirmB" data-id="'+b.id+'">Aceptar</button>':'<span class="pill ok xs">Confirmada</span><button class="btn sm w" data-act="trCancelB" data-id="'+b.id+'">Eliminar</button>')+'</div></div>'}).join(''):'<p class="xs mut" style="margin-top:4px">Sin alumnos</p>')+'</div>'});
  if(pendN>1)det+='<button class="btn full" style="margin-top:8px" data-act="agConfirmAll" data-d="'+day+'">Aceptar las '+pendN+' del día</button>';
  return '<div class="card agc"><div class="between" style="margin-bottom:10px"><button class="btn sm g" data-act="agNav" data-n="-1" aria-label="Mes anterior">‹</button><div style="text-align:center"><div class="xs" style="color:var(--blue);font-weight:600">Mi agenda</div><h3>'+fMonth(mk)+'</h3></div><button class="btn sm g" data-act="agNav" data-n="1" aria-label="Mes siguiente">›</button></div>'+
  '<div class="agg"><div><div class="acal">'+cal+'</div><div class="row xs mut" style="margin-top:8px"><span class="row" style="gap:5px"><i class="dot" style="color:var(--blue)"></i>Más azul = más alumnos</span><span class="row" style="gap:5px"><i class="dot" style="color:#ffb347"></i>Turnos por confirmar</span></div></div><div class="agd">'+det+'</div></div></div>';
}

/* ---------- weekly streak ---------- */
const weekStart=s=>{const d=new Date(s+'T12:00');return addDays(s,-((d.getDay()+6)%7))};
function streakOf(sid){
  const t=today();
  const days=new Set([...RAW.logs.filter(l=>l.studentId===sid&&l.date<=t).map(l=>l.date),...RAW.bookings.filter(b=>b.studentId===sid&&b.status==='confirmed'&&b.date<=t).map(b=>b.date)]);
  const byW={};days.forEach(d=>{const w=weekStart(d);(byW[w]=byW[w]||[]).push(d)});
  const cur=weekStart(t);let w=cur,count=0,weeks=0;
  if(!byW[cur])w=addDays(cur,-7);
  while(byW[w]){count+=byW[w].length;weeks++;w=addDays(w,-7)}
  const thisWeek=(byW[cur]||[]).length;
  const last=[...Array(8)].map((_,i)=>{const k=addDays(cur,-7*(7-i));return{k,n:(byW[k]||[]).length}});
  return{count,weeks,thisWeek,days,cur,last,atRisk:count>0&&!thisWeek};
}
function streakCard(sid){
  const st=streakOf(sid),t=today();
  const wk=[0,1,2,3,4,5,6].map(i=>{const d=addDays(st.cur,i);return '<div style="text-align:center;flex:1"><div class="xs mut">'+['L','M','M','J','V','S','D'][i]+'</div><div style="margin:4px auto 0;width:30px;height:30px;border-radius:50%;display:grid;place-items:center;'+(st.days.has(d)?'background:var(--acc);color:var(--accInk)':d===t?'border:1.5px dashed var(--acc)':'background:var(--s2)')+'">'+(st.days.has(d)?'<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12l5 5 9-10"/></svg>':'')+'</div></div>'}).join('');
  const mx=Math.max(1,...st.last.map(x=>x.n));
  const bars=st.last.map((x,i)=>'<div title="Semana del '+esc(fShort(x.k))+': '+x.n+' día(s)" style="flex:1;display:flex;flex-direction:column;justify-content:flex-end;height:44px"><div style="height:'+(x.n?Math.max(18,x.n/mx*100):8)+'%;border-radius:4px;background:'+(x.n?(i===7?'var(--acc)':'#7a9a2a'):'var(--line)')+'"></div></div>').join('');
  const msg=!st.count?'Entrená esta semana para arrancar tu racha.':st.atRisk?'Todavía no entrenaste esta semana: vení antes del domingo para no cortar la racha.':'Racha activa esta semana. ¡Seguí así!';
  return '<div class="card"><div class="between" style="align-items:flex-end"><div><span class="mut sm">Tu racha</span><div class="row" style="gap:8px;align-items:baseline;margin-top:4px"><svg width="30" height="34" viewBox="0 0 24 28" style="align-self:center"><path d="M12 1c1 5 7 8 7 15a7 7 0 01-14 0c0-4 2-6 3-8 .5 2 1.5 3 3 3-1-4 0-7 1-10z" fill="'+(st.count&&!st.atRisk?'var(--acc)':'var(--line)')+'"/></svg><span class="big" style="font-size:64px">'+st.count+'</span><span class="disp" style="font-size:24px">día'+(st.count===1?'':'s')+'</span></div></div><div style="text-align:right"><div class="disp" style="font-size:28px">'+st.weeks+'</div><div class="xs mut">semana'+(st.weeks===1?'':'s')+' seguidas</div></div></div>'+
  '<div style="display:flex;gap:2px;margin-top:14px">'+wk+'</div>'+
  '<p class="sm" style="margin-top:12px;color:'+(st.atRisk?'var(--warn)':'var(--mut)')+'">'+msg+'</p>'+
  '<div style="display:flex;gap:6px;align-items:flex-end;margin-top:12px">'+bars+'</div><div class="between xs mut" style="margin-top:4px"><span>Hace 8 semanas</span><span>Esta semana</span></div>'+
  '<p class="xs mut" style="margin-top:8px">Cuenta los días entrenados. Con al menos un día por semana la racha sigue; una semana entera sin entrenar la corta.</p></div>';
}

/* ---------- trainer views ---------- */
const TV={
home(){
  const t=today(),tb=D.bookings.filter(b=>b.date===t&&b.status==='confirmed').sort(byDT);
  const pe=new Set(D.enrollments.filter(e=>e.status==='pending').map(e=>e.id)),pend=pe.size+D.bookings.filter(b=>b.status==='pending'&&b.date>=t&&!pe.has(b.enrollmentId)).length,chg=D.changes.filter(c=>c.status==='pending').length;
  const mk=monthKey(),st=students().filter(s=>s.active!==false),unpaid=st.filter(s=>!(payOf(s.id,mk)||{}).paid);
  let h=top('Hoy',fDate(t));
  h+='<button class="btn full" style="margin-bottom:14px" data-act="openAssign">+ Asignar clases a un alumno</button>';
  h+='<div class="grid2" style="margin-bottom:14px"><div class="card" style="margin:0" data-tab="agenda"><div class="big" style="font-size:56px">'+(pend+chg)+'</div><p class="sm mut">Solicitudes por responder</p></div><div class="card" style="margin:0" data-tab="payments"><div class="big" style="font-size:56px;color:var(--warn)">'+unpaid.length+'</div><p class="sm mut">Sin pagar en '+MON[+mk.slice(5)-1]+'</p></div></div>';
  const times=[...new Set(tb.map(b=>b.time))];
  h+='<div class="sec">Clases de hoy</div>';
  if(!times.length)h+='<div class="card empty">No hay clases confirmadas para hoy.</div>';
  times.forEach(tm=>{
    const bs=tb.filter(b=>b.time===tm);
    h+='<div class="card"><div class="between"><div class="big" style="font-size:48px">'+esc(tm)+'</div><span class="pill">'+bs.length+' alumno'+(bs.length>1?'s':'')+'</span></div><div class="list" style="margin-top:8px">'+bs.map(b=>{const u=userById(b.studentId)||{};return '<div class="item"><div class="av">'+esc(initials(u.name))+'</div><div class="grow"><b>'+esc(u.name||'Alumno')+'</b>'+((u.medical||{}).conditions||(u.medical||{}).injuries?'<div class="xs" style="color:var(--warn)">Ver ficha médica</div>':'')+'</div><button class="btn sm g" data-act="day" data-d="'+t+'" data-s="'+esc(b.studentId)+'">Cargar</button><button class="btn sm w" data-act="trCancelB" data-id="'+b.id+'">Eliminar</button></div>'}).join('')+'</div></div>';
  });
  return h;
},
students(){
  const q=(S.q||'').toLowerCase(),mk=monthKey();
  const st=students().filter(s=>!q||(s.name||'').toLowerCase().includes(q)||(s.email||'').includes(q));
  let h=top('Alumnos',students().length+' en total');
  const req=RAW.links.filter(l=>l.trainerId===S.me.id&&l.status==='pending');
  if(req.length)h+='<div class="sec">Solicitudes para ser tu alumno</div><div class="card list">'+req.map(l=>{const u=userById(l.studentId)||{};return '<div class="item"><div class="av">'+esc(initials(u.name))+'</div><div class="grow"><b>'+esc(u.name||l.studentId)+'</b><div class="xs mut">'+esc(u.email||'')+'</div></div><button class="btn sm w" data-act="linkReject" data-id="'+esc(l.id)+'">Rechazar</button><button class="btn sm" data-act="linkAccept" data-id="'+esc(l.id)+'">Aceptar</button></div>'}).join('')+'</div>';
  h+='<button class="btn sm g" style="margin-bottom:12px" data-act="addStudent">+ Agregar alumno por email</button>';
  h+='<label class="f" style="margin-bottom:14px"><input id="search" placeholder="Buscar por nombre o email" value="'+esc(S.q||'')+'"></label>';
  h+='<div class="card list">'+(st.length?st.map(s=>{const p=payOf(s.id,mk);return '<div class="item"><div class="av">'+esc(initials(s.name))+'</div><div class="grow" data-act="openStudent" data-id="'+esc(s.id)+'" style="cursor:pointer"><b>'+esc(s.name)+'</b>'+(s.active===false?' <span class="pill xs">Inactivo</span>':'')+'<div class="xs mut">'+(p&&p.paid?'<span style="color:var(--ok)">Cuota al día</span>':'<span style="color:var(--warn)">Debe '+MON[+mk.slice(5)-1]+'</span>')+'</div></div>'+(s.whatsapp?'<a class="btn sm wa" aria-label="WhatsApp" target="_blank" rel="noopener" href="'+esc(waLink(s.whatsapp,'Hola '+(s.name||'').split(' ')[0]+'!'))+'">'+IC.wa+'</a>':'')+'<button class="btn sm g" data-act="openStudent" data-id="'+esc(s.id)+'">Ver</button></div>'}).join(''):'<div class="empty">No hay alumnos'+(q?' que coincidan':' registrados todavía')+'.</div>')+'</div>';
  h+='<p class="mut sm">Tus alumnos se registran en Treno y te eligen como profe desde su perfil, o los agregás vos con su email.</p>';
  return h;
},
student(){
  const s=students().find(x=>x.id===S.sub);if(!s){S.view='students';return TV.students()}
  const mk=monthKey(),p=payOf(s.id,mk);
  let h='<button class="btn sm g" data-tab="students" style="margin-bottom:14px">‹ Alumnos</button>';
  h+='<div class="card hero"><div class="row"><div class="av" style="width:56px;height:56px;font-size:20px">'+esc(initials(s.name))+'</div><div class="grow" style="flex:1"><h2>'+esc(s.name)+'</h2><p class="mut sm">'+esc(s.email)+'</p></div></div>'+
  '<div class="row" style="margin-top:14px">'+(s.whatsapp?'<a class="btn sm wa" target="_blank" rel="noopener" href="'+esc(waLink(s.whatsapp,'Hola '+(s.name||'').split(' ')[0]+'!'))+'">'+IC.wa+'WhatsApp</a>':'')+
  (!(p&&p.paid)&&s.whatsapp?'<a class="btn sm g" target="_blank" rel="noopener" href="'+esc(waLink(s.whatsapp,'Hola '+(s.name||'').split(' ')[0]+'! Te recuerdo que está pendiente la cuota de '+fMonth(mk)+'.'))+'">Recordar cuota</a>':'')+
  '<button class="btn sm '+(p&&p.paid?'g':'')+'" data-act="togglePay" data-id="'+esc(s.id)+'" data-m="'+mk+'">'+(p&&p.paid?'Pagó '+MON[+mk.slice(5)-1]+' ✓':'Marcar pagado')+'</button></div></div>';
  const tabs=[['ficha','Ficha'],['cal','Calendario'],['clases','Clases'],['pagos','Pagos'],['planes','Planes']];
  h+='<div class="seg">'+tabs.map(t=>'<button data-act="stTab" data-t="'+t[0]+'" class="'+(S.studentTab===t[0]?'on':'')+'">'+t[1]+'</button>').join('')+'</div>';
  const tb=S.studentTab;
  if(tb==='ficha'){
    h+='<div class="card"><div class="between"><h3>Datos</h3><button class="btn sm g" data-act="editStudent" data-id="'+esc(s.id)+'">Editar</button></div><div class="list" style="margin-top:8px"><div class="item"><span class="mut sm" style="width:130px">WhatsApp</span><span class="sm">'+esc(s.whatsapp)+'</span></div><div class="item"><span class="mut sm" style="width:130px">Cuota mensual</span><span class="sm">'+(s.fee?'$'+esc(Number(s.fee).toLocaleString('es-AR')):'—')+'</span></div><div class="item"><span class="mut sm" style="width:130px">Estado</span><span class="sm">'+(s.active===false?'Inactivo':'Activo')+'</span></div><div class="item"><span class="mut sm" style="width:130px">Alumno desde</span><span class="sm">'+esc((s.link.createdAt||s.createdAt)?fShort((s.link.createdAt||s.createdAt).slice(0,10)):'—')+'</span></div></div></div>';
    h+='<div class="card"><h3>Ficha médica</h3>'+medView(s.medical||{})+'</div>';
  }
  if(tb==='cal')h+=calendarBlock(s.id);
  if(tb==='clases'){
    h+='<button class="btn full" style="margin-bottom:14px" data-act="openAssign" data-id="'+esc(s.id)+'">Asignar clases</button>';
    const bs=D.bookings.filter(b=>b.studentId===s.id).sort(byDT).reverse().slice(0,30);
    h+='<div class="card list">'+(bs.length?bs.map(b=>'<div class="item"><div class="grow"><b>'+esc(fShort(b.date))+' · '+esc(b.time)+'</b>'+(b.assignedBy==='trainer'?'<div class="xs mut">Asignada por vos</div>':'')+'</div>'+statusPill(b.status)+(activeB(b)?'<button class="btn sm w" data-act="trCancelB" data-id="'+b.id+'">Eliminar</button>':'')+'</div>').join(''):'<div class="empty">Sin reservas.</div>')+'</div>';
  }
  if(tb==='pagos'){
    const hist=[0,1,2,3,4,5].map(i=>shiftMonth(mk,-i));
    h+='<div class="card list">'+hist.map(k=>{const p=payOf(s.id,k);return '<div class="item"><span class="grow">'+fMonth(k)+(p&&p.paid&&p.amount?' <span class="mut sm">· $'+esc(Number(p.amount).toLocaleString('es-AR'))+'</span>':'')+'</span><button class="btn sm '+(p&&p.paid?'g':'w')+'" data-act="togglePay" data-id="'+esc(s.id)+'" data-m="'+k+'">'+(p&&p.paid?'Pagado ✓':'No pagó')+'</button></div>'}).join('')+'</div>';
  }
  if(tb==='planes'){
    const ps=D.plans.filter(p=>p.studentId===s.id).sort((a,b)=>(b.date||'').localeCompare(a.date||''));
    h+='<button class="btn full" style="margin-bottom:14px" data-act="newPlan" data-s="'+esc(s.id)+'">Nuevo plan para '+esc((s.name||'').split(' ')[0])+'</button>'+(ps.length?ps.map(planCard).join(''):'<div class="card empty">Sin planes individuales.</div>');
  }
  h+='<div class="row" style="margin-top:20px"><button class="btn sm g" data-act="toggleActive" data-id="'+esc(s.id)+'">'+(s.active===false?'Reactivar alumno':'Marcar inactivo')+'</button><button class="btn sm w" data-act="delStudent" data-id="'+esc(s.id)+'">Desvincular alumno</button></div>';
  return h;
},
assign(){
  const s=students().find(x=>x.id===S.sub);if(!s){S.view='students';return TV.students()}
  return '<button class="btn sm g" data-act="openStudent" data-id="'+esc(s.id)+'" style="margin-bottom:14px">‹ '+esc(s.name)+'</button><h1 style="margin-bottom:4px">Asignar turnos</h1><p class="mut" style="margin-bottom:16px">'+esc(s.name)+' · las clases quedan confirmadas</p>'+monthPlanView(s.id)+pricesCard();
},
agenda(){
  const t=today();
  const penE=D.enrollments.filter(e=>e.status==='pending').sort((a,b)=>(a.createdAt||'').localeCompare(b.createdAt||''));
  const penIds=new Set(penE.map(e=>e.id));
  const pend=D.bookings.filter(b=>b.status==='pending'&&b.date>=t&&!penIds.has(b.enrollmentId)).sort(byDT);
  const chg=D.changes.filter(c=>c.status==='pending');
  let h=top('Agenda','Reservas y horarios');
  const nPend=penE.length+pend.length+chg.length,tab=S.agTab||'res';
  h+='<div class="seg"><button data-act="agTab" data-t="res" class="'+(tab==='res'?'on':'')+'">Reservas y alumnos'+(nPend?' <span class="pill warn" style="padding:1px 7px;margin-left:4px">'+nPend+'</span>':'')+'</button><button data-act="agTab" data-t="hor" class="'+(tab==='hor'?'on':'')+'">Mis horarios</button></div>';
  if(tab==='res'){
  h+='<button class="btn full" style="margin-bottom:14px" data-act="openAssign">+ Asignar clases a un alumno</button>';
  h+=agendaCal();
  h+='<div class="sec">Planes mensuales por confirmar</div>';
  h+=penE.length?penE.map(e=>{const u=userById(e.studentId)||{};return '<div class="card"><div class="between"><b>'+esc(u.name||'Alumno')+'</b><span class="pill">'+fMonth(e.month)+'</span></div><p class="sm" style="margin:6px 0 2px">'+esc(patternLabel(e.pattern))+'</p><p class="mut sm">'+e.classes+' clases × '+money(e.pricePerClass)+' = <b style="color:var(--acc)">'+money(e.total)+'</b>'+(e.companion?' · acompañado'+(e.companionName?' con '+esc(e.companionName):'')+' (c/u)':'')+'</p><button class="btn sm g full" style="margin-top:10px" data-act="enDetail" data-id="'+esc(e.id)+'">Ver detalle en el calendario</button><div class="row" style="margin-top:8px"><button class="btn sm w" data-act="enReject" data-id="'+esc(e.id)+'">Rechazar</button><button class="btn sm" data-act="enConfirm" data-id="'+esc(e.id)+'">Confirmar plan</button>'+(u.whatsapp?'<a class="btn sm wa" target="_blank" rel="noopener" href="'+esc(waLink(u.whatsapp))+'">'+IC.wa+'</a>':'')+'</div></div>'}).join(''):'<div class="card empty">No hay planes pendientes.</div>';
  h+='<div class="sec">Clases sueltas por confirmar</div>';
  h+=pend.length?pend.map(b=>{const u=userById(b.studentId)||{};return '<div class="slot"><div><div class="t">'+esc(b.time)+'</div><div class="sm">'+esc(u.name||'Alumno')+'</div><div class="xs mut">'+esc(relDay(b.date))+'</div></div><div class="row"><button class="btn sm w" data-act="rejectB" data-id="'+b.id+'">Rechazar</button><button class="btn sm" data-act="confirmB" data-id="'+b.id+'">Confirmar</button></div></div>'}).join(''):'<div class="card empty">No hay reservas pendientes.</div>';
  h+='<div class="sec">Pedidos de cambio de horario</div>';
  h+=chg.length?chg.map(c=>{const u=userById(c.studentId)||{},b=D.bookings.find(x=>x.id===c.bookingId)||{};return '<div class="card"><b>'+esc(u.name||'Alumno')+'</b><p class="sm" style="margin:6px 0"><span class="mut">De</span> '+esc(fShort(b.date||''))+' '+esc(b.time||'')+' <span class="mut">a</span> <b style="color:var(--acc)">'+esc(fShort(c.newDate))+' '+esc(c.newTime)+'</b></p>'+(c.reason?'<p class="mut sm">“'+esc(c.reason)+'”</p>':'')+'<div class="row" style="margin-top:10px"><button class="btn sm w" data-act="rejectC" data-id="'+c.id+'">Rechazar</button><button class="btn sm" data-act="approveC" data-id="'+c.id+'">Aprobar cambio</button>'+(u.whatsapp?'<a class="btn sm wa" target="_blank" rel="noopener" href="'+esc(waLink(u.whatsapp))+'">'+IC.wa+'</a>':'')+'</div></div>'}).join(''):'<div class="card empty">No hay pedidos de cambio.</div>';
  return h;
  }
  h+='<div class="sec" style="margin-top:4px">Horarios del mes</div>'+monthScheduler();
  const slots=D.slots.filter(s=>s.date>=t).sort(byDT).slice(0,80),days=[...new Set(slots.map(s=>s.date))];
  h+='<details class="card"><summary class="between" style="cursor:pointer;list-style:none"><b>Turnos día por día</b><span class="mut sm">Ver / quitar</span></summary><div style="margin-top:12px"><button class="btn sm g" data-act="newSlot" style="margin-bottom:10px">+ Turno especial</button>';
  if(!days.length)h+='<div class="empty">No hay turnos cargados.</div>';
  days.forEach(d=>{
    h+='<h3 style="margin:14px 0 8px">'+esc(relDay(d))+'</h3>';
    slots.filter(s=>s.date===d).forEach(s=>{
      const bs=D.bookings.filter(b=>b.slotId===s.id&&activeB(b));
      h+='<div class="slot"><div><div class="t">'+esc(s.time)+'</div><div class="xs mut">'+bs.length+'/'+(s.capacity||1)+' · '+(bs.map(b=>esc((userById(b.studentId)||{}).name||'?')).join(', ')||'Sin reservas')+'</div></div><div class="row" style="flex-wrap:nowrap">'+(bs.length<(s.capacity||1)?'<button class="btn sm" data-act="assignSlot" data-id="'+s.id+'">Asignar</button>':'')+'<button class="btn sm w" data-act="delSlot" data-id="'+s.id+'">Quitar</button></div></div>';
    });
  });
  h+='</div></details>';
  return h;
},
payments(){
  const mk=S.payMonth||monthKey(),st=students().filter(s=>s.active!==false);
  const paid=st.filter(s=>(payOf(s.id,mk)||{}).paid);
  const total=paid.reduce((a,s)=>a+Number((payOf(s.id,mk)||{}).amount||0),0);
  let h=top('Pagos','Cuotas mensuales');
  h+='<div class="card hero"><div class="between"><button class="btn sm g" data-act="payNav" data-n="-1" aria-label="Mes anterior">‹</button><h3>'+fMonth(mk)+'</h3><button class="btn sm g" data-act="payNav" data-n="1" aria-label="Mes siguiente">›</button></div>'+
  '<div class="row" style="margin-top:14px;align-items:flex-end;gap:16px"><div class="big" style="font-size:72px">'+paid.length+'<span style="font-size:36px;color:var(--mut)">/'+st.length+'</span></div><div class="sm mut" style="padding-bottom:10px">pagaron<br>$'+total.toLocaleString('es-AR')+' cobrado</div></div>'+
  '<div style="height:8px;border-radius:4px;background:var(--s2);overflow:hidden;margin-top:10px"><div style="height:100%;width:'+(st.length?paid.length/st.length*100:0)+'%;background:var(--acc)"></div></div></div>';
  h+='<div class="card list">'+(st.length?st.map(s=>{const p=payOf(s.id,mk);return '<div class="item"><div class="grow"><b>'+esc(s.name)+'</b><div class="xs mut">'+(p&&p.paid?'Pagó el '+esc(fShort(p.paidAt||mk+'-01'))+(p.amount?' · $'+esc(Number(p.amount).toLocaleString('es-AR')):''):(()=>{const x=expectedFor(s,mk);return x?'A cobrar '+money(x.amount)+' · '+esc(x.detail):'Sin plan este mes'})())+'</div></div>'+(!(p&&p.paid)&&s.whatsapp?'<a class="btn sm g" aria-label="Recordar por WhatsApp" target="_blank" rel="noopener" href="'+esc(waLink(s.whatsapp,'Hola '+(s.name||'').split(' ')[0]+'! Te recuerdo que está pendiente la cuota de '+fMonth(mk)+'.'))+'">'+IC.wa+'</a>':'')+'<button class="btn sm '+(p&&p.paid?'g':'w')+'" data-act="togglePay" data-id="'+esc(s.id)+'" data-m="'+mk+'">'+(p&&p.paid?'Pagado ✓':'No pagó')+'</button></div>'}).join(''):'<div class="empty">No hay alumnos activos.</div>')+'</div>';
  h+=pricesCard();
  return h;
},
plans(){
  const ps=D.plans.slice().sort((a,b)=>(b.date||'').localeCompare(a.date||''));
  let h=top('Planes','Rutinas para días sin clase');
  h+='<button class="btn full" style="margin-bottom:14px" data-act="newPlan">Nuevo plan</button>';
  h+=ps.length?ps.map(planCard).join(''):'<div class="card empty">Todavía no cargaste planes.</div>';
  return h;
}
};

/* ---------- sheets ---------- */
function sheet(html,onSubmit){
  $sh.innerHTML='<div class="sheetBg" id="shBg"><div class="sheet" role="dialog"><div class="grab"></div>'+html+'</div></div>';
  const f=$sh.querySelector('form');
  if(f&&onSubmit)f.addEventListener('submit',async e=>{e.preventDefault();const b=f.querySelector('button[type=submit],button:not([type])');if(b)b.disabled=true;const ok=await onSubmit(f);if(ok!==false)close();else if(b)b.disabled=false});
}
function close(){$sh.innerHTML=''}
$sh.addEventListener('click',e=>{if(e.target.id==='shBg'||e.target.closest('[data-close]'))close()});

function confirmSheet(title,text,label,fn){
  sheet('<h2>'+title+'</h2><p class="mut" style="margin:8px 0 18px">'+text+'</p><div class="grid2"><button class="btn g" data-close>Volver</button><button class="btn w" id="cfOk">'+label+'</button></div>');
  document.getElementById('cfOk').onclick=async()=>{close();await fn()};
}

const KINDS=['Gimnasio','Running','Bici','Natación','Funcional','Deporte','Yoga / movilidad','Caminata','Otro'];
// Tarjeta del día elegido en el calendario: qué se entrenó y a qué hora, con un lápiz para editar.
function dayCard(d,sid){
  if(!d)return '';
  const isT=S.me.role==='trainer',t=today();
  const logs=RAW.logs.filter(l=>l.studentId===sid&&l.date===d);
  const bk=(isT?D:RAW).bookings.filter(b=>b.studentId===sid&&b.date===d&&b.status==='confirmed').sort(byDT);
  const canEd=l=>isT?(!isPersonal(l)&&tidOf(l)===S.me.id):isPersonal(l);
  const used=new Set(),items=[];
  bk.forEach(b=>{const l=logs.find(x=>!isPersonal(x)&&tidOf(x)===tidOf(b)&&!used.has(x.id));if(l)used.add(l.id);items.push({tm:(l&&l.time)||b.time,l,b})});
  logs.filter(l=>!used.has(l.id)).forEach(l=>items.push({tm:l.time||'',l}));
  items.sort((x,y)=>(x.tm||'99').localeCompare(y.tm||'99'));
  let h='<div class="card dayc"><div class="between"><h3>'+esc(fDate(d))+'</h3>'+(d===t?'<span class="pill">Hoy</span>':'')+'</div>';
  if(!items.length)h+='<p class="mut sm" style="margin-top:8px">'+(d>t?'No tenés nada para este día.':'No hay nada cargado este día.')+'</p>';
  items.forEach(({tm,l,b})=>{
    const P=l&&isPersonal(l),tid=tidOf(l||b);
    const title=P?(l.kind||'Entrenamiento personal'):'Clase con '+tName(tid);
    const meta=[tm?tm+' hs':'',P&&l.minutes?l.minutes+' min':'',P?'Personal':''].filter(Boolean).join(' · ');
    let ed='';
    if(l&&canEd(l))ed='<button class="btn sm g ic" data-act="editLog" data-id="'+esc(l.id)+'" aria-label="Editar">'+IC.pen+'<span>Editar</span></button>';
    else if(!l&&isT&&tid===S.me.id&&d<=t)ed='<button class="btn sm g ic" data-act="day" data-d="'+d+'" data-s="'+esc(sid)+'" data-tm="'+esc(b.time)+'" aria-label="Cargar">'+IC.pen+'<span>Cargar</span></button>';
    h+='<div class="dayi'+(P?' p':'')+'"><div class="between" style="align-items:flex-start;gap:10px"><div class="grow"><b>'+esc(title)+'</b><div class="xs mut" style="margin-top:2px">'+esc(meta)+'</div></div>'+ed+'</div>'+
      (l&&(l.groups||[]).length?'<div class="chips" style="margin-top:8px">'+l.groups.map(g=>'<span class="tag">'+esc(g)+'</span>').join('')+'</div>':'')+
      (l&&l.notes?'<p class="sm" style="margin-top:8px;white-space:pre-wrap">'+esc(l.notes)+'</p>':'')+
      (!l?'<p class="xs mut" style="margin-top:6px">'+(d>t?'Clase reservada.':isT?'Todavía no cargaste lo que entrenaron.':'Tu profe todavía no cargó lo que entrenaron.')+'</p>':'')+'</div>';
  });
  if(d<=t)h+='<button class="btn g full" style="margin-top:12px" data-act="day" data-d="'+d+'" data-s="'+esc(sid)+'">'+(isT?'+ Cargar clase':'+ Agregar entrenamiento')+'</button>';
  return h+'</div>';
}
function daySheet(d,sid,lid,tm){
  const isT=S.me.role==='trainer';
  const l=lid?RAW.logs.find(x=>x.id===lid):null;
  const sel=new Set(l?l.groups||[]:[]);let kind=l&&l.kind||'';
  const now=new Date(),tDef=l?(l.time||''):(tm||(d===today()?String(now.getHours()).padStart(2,'0')+':'+String(now.getMinutes()).padStart(2,'0'):''));
  sheet('<h2>'+(l?'Editar entrenamiento':isT?'Cargar clase':'Nuevo entrenamiento')+'</h2><p class="mut sm" style="margin:4px 0 0">'+esc(fDate(d))+'</p>'+
  '<form style="margin-top:16px">'+(isT?'<label class="f">Hora<input type="time" id="lTime" value="'+esc(tDef)+'"></label><div class="sec" style="margin-top:4px">¿Qué se entrenó?</div>':'<div class="sec" style="margin-top:0;color:var(--vio)">Entrenamiento personal</div><div class="chips" id="kch">'+KINDS.map(k=>'<span class="chip kd'+(k===kind?' on':'')+'" data-k="'+esc(k)+'">'+esc(k)+'</span>').join('')+'</div><div class="grid2" style="margin-top:14px"><label class="f">Hora<input type="time" id="lTime" value="'+esc(tDef)+'"></label><label class="f">Duración (min)<input id="lMin" inputmode="numeric" placeholder="Ej. 45" value="'+(l&&l.minutes?esc(l.minutes):'')+'"></label></div><div class="sec">Grupos (opcional)</div>')+
  '<div class="chips" id="gch">'+GROUPS.map(g=>'<span class="chip'+(sel.has(g)?' on':'')+'" data-g="'+esc(g)+'">'+esc(g)+'</span>').join('')+'</div>'+
  '<label class="f" style="margin-top:14px">Detalles (opcional)<textarea id="lNotes" placeholder="'+(isT?'Ej. sentadilla 4x8 con 60 kg':'Ej. 5 km a ritmo suave')+'">'+(l&&l.notes?esc(l.notes):'')+'</textarea></label><div id="lErr" class="err" hidden>'+(isT?'Elegí al menos un grupo.':'Elegí el tipo de entrenamiento o algún grupo.')+'</div><button class="btn full">Guardar</button>'+(l?'<button type="button" class="btn w full" style="margin-top:8px" id="lDel">Borrar</button>':'')+'</form>',
  async()=>{if(isT?!sel.size:(!kind&&!sel.size)){document.getElementById('lErr').hidden=false;return false}
    const data={groups:[...sel],notes:document.getElementById('lNotes').value.trim(),time:document.getElementById('lTime').value||''};
    if(!isT){data.kind=kind;data.minutes=Number((document.getElementById('lMin').value||'').replace(/\D/g,''))||0}
    if(l)return patch('logs',l.id,data).then(ok=>{if(ok)toast('Cambios guardados');return ok});
    Object.assign(data,{studentId:sid,date:d,by:S.me.role,createdAt:new Date().toISOString()});
    if(!isT){data.personal=true;data.trainerId=null}
    S.calDay=d;
    return put('logs',newId(),data).then(ok=>{if(ok)toast(isT?'Clase guardada':'Entrenamiento guardado');return ok})});
  $sh.querySelector('#gch').addEventListener('click',e=>{const c=e.target.closest('.chip');if(!c)return;const g=c.dataset.g;sel.has(g)?sel.delete(g):sel.add(g);c.classList.toggle('on')});
  const kc=$sh.querySelector('#kch');if(kc)kc.addEventListener('click',e=>{const c=e.target.closest('.chip');if(!c)return;kind=kind===c.dataset.k?'':c.dataset.k;kc.querySelectorAll('.chip').forEach(x=>x.classList.toggle('on',x.dataset.k===kind))});
  const db=$sh.querySelector('#lDel');if(db)db.onclick=async()=>{if(await del('logs',l.id)){close();toast('Borrado')}};
}

function changeSheet(bid){
  const b=RAW.bookings.find(x=>x.id===bid);if(!b)return;
  const t=today(),opts=RAW.slots.filter(s=>tidOf(s)===tidOf(b)&&s.date>=t&&s.date<=addDays(t,14)&&s.id!==b.slotId&&slotTaken(s)<(s.capacity||1)).sort(byDT);
  sheet('<h2>Cambiar horario</h2><p class="mut" style="margin:6px 0 16px">Tu clase actual: <b style="color:var(--ink)">'+esc(fDate(b.date))+' a las '+esc(b.time)+'</b>. El entrenador tiene que aprobar el cambio.</p><form>'+
  '<label class="f">Nuevo horario<select id="cSlot">'+(opts.length?opts.map(s=>'<option value="'+s.id+'">'+esc(fShort(s.date))+' · '+esc(s.time)+'</option>').join(''):'')+'<option value="other">Otro día y hora (a coordinar)</option></select></label>'+
  '<div id="cOther" class="grid2" '+(opts.length?'hidden':'')+'><label class="f">Día<input type="date" id="cDate" min="'+t+'" value="'+b.date+'"></label><label class="f">Hora<input type="time" id="cTime" value="'+esc(b.time)+'"></label></div>'+
  '<label class="f">Motivo<textarea id="cReason" placeholder="Ej. me surgió una reunión"></textarea></label><button class="btn full">Enviar pedido</button></form>',
  async()=>{const v=document.getElementById('cSlot').value;let nd,nt,sl=null;
    if(v==='other'){nd=document.getElementById('cDate').value;nt=document.getElementById('cTime').value;if(!nd||!nt){toast('Completá día y hora');return false}}
    else{const s=RAW.slots.find(x=>x.id===v);nd=s.date;nt=s.time;sl=s.id}
    const ok=await put('changes',newId(),{trainerId:tidOf(b),bookingId:b.id,studentId:b.studentId,newDate:nd,newTime:nt,newSlotId:sl,reason:document.getElementById('cReason').value.trim(),status:'pending',createdAt:new Date().toISOString()});
    if(ok)toast('Pedido enviado al entrenador');return ok});
  const sel=document.getElementById('cSlot');sel.onchange=()=>{document.getElementById('cOther').hidden=sel.value!=='other'};
}

function slotSheet(){
  const t=today();
  sheet('<h2>Agregar horario</h2><form style="margin-top:14px"><div class="grid2"><label class="f">Día<input type="date" id="sDate" min="'+t+'" value="'+t+'" required></label><label class="f">Hora<input type="time" id="sTime" value="18:00" required></label></div>'+
  '<div class="grid2"><label class="f">Cupo<input type="number" id="sCap" min="1" max="50" value="4" required></label><label class="f">Repetir<select id="sRep"><option value="1">Solo ese día</option><option value="4">4 semanas</option><option value="8">8 semanas</option><option value="13">3 meses</option></select></label></div>'+
  '<label class="f">Nota (opcional)<input id="sNote" placeholder="Ej. Funcional en plaza"></label><button class="btn full">Publicar horario</button></form>',
  async()=>{const d=document.getElementById('sDate').value,tm=document.getElementById('sTime').value,cap=+document.getElementById('sCap').value||1,rep=+document.getElementById('sRep').value,note=document.getElementById('sNote').value.trim();
    for(let i=0;i<rep;i++){const ds=addDays(d,i*7);if(D.slots.some(s=>s.date===ds&&s.time===tm))continue;if(!await put('slots',newId(),{date:ds,time:tm,capacity:cap,note}))return false}
    toast(rep>1?'Horarios publicados':'Horario publicado');return true});
}

function planSheet(p,sid){
  p=p||{studentId:sid||'all',date:'',title:'',exercises:'',notes:''};
  const st=students();
  sheet('<h2>'+(p.id?'Editar plan':'Nuevo plan')+'</h2><form style="margin-top:14px">'+
  '<label class="f">Para<select id="pFor"><option value="all">Todos los alumnos</option>'+st.map(s=>'<option value="'+esc(s.id)+'" '+(p.studentId===s.id?'selected':'')+'>'+esc(s.name)+'</option>').join('')+'</select></label>'+
  '<div class="grid2"><label class="f">Día (opcional)<input type="date" id="pDate" value="'+esc(p.date)+'"></label><label class="f">Título<input id="pTitle" required value="'+esc(p.title)+'" placeholder="Ej. Tren inferior en casa"></label></div>'+
  '<label class="f">Ejercicios, uno por línea<textarea id="pEx" style="min-height:150px" placeholder="Sentadilla búlgara 4x10 por pierna&#10;Puente de glúteo 4x15&#10;Plancha 3x40s">'+esc(p.exercises)+'</textarea></label>'+
  '<label class="f">Indicaciones<textarea id="pNotes" placeholder="Ej. 60s de descanso entre series">'+esc(p.notes)+'</textarea></label><button class="btn full">Guardar plan</button></form>',
  async()=>{const g=id=>document.getElementById(id).value;const data={studentId:g('pFor'),date:g('pDate'),title:g('pTitle').trim(),exercises:g('pEx'),notes:g('pNotes').trim(),createdAt:p.createdAt||new Date().toISOString()};
    const ok=await put('plans',p.id||newId(),data);if(ok)toast('Plan guardado');return ok});
  if(p.studentId==='all')document.getElementById('pFor').value='all';
}

function openPlanSheet(id){const p=D.plans.find(x=>x.id===id);if(!p)return;sheet(planCard(p).replace('class="card"','class="card" style="border:0;padding:0;background:none"')+'<button class="btn g full" data-close>Cerrar</button>')}

function editPersonSheet(u,isTrainer){
  sheet('<h2>Editar datos</h2><form style="margin-top:14px"><label class="f">Nombre<input id="eName" required value="'+esc(u.name)+'"></label><label class="f">WhatsApp'+telIn('eWa',u.whatsapp,'',1)+'</label>'+
  (isTrainer?'<label class="f">Cuota mensual ($)<input id="eFee" inputmode="numeric" value="'+esc(u.fee||'')+'"></label>':'')+
  (FB.hasPassword()?'<label class="f">Nueva contraseña (dejar vacío para no cambiarla)<input id="ePass" type="password" minlength="6" autocomplete="new-password"></label>':'')+'<button class="btn full">Guardar</button></form>',
  async()=>{const data={name:document.getElementById('eName').value.trim(),whatsapp:telVal('eWa')};
    if(isTrainer)data.fee=Number(document.getElementById('eFee').value.replace(/\D/g,''))||0;
    const pw=(document.getElementById('ePass')||{}).value;if(pw){try{await FB.setPassword(pw)}catch(e){toast(e&&e.code==='auth/requires-recent-login'?'Para cambiar la contraseña, cerrá sesión y volvé a entrar':authMsg(e));return false}}
    const ok=await patch('users',u.id,data);if(ok)toast('Datos guardados');return ok});
}

/* ---------- actions ---------- */
const A={
  ntOpen(){ntSheet()},
  goReg(){S.authMode='reg';S.regStep=1;renderAuth()},
  goLogin(){if(S.reg&&S.reg.linked)FB.signOut();S.reg={};S.authMode='login';renderAuth()},
  async google(el){el.disabled=true;try{await FB.google()}catch(e){if(e&&e.code!=='auth/popup-closed-by-user'&&e.code!=='auth/cancelled-popup-request')toast(authMsg(e))}el.disabled=false},
  async forgot(){const em=(document.getElementById('lEmail').value||'').trim().toLowerCase(),er=document.getElementById('lerr');
    if(!em){er.textContent='Escribí tu email arriba y tocá de nuevo.';er.hidden=false;return}
    try{await FB.resetPassword(em);er.hidden=true;toast('Te mandamos un mail para cambiar la contraseña')}catch(e){er.textContent=authMsg(e);er.hidden=false}},
  regBack(){S.regStep=1;renderAuth()},
  regRole(el){const g=id=>(document.getElementById(id)||{}).value;S.reg={...S.reg,role:el.dataset.r,name:g('rName')||S.reg.name,email:g('rEmail')||S.reg.email,whatsapp:telVal('rWa')||S.reg.whatsapp};renderAuth()},
  logout(){if(NT.push&&FB.pushDisable)FB.pushDisable();NT.push=false;clearData();FB.signOut();S.me=null;S.view='home';S.pmMonth=null;S.pmFor=null;S.ctxT=null;S.tmMonth=null;S.wk=null;S.sub=null;S.authMode='login';render()},
  logoutAsk(){sheet('<h2>'+esc(S.me.name)+'</h2><p class="mut" style="margin:6px 0 18px">'+esc(S.me.email)+' · '+(S.me.role==='trainer'?'Entrenador':'Alumno')+'</p>'+(S.me.role==='trainer'?'<button class="btn g full" style="margin-bottom:10px" id="edT">Editar mis datos y WhatsApp</button>':'')+'<button class="btn g full" style="margin-bottom:10px" id="ntB">Notificaciones · <span class="mut">'+ntStatusLine()+'</span></button><button class="btn w full" id="lo">Cerrar sesión</button>');document.getElementById('ntB').onclick=()=>ntSheet();document.getElementById('lo').onclick=()=>{close();A.logout()};const ed=document.getElementById('edT');if(ed)ed.onclick=()=>editPersonSheet(S.me,false)},
  bookSlot(el){const s=D.slots.find(x=>x.id===el.dataset.id);if(!s)return;
    confirmSheet('Reservar clase',esc(fDate(s.date))+' a las '+esc(s.time)+'. Tu entrenador la tiene que confirmar.','Reservar',async()=>{
      if(slotTaken(s)>=(s.capacity||1)){toast('Ese horario se completó');return}
      if(await put('bookings',newId(),{studentId:S.me.id,slotId:s.id,date:s.date,time:s.time,status:'pending',createdAt:new Date().toISOString()}))toast('Reserva enviada')});
    document.getElementById('cfOk').className='btn'},
  cancelB(el){confirmSheet('Cancelar reserva','¿Seguro que querés cancelar esta clase?','Cancelar clase',async()=>{if(await patch('bookings',el.dataset.id,{status:'cancelled'}))toast('Reserva cancelada')})},
  askChange(el){changeSheet(el.dataset.id)},
  async confirmB(el){if(await patch('bookings',el.dataset.id,{status:'confirmed'}))toast('Clase confirmada')},
  async rejectB(el){if(await patch('bookings',el.dataset.id,{status:'rejected'}))toast('Reserva rechazada')},
  async approveC(el){const c=D.changes.find(x=>x.id===el.dataset.id);if(!c)return;
    if(await patch('bookings',c.bookingId,{date:c.newDate,time:c.newTime,slotId:c.newSlotId||null,status:'confirmed'})){await patch('changes',c.id,{status:'approved'});toast('Cambio aprobado')}},
  async rejectC(el){if(await patch('changes',el.dataset.id,{status:'rejected'}))toast('Cambio rechazado')},
  newSlot(){slotSheet()},
  delSlot(el){const n=D.bookings.filter(b=>b.slotId===el.dataset.id&&activeB(b)).length;confirmSheet('Quitar horario',n?'Hay '+n+' reserva(s) en este horario; se van a cancelar.':'Se quita de la lista de horarios.','Quitar',async()=>{for(const b of D.bookings.filter(b=>b.slotId===el.dataset.id&&activeB(b)))await patch('bookings',b.id,{status:'cancelled'});await del('slots',el.dataset.id)})},
  day(el){daySheet(el.dataset.d,el.dataset.s,null,el.dataset.tm)},
  calDay(el){S.calDay=el.dataset.d;render()},
  editLog(el){const l=RAW.logs.find(x=>x.id===el.dataset.id);if(l)daySheet(l.date,l.studentId,l.id)},
  calNav(el){S.calMonth=shiftMonth(S.calMonth||monthKey(),+el.dataset.n);S.calDay=null;render()},
  payNav(el){S.payMonth=shiftMonth(S.payMonth||monthKey(),+el.dataset.n);render()},
  async togglePay(el){const sid=el.dataset.id,m=el.dataset.m,p=payOf(sid,m),u=userById(sid)||{};
    if(p&&p.paid){await put('payments',p.id,{studentId:sid,month:m,paid:false,amount:0,paidAt:null,trainerId:ctxT()});return}
    sheet('<h2>Registrar pago</h2><p class="mut" style="margin:6px 0 14px">'+esc(u.name)+' · '+fMonth(m)+'</p><form><div class="grid2"><label class="f">Monto ($)<input id="pyA" inputmode="numeric" value="'+esc((expectedFor(u,m)||{}).amount||'')+'"></label><label class="f">Medio<select id="pyM"><option>Efectivo</option><option>Transferencia</option><option>Mercado Pago</option><option>Otro</option></select></label></div><button class="btn full">Marcar como pagado</button></form>',
    async()=>{const ok=await put('payments',p?p.id:payId(sid,m),{trainerId:ctxT(),studentId:sid,month:m,paid:true,amount:Number(document.getElementById('pyA').value.replace(/\D/g,''))||0,method:document.getElementById('pyM').value,paidAt:today()});if(ok)toast('Pago registrado');return ok})},
  openStudent(el){S.view='student';S.sub=el.dataset.id;S.studentTab='ficha';S.calMonth=null;render();scrollTo(0,0)},
  stTab(el){S.studentTab=el.dataset.t;render()},
  agTab(el){S.agTab=el.dataset.t;render();scrollTo(0,0)},
  editStudent(el){const s=students().find(x=>x.id===el.dataset.id);if(!s)return;
    sheet('<h2>'+esc(s.name)+'</h2><form style="margin-top:14px"><label class="f">Cuota fija mensual ($, opcional)<input id="eFee" inputmode="numeric" value="'+esc(s.link.fee||'')+'"></label><p class="xs mut" style="margin-bottom:12px">Se usa solo si el alumno no tiene plan del mes con vos.</p><button class="btn full">Guardar</button></form>',
    async()=>{const ok=await patch('links',s.link.id,{fee:Number(document.getElementById('eFee').value.replace(/\D/g,''))||0});if(ok)toast('Guardado');return ok})},
  async toggleActive(el){const s=students().find(x=>x.id===el.dataset.id);if(s)await patch('links',s.link.id,{status:s.active?'inactive':'active'})},
  delStudent(el){const s=students().find(x=>x.id===el.dataset.id);if(!s)return;confirmSheet('Desvincular alumno',esc(s.name)+' deja de ser tu alumno. Su cuenta y su historial siguen existiendo, y puede volver a vincularse.','Desvincular',async()=>{await del('links',s.link.id);S.view='students';render()})},
  async linkAccept(el){if(await patch('links',el.dataset.id,{status:'active',acceptedAt:new Date().toISOString()}))toast('Alumno agregado')},
  async linkReject(el){if(await patch('links',el.dataset.id,{status:'rejected'}))toast('Solicitud rechazada')},
  addStudent(){sheet('<h2>Agregar alumno</h2><p class="mut sm" style="margin:6px 0 14px">El alumno tiene que estar registrado en Treno.</p><form><div id="asErr" class="err" hidden></div><label class="f">Email del alumno<input id="asEm" type="email" required></label><button class="btn full">Agregar</button></form>',
    async()=>{const em=document.getElementById('asEm').value.trim().toLowerCase(),er=document.getElementById('asErr'),u=userById(em)||await db.collection('users').doc(em).get().then(x=>x.exists?{id:x.id,...x.data()}:null).catch(()=>null);
      if(!u||u.role!=='student'){er.textContent='No hay un alumno registrado con ese email. Pedile que se cree una cuenta en Treno.';er.hidden=false;return false}
      const ex=linkOf(S.me.id,em);if(ex&&ex.status!=='rejected'&&ex.status!=='pending'){er.textContent='Ya es tu alumno.';er.hidden=false;return false}
      const ok=await put('links',S.me.id+'__'+em,{trainerId:S.me.id,studentId:em,status:'active',requestedBy:'trainer',createdAt:new Date().toISOString()});if(ok)toast(u.name+' ahora es tu alumno');return ok})},
  setCtx(el){S.ctxT=el.dataset.id;S.pmFor=null;S.pmMonth=null;S.wk=null;if(el.dataset.go)S.view=el.dataset.go;render()},
  addTrainer(){const mine=new Map(myLinks().map(l=>[l.trainerId,l]));
    const list=()=>{const q=((document.getElementById('atQ')||{}).value||'').toLowerCase();return RAW.users.filter(u=>u.role==='trainer'&&(!q||(u.name||'').toLowerCase().includes(q)||u.id.includes(q))).sort((a,b)=>(a.name||'').localeCompare(b.name||'')).map(u=>{const l=mine.get(u.id),st=l&&l.status;return '<div class="item"><div class="av">'+esc(initials(u.name))+'</div><div class="grow"><b>'+esc(u.name)+'</b><div class="xs mut">'+esc(u.bio||u.email)+'</div></div>'+(st==='active'||st==='inactive'?'<span class="pill ok">Tu profe</span>':st==='pending'?'<span class="pill warn">Enviada</span>':'<button class="btn sm" data-req="'+esc(u.id)+'">Solicitar</button>')+'</div>'}).join('')||'<div class="empty">No encontramos profes.</div>'};
    sheet('<h2>Agregar profe</h2><p class="mut sm" style="margin:6px 0 14px">Buscá a tu profe y mandale una solicitud. Cuando la acepte, vas a ver sus horarios, planes y pagos.</p><label class="f"><input id="atQ" placeholder="Buscar por nombre o email"></label><div class="list" id="atL">'+list()+'</div><button class="btn g full" style="margin-top:12px" data-close>Listo</button>');
    const L=document.getElementById('atL');document.getElementById('atQ').oninput=()=>{L.innerHTML=list()};
    L.onclick=async e=>{const b=e.target.closest('[data-req]');if(!b)return;b.disabled=true;const t=b.dataset.req;
      if(await put('links',t+'__'+S.me.id,{trainerId:t,studentId:S.me.id,status:'pending',requestedBy:'student',createdAt:new Date().toISOString()})){mine.set(t,{status:'pending'});L.innerHTML=list();toast('Solicitud enviada')}}},
  unlinkTrainer(el){const l=RAW.links.find(x=>x.id===el.dataset.id);if(!l)return;confirmSheet(l.status==='pending'?'Cancelar solicitud':'Desvincular profe','Vas a dejar de ver los horarios, planes y pagos de '+esc(tName(l.trainerId))+'. Tu historial de entrenamientos queda.','Confirmar',async()=>{await del('links',l.id);toast('Listo')})},
  newPlan(el){planSheet(null,el.dataset.s)},
  editPlan(el){planSheet(D.plans.find(p=>p.id===el.dataset.id))},
  delPlan(el){confirmSheet('Borrar plan','Esta acción no se puede deshacer.','Borrar',async()=>{await del('plans',el.dataset.id)})},
  openPlan(el){openPlanSheet(el.dataset.id)},
  tmNav(el){const nk=shiftMonth(S.tmMonth||monthKey(),+el.dataset.n);if(nk<monthKey())return;S.tmMonth=nk;render()},
  tmCell(el){const k=el.dataset.k;S.tm.cells.has(k)?S.tm.cells.delete(k):S.tm.cells.add(k);render()},
  tmDay(el){const d=el.dataset.d;S.tm.closed.has(d)?S.tm.closed.delete(d):S.tm.closed.add(d);render()},
  tmCap(el){S.tm.cap=Math.max(1,Math.min(50,S.tm.cap+ +el.dataset.n));render()},
  tmAddTime(){const v=(document.getElementById('tmNewTime')||{}).value;if(!v)return;if(!S.tm.times.includes(v)){S.tm.times.push(v);S.tm.times.sort()}[1,2,3,4,5].forEach(w=>S.tm.cells.add(w+'|'+v));render()},
  tmSave(){const p=tmPlan(),mk=S.tm.mk,cap=S.tm.cap;
    confirmSheet('Publicar '+fMonth(mk),'Quedan <b>'+p.want.length+' turnos</b> en el mes.<br>Se crean '+p.add.length+', se quitan '+p.rem.length+(p.capChg.length?' y '+p.capChg.length+' cambian de cupo':'')+'.'+(p.remBooked.length?'<br><span style="color:var(--warn)">'+p.remBooked.length+' de los turnos que se quitan tienen reservas: se van a cancelar.</span>':''),'Publicar',async()=>{
      toast('Guardando '+(p.add.length+p.rem.length+p.capChg.length)+' cambios…');let fail=0;
      for(const w of p.add)if(!await put('slots',newId(),{date:w.date,time:w.time,capacity:cap,note:''}))fail++;
      for(const s of p.capChg)if(!await patch('slots',s.id,{capacity:cap}))fail++;
      for(const s of p.rem){for(const b of D.bookings.filter(b=>b.slotId===s.id&&activeB(b)))await patch('bookings',b.id,{status:'cancelled'});if(!await del('slots',s.id))fail++}
      S.tmFor=null;render();toast(fail?fail+' cambios no se guardaron':'Mes publicado')});
    document.getElementById('cfOk').className='btn'},
  agNav(el){S.agMonth=shiftMonth(S.agMonth||monthKey(),+el.dataset.n);S.agDay=null;render()},
  agDay(el){S.agDay=el.dataset.d;render()},
  trCancelB(el){const b=D.bookings.find(x=>x.id===el.dataset.id);if(!b)return;const u=userById(b.studentId)||{};
    confirmSheet('Eliminar clase','Se elimina la clase de <b>'+esc(u.name||'alumno')+'</b> del '+esc(fDate(b.date))+' a las '+esc(b.time)+'. El lugar queda libre y, si tiene plan del mes, la cuota se recalcula.'+(u.whatsapp?'<br><br><a target="_blank" rel="noopener" href="'+esc(waLink(u.whatsapp,'Hola '+(u.name||'').split(' ')[0]+', te aviso que se cancela tu clase del '+fDate(b.date)+' a las '+b.time+'.'))+'">Avisarle por WhatsApp</a>':''),'Eliminar clase',async()=>{
      if(!await patch('bookings',b.id,{status:'cancelled',cancelledBy:'trainer'}))return;
      const mk=b.date.slice(0,7),en=enrollOf(b.studentId,mk);
      if(en){const n=D.bookings.filter(x=>x.studentId===b.studentId&&x.date.startsWith(mk)&&activeB(x)&&x.id!==b.id).length;const np=pricePer(n,en.companion);await patch('enrollments',en.id,{classes:n,pricePerClass:np,total:np*n})}
      toast('Clase eliminada')})},
  async agConfirmAll(el){const bs=D.bookings.filter(b=>b.date===el.dataset.d&&b.status==='pending');for(const b of bs)await patch('bookings',b.id,{status:'confirmed'});toast(bs.length+' turnos aceptados')},
  openAssign(el){openAssign(el.dataset.id||null)},
  goAssign(el){S.view='assign';S.sub=el.dataset.id;S.pmMonth=null;render();scrollTo(0,0)},
  assignSlot(el){const sl=D.slots.find(x=>x.id===el.dataset.id);if(!sl)return;
    const taken=new Set(D.bookings.filter(b=>b.slotId===sl.id&&activeB(b)).map(b=>b.studentId));
    const st=students().filter(u=>u.active!==false&&!taken.has(u.id));
    sheet('<h2>Asignar turno</h2><p class="mut" style="margin:6px 0 14px">'+esc(fDate(sl.date))+' a las '+esc(sl.time)+'</p>'+(st.length?'<form><label class="f">Alumno<select id="asSt">'+st.map(u=>'<option value="'+esc(u.id)+'">'+esc(u.name)+'</option>').join('')+'</select></label><button class="btn full">Asignar y confirmar</button></form>':'<div class="empty">Todos los alumnos activos ya están en este turno.</div>'),
    async()=>{if(slotTaken(sl)>=(sl.capacity||1)){toast('El turno está completo');return false}
      const sid=document.getElementById('asSt').value;const ok=await put('bookings',newId(),{studentId:sid,slotId:sl.id,date:sl.date,time:sl.time,status:'confirmed',assignedBy:'trainer',createdAt:new Date().toISOString()});if(ok)toast('Turno asignado a '+((userById(sid)||{}).name||'alumno'));return ok})},
  bkMode(el){S.bookMode=el.dataset.m;render()},
  wkNav(el){const base=S.wk||weekStart(today());const nk=addDays(base,7*+el.dataset.n);if(nk<weekStart(today()))return;S.wk=nk;render()},
  pmNav(el){const nk=shiftMonth(S.pmMonth||monthKey(),+el.dataset.n);if(nk<monthKey())return;S.pmMonth=nk;render()},
  pmCell(el){const k=el.dataset.k;S.pm.has(k)?S.pm.delete(k):S.pm.add(k);render()},
  pmDuo(){S.pmDuo=!S.pmDuo;render()},
  pmDay(el){pmDaySheet(el.dataset.d)},
  pmCancel(el){const en=D.enrollments.find(e=>e.id===el.dataset.id);if(!en)return;
    confirmSheet('Cancelar plan','Se cancelan las clases que quedan de '+fMonth(en.month)+' y podés armar el plan de nuevo.','Cancelar plan',async()=>{
      for(const b of D.bookings.filter(b=>b.enrollmentId===en.id&&activeB(b)&&b.date>=today()))await patch('bookings',b.id,{status:'cancelled'});
      if(await patch('enrollments',en.id,{status:'cancelled'}))toast('Plan cancelado')})},
  pmGo(){
    const mk=S.pmMonth||monthKey(),sid=S.pmSid||S.me.id,trv=S.me.role==='trainer',mine=D.bookings.filter(b=>b.studentId===sid),duo=!!S.pmDuo,dn=(document.getElementById('pmDuoName')||{}).value||'';S.pmDuoName=dn;
    const picks=pmSel(mk,sid).ok;
    if(!picks.length)return;
    const pat=[...S.pm].map(k=>{const [w,t]=k.split('|');return{dow:+w,time:t}}),per=pat.length,pp=pricePer(picks.length,duo),total=pp*picks.length;
    sheet('<h2>Plan de '+fMonth(mk)+'</h2><p class="mut" style="margin:6px 0 12px">'+esc(patternLabel(pat)||'Días sueltos')+(S.pmAdd.size?' + días elegidos a mano':'')+(duo?' · acompañado':'')+'</p>'+
      '<div class="card" style="background:var(--s2)"><div class="between sm"><span class="mut">Clases</span><b>'+picks.length+'</b></div><div class="between sm" style="margin-top:6px"><span class="mut">Precio por clase</span><b>'+money(pp)+'</b></div><div class="between" style="margin-top:10px;padding-top:10px;border-top:1px solid var(--line)"><span>A abonar'+(duo?' por persona':'')+'</span><b class="disp" style="font-size:28px;color:var(--acc)">'+money(total)+'</b></div>'+(duo?'<p class="xs mut" style="margin-top:6px">Total para los dos: '+money(total*2)+'</p>':'')+'</div>'+
      '<p class="mut sm" style="margin-bottom:16px">'+(trv?'Las clases quedan confirmadas y el alumno las ve en su app.':'Tu entrenador tiene que confirmar el plan. Vas a ver las clases en "Mis próximas clases".')+'</p><div class="grid2"><button class="btn g" data-close>Volver</button><button class="btn" id="pmOk">Confirmar</button></div>');
    document.getElementById('pmOk').onclick=async e=>{e.target.disabled=true;
      const eid=ctxT()+'_'+sid+'_'+mk;
      if(!await put('enrollments',eid,{studentId:sid,month:mk,pattern:pat,perWeek:per,companion:duo,companionName:dn.trim(),pricePerClass:pp,classes:picks.length,total,status:trv?'confirmed':'pending',createdAt:new Date().toISOString()})){e.target.disabled=false;return}
      let n=0;for(const s of picks){if(await put('bookings',newId(),{studentId:sid,slotId:s.id,date:s.date,time:s.time,status:trv?'confirmed':'pending',enrollmentId:eid,createdAt:new Date().toISOString()}))n++}
      if(n!==picks.length){const np=pricePer(n,duo);await patch('enrollments',eid,{classes:n,pricePerClass:np,total:np*n})}
      close();S.pm=new Set();S.pmEx=new Set();S.pmAdd=new Map();render();toast((trv?'Plan asignado: ':'Plan enviado: ')+n+' clases')}},
  async enConfirm(el){const en=D.enrollments.find(e=>e.id===el.dataset.id);if(!en)return;
    for(const b of D.bookings.filter(b=>b.enrollmentId===en.id&&b.status==='pending'))await patch('bookings',b.id,{status:'confirmed'});
    if(await patch('enrollments',en.id,{status:'confirmed'}))toast('Plan confirmado')},
  enDetail(el){const en=D.enrollments.find(e=>e.id===el.dataset.id);if(!en)return;
    const u=userById(en.studentId)||{},mk=en.month,[y,m]=mk.split('-').map(Number),off=(new Date(y,m-1,1).getDay()+6)%7,t=today();
    const bs=D.bookings.filter(b=>b.enrollmentId===en.id&&activeB(b));
    let cal=['L','M','M','J','V','S','D'].map(x=>'<div class="h">'+x+'</div>').join('');
    for(let i=0;i<off;i++)cal+='<div></div>';
    monthDates(mk).forEach(d=>{const tm=[...new Set(bs.filter(b=>b.date===d).map(b=>b.time))].sort();
      cal+='<div class="ed'+(tm.length?' on':'')+(d<t?' past':'')+'"><span class="n">'+(+d.slice(8))+'</span>'+tm.map(x=>'<span class="tm">'+esc(x)+'</span>').join('')+'</div>'});
    sheet('<h2>Plan de '+esc(u.name||'Alumno')+'</h2><p class="mut sm" style="margin:4px 0 12px">'+fMonth(mk)+' · '+bs.length+' clase'+(bs.length===1?'':'s')+(en.companion?' · acompañado'+(en.companionName?' con '+esc(en.companionName):''):'')+'</p>'+
      '<div class="ecal">'+cal+'</div>'+
      '<p class="mut sm" style="margin:12px 0 4px">'+esc(patternLabel(en.pattern))+'</p><p class="sm">'+en.classes+' clases × '+money(en.pricePerClass)+' = <b style="color:var(--acc)">'+money(en.total)+'</b></p>'+
      (en.status==='pending'?'<div class="grid2" style="margin-top:14px"><button class="btn w" id="edNo">Rechazar</button><button class="btn" id="edOk">Confirmar plan</button></div>':'')+
      '<button class="btn g full" style="margin-top:10px" data-close>Cerrar</button>');
    const ok=document.getElementById('edOk'),no=document.getElementById('edNo');
    if(ok)ok.onclick=async()=>{ok.disabled=true;await A.enConfirm(el);close()};
    if(no)no.onclick=()=>A.enReject(el)},
  enReject(el){const en=D.enrollments.find(e=>e.id===el.dataset.id);if(!en)return;
    confirmSheet('Rechazar plan','Se rechazan todas las clases de este plan.','Rechazar',async()=>{
      for(const b of D.bookings.filter(b=>b.enrollmentId===en.id&&activeB(b)))await patch('bookings',b.id,{status:'rejected'});
      if(await patch('enrollments',en.id,{status:'rejected'}))toast('Plan rechazado')})},
  editPrices(){const t=prices();
    const inp=(id,v,l,dis)=>'<label class="f">'+l+'<input id="'+id+'" inputmode="numeric" value="'+esc(v)+'" required '+(dis?'readonly':'')+'></label>';
    sheet('<h2>Precios por clase</h2><p class="mut sm" style="margin:6px 0 14px">Cada tramo se aplica según cuántas clases tiene el alumno en el mes. Podés cambiar los cortes y los precios.</p><form>'+
      t.map((x,i)=>'<div class="card" style="background:var(--s2);margin-bottom:10px"><b class="sm">'+(i===0?'Precio base':'Tramo '+(i+1))+'</b><div class="grid3" style="margin-top:8px">'+
        (i===0?inp('pt'+i,0,'Desde 1 clase',true):inp('pt'+i,x.over,'Más de (clases)'))+inp('ps'+i,x.solo,'Solo $')+inp('pd'+i,x.duo,'Compartida c/u $')+'</div></div>').join('')+
      '<p class="mut xs" style="margin-bottom:12px">Los planes ya armados mantienen el precio con el que se hicieron.</p><button class="btn full">Guardar precios</button></form>',
    async()=>{const g=id=>Number(String(document.getElementById(id).value).replace(/\D/g,''))||0;
      const tiers=t.map((_,i)=>({over:i?g('pt'+i):0,solo:g('ps'+i),duo:g('pd'+i)})).sort((a,b)=>a.over-b.over);
      const ok=await put('settings','prices_'+S.me.id,{tiers,updatedAt:new Date().toISOString()});if(ok)toast('Precios actualizados');return ok})},
  editMe(){editPersonSheet(S.me,false)},
  editMed(){sheet('<h2>Ficha médica</h2><form style="margin-top:14px">'+medFields(S.me.medical||{})+'<button class="btn full">Guardar ficha</button></form>',async()=>{const ok=await patch('users',S.me.id,{medical:readMed()});if(ok)toast('Ficha actualizada');return ok})}
};
document.addEventListener('click',e=>{
  if($sh.contains(e.target))return;
  const t=e.target.closest('[data-tab]');if(t){S.view=t.dataset.tab;S.sub=null;S.calMonth=null;close();render();scrollTo(0,0);return}
  const a=e.target.closest('[data-act]');if(a&&A[a.dataset.act]){e.preventDefault();A[a.dataset.act](a)}
});
document.addEventListener('input',e=>{if(e.target.id==='pmDuoName'){S.pmDuoName=e.target.value;return}if(e.target.id==='search'){S.q=e.target.value;const pos=e.target.selectionStart;render();const s=document.getElementById('search');if(s){s.focus();s.setSelectionRange(pos,pos)}}});
document.addEventListener('submit',async e=>{
  const f=e.target;if($sh.contains(f))return;e.preventDefault();
  if(f.id==='loginF'){
    const em=document.getElementById('lEmail').value.trim().toLowerCase(),pw=document.getElementById('lPass').value,er=document.getElementById('lerr');
    const btn=f.querySelector('button:not([type=button])');btn.disabled=true;
    try{await FB.signIn(em,pw)}catch(e){er.textContent=authMsg(e);er.hidden=false;btn.disabled=false;return}
  }
  if(f.id==='reg1'){
    const em=document.getElementById('rEmail').value.trim().toLowerCase(),er=document.getElementById('rerr');
    if(!validId(em)){er.textContent='Ese email tiene caracteres no válidos.';er.hidden=false;return}
    if(telLocal(document.getElementById('rWa').value).length<10){er.textContent='Revisá el número de WhatsApp.';er.hidden=false;return}
    const role=S.reg.role==='trainer'?'trainer':'student';
    S.reg={role,name:document.getElementById('rName').value.trim(),email:em,whatsapp:telVal('rWa'),pass:(document.getElementById('rPass')||{}).value||'',linked:S.reg.linked};
    if(role==='trainer'){const u={role:'trainer',name:S.reg.name,email:em,whatsapp:S.reg.whatsapp,bio:((document.getElementById('rBio')||{}).value||'').trim(),createdAt:new Date().toISOString()};
      const btn=f.querySelector('button:not([type=button])');btn.disabled=true;
      const msg=await createAccount(em,S.reg.pass,u);if(msg){er.textContent=msg;er.hidden=false;btn.disabled=false}else toast('¡Bienvenido/a a Treno!');return}
    S.regStep=2;renderAuth();scrollTo(0,0);
  }
  if(f.id==='reg2'){
    const r=S.reg,u={role:'student',name:r.name,email:r.email,whatsapp:r.whatsapp,medical:readMed(),createdAt:new Date().toISOString()};
    const btn=f.querySelector('button:not([type=button])');btn.disabled=true;
    const msg=await createAccount(r.email,r.pass,u);
    if(msg){const er=document.getElementById('rerr');er.textContent=msg;er.hidden=false;btn.disabled=false}else toast('¡Bienvenido/a!');
  }
});

function boot(){
  if(!window.FB||window.FB.error){db=null;S.authReady=true;render();return}
  db=FB.db;
  FB.onAuth(async user=>{
    S.authReady=true;
    if(!user){clearData();S.me=null;S.loaded=true;render();return}
    if(S.registering)return;
    const em=user.email.toLowerCase();
    if(S.me&&S.me.id===em)return;
    if(!await startSession(em)){S.me=null;S.authMode='reg';S.regStep=1;S.reg={email:em,name:user.displayName||'',linked:true};render();toast('Contanos un poco más para terminar tu cuenta')}
  });
}
if(window.FB)boot();else{window.addEventListener('fb-ready',boot,{once:true});setTimeout(()=>{if(!window.FB){$app.innerHTML='<div class="wrap"><div class="card"><h2>No se pudo conectar</h2><p class="mut" style="margin:8px 0 14px">Revisá tu conexión a internet y volvé a intentar.</p><button class="btn full" onclick="location.reload()">Reintentar</button></div></div>'}},12000)}
if('serviceWorker' in navigator&&location.protocol==='https:')navigator.serviceWorker.register('sw.js').catch(()=>{});
}
