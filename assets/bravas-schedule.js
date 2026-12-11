/* BRAVAS schedule engine.
   Resolves the weekly lineup plus dated overrides from /assets/flyers/flyers.json.
   All dates, weekdays and publish times use America/New_York (DST handled by Intl).
   Shared by the browser (window.BravasSchedule) and Node (scripts/validate-events.js, tests). */
(function(root,factory){
 const api=factory();
 if(typeof module==='object'&&module.exports)module.exports=api;else root.BravasSchedule=api;
})(typeof self!=='undefined'?self:this,function(){
 'use strict';
 const TIME_ZONE='America/New_York';
 const WEEKDAYS=['sunday','monday','tuesday','wednesday','thursday','friday','saturday'];
 const DEFAULT_PUBLISH='09:00';
 const DATE_RE=/^\d{4}-\d{2}-\d{2}$/;
 const TIME_RE=/^([01]\d|2[0-3]):([0-5]\d)$/;
 const SRC_RE=/^\/assets\/flyers\/(?:[a-zA-Z0-9_-][a-zA-Z0-9._-]*\/)*[a-zA-Z0-9_-][a-zA-Z0-9._-]*\.(png|jpe?g|webp)$/i;
 const DEFAULT_RESERVE='https://tally.so/r/RWdAv4';
 /* Internal publication states. Only PUBLISHED entries ever reach a public surface. */
 const STATUSES=['DRAFT','COMPLIANCE_REVIEW_REQUIRED','APPROVED','BLOCKED','PUBLISHED','ARCHIVED'];
 const CATEGORIES=['live-music','dj','special','food'];
 const CATEGORY_LABELS={'live-music':'Live music',dj:'DJ entertainment',special:'Special events',food:'Food experiences'};
 const SLUG_RE=/^[a-z0-9]+(?:-[a-z0-9]+)*$/;
 const TIME_FIELDS=['doorsAt','lastEntry','performanceStart','performanceEnd'];
 const slugify=t=>String(t||'').toLowerCase().replace(/['\u2019]/g,'').replace(/&/g,' and ').replace(/[^a-z0-9]+/g,'-').replace(/^-+|-+$/g,'').slice(0,60).replace(/-+$/,'');

 const parts=new Intl.DateTimeFormat('en-US',{timeZone:TIME_ZONE,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
 /* Current Eastern date (YYYY-MM-DD) and minutes since local midnight for a UTC instant. */
 function easternNow(ms){
  const p={};parts.formatToParts(new Date(ms)).forEach(x=>{p[x.type]=x.value;});
  return {date:p.year+'-'+p.month+'-'+p.day,minutes:(+p.hour%24)*60+(+p.minute)};
 }
 function isRealDate(s){
  if(typeof s!=='string'||!DATE_RE.test(s))return false;
  const d=new Date(s+'T00:00:00Z');return Number.isFinite(+d)&&d.toISOString().slice(0,10)===s;
 }
 const weekdayOf=s=>WEEKDAYS[new Date(s+'T12:00:00Z').getUTCDay()];
 function addDays(s,n){const d=new Date(s+'T12:00:00Z');d.setUTCDate(d.getUTCDate()+n);return d.toISOString().slice(0,10);}
 const toMinutes=t=>{const m=TIME_RE.exec(t);return m?(+m[1])*60+(+m[2]):null;};
 function timeLabel(t){const m=toMinutes(t);if(m===null)return '';const h=Math.floor(m/60),mm=m%60;return ((h%12)||12)+':'+String(mm).padStart(2,'0')+' '+(h<12?'AM':'PM');}
 const safeSrc=src=>typeof src==='string'&&SRC_RE.test(src)&&!src.includes('..');
 function safeReserve(url,date){
  if(typeof url==='string'){try{const u=new URL(url);if(u.protocol==='https:')return u.href;}catch(_){}}
  return DEFAULT_RESERVE+'?date='+date;
 }
 const has=(o,k)=>o&&Object.prototype.hasOwnProperty.call(o,k)&&o[k]!==undefined&&o[k]!==null&&o[k]!=='';
 const cap=s=>s.charAt(0).toUpperCase()+s.slice(1);

 /* Validate the whole feed. Returns {errors:[...], skip:Set(indexes of dated entries to ignore)}.
    opts.assetExists(src) -> boolean lets Node check that flyer files are in the repo. */
 function validate(data,opts){
  opts=opts||{};const errors=[],skip=new Set();
  const exists=typeof opts.assetExists==='function'?opts.assetExists:null;
  const err=m=>errors.push(m);
  if(!data||typeof data!=='object'){err('flyers.json must contain a JSON object.');return {errors,skip};}
  const settings=data.settings||{};
  if(has(settings,'defaultPublishTime')&&toMinutes(settings.defaultPublishTime)===null)err('settings.defaultPublishTime "'+settings.defaultPublishTime+'" is not a valid 24-hour time. Use HH:MM, for example "09:00" or "14:30".');
  const per=settings.publishTimes||{};
  if(typeof per!=='object'||Array.isArray(per))err('settings.publishTimes must be an object such as {"sunday": "08:00"}.');
  else Object.keys(per).forEach(k=>{
   if(!WEEKDAYS.includes(k))err('settings.publishTimes has unknown day "'+k+'". Use lowercase day names: '+WEEKDAYS.join(', ')+'.');
   else if(toMinutes(per[k])===null)err('settings.publishTimes.'+k+' "'+per[k]+'" is not a valid 24-hour time. Use HH:MM, for example "09:00".');
  });
  const weekly=data.weekly;
  if(!weekly||typeof weekly!=='object')err('"weekly" is missing. It must list all seven days, monday through sunday.');
  else WEEKDAYS.forEach(day=>{
   const w=weekly[day];const where='weekly.'+day;
   if(!w||typeof w!=='object'){err(where+' is missing. Add it, or use {"closed": true} for a closed day.');return;}
   if(w.closed===true)return;
   if(!has(w,'title'))err(where+' needs a "title".');
   if(has(w,'src')&&!safeSrc(w.src))err(where+' "src" "'+w.src+'" must be a path like /assets/flyers/weekly/name.webp (png, jpg or webp).');
   else if(has(w,'src')&&exists&&!exists(w.src))err(where+' flyer file is missing: '+w.src+' (upload this file to the repo, or fix the path).');
   if(has(w,'publishAt')&&toMinutes(w.publishAt)===null)err(where+' "publishAt" "'+w.publishAt+'" is not a valid 24-hour time. Use HH:MM.');
  });
  const hrs=data.hours;
  if(hrs!==undefined){
   const days=hrs&&hrs.days;
   if(!days||typeof days!=='object')err('hours.days must list the seven days.');
   else WEEKDAYS.forEach(d=>{
    const h=days[d];
    if(!h||typeof h!=='object'){err('hours.days.'+d+' is missing. Use {"status": "unconfirmed"} when the times are not confirmed.');return;}
    ['opens','closes','lastEntry'].forEach(k=>{if(has(h,k)&&toMinutes(h[k])===null)err('hours.days.'+d+'.'+k+' "'+h[k]+'" is not a valid 24-hour time. Use HH:MM.');});
    if(has(h,'closes')&&has(h,'lastEntry'))err('hours.days.'+d+' has both "closes" and "lastEntry". Keep closing time and last entry separate and only fill what is confirmed.');
   });
  }
  const list=data.flyers;
  if(!Array.isArray(list)){err('"flyers" must be a list [ ... ] of dated entries (it can be empty: []).');return {errors,skip};}
  const firstByDate={},slugs={};
  list.forEach((f,i)=>{
   const label='Dated entry #'+(i+1)+(f&&f.date?' (date "'+f.date+'"'+(f.title?', "'+f.title+'"':'')+')':'');
   const bad=m=>{err(label+': '+m);skip.add(i);};
   if(!f||typeof f!=='object'){bad('must be an object { ... }.');return;}
   if(!has(f,'date')){bad('is missing "date". Use "YYYY-MM-DD", for example "2026-12-24".');return;}
   if(!isRealDate(f.date)){bad('"'+f.date+'" is not a real date. Use "YYYY-MM-DD", for example "2026-12-24".');return;}
   if(f.additional===true&&f.closed===true){bad('an "additional" event cannot be a closure.');return;}
   if(f.additional!==true){
    if(Object.prototype.hasOwnProperty.call(firstByDate,f.date)){bad('duplicates the date in dated entry #'+(firstByDate[f.date]+1)+'. Keep one main entry per date, or add "additional": true to list a second event on the same day.');return;}
    firstByDate[f.date]=i;
   }
   if(f.closed!==undefined&&typeof f.closed!=='boolean')bad('"closed" must be true or false (no quotes).');
   if(f.open!==undefined&&typeof f.open!=='boolean')bad('"open" must be true or false (no quotes).');
   if(f.closed===true&&f.open===true)bad('cannot be both "closed": true and "open": true. Remove one.');
   if(f.closed===true)return;
   if(!has(f,'title'))bad('needs a "title" (or add "closed": true to close that date).');
   const wk=data.weekly&&data.weekly[weekdayOf(f.date)];
   if(wk&&wk.closed===true&&f.open!==true&&f.additional!==true)bad(f.date+' is a '+cap(weekdayOf(f.date))+', and BRAVAS is normally closed that day. Add "open": true to open for this special event.');
   if(has(f,'status')&&!STATUSES.includes(f.status))bad('"status" "'+f.status+'" must be one of: '+STATUSES.join(', ')+'.');
   if(has(f,'category')&&!CATEGORIES.includes(f.category))bad('"category" "'+f.category+'" must be one of: '+CATEGORIES.join(', ')+'.');
   if(has(f,'slug')&&(typeof f.slug!=='string'||!SLUG_RE.test(f.slug)))bad('"slug" "'+f.slug+'" must be lowercase letters, numbers and hyphens, such as "tyler-live-2026-12-14".');
   if(has(f,'slug')&&SLUG_RE.test(String(f.slug))){if(slugs[f.slug]!==undefined)bad('"slug" "'+f.slug+'" is already used by dated entry #'+(slugs[f.slug]+1)+'.');else slugs[f.slug]=i;}
   TIME_FIELDS.forEach(k=>{if(has(f,k)&&toMinutes(f[k])===null)bad('"'+k+'" "'+f[k]+'" is not a valid 24-hour time. Use HH:MM.');});
   if(has(f,'performers')&&!(Array.isArray(f.performers)&&f.performers.every(x=>typeof x==='string'&&x.trim())))bad('"performers" must be a list of names, such as ["DJ Ike"].');
   if(has(f,'ticketing')&&f.ticketing!=='not_available')bad('"ticketing" must stay "not_available" until ticket sales are approved and built.');
   if(has(f,'ticketUrl'))bad('"ticketUrl" is not allowed yet: ticket purchasing is not active.');
   if(has(f,'src')&&!safeSrc(f.src))bad('"src" "'+f.src+'" must be a path like /assets/flyers/my-event-2026-12-24.webp (png, jpg or webp, inside /assets/flyers/).');
   else if(has(f,'src')&&exists&&!exists(f.src))bad('flyer file is missing: '+f.src+' (upload this file to /assets/flyers/, or fix the path).');
   if(has(f,'publishAt')&&toMinutes(f.publishAt)===null)bad('"publishAt" "'+f.publishAt+'" is not a valid 24-hour time. Use HH:MM, for example "09:00" or "17:30".');
   if(has(f,'reserve')){let ok=false;try{ok=new URL(f.reserve).protocol==='https:';}catch(_){}if(!ok)bad('"reserve" "'+f.reserve+'" must be a full https:// link.');}
  });
  return {errors,skip};
 }

 /* Build a fast lookup from a feed. Invalid dated entries are dropped (validate() explains why).
    Entries whose status is not PUBLISHED (DRAFT, COMPLIANCE_REVIEW_REQUIRED, APPROVED, BLOCKED, ARCHIVED)
    never reach a public surface. Cancelled entries are kept only to show a cancelled notice. */
 function compile(data){
  const v=validate(data);
  const byDate={},extrasByDate={},cancelledByDate={},bySlug={};
  (Array.isArray(data&&data.flyers)?data.flyers:[]).forEach((f,i)=>{
   if(v.skip.has(i))return;
   const status=has(f,'status')?f.status:'PUBLISHED';
   if(status!=='PUBLISHED')return;
   if(f.cancelled===true){(cancelledByDate[f.date]=cancelledByDate[f.date]||[]).push(f);return;}
   if(f.additional===true)(extrasByDate[f.date]=extrasByDate[f.date]||[]).push(f);
   else if(!byDate[f.date])byDate[f.date]=f;
   if(f.closed!==true){const sl=slugOf(f);if(!bySlug[sl])bySlug[sl]=f;}
  });
  const settings=(data&&data.settings)||{};
  const def=toMinutes(settings.defaultPublishTime)!==null?settings.defaultPublishTime:DEFAULT_PUBLISH;
  const hours=(data&&data.hours&&data.hours.days)||{};
  return {weekly:(data&&data.weekly)||{},byDate,extrasByDate,cancelledByDate,bySlug,hours,settings,defaultPublish:def,errors:v.errors};
 }
 /* Stable URL slug: explicit slug, else the existing id, else date + title. */
 function slugOf(f){return (has(f,'slug')&&SLUG_RE.test(f.slug))?f.slug:(has(f,'id')&&SLUG_RE.test(String(f.id).toLowerCase())?String(f.id).toLowerCase():slugify(f.date+'-'+(f.title||'event')));}

 /* ---- operating hours (one central config: flyers.json "hours") ---- */
 function hoursLabel(h){
  if(!h||h.status==='unconfirmed'||(!has(h,'opens')&&!has(h,'closes')))return 'Hours to be confirmed';
  if(has(h,'opens')&&has(h,'closes'))return timeLabel(h.opens).replace(':00','')+' – '+timeLabel(h.closes).replace(':00','');
  if(has(h,'opens')&&has(h,'lastEntry'))return 'Opens '+timeLabel(h.opens).replace(':00','')+' · Last entry '+timeLabel(h.lastEntry).replace(':00','');
  if(has(h,'opens'))return 'Opens '+timeLabel(h.opens).replace(':00','');
  return 'Hours to be confirmed';
 }
 /* Group consecutive weekdays that share a label: [{days:'Sun & Mon',label:'...'}] in Mon..Sun order. */
 function hoursSummary(sched){
  const order=['sunday','monday','tuesday','wednesday','thursday','friday','saturday'];
  const abbr={monday:'Mon',tuesday:'Tue',wednesday:'Wed',thursday:'Thu',friday:'Fri',saturday:'Sat',sunday:'Sun'};
  const groups=[];
  order.forEach(d=>{const label=hoursLabel(sched.hours[d]);const g=groups.find(x=>x.label===label);if(g)g.days.push(d);else groups.push({label,days:[d]});});
  return groups.map(g=>({label:g.label,days:g.days.map(d=>abbr[d]).join(g.days.length===2?' & ':', ')}));
 }

 /* ---- shaping one entry (dated or weekly) into the object every surface uses ---- */
 function shape(o,date,weekday,sched,source,dayPublish){
  const publishAt=toMinutes(o.publishAt)!==null?o.publishAt:dayPublish;
  const h=sched.hours[weekday];
  const rows=Array.isArray(o.rows)?o.rows.slice():[];
  let time=o.time||'';
  if(source==='weekly'&&h){
   const label=hoursLabel(h);
   if(!time&&label!=='Hours to be confirmed')time=label;
   if(!rows.some(r=>Array.isArray(r)&&/^(hours|open)$/i.test(String(r[0]))))rows.unshift(['Hours',label==='Hours to be confirmed'?'To be confirmed':label]);
  }
  const performers=Array.isArray(o.performers)?o.performers.filter(x=>typeof x==='string'&&x.trim()):[];
  return {date,weekday,dayName:cap(weekday),open:true,source,title:o.title,
   id:o.id||(source==='special'?'special-'+date:weekday+'-'+date),slug:source==='special'?slugOf(o):null,
   category:categoryOf(o,performers),performers,featuredEvent:o.featured===true,
   src:safeSrc(o.src)?o.src:null,alt:o.alt||o.title,time,lead:o.lead||'',rows,
   reserve:safeReserve(o.reserve,date),publishAt,
   doorsAt:has(o,'doorsAt')?o.doorsAt:null,lastEntry:has(o,'lastEntry')?o.lastEntry:null,
   performanceStart:has(o,'performanceStart')?o.performanceStart:null,performanceEnd:has(o,'performanceEnd')?o.performanceEnd:null,
   startsAt:o.startsAt||null,endsAt:o.endsAt||null,ticketing:'not_available'};
 }
 /* Explicit category wins. Otherwise infer from the words already on the entry. */
 function categoryOf(o,performers){
  if(has(o,'category')&&CATEGORIES.includes(o.category))return o.category;
  const text=[o.title,o.lead,o.pill,(performers||[]).join(' '),JSON.stringify(o.rows||[])].join(' ');
  if(/\bDJ\b/i.test(text))return 'dj';
  if(/spoken word|open mic|reggae|birthday|founders|celebrat|playoffs|thanksgiving/i.test(text))return 'special';
  if(/food truck|fish fry|menu/i.test(text))return 'food';
  return null;
 }

 /* Resolve one Eastern calendar date into what BRAVAS shows that day. */
 function resolveDay(sched,date){
  const weekday=weekdayOf(date);const o=sched.byDate[date];
  const per=sched.settings.publishTimes||{};
  const dayPublish=toMinutes(per[weekday])!==null?per[weekday]:sched.defaultPublish;
  const base={date,weekday,dayName:cap(weekday)};
  const extras=(sched.extrasByDate[date]||[]).map(x=>shape(x,date,weekday,sched,'special',dayPublish));
  const cancelled=(sched.cancelledByDate[date]||[]).map(x=>({title:x.title,slug:slugOf(x)}));
  const attach=d=>Object.assign(d,{extras,cancelled});
  if(o){
   if(o.closed===true)return attach(Object.assign(base,{open:false,source:'closure',title:o.title||'Closed',lead:o.lead||''}));
   return attach(shape(o,date,weekday,sched,'special',dayPublish));
  }
  const w=sched.weekly[weekday];
  if(!w||w.closed===true)return attach(Object.assign(base,{open:false,source:'weekly',title:'Closed',lead:''}));
  return attach(shape(w,date,weekday,sched,'weekly',dayPublish));
 }

 /* One published dated event by slug, shaped like a resolved day (null if unknown, unpublished or closed). */
 function eventBySlug(sched,slug){
  const f=sched.bySlug[slug];if(!f)return null;
  const per=sched.settings.publishTimes||{};const wd=weekdayOf(f.date);
  const dayPublish=toMinutes(per[wd])!==null?per[wd]:sched.defaultPublish;
  return shape(f,f.date,wd,sched,'special',dayPublish);
 }
 /* Label/value facts for one resolved event: structured times first (only what is confirmed), then its rows. */
 function facts(day){
  const out=[];
  if(day.doorsAt)out.push(['Doors',timeLabel(day.doorsAt)]);
  if(day.performanceStart)out.push(['Performance',timeLabel(day.performanceStart)+(day.performanceEnd?' \u2013 '+timeLabel(day.performanceEnd):'')]);
  if(day.lastEntry)out.push(['Last entry',timeLabel(day.lastEntry)]);
  const seen=new Set(out.map(r=>r[0].toLowerCase()));
  (day.rows||[]).filter(r=>Array.isArray(r)&&r.length>=2).forEach(r=>{if(!seen.has(String(r[0]).toLowerCase()))out.push([String(r[0]),String(r[1])]);});
  if(!out.length&&day.time)out.push(['Hours',day.time]);
  return out;
 }
 /* Everything happening on a date, for calendar cells and the selected-date panel.
    specials = dated entries (main + additional); recurring = the regular weekly night (unless replaced). */
 function eventsOn(sched,date){
  const day=resolveDay(sched,date);
  const out={date,day,open:day.open,specials:[],recurring:null,cancelled:day.cancelled};
  if(day.open&&day.source==='special')out.specials.push(day);
  else if(day.open&&day.source==='weekly')out.recurring=day;
  (day.extras||[]).forEach(x=>out.specials.push(x));
  return out;
 }

 /* Milliseconds at which a night that began on `day` is over, when known. */
 function nightEndsMs(sched,day){
  if(day.endsAt&&Number.isFinite(Date.parse(day.endsAt)))return Date.parse(day.endsAt);
  return null;
 }
 /* What to show right now: today's resolved day, whether its flyer is published, and the next N days.
    A night that runs past midnight stays featured ("carryover") until it ends:
    explicit endsAt on a dated event, otherwise last entry from the hours config. */
 function snapshot(sched,nowMs,days){
  const now=easternNow(nowMs);
  const list=[];for(let i=0;i<(days||7);i++)list.push(resolveDay(sched,addDays(now.date,i)));
  const today=list[0];
  const published=!!(today.open&&now.minutes>=toMinutes(today.publishAt));
  let featured=published?today:null,carryover=false;
  const prev=resolveDay(sched,addDays(now.date,-1));
  if(!published&&prev.open){
   const endMs=nightEndsMs(sched,prev);
   const h=sched.hours[prev.weekday];
   const lastMin=h&&has(h,'lastEntry')&&has(h,'opens')&&toMinutes(h.lastEntry)<toMinutes(h.opens)?toMinutes(h.lastEntry):null;
   if(endMs!==null?nowMs<endMs:(prev.source==='weekly'&&lastMin!==null&&now.minutes<lastMin)){featured=prev;carryover=true;}
  }
  return {now,today,published,featured,carryover,days:list};
 }

 return {TIME_ZONE,WEEKDAYS,STATUSES,CATEGORIES,CATEGORY_LABELS,easternNow,isRealDate,weekdayOf,addDays,toMinutes,timeLabel,safeSrc,slugOf,slugify,validate,compile,resolveDay,eventsOn,hoursLabel,hoursSummary,facts,eventBySlug,snapshot};
});
