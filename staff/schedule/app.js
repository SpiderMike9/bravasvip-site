/* BRAVAS scheduling dashboard UI. All text is set with textContent. */
import {createLocalStore} from './store-local.js';
const S=window.BravasSchedule,D=window.BravasDash;
const $=id=>document.getElementById(id);
const el=(t,c,x)=>{const n=document.createElement(t);if(c)n.className=c;if(x!==undefined)n.textContent=x;return n;};
const MONTHS=['January','February','March','April','May','June','July','August','September','October','November','December'];
const WD=['sunday','monday','tuesday','wednesday','thursday','friday','saturday'];
const cap=s=>s.charAt(0).toUpperCase()+s.slice(1);
const pad=n=>String(n).padStart(2,'0');
const isProd=/(^|\.)bravasvip\.com$/.test(location.hostname);
const demo=new URLSearchParams(location.search).has('demo')&&!isProd;
let store,user,role,items=[],artists={},liveFeed=null,editing=null,exc=[];
const today=S.easternNow(Date.now()).date;
let view={y:+today.slice(0,4),m:+today.slice(5,7)-1};
const ctx=()=>({artists,today});
const show=id=>['v-loading','v-login','v-denied','v-app'].forEach(v=>{$(v).hidden=v!==id;});
function toast(m,bad){const t=$('msg');t.textContent=m;t.className='toast'+(bad?' bad':'');t.hidden=false;clearTimeout(toast.t);toast.t=setTimeout(()=>{t.hidden=true;},bad?9000:4000);}
async function guard(fn){try{await fn();}catch(e){toast(e.message||String(e),true);}}

/* ---------- boot ---------- */
async function loadRef(){
 try{const r=await fetch('/assets/artists/artists.json',{cache:'no-cache'});artists=S.artistMap(await r.json());}catch(_){}
 try{const r=await fetch('/assets/flyers/flyers.json',{cache:'no-cache'});liveFeed=await r.json();}catch(_){}
}
async function boot(){
 await loadRef();
 if(demo){
  store=createLocalStore();$('demo-banner').hidden=false;
  const sel=el('select');sel.setAttribute('aria-label','Demo role');D.ROLES.forEach(r=>{const o=el('option','',r);o.value=r;if(r===store.getRole())o.selected=true;sel.append(o);});
  sel.addEventListener('change',()=>{store.setRole(sel.value);boot2();});$('roleSel').append('Demo role: ',sel);$('roleSel').hidden=false;
  return boot2();
 }
 try{
  const {createFirebaseStore}=await import('./store-firebase.js');store=await createFirebaseStore();
  $('signout').hidden=false;$('signout').onclick=()=>store.signOut();
  store.watch(async s=>{
   if(s.state==='signedOut'){show('v-login');return;}
   if(s.state==='denied'){$('denied-msg').textContent=s.why;show('v-denied');return;}
   user=s.user;role=s.role;await start();
  });
 }catch(e){$('denied-msg').textContent='Could not reach the sign-in service: '+(e.message||e)+'. Check your connection.';show('v-denied');}
}
async function boot2(){const r=await store.init();user=r.user;role=r.role;await start();}
async function start(){
 $('who').textContent=(user.email||'')+' · '+role;
 await refresh();show('v-app');tab(sessionStorage.getItem('bd-tab')||'calendar');
}
$('login-form').addEventListener('submit',async e=>{e.preventDefault();$('login-msg').textContent='';
 try{await store.signIn($('email').value.trim(),$('password').value);$('password').value='';}
 catch(err){$('login-msg').textContent=err.code==='auth/too-many-requests'?'Too many tries. Wait a few minutes.':'That email and password do not match.';}});

