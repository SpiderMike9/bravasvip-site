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
 /* Flyers uploaded in the private manager are served read-only from its public image path (the live feed only ever supplies this exact form). */
 const LIVE_IMG_RE=/^https:\/\/bravas-entertainment\.noledgeborns\.workers\.dev\/img\/[a-z0-9~._-]+$/i;
 const DEFAULT_RESERVE='https://tally.so/r/RWdAv4';
 /* Internal publication states. Only PUBLISHED entries ever reach a public surface. */
 const STATUSES=['DRAFT','COMPLIANCE_REVIEW_REQUIRED','APPROVED','BLOCKED','SCHEDULED','PUBLISHED','ARCHIVED'];
 const BOOKING=['tentative','confirmed','cancelled','rescheduled','completed'];
 const FREQS=['weekly','biweekly','monthly','custom'];
 const MEDIA_RE=/^\/(?:assets\/(?:flyers|artists)|preview-demo)\/(?:[a-zA-Z0-9_-][a-zA-Z0-9._-]*\/)*[a-zA-Z0-9_-][a-zA-Z0-9._-]*\.(png|jpe?g|webp)$/i;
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
 const safeSrc=src=>typeof src==='string'&&(SRC_RE.test(src)||LIVE_IMG_RE.test(src))&&!src.includes('..');
 const safeMedia=src=>typeof src==='string'&&(MEDIA_RE.test(src)||LIVE_IMG_RE.test(src))&&!src.includes('..');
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
   if(has(f,'bookingStatus')&&!BOOKING.includes(f.bookingStatus))bad('"bookingStatus" "'+f.bookingStatus+'" must be one of: '+BOOKING.join(', ')+'.');
   if(has(f,'publishOn')&&!isRealDate(f.publishOn))bad('"publishOn" "'+f.publishOn+'" is not a real date. Use "YYYY-MM-DD" (the day the event goes public).');
   if(has(f,'rescheduledTo')&&!isRealDate(f.rescheduledTo))bad('"rescheduledTo" must be a real date.');
   if(has(f,'artists')){
    if(!(Array.isArray(f.artists)&&f.artists.every(a=>typeof a==='string'&&SLUG_RE.test(a))))bad('"artists" must be a list of artist IDs from the artist library, such as ["dj-ike"].');
    else if(opts.artists)f.artists.forEach(a=>{if(!opts.artists[a])bad('artist "'+a+'" is not in the artist library. Register the artist once in assets/artists/artists.json.');});
   }
   if(has(f,'flyer')){
    const fl=f.flyer;
    if(!fl||typeof fl!=='object'||!safeMedia(fl.src))bad('"flyer.src" must be an image path inside /assets/flyers/ (png, jpg or webp).');
    else{
     if(!['approved','pending','withdrawn'].includes(fl.status))bad('"flyer.status" must be approved, pending or withdrawn.');
     if(exists&&!exists(fl.src))bad('flyer file is missing: '+fl.src);
    }
   }
   if(opts.publicFeed){
    if(JSON.stringify(f).includes('/preview-demo/'))bad('preview-demo media is for the labeled preview page only and must never appear in the public feed.');
    if(f.bookingStatus==='tentative'&&f.showTentative!==true)bad('tentative bookings stay private unless the entry is deliberately labeled public with "showTentative": true (then it shows as Tentative, with no reservation button).');
    if(has(f,'status')&&!['PUBLISHED','SCHEDULED','ARCHIVED'].includes(f.status))bad('status "'+f.status+'" entries belong in the private schedule file. The public file holds only PUBLISHED, SCHEDULED or ARCHIVED events.');
   }
   if(has(f,'ticketing')&&f.ticketing!=='not_available')bad('"ticketing" must stay "not_available" until ticket sales are approved and built.');
   if(has(f,'ticketUrl'))bad('"ticketUrl" is not allowed yet: ticket purchasing is not active.');
   if(has(f,'src')&&!safeSrc(f.src))bad('"src" "'+f.src+'" must be a path like /assets/flyers/my-event-2026-12-24.webp (png, jpg or webp, inside /assets/flyers/).');
   else if(has(f,'src')&&exists&&!exists(f.src))bad('flyer file is missing: '+f.src+' (upload this file to /assets/flyers/, or fix the path).');
   if(has(f,'publishAt')&&toMinutes(f.publishAt)===null)bad('"publishAt" "'+f.publishAt+'" is not a valid 24-hour time. Use HH:MM, for example "09:00" or "17:30".');
   if(has(f,'reserve')){let ok=false;try{ok=new URL(f.reserve).protocol==='https:';}catch(_){}if(!ok)bad('"reserve" "'+f.reserve+'" must be a full https:// link.');}
  });
  const rules=Array.isArray(data.recurring)?data.recurring:(data.recurring===undefined?[]:null);
  if(rules===null)err('"recurring" must be a list of recurring-event rules.');
  else{
   const ids={};
   rules.forEach((r,i)=>{
    const w='Recurring rule #'+(i+1)+(r&&r.id?' ("'+r.id+'")':'');
    const bad=m=>err(w+': '+m);
    if(!r||typeof r!=='object'){bad('must be an object.');return;}
    if(!has(r,'id')||!SLUG_RE.test(String(r.id)))bad('needs an "id" in lowercase-with-hyphens.');
    else if(ids[r.id])bad('duplicate id.');else ids[r.id]=1;
    if(!has(r,'title'))bad('needs a "title".');
    if(!FREQS.includes(r.freq))bad('"freq" must be one of: '+FREQS.join(', ')+'.');
    if(['weekly','biweekly','monthly'].includes(r.freq)&&!WEEKDAYS.includes(r.weekday)&&!(r.freq==='monthly'&&Number.isInteger(r.dayOfMonth)))bad('needs a "weekday" (monday...sunday)'+(r.freq==='monthly'?' or a "dayOfMonth"':'')+'.');
    if(r.freq==='biweekly'&&!isRealDate(r.anchor))bad('biweekly needs an "anchor" date (one real occurrence) so every other week is unambiguous.');
    if(r.freq==='monthly'&&has(r,'weekday')&&![1,2,3,4,5,-1].includes(r.nth))bad('monthly weekday rules need "nth": 1-5 or -1 (last).');
    if(r.freq==='custom'&&!(Array.isArray(r.dates)&&r.dates.length&&r.dates.every(isRealDate)))bad('custom needs "dates": ["YYYY-MM-DD", ...].');
    ['from','until'].forEach(k=>{if(has(r,k)&&!isRealDate(r[k]))bad('"'+k+'" must be a real date.');});
    if(has(r,'from')&&has(r,'until')&&r.until<r.from)bad('"until" is before "from".');
    if(has(r,'category')&&!CATEGORIES.includes(r.category))bad('bad category.');
    if(has(r,'artists')&&!(Array.isArray(r.artists)&&r.artists.every(a=>typeof a==='string'&&SLUG_RE.test(a)&&(!opts.artists||opts.artists[a]))))bad('"artists" must be IDs from the artist library.');
    if(r.ticketUrl||(has(r,'ticketing')&&r.ticketing!=='not_available'))bad('ticket purchasing is not active.');
    if(opts.publicFeed&&(r.bookingStatus==='tentative'||(has(r,'status')&&!['PUBLISHED','SCHEDULED','ARCHIVED'].includes(r.status))))bad('only confirmed, published rules belong in the public file. Keep tentative or draft rules private.');
    TIME_FIELDS.forEach(k=>{if(has(r,k)&&toMinutes(r[k])===null)bad('"'+k+'" is not a valid 24-hour time.');});
    (Array.isArray(r.exceptions)?r.exceptions:[]).forEach((x,j)=>{
     const xw='exception #'+(j+1);
     if(!x||!isRealDate(x.date))bad(xw+' needs a real "date".');
     else if(!['cancel','replace','substitute','reschedule'].includes(x.action))bad(xw+' ("'+x.date+'") "action" must be cancel, replace, substitute or reschedule.');
     else if(x.action==='reschedule'&&!isRealDate(x.to))bad(xw+' ("'+x.date+'") needs a real "to" date.');
     else if(x.action==='substitute'&&!(Array.isArray(x.artists)&&x.artists.length))bad(xw+' ("'+x.date+'") needs "artists" for the substitute.');
    });
   });
  }
  return {errors,skip};
 }

 /* Build a fast lookup from a feed. Invalid dated entries are dropped (validate() explains why).
    opts.today (YYYY-MM-DD Eastern) and opts.artists (artist registry, keyed by id) are optional.
    Public rules: publication status must be PUBLISHED (or SCHEDULED once its publishOn date arrives),
    and the booking must be confirmed or completed. Tentative, draft, blocked and review-required
    entries never reach a public surface. Cancelled and rescheduled bookings only produce a notice. */
 function compile(data,opts){
  opts=opts||{};
  const today=opts.today||easternNow(Date.now()).date;
  const artists=opts.artists||{};
  const v=validate(data,{artists:opts.artists});
  const byDate={},extrasByDate={},cancelledByDate={},movedByDate={},bySlug={};
  const live=f=>{
   const st=has(f,'status')?f.status:'PUBLISHED';
   if(st==='SCHEDULED')return has(f,'publishOn')&&f.publishOn<=today;
   if(st!=='PUBLISHED')return false;
   return !has(f,'publishOn')||f.publishOn<=today;
  };
  (Array.isArray(data&&data.flyers)?data.flyers:[]).forEach((f,i)=>{
   if(v.skip.has(i)||!live(f))return;
   const bs=has(f,'bookingStatus')?f.bookingStatus:'confirmed';
   if(bs==='tentative'&&f.showTentative!==true)return;/* tentative bookings are public only when deliberately labeled showTentative:true */
   if(f.cancelled===true||bs==='cancelled'){(cancelledByDate[f.date]=cancelledByDate[f.date]||[]).push(f);return;}
   if(bs==='rescheduled'){(movedByDate[f.date]=movedByDate[f.date]||[]).push(f);return;}
   if(f.additional===true)(extrasByDate[f.date]=extrasByDate[f.date]||[]).push(f);
   else if(!byDate[f.date])byDate[f.date]=f;
   if(f.closed!==true&&bs!=='tentative'){const sl=slugOf(f);if(!bySlug[sl])bySlug[sl]=f;}
  });
  const rules=(Array.isArray(data&&data.recurring)?data.recurring:[]).filter(r=>r&&typeof r==='object'&&FREQS.includes(r.freq)&&live(r)&&(r.bookingStatus||'confirmed')!=='tentative'&&v.errors.every(e=>!e.startsWith('Recurring rule')||!e.includes('("'+r.id+'")')));
  const settings=(data&&data.settings)||{};
  const def=toMinutes(settings.defaultPublishTime)!==null?settings.defaultPublishTime:DEFAULT_PUBLISH;
  const hours=(data&&data.hours&&data.hours.days)||{};
  return {weekly:(data&&data.weekly)||{},byDate,extrasByDate,cancelledByDate,movedByDate,bySlug,rules,artists,categoryArt:opts.categoryArt||{},hours,settings,defaultPublish:def,today,errors:v.errors};
 }
 /* Stable URL slug: explicit slug, else the existing id, else date + title. */
 function slugOf(f){return (has(f,'slug')&&SLUG_RE.test(f.slug))?f.slug:(has(f,'id')&&SLUG_RE.test(String(f.id).toLowerCase())?String(f.id).toLowerCase():slugify(f.date+'-'+(f.title||'event')));}

 /* ---- recurring rules: weekly, biweekly, monthly, custom; exceptions; substitutions; moves ---- */
 const dayNum=d=>Math.floor(Date.parse(d+'T12:00:00Z')/86400000);
 function ruleHits(r,date){
  if(has(r,'from')&&date<r.from)return false;
  if(has(r,'until')&&date>r.until)return false;
  const wd=weekdayOf(date);
  if(r.freq==='custom')return r.dates.includes(date);
  if(r.freq==='weekly')return r.weekday===wd;
  if(r.freq==='biweekly')return r.weekday===wd&&Math.round((dayNum(date)-dayNum(r.anchor))/7)%2===0&&(dayNum(date)-dayNum(r.anchor))%7===0;
  if(r.freq==='monthly'){
   const dom=+date.slice(8,10);
   if(has(r,'weekday')){
    if(r.weekday!==wd)return false;
    if(r.nth===-1)return dom+7>new Date(Date.UTC(+date.slice(0,4),+date.slice(5,7),0)).getUTCDate();
    return Math.ceil(dom/7)===r.nth;
   }
   return dom===r.dayOfMonth;
  }
  return false;
 }
 /* Occurrences of all public rules on a date, after exceptions: cancelled and moved-away ones drop out,
    moved-in ones appear, substitutions and replacements are applied. */
 function occurrences(sched,date){
  const out=[],cancelled=[],moved=[];
  sched.rules.forEach(r=>{
   const ex=(Array.isArray(r.exceptions)?r.exceptions:[]);
   const here=ex.find(x=>x.date===date);
   const base=o=>Object.assign({},r,{date,id:r.id+'-'+date,slug:r.id+'-'+date,additional:undefined,recurring:undefined,exceptions:undefined,freq:undefined,weekday:undefined,anchor:undefined,nth:undefined,dayOfMonth:undefined,dates:undefined,from:undefined,until:undefined},o||{});
   if(ruleHits(r,date)){
    if(here&&here.action==='cancel')cancelled.push({title:r.title,slug:r.id+'-'+date});
    else if(here&&here.action==='reschedule')moved.push({title:r.title,to:here.to,slug:r.id+'-'+date});
    else if(here&&here.action==='substitute')out.push(base({artists:here.artists,performers:[]}));
    else if(here&&here.action==='replace')out.push(base({title:here.title||r.title,lead:here.lead||r.lead,artists:here.artists||r.artists,flyer:here.flyer||r.flyer}));
    else out.push(base());
   }
   ex.filter(x=>x.action==='reschedule'&&x.to===date&&ruleHits(r,x.date)).forEach(()=>out.push(base()));
  });
  return {out,cancelled,moved};
 }

 /* ---- operating hours (one central config: flyers.json "hours") ---- */
 function hoursLabel(h){
  if(h&&h.closed===true)return 'Closed';
  if(!h||h.status==='unconfirmed'||(!has(h,'opens')&&!has(h,'closes')))return 'Hours to be confirmed';
  if(has(h,'opens')&&has(h,'closes'))return timeLabel(h.opens).replace(':00','')+' \u2013 '+timeLabel(h.closes).replace(':00','');
  if(has(h,'opens')&&has(h,'lastEntry'))return 'Opens '+timeLabel(h.opens).replace(':00','')+' \u00b7 Last entry '+timeLabel(h.lastEntry).replace(':00','');
  if(has(h,'opens'))return 'Opens '+timeLabel(h.opens).replace(':00','');
  return 'Hours to be confirmed';
 }
 /* Group consecutive weekdays that share a label: [{days:'Sun & Mon',label:'...'}] in Sun..Sat order. */
 function hoursSummary(sched){
  const order=['sunday','monday','tuesday','wednesday','thursday','friday','saturday'];
  const abbr={monday:'Mon',tuesday:'Tue',wednesday:'Wed',thursday:'Thu',friday:'Fri',saturday:'Sat',sunday:'Sun'};
  const groups=[];
  order.forEach(d=>{const label=hoursLabel(sched.hours[d]);const g=groups.find(x=>x.label===label);if(g)g.days.push(d);else groups.push({label,days:[d]});});
  return groups.map(g=>({label:g.label,days:g.days.map(d=>abbr[d]).join(g.days.length===2?' & ':', ')}));
 }

 /* ---- media priority: 1 official flyer, 2 evergreen artist, 3 category artwork, 4 branded card ----
    The event never depends on its artwork. Only approved media is ever used; anything pending,
    withdrawn or missing falls through to the next level, and level 4 needs no image at all. */
 function resolveMedia(o,sched,artistIds,weeklySrc){
  const official=has(o,'flyer')&&o.flyer.status==='approved'&&safeMedia(o.flyer.src)?o.flyer:(safeSrc(o.src)?{src:o.src,alt:o.alt}:null);
  if(official)return {level:1,kind:'official-flyer',src:official.src,thumb:official.src,alt:official.alt||o.alt||o.title};
  for(const id of artistIds){
   const a=sched.artists[id];
   const m=a&&a.active!==false&&a.media&&a.media.approval==='approved'?a.media:null;
   if(m&&safeMedia(m.flyer))return {level:2,kind:'artist-evergreen',src:m.flyer,thumb:safeMedia(m.thumb)?m.thumb:m.flyer,alt:m.alt||a.name+' at BRAVAS',artistId:id};
  }
  const art=has(o,'artwork')?sched.categoryArt[o.artwork]:null;
  if(art&&art.approval==='approved'&&safeMedia(art.src))return {level:3,kind:'category-artwork',src:art.src,thumb:art.thumb||art.src,alt:art.alt||o.title};
  if(weeklySrc&&safeSrc(weeklySrc))return {level:3,kind:'category-artwork',src:weeklySrc,thumb:weeklySrc,alt:o.alt||o.title};
  return {level:4,kind:'branded-card',src:null,thumb:null,alt:''};
 }
 const MEDIA_STATUS={1:'Official flyer available',2:'Evergreen artist artwork available',3:'Generic category artwork available',4:'Official flyer pending'};

 /* ---- shaping one entry (dated, recurring occurrence or weekly) into the object every surface uses ---- */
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
  const artistIds=Array.isArray(o.artists)?o.artists.filter(id=>sched.artists[id]&&sched.artists[id].active!==false):[];
  const names=artistIds.map(id=>sched.artists[id].name);
  const free=Array.isArray(o.performers)?o.performers.filter(x=>typeof x==='string'&&x.trim()):[];
  const performers=names.concat(free.filter(x=>!names.includes(x)));
  const media=resolveMedia(o,sched,artistIds,source==='weekly'?o.src:null);
  const official=media.level===1;
  return {date,weekday,dayName:cap(weekday),open:true,source,title:o.title,
   id:o.id||(source==='special'?'special-'+date:weekday+'-'+date),slug:source==='special'&&o.bookingStatus!=='tentative'?slugOf(o):null,tentative:o.bookingStatus==='tentative',
   category:categoryOf(o,performers),performers,artistIds,featuredEvent:o.featured===true,
   src:official?media.src:(source==='weekly'&&safeSrc(o.src)?o.src:null),alt:o.alt||o.title,time,lead:o.lead||'',rows,
   media,artworkStatus:MEDIA_STATUS[media.level],bookingStatus:has(o,'bookingStatus')?o.bookingStatus:'confirmed',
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

 /* Resolve one Eastern calendar date into what BRAVAS shows that day.
    Precedence for the day's main entry: dated entry > recurring-rule occurrence > weekly night.
    Other published events that day appear as extras; the weekly night is replaced, never duplicated. */
 function resolveDay(sched,date){
  const weekday=weekdayOf(date);const o=sched.byDate[date];
  const per=sched.settings.publishTimes||{};
  const dayPublish=toMinutes(per[weekday])!==null?per[weekday]:sched.defaultPublish;
  const base={date,weekday,dayName:cap(weekday)};
  const occ=occurrences(sched,date);
  const occShaped=occ.out.map(x=>shape(x,date,weekday,sched,'special',dayPublish));
  const extras=(sched.extrasByDate[date]||[]).map(x=>shape(x,date,weekday,sched,'special',dayPublish));
  const cancelled=(sched.cancelledByDate[date]||[]).map(x=>({title:x.title,slug:slugOf(x)})).concat(occ.cancelled);
  const moved=(sched.movedByDate[date]||[]).map(x=>({title:x.title,to:x.rescheduledTo||null,slug:slugOf(x)})).concat(occ.moved);
  const attach=(d,more)=>Object.assign(d,{extras:(more||[]).concat(extras),cancelled,moved});
  if(o){
   if(o.closed===true)return attach(Object.assign(base,{open:false,source:'closure',title:o.title||'Closed',lead:o.lead||''}),occShaped);
   return attach(shape(o,date,weekday,sched,'special',dayPublish),occShaped);
  }
  if(occShaped.length)return attach(occShaped[0],occShaped.slice(1));
  const w=sched.weekly[weekday];
  if(!w||w.closed===true)return attach(Object.assign(base,{open:false,source:'weekly',title:'Closed',lead:''}));
  return attach(shape(w,date,weekday,sched,'weekly',dayPublish));
 }

 /* One published dated event by slug, shaped like a resolved day (null if unknown, unpublished or closed). */
 function eventBySlug(sched,slug){
  const per=sched.settings.publishTimes||{};
  const dp=wd=>toMinutes(per[wd])!==null?per[wd]:sched.defaultPublish;
  const f=sched.bySlug[slug];
  if(f){const wd=weekdayOf(f.date);return shape(f,f.date,wd,sched,'special',dp(wd));}
  const m=/^(.+)-(\d{4}-\d{2}-\d{2})$/.exec(slug);
  if(m&&isRealDate(m[2])){
   const o=occurrences(sched,m[2]).out.find(x=>x.slug===slug);
   if(o){const wd=weekdayOf(m[2]);return shape(o,m[2],wd,sched,'special',dp(wd));}
  }
  return null;
 }
 /* Every public rule occurrence from `from` for `days` days (used to build shareable event pages). */
 function ruleSlugs(sched,from,days){
  const out=[];
  for(let i=0;i<days;i++){const d=addDays(from,i);occurrences(sched,d).out.forEach(x=>out.push(x.slug));}
  return out;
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
    specials = dated entries, recurring occurrences and additional events; recurring = the regular weekly night. */
 function eventsOn(sched,date){
  const day=resolveDay(sched,date);
  const out={date,day,open:day.open,specials:[],recurring:null,cancelled:day.cancelled,moved:day.moved};
  if(day.open&&day.source==='special')out.specials.push(day);
  else if(day.open&&day.source==='weekly')out.recurring=day;
  (day.extras||[]).forEach(x=>out.specials.push(x));
  return out;
 }
 /* Confirmed upcoming appearances of one registered artist (next `days` days from `from`). */
 function artistAppearances(sched,artistId,from,days){
  const out=[];
  for(let i=0;i<(days||365);i++){
   const d=addDays(from,i);
   eventsOn(sched,d).specials.forEach(x=>{if(x.open&&x.artistIds.includes(artistId))out.push(x);});
  }
  return out;
 }
 /* Calendar file for one event. Times are only included when confirmed; otherwise it is an all-day entry. */
 function icsFor(ev,site){
  const esc=t=>String(t||'').replace(/\\/g,'\\\\').replace(/;/g,'\;').replace(/,/g,'\\,').replace(/\n/g,'\\n');
  const d=ev.date.replace(/-/g,'');
  const lines=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//BRAVAS//Entertainment Calendar//EN','CALSCALE:GREGORIAN','BEGIN:VEVENT','UID:'+(ev.slug||ev.id)+'@bravasvip.com','DTSTAMP:'+d+'T000000Z','SUMMARY:'+esc(ev.title)];
  if(ev.performanceStart){
   const st=ev.performanceStart.replace(':','')+'00';lines.push('DTSTART;TZID='+TIME_ZONE+':'+d+'T'+st);
   const end=ev.performanceEnd?ev.performanceEnd.replace(':','')+'00':null;
   if(end&&toMinutes(ev.performanceEnd)>toMinutes(ev.performanceStart))lines.push('DTEND;TZID='+TIME_ZONE+':'+d+'T'+end);
  }else{lines.push('DTSTART;VALUE=DATE:'+d,'DTEND;VALUE=DATE:'+addDays(ev.date,1).replace(/-/g,''));}
  lines.push('LOCATION:'+esc('BRAVAS, 113-A Goldsboro St., Wilson, NC'),'DESCRIPTION:'+esc((ev.lead?ev.lead+' ':'')+'Reservations: '+ev.reserve+(ev.performanceStart?'':' Show time to be announced.')),'URL:'+(site||'https://bravasvip.com')+(ev.slug?'/events/'+ev.slug+'/':'/events/'),'END:VEVENT','END:VCALENDAR');
  return lines.join('\r\n')+'\r\n';
 }

 /* Artist registry checks: unique IDs, safe media paths, explicit approval. */
 function validateArtists(reg,opts){
  opts=opts||{};const errors=[];
  const list=reg&&Array.isArray(reg.artists)?reg.artists:null;
  if(!list){return ['artists.json needs an "artists" list.'];}
  const ids={};
  list.forEach((a,i)=>{
   const w='Artist #'+(i+1)+(a&&a.id?' ("'+a.id+'")':'');
   if(!a||typeof a!=='object'){errors.push(w+': must be an object.');return;}
   if(!has(a,'id')||!SLUG_RE.test(a.id))errors.push(w+': needs an "id" in lowercase-with-hyphens.');
   else if(ids[a.id])errors.push(w+': duplicate id.');else ids[a.id]=1;
   if(!has(a,'name'))errors.push(w+': needs a professional display name.');
   if(has(a,'category')&&!['dj','band','guitarist','drummer','comedian','spoken-word','vocalist','other'].includes(a.category))errors.push(w+': unknown category "'+a.category+'".');
   if(a.active!==undefined&&typeof a.active!=='boolean')errors.push(w+': "active" must be true or false.');
   const m=a.media;
   if(m){
    if(!['approved','pending','rejected'].includes(m.approval))errors.push(w+': media.approval must be approved, pending or rejected (management approves likenesses).');
    ['flyer','thumb','portrait'].forEach(k=>{
     if(has(m,k)){
      if(!safeMedia(m[k]))errors.push(w+': media.'+k+' must be an image inside /assets/artists/.');
      else if(opts.assetExists&&!opts.assetExists(m[k]))errors.push(w+': media.'+k+' file is missing: '+m[k]);
     }
    });
    if(m.approval==='approved'&&!has(m,'flyer'))errors.push(w+': approved media needs a flyer.');
   }
   if(has(a,'social')){const s=a.social;if(typeof s!=='object'||Object.values(s).some(u=>{try{return new URL(u).protocol!=='https:';}catch(_){return true;}}))errors.push(w+': social links must be full https:// URLs.');}
  });
  return errors;
 }
 /* Artist/entry cross-check used by validate-events: every artist ID an event uses must be registered. */
 function artistMap(reg){const m={};(reg&&Array.isArray(reg.artists)?reg.artists:[]).forEach(a=>{if(a&&a.id)m[a.id]=a;});return m;}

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
   const endK=h&&has(h,'opens')?(has(h,'closes')?'closes':(has(h,'lastEntry')?'lastEntry':null)):null;
   const lastMin=endK&&toMinutes(h[endK])<toMinutes(h.opens)?toMinutes(h[endK]):null;
   if(endMs!==null?nowMs<endMs:(prev.source==='weekly'&&lastMin!==null&&now.minutes<lastMin)){featured=prev;carryover=true;}
  }
  return {now,today,published,featured,carryover,days:list};
 }

 return {TIME_ZONE,WEEKDAYS,STATUSES,CATEGORIES,CATEGORY_LABELS,easternNow,isRealDate,weekdayOf,addDays,toMinutes,timeLabel,safeSrc,slugOf,slugify,validate,compile,resolveDay,eventsOn,hoursLabel,hoursSummary,facts,eventBySlug,artistAppearances,ruleSlugs,icsFor,validateArtists,artistMap,resolveMedia,safeMedia,occurrences,ruleHits,BOOKING,snapshot};
});
