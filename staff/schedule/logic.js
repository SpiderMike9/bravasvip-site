/* BRAVAS scheduling dashboard: pure rules (roles, approval, checks, publish bundle). Browser + Node, no network.
   The UI and the tests both use this file, so the approval rules live in exactly one place. */
(function(root,factory){const api=factory(typeof module==='object'?require('../../assets/bravas-schedule.js'):root.BravasSchedule,typeof module==='object'?require('../../assets/compliance-patterns.js'):root.BravasCompliance);if(typeof module==='object'&&module.exports)module.exports=api;else root.BravasDash=api;})(typeof self!=='undefined'?self:this,function(S,C){
'use strict';
const ROLES=['editor','approver','owner'];
const APPROVAL=['draft','submitted','approved','rejected'];
const MAX_FLYER_BYTES=600*1024;
const isArr=Array.isArray;

function blank(user,today){
 return {id:'',kind:'single',title:'',lead:'',category:'dj',artists:[],date:today||'',rule:null,bookingStatus:'tentative',
  approval:{state:'draft'},publishOn:'',tuesdayOk:false,flyer:null,notes:'',
  createdBy:user?user.uid:'',createdByEmail:user?user.email:'',updatedAt:0};
}
const slug=(it)=>it.id||S.slugify((it.kind==='recurring'?'series-':'')+(it.date||'')+'-'+it.title);

/* Every date a recurring item can hit in the next `days` days (for the Tuesday guard and calendar dots). */
function ruleDates(rule,from,days){const out=[];if(!rule)return out;for(let i=0;i<days;i++){const d=S.addDays(from,i);if(S.ruleHits(Object.assign({},rule),d))out.push(d);}return out;}
function ruleOk(r){
 if(!r||!['weekly','biweekly','monthly','custom'].includes(r.freq))return false;
 if(r.freq==='custom')return isArr(r.dates)&&r.dates.length>0&&r.dates.every(S.isRealDate);
 if(!(S.WEEKDAYS.includes(r.weekday)||(r.freq==='monthly'&&Number.isInteger(r.dayOfMonth))))return false;
 if(r.freq==='biweekly'&&!S.isRealDate(r.anchor))return false;
 if(r.freq==='monthly'&&r.weekday&&![1,2,3,4,5,-1].includes(r.nth))return false;
 if(r.from&&!S.isRealDate(r.from))return false;if(r.until&&!S.isRealDate(r.until))return false;
 return true;
}
const publicRule=it=>Object.assign({},it.rule,{id:slug(it),title:it.title});

/* Problems that block submission/approval (errors) and things worth a look (warnings). */
function check(it,ctx){
 ctx=ctx||{};const artists=ctx.artists||{};const today=ctx.today||S.easternNow(Date.now()).date;
 const errors=[],warnings=[];
 if(!String(it.title||'').trim())errors.push('Give the event a title.');
 if(!S.CATEGORIES.includes(it.category))errors.push('Choose a category.');
 const text=[it.title,it.lead,(it.notes&&it.publicNotes)||''].join(' \n ');
 const sc=C.scan(text);
 sc.block.forEach(l=>errors.push('Wording not allowed (alcohol offer or price): '+l+'. Remove it. Drink promotions need management and ABC compliance approval first.'));
 sc.review.forEach(l=>warnings.push('Wording for a person to review: '+l+'.'));
 (it.artists||[]).forEach(a=>{if(!artists[a])errors.push('Artist "'+a+'" is not in the artist library.');else if(!(artists[a].media&&artists[a].media.approval==='approved'))warnings.push(artists[a].name+' has no approved artwork yet, so the event will show the BRAVAS card unless you add an approved flyer.');});
 if(it.kind==='single'){
  if(!S.isRealDate(it.date))errors.push('Pick a real date.');
  else{
   if(it.date<today)warnings.push('This date is in the past.');
   if(S.weekdayOf(it.date)==='tuesday'&&!it.tuesdayOk)errors.push('Tuesdays are closed. An event on a Tuesday needs explicit management approval (an owner must tick "Management approved opening this Tuesday").');
  }
 }else{
  const r=it.rule;
  if(!r||!ruleOk(r))errors.push('Finish the repeat pattern (how often, which weekday, and for custom dates the list of dates).');
  else{
   if(!it.rule.until&&r.freq!=='custom')warnings.push('No end date: this repeats indefinitely until cancelled.');
   const hits=ruleDates(r,r.from&&r.from>today?r.from:today,800);
   if(!hits.length)warnings.push('This pattern has no dates in the next 800 days.');
   if(!it.tuesdayOk&&hits.some(d=>S.weekdayOf(d)==='tuesday'))errors.push('This pattern includes Tuesdays, which are closed unless management explicitly approves opening them.');
  }
 }
 if(it.publishOn){if(!S.isRealDate(it.publishOn))errors.push('Publish-on date is not a real date.');else if(it.kind==='single'&&S.isRealDate(it.date)&&it.publishOn>it.date)warnings.push('Publish-on is after the event date.');}
 if(it.flyer){
  if(it.flyer.status==='approved'&&!(it.flyer.dataUrl||it.flyer.src))errors.push('Flyer is marked approved but has no image.');
  if(it.flyer.dataUrl&&it.flyer.dataUrl.length*0.75>MAX_FLYER_BYTES)errors.push('Flyer image is too large (limit about 600 KB). Re-save it smaller.');
 }
 if(it.bookingStatus==='tentative')warnings.push('Tentative bookings stay private and cannot be published until confirmed.');
 return {errors,warnings};
}

const can={
 edit:r=>ROLES.includes(r),
 submit:r=>ROLES.includes(r),
 approve:r=>r==='approver'||r==='owner',
 flyerApprove:r=>r==='approver'||r==='owner',
 export:r=>r==='approver'||r==='owner',
 tuesday:r=>r==='owner'
};
const clone=o=>JSON.parse(JSON.stringify(o));

/* Any approval workflow step. Returns the updated item or throws Error with a plain message. */
function act(item,action,actor,ctx,note){
 ctx=ctx||{};const it=clone(item);const now=ctx.now||Date.now();
 if(!actor||!ROLES.includes(actor.role))throw new Error('You are not on the scheduling team.');
 const fail=m=>{throw new Error(m);};
 const touch=()=>{it.updatedAt=now;it.updatedBy=actor.uid;};
 const reset=()=>{if(it.approval.state==='approved'||it.approval.state==='submitted')it.approval={state:'draft'};};
 switch(action){
  case 'save':{
   if(!can.edit(actor.role))fail('You cannot edit.');
   if(item.approval&&item.approval.state==='approved'&&!ctx.immaterial)reset(); /* editing an approved item needs a fresh approval */
   if(it.tuesdayOk&&!can.tuesday(actor.role)&&!(ctx.previous&&ctx.previous.tuesdayOk))fail('Only an owner can mark a Tuesday as management-approved.');
   touch();return it;}
  case 'submit':{
   if(!can.submit(actor.role))fail('You cannot submit.');
   if(it.bookingStatus==='tentative')fail('Confirm the booking first. Tentative bookings stay private.');
   const c=check(it,ctx);if(c.errors.length)fail('Fix first: '+c.errors[0]);
   it.approval={state:'submitted',by:actor.uid,byEmail:actor.email,at:now};touch();return it;}
  case 'withdraw':{if(it.approval.state!=='submitted')fail('Only a submitted item can be withdrawn.');it.approval={state:'draft'};touch();return it;}
  case 'approve':{
   if(!can.approve(actor.role))fail('Only an approver or owner can approve.');
   if(it.approval.state!=='submitted')fail('Submit it for approval first.');
   if(actor.role!=='owner'&&it.approval.by===actor.uid)fail('A second person must approve what you submitted.');
   if(it.flyer&&it.flyer.status==='pending')fail('Approve or withdraw the pending flyer first.');
   const c=check(it,ctx);if(c.errors.length)fail('Cannot approve: '+c.errors[0]);
   it.approval={state:'approved',by:actor.uid,byEmail:actor.email,at:now,submittedBy:item.approval.by};touch();return it;}
  case 'reject':{
   if(!can.approve(actor.role))fail('Only an approver or owner can reject.');
   if(it.approval.state!=='submitted')fail('Nothing submitted to reject.');
   if(!note)fail('Say why, so the editor can fix it.');
   it.approval={state:'rejected',by:actor.uid,byEmail:actor.email,at:now,note};touch();return it;}
  case 'cancel':{ /* cancelling is a public change, so it needs approval like anything else */
   if(!can.edit(actor.role))fail('You cannot cancel.');
   it.bookingStatus='cancelled';it.approval={state:'submitted',by:actor.uid,byEmail:actor.email,at:now,reason:'cancellation'};touch();return it;}
  case 'attach-flyer':{
   if(!can.edit(actor.role))fail('You cannot upload flyers.');
   if(!ctx.dataUrl||!/^data:image\/(webp|png|jpeg);base64,/.test(ctx.dataUrl))fail('Flyer must be an image.');
   if(ctx.dataUrl.length*0.75>MAX_FLYER_BYTES)fail('Flyer image is too large (limit about 600 KB).');
   const prev=it.flyer&&it.flyer.dataUrl?(it.flyer.previous||[]).concat([{dataUrl:it.flyer.dataUrl,status:it.flyer.status,name:it.flyer.name,at:now}]).slice(-3):(it.flyer&&it.flyer.previous)||[];
   it.flyer={status:'pending',dataUrl:ctx.dataUrl,name:ctx.name||'flyer',previous:prev,uploadedBy:actor.uid,at:now};
   reset();touch();return it;}
  case 'approve-flyer':{
   if(!can.flyerApprove(actor.role))fail('Only an approver or owner can approve artwork.');
   if(!it.flyer||it.flyer.status!=='pending')fail('No pending flyer to approve.');
   if(actor.role!=='owner'&&it.flyer.uploadedBy===actor.uid)fail('A second person must approve artwork you uploaded.');
   it.flyer.status='approved';it.flyer.approvedBy=actor.uid;touch();return it;}
  case 'withdraw-flyer':{
   if(!can.flyerApprove(actor.role)&&!(it.flyer&&it.flyer.uploadedBy===actor.uid))fail('You cannot withdraw this flyer.');
   if(!it.flyer)fail('No flyer.');it.flyer.status='withdrawn';reset();touch();return it;}
  case 'rollback-flyer':{
   if(!can.edit(actor.role))fail('You cannot change flyers.');
   const p=it.flyer&&it.flyer.previous&&it.flyer.previous.length?it.flyer.previous[it.flyer.previous.length-1]:null;
   if(!p)fail('No earlier flyer was kept.');
   it.flyer={status:'pending',dataUrl:p.dataUrl,name:p.name,previous:it.flyer.previous.slice(0,-1),uploadedBy:actor.uid,at:now};reset();touch();return it;}
  default:fail('Unknown action.');
 }
}

/* What the public site would receive for ONE item (null when it is not publishable yet). */
function publicForm(it,ctx){
 if(!it||it.approval.state!=='approved'||it.bookingStatus==='tentative')return null;
 if(check(it,ctx).errors.length)return null;
 const id=slug(it);const status=it.publishOn&&it.publishOn>((ctx&&ctx.today)||S.easternNow(Date.now()).date)?'SCHEDULED':'PUBLISHED';
 const base={title:it.title.trim(),category:it.category,ticketing:'not_available',status,bookingStatus:it.bookingStatus};
 if(it.lead)base.lead=it.lead.trim();if(it.artists&&it.artists.length)base.artists=it.artists.slice();if(it.publishOn)base.publishOn=it.publishOn;
 if(it.tuesdayOk)base.open=true;
 const file=it.flyer&&it.flyer.status==='approved'&&it.flyer.dataUrl?{path:'/assets/flyers/events/'+id+'.webp',dataUrl:it.flyer.dataUrl}:null;
 if(file)base.flyer={src:file.path,status:'approved'};
 if(it.kind==='single')return {type:'entry',entry:Object.assign({id,date:it.date},base),file};
 return {type:'rule',entry:Object.assign({},publicRule(it),base),file};
}
/* The package an approver downloads. Applied to the repository by: node scripts/schedule.js import-bundle <file> */
function makeBundle(items,ctx,actor){
 if(!actor||!can.export(actor.role))throw new Error('Only an approver or owner can export.');
 const entries=[],recurring=[],files=[],skipped=[];
 items.forEach(it=>{const p=publicForm(it,ctx);if(!p){skipped.push({id:slug(it),reason:it.approval.state!=='approved'?'not approved':it.bookingStatus==='tentative'?'tentative':'has problems'});return;}
  (p.type==='entry'?entries:recurring).push(p.entry);if(p.file)files.push(p.file);});
 return {format:'bravas-schedule-bundle/1',generatedAt:new Date(ctx&&ctx.now||Date.now()).toISOString(),entries,recurring,files,skipped};
}

/* ---- live publication (Firestore) ---- */
function easternStartMs(date){const a=date.split('-').map(Number);for(const h of [4,5]){const ms=Date.UTC(a[0],a[1]-1,a[2],h);const e=S.easternNow(ms);if(e.date===date&&e.minutes<60)return ms;}return Date.UTC(a[0],a[1]-1,a[2],5);}
/* The sanitized public record (and optional flyer) for one approved item, or null. Only whitelisted fields exist here. */
function livePayload(it,ctx){
 if(it&&it.bookingStatus==='cancelled')return null;   // cancelled = withdrawn from the public record
 const p=publicForm(it,ctx);if(!p)return null;
 const now=(ctx&&ctx.now)||Date.now(),today=(ctx&&ctx.today)||S.easternNow(now).date;
 const e=Object.assign({},p.entry);const later=e.publishOn&&e.publishOn>today;
 const publishAt=later?easternStartMs(e.publishOn):now-60000;
 e.status='PUBLISHED';delete e.publishOn;           // release time is enforced by the database record, not by this field
 if(p.file)e.flyer={src:p.file.path,status:'approved'};else delete e.flyer;
 const doc={id:e.id,kind:p.type,entry:JSON.stringify(e),publishAt,tuesdayOk:!!it.tuesdayOk,hasFlyer:!!p.file};
 if(p.type==='entry'){const a=e.date.split('-').map(Number);doc.eventDay=Date.UTC(a[0],a[1]-1,a[2],12);}
 else{const r=p.entry;const set=new Set();if(r.freq==='custom')(r.dates||[]).forEach(d=>set.add(S.weekdayOf(d)));else if(r.weekday)set.add(r.weekday);else ruleDates(r,today,800).forEach(d=>set.add(S.weekdayOf(d)));doc.weekdays=[...set];}
 return {doc,flyer:p.file?{id:e.id,dataUrl:p.file.dataUrl,publishAt}:null};
}
return {easternStartMs,livePayload,ruleOk,ROLES,APPROVAL,MAX_FLYER_BYTES,can,blank,slug,check,act,publicForm,makeBundle,ruleDates,publicRule};
});