async function refresh(){items=(await store.list()).sort((a,b)=>(a.date||a.rule&&a.rule.from||'')<(b.date||b.rule&&b.rule.from||'')?-1:1);render();}
function tab(name){
 sessionStorage.setItem('bd-tab',name);
 document.querySelectorAll('[data-tab]').forEach(b=>b.setAttribute('aria-selected',String(b.dataset.tab===name)));
 ['calendar','agenda','approvals','publish'].forEach(t=>{$('t-'+t).hidden=t!==name;});
 render();
}
document.querySelectorAll('[data-tab]').forEach(b=>b.addEventListener('click',()=>tab(b.dataset.tab)));
$('add-btn').addEventListener('click',()=>openEditor(null));
function render(){
 if(!user)return;
 const n=items.filter(i=>i.approval.state==='submitted').length;$('appr-count').textContent=n?String(n):'';
 const active=document.querySelector('[data-tab][aria-selected=true]').dataset.tab;
 ({calendar:renderCal,agenda:renderAgenda,approvals:renderApprovals,publish:renderPublish})[active]();
}

/* ---------- helpers ---------- */
const label=i=>i.title||'(untitled)';
const cls=i=>'chip s-'+i.approval.state+(i.bookingStatus==='tentative'?' tent':'')+(i.bookingStatus==='cancelled'?' canc':'');
function itemsOn(date){
 const out=[];
 items.forEach(it=>{
  if(it.kind==='single'){if(it.date===date)out.push(it);}
  else if(it.rule&&D.ruleOk(it.rule)&&S.ruleHits(it.rule,date)){
   const x=(it.rule.exceptions||[]).find(e=>e.date===date);
   if(!(x&&(x.action==='cancel'||x.action==='reschedule')))out.push(it);
  }
 });
 return out;
}
function pill(state){return el('span','pill '+state,state);}
const fmt=new Intl.DateTimeFormat('en-US',{timeZone:'UTC',weekday:'short',month:'short',day:'numeric',year:'numeric'});
const dlabel=d=>d?fmt.format(new Date(d+'T12:00:00Z')):'';
function itemDate(it){return it.kind==='single'?dlabel(it.date):'Repeats · '+(it.rule?it.rule.freq+(it.rule.weekday?' '+it.rule.weekday+'s':''):'(unfinished)');}

/* ---------- calendar ---------- */
function renderCal(){
 const root=$('t-calendar');root.replaceChildren();
 const nav=el('div','nav');
 const go=d=>{let m=view.m+d,y=view.y;while(m<0){m+=12;y--;}while(m>11){m-=12;y++;}view={y,m};render();};
 const prev=el('button','ghost','‹');prev.setAttribute('aria-label','Previous month');prev.onclick=()=>go(-1);
 const next=el('button','ghost','›');next.setAttribute('aria-label','Next month');next.onclick=()=>go(1);
 const h=el('h2','',MONTHS[view.m]+' '+view.y);h.setAttribute('aria-live','polite');
 const ms=el('select');ms.setAttribute('aria-label','Month');MONTHS.forEach((n,i)=>{const o=el('option','',n);o.value=i;if(i===view.m)o.selected=true;ms.append(o);});ms.onchange=()=>{view.m=+ms.value;render();};
 const ys=el('select');ys.setAttribute('aria-label','Year');const cy=+today.slice(0,4);for(let y=cy;y<=cy+4;y++){const o=el('option','',y);o.value=y;if(y===view.y)o.selected=true;ys.append(o);}ys.onchange=()=>{view.y=+ys.value;render();};
 const tb=el('button','ghost','Today');tb.onclick=()=>{view={y:+today.slice(0,4),m:+today.slice(5,7)-1};render();};
 nav.append(prev,h,ms,ys,tb,next);root.append(nav);
 const t=el('table','grid');const hr=el('tr');['Sun','Mon','Tue','Wed','Thu','Fri','Sat'].forEach(d=>hr.append(el('th','',d)));const th=el('thead');th.append(hr);t.append(th);
 const tbd=el('tbody');const first=new Date(Date.UTC(view.y,view.m,1)).getUTCDay();const dim=new Date(Date.UTC(view.y,view.m+1,0)).getUTCDate();
 let d=1-first;
 for(let r=0;r<6;r++){
  const tr=el('tr');
  for(let c=0;c<7;c++,d++){
   const td=el('td');
   if(d<1||d>dim){td.className='out';tr.append(td);continue;}
   const date=view.y+'-'+pad(view.m+1)+'-'+pad(d);
   if(date===today)td.classList.add('today');if(c===2)td.classList.add('tue');
   const nb=el('button','day',String(d)+(c===2?' · closed':''));nb.setAttribute('aria-label','Add an event on '+dlabel(date));nb.onclick=()=>openEditor(null,date);td.append(nb);
   itemsOn(date).slice(0,3).forEach(it=>{const b=el('button',cls(it),label(it));b.title=label(it)+' · '+it.approval.state+' · '+it.bookingStatus;b.onclick=()=>openEditor(it);td.append(b);});
   const more=itemsOn(date).length-3;if(more>0)td.append(el('span','muted','+'+more+' more'));
   tr.append(td);
  }
  tbd.append(tr);if(d>dim)break;
 }
 t.append(tbd);root.append(t);
 root.append(el('p','muted','Border colour: grey draft · gold waiting for approval · green approved · red rejected. Dashed = tentative (private). Tuesdays are closed unless an owner approves opening one.'));
}

/* ---------- agenda / approvals / publish ---------- */
function row(it,extra){
 const r=el('div','it');r.append(el('span','d',itemDate(it)),el('span','t',label(it)),pill(it.approval.state),el('span','pill',it.bookingStatus));
 if(extra)r.append(extra);const b=el('button','ghost','Open');b.onclick=()=>openEditor(it);r.append(b);return r;
}
function renderAgenda(){
 const root=$('t-agenda');root.replaceChildren();
 const f=el('select');f.setAttribute('aria-label','Filter');['all','draft','submitted','approved','rejected'].forEach(s=>{const o=el('option','',s==='all'?'All statuses':cap(s));o.value=s;f.append(o);});
 f.value=renderAgenda.f||'all';f.onchange=()=>{renderAgenda.f=f.value;renderAgenda();};root.append(f);
 const l=el('div','list');const list=items.filter(i=>f.value==='all'||i.approval.state===f.value);
 if(!list.length)l.append(el('p','muted','Nothing here yet. Use + New event.'));list.forEach(i=>l.append(row(i)));root.append(l);
 const conflicts=[];const seen={};items.filter(i=>i.kind==='single'&&!['cancelled'].includes(i.bookingStatus)).forEach(i=>{(seen[i.date]=seen[i.date]||[]).push(i);});
 Object.keys(seen).forEach(d=>{if(seen[d].length>1)conflicts.push(dlabel(d)+': '+seen[d].map(label).join(' / '));});
 if(conflicts.length){root.append(el('h3','','Possible double-bookings'));const u=el('ul');conflicts.forEach(c=>u.append(el('li','',c)));root.append(u);}
}
function renderApprovals(){
 const root=$('t-approvals');root.replaceChildren();
 const q=items.filter(i=>i.approval.state==='submitted');
 if(!D.can.approve(role))root.append(el('p','muted','You can submit events. An approver or owner reviews them here.'));
 if(!q.length)root.append(el('p','muted','Nothing is waiting for approval.'));
 const l=el('div','list');q.forEach(i=>{const x=el('span','muted','submitted by '+(i.approval.byEmail||'?')+(i.approval.reason?' ('+i.approval.reason+')':''));l.append(row(i,x));});root.append(l);
}
function renderPublish(){
 const root=$('t-publish');root.replaceChildren();
 root.append(el('p','muted','Approving an event publishes it to the website automatically (on its publish date). The package below is an optional backup for a developer; routine work never needs it.'));
 const c={artists,today};
 const ok=[],no=[];items.forEach(i=>{(D.publicForm(i,c)?ok:no).push(i);});
 root.append(el('h3','','Ready to publish ('+ok.length+')'));const a=el('div','list');ok.forEach(i=>a.append(row(i)));root.append(a);
 root.append(el('h3','','Not publishable yet ('+no.length+')'));const b=el('div','list');no.forEach(i=>b.append(row(i,el('span','muted',i.approval.state!=='approved'?'not approved':i.bookingStatus==='tentative'?'tentative':'has problems'))));root.append(b);
 const btn=el('button','primary','Download backup package');btn.disabled=!D.can.export(role)||!ok.length;
 btn.onclick=()=>guard(async()=>{const bundle=D.makeBundle(items,c,{role,uid:user.uid});const blob=new Blob([JSON.stringify(bundle,null,1)],{type:'application/json'});const a2=el('a');a2.href=URL.createObjectURL(blob);a2.download='bravas-schedule-bundle-'+today+'.json';a2.click();await store.audit('export',ok.length+' items');toast('Package downloaded. It contains only approved, non-tentative events.');});
 root.append(btn);if(!D.can.export(role))root.append(el('p','muted','Only an approver or owner can download the package.'));
 const live=el('div','');root.prepend(live);renderLive(live);
}
async function renderLive(box){
 box.replaceChildren(el('h3','','Live on the website'));
 if(!D.can.approve(role)){box.append(el('p','muted','Approvers and owners can see what is live.'));return;}
 let list=[];try{list=await store.publicList();}catch(e){box.append(el('p','muted','Could not load live records: '+(e.message||e)));return;}
 if(!list.length){box.append(el('p','muted','Nothing is published yet. Approving an event publishes it here automatically.'));return;}
 const l=el('div','list');
 list.sort((a,b)=>String(a.id)<String(b.id)?-1:1).forEach(d=>{
  const r=el('div','it');const when=d.publishAt>Date.now()?'Scheduled · visible '+new Date(d.publishAt).toLocaleDateString('en-US',{timeZone:'America/New_York'}):'Live';
  r.append(el('span','t',d.id),el('span','pill '+(d.publishAt>Date.now()?'submitted':'approved'),when),el('span','muted','v'+d.rev));
  const h=el('button','ghost','History');h.onclick=()=>guard(()=>showHistory(d.id));const w=el('button','danger','Take offline');w.onclick=()=>guard(async()=>{if(!confirm('Take this event off the public website? You can restore it from History.'))return;await store.unpublish(d.id,user.uid);await store.audit('withdraw',d.id);toast('Taken offline.');renderPublish();});
  r.append(h,w);l.append(r);});
 box.append(l);
}
async function showHistory(id){
 const hs=await store.history(id);const dlg=$('hist');dlg.replaceChildren();dlg.append(el('h3','','Version history: '+id));
 const l=el('div','list');hs.forEach(h=>{const r=el('div','it');r.append(el('span','t',(h.action==='publish'?'Published':'Taken offline')+' · v'+h.rev),el('span','muted',new Date(h.at).toLocaleString('en-US',{timeZone:'America/New_York'})));
  if(h.action==='publish'){const b=el('button','ghost','Restore this version');b.onclick=()=>guard(async()=>{await store.rollbackTo(id,h.rev,user.uid);await store.audit('rollback',id+' to v'+h.rev);dlg.close();toast('Restored version '+h.rev+' as the new live version.');renderPublish();});r.append(b);}l.append(r);});
 dlg.append(l);const c=el('button','ghost','Close');c.onclick=()=>dlg.close();dlg.append(c);dlg.showModal();
}

/* ---------- editor ---------- */
const F={};['kind','title','lead','category','booking','date','publishOn','publishOn2','tue','notes','r-freq','r-weekday','r-nth','r-from','r-until','r-anchor','r-dates','x-date','x-action','x-extra','fl-file'].forEach(k=>F[k]=$('f-'+k)||$(k));
S.CATEGORIES.forEach(c=>{const o=el('option','',S.CATEGORY_LABELS[c]);o.value=c;F.category.append(o);});
WD.forEach(w=>{const o=el('option','',cap(w));o.value=w;F['r-weekday'].append(o);});
function buildArtists(sel){const f=$('f-artists');f.replaceChildren(el('legend','','Artists'));const w=el('div','art');Object.values(artists).forEach(a=>{const l=el('label');const c=el('input');c.type='checkbox';c.value=a.id;c.checked=sel.includes(a.id);c.addEventListener('change',paint);l.append(c,a.name);w.append(l);});f.append(w);}
const chosenArtists=()=>[...$('f-artists').querySelectorAll('input:checked')].map(c=>c.value);
function openEditor(it,date){
 editing=it?JSON.parse(JSON.stringify(it)):D.blank(user,date||today);
 if(!it)editing.id='';
 exc=(editing.rule&&editing.rule.exceptions)||[];
 const e=editing;F.kind.value=e.kind;F.title.value=e.title;F.lead.value=e.lead||'';F.category.value=e.category;F.booking.value=e.bookingStatus;
 F.date.value=e.date||'';F.publishOn.value=e.publishOn||'';F.publishOn2.value=e.publishOn||'';F.tue.checked=!!e.tuesdayOk;F.notes.value=e.notes||'';
 const r=e.rule||{freq:'weekly',weekday:'friday'};F['r-freq'].value=r.freq;F['r-weekday'].value=r.weekday||'friday';F['r-nth'].value=String(r.nth||1);F['r-from'].value=r.from||'';F['r-until'].value=r.until||'';F['r-anchor'].value=r.anchor||'';F['r-dates'].value=(r.dates||[]).join('\n');
 buildArtists(e.artists||[]);drawExc();$('ed-title').textContent=it?'Edit event':'New event';paint();$('editor').showModal();
}
function readForm(){
 const e=editing;e.kind=F.kind.value;e.title=F.title.value;e.lead=F.lead.value;e.category=F.category.value;e.bookingStatus=F.booking.value;
 e.artists=chosenArtists();e.notes=F.notes.value;e.tuesdayOk=F.tue.checked;
 if(e.kind==='single'){e.date=F.date.value;e.publishOn=F.publishOn.value;e.rule=null;}
 else{e.date='';e.publishOn=F.publishOn2.value;
  const r={freq:F['r-freq'].value};
  if(r.freq==='custom')r.dates=F['r-dates'].value.split(/\s+/).filter(Boolean);
  else{r.weekday=F['r-weekday'].value;if(r.freq==='monthly')r.nth=+F['r-nth'].value;if(r.freq==='biweekly')r.anchor=F['r-anchor'].value;if(F['r-from'].value)r.from=F['r-from'].value;if(F['r-until'].value)r.until=F['r-until'].value;}
  if(exc.length)r.exceptions=exc;e.rule=r;}
 if(!stored()&&e.title){e.id='';e.id=D.slug(e);}   /* new events: id follows title and date until first saved, so the page address matches the event date */
 return e;
}
function paint(){
 if(!editing)return;
 const rec=F.kind.value==='recurring';$('single-box').hidden=rec;$('rec-box').hidden=!rec;
 const fr=F['r-freq'].value;$('r-nth-l').hidden=fr!=='monthly';$('r-anchor-l').hidden=fr!=='biweekly';$('r-dates-l').hidden=fr!=='custom';F['r-weekday'].closest('label').hidden=fr==='custom';
 $('tue-l').hidden=!D.can.tuesday(role)&&!editing.tuesdayOk;F.tue.disabled=!D.can.tuesday(role);
 const e=readForm();const c=D.check(e,ctx());
 const ul=$('checks');ul.replaceChildren();
 c.errors.forEach(m=>ul.append(el('li','e',m)));c.warnings.forEach(m=>ul.append(el('li','w',m)));if(!c.errors.length)ul.append(el('li','o','No blocking problems.'));
 const pv=$('pv');pv.replaceChildren();
 if(c.errors.length){pv.append(el('p','muted','Fix the problems listed to see the preview.'));}
 else{
  const as=Object.assign({},e,{approval:{state:'approved'},bookingStatus:e.bookingStatus==='tentative'?'confirmed':e.bookingStatus});
  const p=D.publicForm(as,ctx());
  const feed=Object.assign({},liveFeed||{weekly:{},flyers:[],settings:{}},{flyers:((liveFeed&&liveFeed.flyers)||[]).concat(p&&p.type==='entry'?[Object.assign({},p.entry,{status:'PUBLISHED',publishOn:undefined,flyer:undefined})]:[]),recurring:p&&p.type==='rule'?[Object.assign({},p.entry,{status:'PUBLISHED',publishOn:undefined,flyer:undefined})]:[]});
  const sc=S.compile(feed,{artists,today:'2999-01-01'});
  const date=e.kind==='single'?e.date:(D.ruleDates(e.rule,e.rule&&e.rule.from&&e.rule.from>today?e.rule.from:today,800)[0]||null);
  const day=date?S.eventsOn(sc,date).specials.find(x=>x.title===e.title.trim()):null;
  if(!day)pv.append(el('p','muted','No date to preview yet.'));
  else{
   const m=day.media;const hasF=e.flyer&&e.flyer.dataUrl;
   const art=el('div','');if(hasF&&e.flyer.status==='approved'){const im=el('img');im.src=e.flyer.dataUrl;im.alt='Flyer';art.append(im);}
   else if(m&&m.thumb&&m.level>1){const im=el('img');im.src=m.thumb;im.alt='';art.append(im);}else art.append(el('div','brand','BRAVAS'));
   pv.append(art,el('strong','',day.title),el('div','muted',dlabel(day.date)+(day.performers.length?' · With '+day.performers.join(' & '):'')),el('div','',day.lead||''),
    el('div','muted','Artwork: '+(hasF&&e.flyer.status==='approved'?'Official flyer (approved)':hasF?'Flyer waiting for approval — not shown yet':day.artworkStatus)));
   if(S.weekdayOf(day.date)==='tuesday')pv.append(el('div','muted','Tuesday: shown only because an owner approved opening it.'));
  }
 }
 const st=e.approval.state;$('appr-state').textContent='Approval: '+st+(e.approval.byEmail?' · '+e.approval.byEmail:'')+(e.approval.note?' · '+e.approval.note:'')+(e.bookingStatus==='tentative'?' · Tentative: private, cannot be submitted.':'');
 const fl=e.flyer;$('fl-state').textContent=fl&&fl.dataUrl?('Flyer '+fl.status+(fl.previous&&fl.previous.length?' · '+fl.previous.length+' earlier version(s) kept':'')+'. '+(fl.status==='approved'?'':'Not public until approved.')):'No flyer. The event will use the artist\'s approved artwork or the BRAVAS card.';
 const im=$('fl-img');im.hidden=!(fl&&fl.dataUrl);if(fl&&fl.dataUrl)im.src=fl.dataUrl;
 $('fl-approve').hidden=!(fl&&fl.status==='pending'&&D.can.flyerApprove(role));$('fl-withdraw').hidden=!(fl&&fl.dataUrl&&fl.status!=='withdrawn');$('fl-rollback').hidden=!(fl&&fl.previous&&fl.previous.length);
 const sub=st==='submitted';
 $('b-submit').hidden=sub;$('b-withdraw').hidden=!sub;$('b-approve').hidden=!(sub&&D.can.approve(role));$('b-reject').hidden=!(sub&&D.can.approve(role));
 $('b-delete').hidden=!(stored()&&['draft','rejected'].includes(st));$('b-cancel').hidden=!stored()||e.bookingStatus==='cancelled';
}
const stored=()=>editing&&items.some(i=>i.id===editing.id);
['input','change'].forEach(ev=>$('ed-form').addEventListener(ev,e=>{if(e.target.id==='fl-file')return;paint();}));
$('ed-close').onclick=()=>$('editor').close();
$('x-add').onclick=()=>{const d=F['x-date'].value,a=F['x-action'].value,x=F['x-extra'].value.trim();if(!S.isRealDate(d)){toast('Pick the exception date.',true);return;}
 const o={date:d,action:a};if(a==='substitute'){const ids=x.split(/[ ,]+/).filter(Boolean);if(!ids.length||ids.some(i=>!artists[i])){toast('Type artist ids from the library, e.g. dj-juice.',true);return;}o.artists=ids;}
 if(a==='reschedule'){if(!S.isRealDate(x)){toast('Type the new date as YYYY-MM-DD.',true);return;}o.to=x;}
 exc=exc.filter(e=>e.date!==d).concat([o]);drawExc();paint();};
function drawExc(){const l=$('exc-list');l.replaceChildren();exc.forEach((x,i)=>{const r=el('div','x');r.append(el('span','',x.date+' · '+x.action+(x.artists?' '+x.artists.join(','):'')+(x.to?' → '+x.to:'')));const b=el('button','ghost','Remove');b.type='button';b.onclick=()=>{exc.splice(i,1);drawExc();paint();};r.append(b);l.append(r);});}
$('f-kind').addEventListener('change',drawExc);
async function persist(action,note,extra){
 const e=readForm();if(!e.title.trim()){toast('Give the event a title first.',true);return null;}
 const prev=items.find(i=>i.id===e.id);
 let next=D.act(e,'save',{uid:user.uid,email:user.email,role},Object.assign({},ctx(),{previous:prev}));
 if(action!=='save')next=D.act(next,action,{uid:user.uid,email:user.email,role},Object.assign({},ctx(),extra||{}),note);
 await store.save(next);await store.audit(action,next.id);editing=next;
 if(next.approval.state==='approved'&&['approve','approve-flyer'].includes(action))await syncLive(next);
 await refresh();return next;
}
async function syncLive(it){
 const payload=D.livePayload(it,ctx());
 if(payload){const rev=await store.publish(payload,user.uid);await store.audit('publish',it.id+' v'+rev);const later=payload.doc.publishAt>Date.now();toast(later?'Approved. It becomes visible on '+new Date(payload.doc.publishAt).toLocaleDateString('en-US',{timeZone:'America/New_York'})+'.':'Approved and published (version '+rev+').');}
 else{await store.unpublish(it.id,user.uid);await store.audit('withdraw',it.id);}
}
const run=(action,msg,note)=>()=>guard(async()=>{const n=await persist(action,note&&note());if(n){toast(msg);$('editor').close();}});
$('b-save').onclick=run('save','Saved as a draft.');
$('b-submit').onclick=run('submit','Submitted for approval.');
$('b-withdraw').onclick=run('withdraw','Submission withdrawn.');
$('b-approve').onclick=()=>guard(async()=>{const n=await persist('approve');if(n)$('editor').close();});
$('b-reject').onclick=()=>guard(async()=>{const why=prompt('Why is this being sent back?');if(!why)return;const n=await persist('reject',why);if(n){toast('Sent back to the editor.');$('editor').close();}});
$('b-cancel').onclick=()=>guard(async()=>{if(!confirm('Cancel this event? The cancellation needs approval before the public calendar shows it.'))return;const n=await persist('cancel');if(n){toast('Cancelled and submitted for approval.');$('editor').close();}});
$('b-delete').onclick=()=>guard(async()=>{if(!confirm('Delete this draft permanently?'))return;await store.remove(editing.id);await store.audit('delete',editing.id);await refresh();$('editor').close();toast('Draft deleted.');});
$('fl-approve').onclick=()=>guard(async()=>{const n=await persist('approve-flyer');if(n){toast('Flyer approved.');paint();}});
$('fl-withdraw').onclick=()=>guard(async()=>{const n=await persist('withdraw-flyer');if(n){toast('Flyer withdrawn. The event falls back to artist artwork or the BRAVAS card.');paint();}});
$('fl-rollback').onclick=()=>guard(async()=>{const n=await persist('rollback-flyer');if(n){toast('Earlier flyer restored (waiting for approval).');paint();}});
F['fl-file'].addEventListener('change',()=>guard(async()=>{
 const f=F['fl-file'].files[0];if(!f)return;
 if(!/^image\/(png|jpeg|webp)$/.test(f.type))throw new Error('Choose a PNG, JPG or WebP image.');
 const bmp=await createImageBitmap(f);const w=Math.min(1122,bmp.width),h=Math.round(bmp.height*(w/bmp.width));
 const cv=document.createElement('canvas');cv.width=w;cv.height=h;cv.getContext('2d').drawImage(bmp,0,0,w,h);
 let q=.85,url=cv.toDataURL('image/webp',q);while(url.length*.75>D.MAX_FLYER_BYTES&&q>.4){q-=.1;url=cv.toDataURL('image/webp',q);}
 if(!/^data:image\/webp/.test(url))url=cv.toDataURL('image/jpeg',.8);
 const e=readForm();if(!e.title.trim())throw new Error('Give the event a title before adding a flyer.');
 const prev=items.find(i=>i.id===e.id);
 const next=D.act(e,'attach-flyer',{uid:user.uid,email:user.email,role},Object.assign({dataUrl:url,name:f.name,previous:prev},ctx()));
 editing=next;F['fl-file'].value='';paint();toast('Flyer added as PENDING. Save the event, then an approver approves the artwork.');
}));
boot();
