/* BRAVAS Entertainment Calendar + "This Week at BRAVAS".
   One data source: /assets/flyers/flyers.json, resolved by BravasSchedule (America/New_York).
   Renders with DOM text nodes only (no innerHTML), so event text can never inject markup. */
(()=>{
 'use strict';
 const S=window.BravasSchedule;if(!S)return;
 const host=document.querySelector('[data-bravas-calendar][data-demo]');
 const DEMO=!!host&&/^\/preview-demo\/[a-z0-9-]+\.json$/.test(host.dataset.feed||'');
 const FEED=DEMO?host.dataset.feed:'/assets/flyers/flyers.json';
 const ARTISTS=DEMO&&/^\/preview-demo\/[a-z0-9-]+\.json$/.test(host.dataset.artists||'')?host.dataset.artists:'/assets/artists/artists.json';
 const MONTHS=['January','February','March','April','May','June','July','August','September','October','November','December'];
 const WEEK=['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'];
 const fmt=new Intl.DateTimeFormat('en-US',{timeZone:'UTC',weekday:'long',month:'long',day:'numeric',year:'numeric'});
 const fmtShort=new Intl.DateTimeFormat('en-US',{timeZone:'UTC',weekday:'short',month:'short',day:'numeric'});
 const asDate=d=>new Date(d+'T12:00:00Z');
 const pad=n=>String(n).padStart(2,'0');
 const ymd=(y,m,d)=>y+'-'+pad(m+1)+'-'+pad(d);
 const el=(tag,cls,text)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text!==undefined&&text!==null)n.textContent=text;return n;};
 const pageUrl=slug=>DEMO?'/preview-demo/#'+slug:(liveOnly(slug)?'/events/':'/events/'+slug+'/');
 let sched=null;
 /* Flyer viewer data: every flyer preview carries what the full-size viewer shows. Only confirmed facts; nothing is invented. */
 function timeText(x){const f=S.facts(x).find(r=>/^performance$/i.test(r[0]));return f?f[1]:(x.time||'');}
 function fvAttrs(n,x,date){
  const m=x.media;if(!m)return;const src=(m.src&&S.safeMedia(m.src))?m.src:(m.thumb&&S.safeMedia(m.thumb)?m.thumb:'');if(!src)return;
  n.dataset.fvSrc=src;n.dataset.fvKey=date+'|'+(x.id||x.slug||x.title);n.dataset.fvAlt=m.alt||x.title+' flyer';n.dataset.fvTitle=x.title;
  n.dataset.fvDate=fmt.format(asDate(date));const t=timeText(x);if(t)n.dataset.fvTime=t;
  if(x.performers&&x.performers.length)n.dataset.fvWith=x.performers.join(' & ');
  if(!x.tentative&&x.reserve)n.dataset.fvReserve=x.reserve;if(x.slug)n.dataset.fvPage=pageUrl(x.slug);
 }

 /* ---------- shared pieces ---------- */
 function badge(cat){return cat?el('span','bcal-badge bcal-badge--'+cat,S.CATEGORY_LABELS[cat]):null;}
 function factList(day){
  const f=S.facts(day);if(!f.length)return null;
  const dl=el('dl','bcal-facts');f.forEach(r=>{dl.append(el('dt','',r[0]),el('dd','',r[1]));});return dl;
 }
 /* Artwork thumbnail. Contained (never cropped), small, and always falls back to the branded BRAVAS card. */
 function brandCard(cls){const b=el('div','bcal-brandcard '+(cls||''));b.setAttribute('role','img');b.setAttribute('aria-label','BRAVAS');b.append(el('span','','BRAVAS'));return b;}
 function thumb(day){
  const m=day.media;
  const wrap=el('div','bcal-thumb bcal-thumb--'+(m?m.kind:'branded-card'));
  if(m&&m.thumb){
   const im=el('img','');im.src=m.thumb;im.alt=m.alt||'';im.loading='lazy';im.width=96;im.height=96;im.decoding='async';
   if(m.src&&S.safeMedia(m.src)){im.dataset.full=m.src;if(day.date)fvAttrs(im,day,day.date);im.tabIndex=0;im.setAttribute('role','button');im.setAttribute('aria-label','Open full-size flyer');}
   im.addEventListener('error',()=>{wrap.replaceChildren(brandCard());});
   wrap.append(im);
  }else wrap.append(brandCard());
  return wrap;
 }
 function eventCard(day,opts){
  opts=opts||{};
  const recurring=day.source==='weekly';
  const card=el('article','bcal-card'+(recurring?' bcal-card--recurring':'')+(day.tentative?' bcal-card--tentative':''));
  const top=el('div','bcal-card-top');
  top.append(el('span','bcal-kind',day.tentative?'Tentative · not yet confirmed':recurring?'Every '+day.dayName:(day.featuredEvent?'Featured':'Special event')));
  const b=badge(day.category);if(b)top.append(b);
  card.append(top);
  const head=el('div','bcal-card-head');head.append(thumb(day));const hb=el('div','bcal-card-headbody');head.append(hb);card.append(head);
  const h=el('h3','bcal-card-title');
  if(day.slug){const a=el('a','',day.title);a.href=pageUrl(day.slug);h.append(a);}else h.textContent=day.title;
  hb.append(h);
  if(opts.showDate)hb.append(el('p','bcal-card-date',fmt.format(asDate(day.date))));
  if(day.performers&&day.performers.length)hb.append(el('p','bcal-card-with','With '+day.performers.join(' & ')));
  if(day.lead)card.append(el('p','bcal-card-lead',day.lead));
  const fl=factList(day);if(fl)card.append(fl);
  if(day.tentative){card.append(el('p','bcal-tentative-note','This date is tentative and has not been confirmed. Check back soon; reservations open once it is confirmed.'));return card;}
  const acts=el('div','bcal-actions');
  const r=el('a','bcal-btn','Reserve your seat');r.href=day.reserve;r.setAttribute('aria-label','Reserve your seat for '+day.title+' on '+fmtShort.format(asDate(day.date)));acts.append(r);
  if(day.slug&&!liveOnly(day.slug)){const v=el('a','bcal-link','Event details');v.href=pageUrl(day.slug);acts.append(v);if(!DEMO){const c=el('a','bcal-link','Add to calendar');c.href=pageUrl(day.slug)+'event.ics';c.setAttribute('download','');c.setAttribute('aria-label','Add '+day.title+' on '+fmtShort.format(asDate(day.date))+' to your calendar');acts.append(c);}}
  card.append(acts);
  card.append(el('p','bcal-fine','Reservations are subject to confirmation and capacity.'));
  return card;
 }
 function activeCats(){
  const set=new Set();
  Object.values(sched.byDate).concat(...Object.values(sched.extrasByDate)).forEach(f=>{if(f.closed===true)return;const c=S.resolveDay(sched,f.date);[c].concat(c.extras||[]).forEach(x=>{if(x.open&&x.category)set.add(x.category);});});
  S.WEEKDAYS.forEach(d=>{const w=sched.weekly[d];if(w&&w.closed!==true&&w.category)set.add(w.category);});
  return S.CATEGORIES.filter(c=>set.has(c));
 }
 const passes=(day,cat)=>!cat||day.category===cat;

 /* ---------- full calendar ---------- */
 class Calendar{
  constructor(root){
   this.root=root;
   const q=new URLSearchParams(location.search);
   const today=S.easternNow(Date.now()).date;
   const m=/^(\d{4})-(\d{2})$/.exec(q.get('month')||'');
   const d=S.isRealDate(q.get('date')||'')?q.get('date'):null;
   const start=d||(m?m[1]+'-'+m[2]+'-01':today);
   this.y=+start.slice(0,4);this.m=+start.slice(5,7)-1;
   this.selected=d||(m?null:today);
   this.view=['upcoming','week'].includes(q.get('view'))?q.get('view'):'calendar';
   this.cat=q.get('cat')||'';
   this.focusDate=null;
   root.replaceChildren();root.classList.add('bcal');
  }
  state(){
   const q=new URLSearchParams();
   q.set('month',this.y+'-'+pad(this.m+1));
   if(this.selected)q.set('date',this.selected);
   if(this.view!=='calendar')q.set('view',this.view);
   if(this.cat)q.set('cat',this.cat);
   try{history.replaceState(null,'',location.pathname+'?'+q.toString()+'#calendar');}catch(_){}
  }
  go(y,m){const t=new Date(Date.UTC(y,m,1));this.y=t.getUTCFullYear();this.m=t.getUTCMonth();this.render();}
  render(){
   if(!sched)return;
   const today=S.easternNow(Date.now()).date;
   if(this.cat&&!activeCats().includes(this.cat))this.cat='';
   const frag=document.createDocumentFragment();
   frag.append(this.featured(today),this.controls(),this.view==='calendar'?this.monthView(today):this.view==='week'?this.weekView(today):this.upcomingView(today));
   this.root.replaceChildren(frag);
   if(this.focusDate){const b=this.root.querySelector('[data-date="'+this.focusDate+'"]');if(b)b.focus();this.focusDate=null;}
   this.state();
  }
  featured(today){
   const wrap=el('section','bcal-featured');wrap.setAttribute('aria-label','Featured entertainment');
   const up=this.upcoming(today).filter(x=>passes(x,this.cat));
   const f=up.find(x=>x.featuredEvent&&!x.tentative)||up.find(x=>!x.tentative);
   if(!f)return wrap;
   wrap.append(el('p','bcal-eyebrow','FEATURED ENTERTAINMENT'));
   const inner=el('div','bcal-featured-body');
   const left=el('div');
   left.append(el('p','bcal-featured-date',fmt.format(asDate(f.date)).toUpperCase()));
   const h=el('h2','bcal-featured-title');const a=el('a','',f.title);a.href=pageUrl(f.slug);h.append(a);left.append(h);
   if(f.performers.length)left.append(el('p','bcal-card-with','With '+f.performers.join(' & ')));
   if(f.lead)left.append(el('p','bcal-card-lead',f.lead));
   const acts=el('div','bcal-actions');const r=el('a','bcal-btn','Reserve your seat');r.href=f.reserve;const v=el('a','bcal-link','Event details');v.href=pageUrl(f.slug);acts.append(r,v);left.append(acts);
   inner.append(left);
   if(f.media&&f.media.src){const im=el('img','bcal-featured-img');im.src=f.media.src;im.alt=f.media.alt||f.alt||f.title;im.dataset.full=f.media.src;fvAttrs(im,f,f.date);im.tabIndex=0;im.setAttribute('role','button');im.addEventListener('error',()=>im.remove());im.loading='lazy';im.width=480;im.height=600;inner.append(im);}
   wrap.append(inner);return wrap;
  }
  /* Published specials from today on (dated + additional), soonest first. */
  upcoming(today){
   const days=[];
   for(let i=0;i<400;i++){
    const ev=S.eventsOn(sched,S.addDays(today,i));
    ev.specials.forEach(x=>{if(x.open&&(x.slug||x.tentative))days.push(x);});
   }
   return days;
  }
  controls(){
   const bar=el('div','bcal-controls');
   const views=el('div','bcal-views');views.setAttribute('role','group');views.setAttribute('aria-label','Calendar view');
   [['calendar','Month'],['week','Week'],['upcoming','Upcoming events']].forEach(([k,l])=>{
    const b=el('button','bcal-tab',l);b.type='button';b.setAttribute('aria-pressed',String(this.view===k));
    b.addEventListener('click',()=>{this.view=k;this.render();});views.append(b);
   });
   bar.append(views);
   const cats=activeCats();
   if(cats.length>1){
    const f=el('div','bcal-filter');f.setAttribute('role','group');f.setAttribute('aria-label','Filter by type');
    [['','All']].concat(cats.map(c=>[c,S.CATEGORY_LABELS[c]])).forEach(([k,l])=>{
     const b=el('button','bcal-chipbtn',l);b.type='button';b.setAttribute('aria-pressed',String(this.cat===k));
     b.addEventListener('click',()=>{this.cat=k;this.render();});f.append(b);
    });
    bar.append(f);
   }
   return bar;
  }
  monthView(today){
   const sec=el('section','bcal-month');sec.setAttribute('aria-label','Monthly calendar');
   const nav=el('div','bcal-nav');
   const prev=el('button','bcal-navbtn','‹');prev.type='button';prev.setAttribute('aria-label','Previous month');prev.addEventListener('click',()=>this.go(this.y,this.m-1));
   const next=el('button','bcal-navbtn','›');next.type='button';next.setAttribute('aria-label','Next month');next.addEventListener('click',()=>this.go(this.y,this.m+1));
   const mid=el('div','bcal-nav-mid');
   const ms=el('select','bcal-select');ms.setAttribute('aria-label','Month');MONTHS.forEach((n,i)=>{const o=el('option','',n);o.value=String(i);if(i===this.m)o.selected=true;ms.append(o);});
   ms.addEventListener('change',()=>this.go(this.y,+ms.value));
   const ys=el('select','bcal-select');ys.setAttribute('aria-label','Year');const cy=+today.slice(0,4);
   for(let y=Math.min(cy-1,this.y);y<=Math.max(cy+3,this.y);y++){const o=el('option','',String(y));o.value=String(y);if(y===this.y)o.selected=true;ys.append(o);}
   ys.addEventListener('change',()=>this.go(+ys.value,this.m));
   const h=el('h2','bcal-month-title',MONTHS[this.m]+' '+this.y);h.setAttribute('aria-live','polite');
   mid.append(h,ms,ys);
   const tb=el('button','bcal-todaybtn','Today');tb.type='button';tb.addEventListener('click',()=>{const t=S.easternNow(Date.now()).date;this.y=+t.slice(0,4);this.m=+t.slice(5,7)-1;this.selected=t;this.focusDate=t;this.render();});
   nav.append(prev,mid,next,tb);
   sec.append(nav,this.grid(today),this.flyerStrip(today),this.dayPanel(today));
   return sec;
  }
  /* Phone view: month cells are too small for artwork, so this month's confirmed flyers are shown as large cards. */
  flyerStrip(today){
   const strip=el('div','bcal-flyerstrip');const n=new Date(Date.UTC(this.y,this.m+1,0)).getUTCDate();let c=0;
   for(let d=1;d<=n;d++){const date=ymd(this.y,this.m,d);
    S.eventsOn(sched,date).specials.filter(x=>!x.tentative&&x.media&&x.media.thumb&&passes(x,this.cat)).forEach(x=>{
     const a=el('a','bcal-stripcard');a.href=pageUrl(x.slug);a.setAttribute('aria-label',x.title+', '+fmtShort.format(asDate(date))+'. Opens the full flyer.');fvAttrs(a,x,date);
     const im=el('img','');im.src=(x.media.src&&S.safeMedia(x.media.src))?x.media.src:x.media.thumb;im.alt=x.media.alt||x.title+' flyer';im.loading='lazy';im.decoding='async';im.width=160;im.height=200;im.addEventListener('error',()=>a.remove());
     a.append(im,el('b','',fmtShort.format(asDate(date))),el('span','',x.title));{const tm=timeText(x),wp=x.performers&&x.performers.length?x.performers.join(' & '):'';if(tm)a.append(el('span','bcal-stripmeta',tm));if(wp)a.append(el('span','bcal-stripmeta','With '+wp));}strip.append(a);c++;});}
   if(!c)strip.hidden=true;return strip;
  }
  grid(today){
   const first=new Date(Date.UTC(this.y,this.m,1)).getUTCDay();
   const n=new Date(Date.UTC(this.y,this.m+1,0)).getUTCDate();
   const tbl=el('table','bcal-grid');tbl.setAttribute('role','grid');tbl.setAttribute('aria-label',MONTHS[this.m]+' '+this.y);
   const th=el('thead');const hr=el('tr');
   WEEK.forEach(d=>{const c=el('th','',d.slice(0,3));c.scope='col';c.abbr=d;c.setAttribute('aria-label',d);hr.append(c);});
   th.append(hr);tbl.append(th);
   const tb=el('tbody');let tr=el('tr');
   for(let i=0;i<first;i++)tr.append(el('td','bcal-pad'));
   const focusable=this.selected&&this.selected.slice(0,7)===this.y+'-'+pad(this.m+1)?this.selected:ymd(this.y,this.m,1);
   for(let d=1;d<=n;d++){
    const date=ymd(this.y,this.m,d);
    const ev=S.eventsOn(sched,date);
    const specials=ev.specials.filter(x=>passes(x,this.cat));
    const rec=ev.recurring&&passes(ev.recurring,this.cat)?ev.recurring:null;
    const td=el('td','bcal-cell'+(date===today?' is-today':'')+(date<today?' is-past':'')+(date===this.selected?' is-selected':''));
    const btn=el('button','bcal-day');btn.type='button';btn.dataset.date=date;
    btn.tabIndex=date===focusable?0:-1;
    const count=specials.length+(rec?1:0);
    btn.setAttribute('aria-label',fmt.format(asDate(date))+(date===today?', today':'')+': '+(count?count+(count===1?' event':' events'):(ev.open?'no entertainment listed':'closed')));
    if(date===this.selected)btn.setAttribute('aria-pressed','true');else btn.setAttribute('aria-pressed','false');
    if(date===today)btn.setAttribute('aria-current','date');
    btn.append(el('span','bcal-num',String(d)));
    const dots=el('span','bcal-dots');dots.setAttribute('aria-hidden','true');
    specials.forEach(x=>dots.append(el('i','bcal-dot bcal-dot--'+(x.tentative?'tentative':'special'))));if(rec)dots.append(el('i','bcal-dot bcal-dot--recurring'));
    btn.append(dots);
    btn.addEventListener('click',()=>{this.selected=date;this.focusDate=date;this.render();});
    btn.addEventListener('keydown',e=>this.key(e,date));
    td.append(btn);
    const chips=el('div','bcal-chips');
    specials.slice(0,3).forEach(x=>{if(!x.tentative&&x.media&&x.media.thumb&&S.safeMedia(x.media.thumb)){const f=el('a','bcal-cellflyer');f.href=pageUrl(x.slug);f.title=x.title;f.setAttribute('aria-label',x.title+' flyer. Opens the full flyer.');fvAttrs(f,x,date);const fi=el('img','');fi.src=(x.media.src&&S.safeMedia(x.media.src))?x.media.src:x.media.thumb;fi.alt=x.media.alt||x.title+' flyer';fi.loading='lazy';fi.decoding='async';fi.width=160;fi.height=200;fi.addEventListener('error',()=>f.remove());f.append(fi);chips.append(f);const tm=timeText(x),wp=x.performers&&x.performers.length?x.performers.join(' & '):'';if(tm||wp){chips.append(el('span','bcal-cellmeta',[tm,wp].filter(Boolean).join(' \u00b7 ')));}}
     if(x.tentative){const t=el('span','bcal-chip bcal-chip--tentative','Tentative: '+x.title);t.title='Tentative, not yet confirmed: '+x.title;chips.append(t);return;}const a=el('a','bcal-chip bcal-chip--special',x.title);a.href=pageUrl(x.slug);a.title=x.title;chips.append(a);});
    if(specials.length>3)chips.append(el('span','bcal-more','+'+(specials.length-3)+' more'));
    if(rec&&!specials.length)chips.append(el('span','bcal-chip bcal-chip--recurring',rec.title));
    ev.cancelled.forEach(c=>chips.append(el('span','bcal-chip bcal-chip--cancelled','Cancelled: '+c.title)));
    td.append(chips);
    tr.append(td);
    if((first+d)%7===0){tb.append(tr);tr=el('tr');}
   }
   if(tr.children.length){while(tr.children.length<7)tr.append(el('td','bcal-pad'));tb.append(tr);}
   tbl.append(tb);return tbl;
  }
  key(e,date){
   const step={ArrowLeft:-1,ArrowRight:1,ArrowUp:-7,ArrowDown:7}[e.key];
   let target=null;
   if(step!==undefined)target=S.addDays(date,step);
   else if(e.key==='Home')target=S.addDays(date,-S.WEEKDAYS.indexOf(S.weekdayOf(date)));
   else if(e.key==='End')target=S.addDays(date,6-S.WEEKDAYS.indexOf(S.weekdayOf(date)));
   else if(e.key==='PageUp'||e.key==='PageDown'){
    const dir=e.key==='PageUp'?-1:1;const t=new Date(Date.UTC(+date.slice(0,4),+date.slice(5,7)-1+dir,1));
    const last=new Date(Date.UTC(t.getUTCFullYear(),t.getUTCMonth()+1,0)).getUTCDate();
    target=ymd(t.getUTCFullYear(),t.getUTCMonth(),Math.min(+date.slice(8,10),last));
   }
   if(!target)return;
   e.preventDefault();
   if(target.slice(0,7)!==date.slice(0,7)){this.y=+target.slice(0,4);this.m=+target.slice(5,7)-1;this.selected=target;this.focusDate=target;this.render();}
   else{const b=this.root.querySelector('[data-date="'+target+'"]');if(b){this.root.querySelectorAll('.bcal-day[tabindex="0"]').forEach(x=>{x.tabIndex=-1;});b.tabIndex=0;b.focus();}}
  }
  dayPanel(today){
   const p=el('section','bcal-panel');p.setAttribute('aria-live','polite');p.setAttribute('aria-label','Entertainment for the selected date');
   if(!this.selected){p.append(el('p','bcal-empty','Select a date to see the entertainment scheduled for that night.'));return p;}
   p.append(el('h3','bcal-panel-title',fmt.format(asDate(this.selected))+(this.selected===today?' · Today':'')));
   const ev=S.eventsOn(sched,this.selected);
   const list=ev.specials.concat(ev.recurring?[ev.recurring]:[]).filter(x=>passes(x,this.cat));
   ev.cancelled.forEach(c=>p.append(el('p','bcal-cancelled','Cancelled: '+c.title)));
   if(!list.length){
    const msg=!ev.open?(ev.day.source==='closure'&&ev.day.title!=='Closed'?ev.day.title+'.':'BRAVAS is closed this day.'):(this.cat?'No '+S.CATEGORY_LABELS[this.cat].toLowerCase()+' on this date.':'No entertainment listed for this date yet.');
    p.append(el('p','bcal-empty',msg));return p;
   }
   const g=el('div','bcal-cards');list.forEach(x=>g.append(eventCard(x)));p.append(g);return p;
  }
  /* Weekly view: seven days, Sunday to Saturday, with the real flyers large. */
  weekView(today){
   const sec=el('section','bcal-weekview');sec.setAttribute('aria-label','Weekly calendar');
   const sel=this.selected||today;const start=S.addDays(sel,-S.WEEKDAYS.indexOf(S.weekdayOf(sel)));const end=S.addDays(start,6);
   const moveTo=d=>{this.selected=d;this.y=+d.slice(0,4);this.m=+d.slice(5,7)-1;this.render();};
   const nav=el('div','bcal-nav');
   const prev=el('button','bcal-navbtn','\u2039');prev.type='button';prev.setAttribute('aria-label','Previous week');prev.addEventListener('click',()=>moveTo(S.addDays(start,-7)));
   const next=el('button','bcal-navbtn','\u203a');next.type='button';next.setAttribute('aria-label','Next week');next.addEventListener('click',()=>moveTo(S.addDays(start,7)));
   const mid=el('div','bcal-nav-mid');const h=el('h2','bcal-month-title',fmtShort.format(asDate(start))+' \u2013 '+fmtShort.format(asDate(end))+', '+end.slice(0,4));h.setAttribute('aria-live','polite');mid.append(h);
   const tb=el('button','bcal-todaybtn','Today');tb.type='button';tb.addEventListener('click',()=>moveTo(today));
   nav.append(prev,mid,next,tb);sec.append(nav);
   const grid=el('div','bcal-weekgrid');
   for(let i=0;i<7;i++){
    const date=S.addDays(start,i);const ev=S.eventsOn(sched,date);
    const col=el('article','bcal-wday'+(date===today?' is-today':'')+(date<today?' is-past':''));
    col.append(el('h3','bcal-wday-head',fmtShort.format(asDate(date))+(date===today?' \u00b7 Today':'')));
    ev.cancelled.forEach(c=>col.append(el('p','bcal-cancelled','Cancelled: '+c.title)));
    const items=ev.specials.concat(ev.recurring?[ev.recurring]:[]).filter(x=>passes(x,this.cat));
    if(!ev.open&&!items.length)col.append(el('p','bcal-empty',ev.day.source==='closure'&&ev.day.title!=='Closed'?ev.day.title+'.':'Closed'));
    else if(!items.length)col.append(el('p','bcal-empty','No entertainment listed yet.'));
    items.forEach(x=>{
     const it=el('div','bcal-witem');
     if(!x.tentative&&x.media&&x.media.thumb&&S.safeMedia(x.media.thumb)){
      const f=el('a','bcal-weekflyer');f.href=x.slug?pageUrl(x.slug):(x.media.src||x.media.thumb);f.setAttribute('aria-label',x.title+' flyer. Opens the full flyer.');fvAttrs(f,x,date);
      const fi=el('img','');fi.src=(x.media.src&&S.safeMedia(x.media.src))?x.media.src:x.media.thumb;fi.alt=x.media.alt||x.title+' flyer';fi.loading='lazy';fi.decoding='async';fi.width=240;fi.height=300;fi.addEventListener('error',()=>f.remove());f.append(fi);it.append(f);
     }
     it.append(el('p','bcal-wtitle',x.tentative?'Tentative: '+x.title:x.title));
     if(x.performers&&x.performers.length)it.append(el('p','bcal-card-with','With '+x.performers.join(' & ')));
     const tm=timeText(x);if(tm)it.append(el('p','bcal-wtime',tm));
     if(!x.tentative&&x.slug){const r=el('a','bcal-link','Reserve');r.href=x.reserve;r.setAttribute('aria-label','Reserve your seat for '+x.title+' on '+fmtShort.format(asDate(date)));it.append(r);}
     col.append(it);
    });
    grid.append(col);
   }
   sec.append(grid);return sec;
  }
  upcomingView(today){
   const sec=el('section','bcal-upcoming');sec.setAttribute('aria-label','Upcoming events');
   const list=this.upcoming(today).filter(x=>passes(x,this.cat));
   if(!list.length){sec.append(el('p','bcal-empty','New dates are coming soon. Explore our weekly nights below.'));return sec;}
   const g=el('div','bcal-cards bcal-cards--list');list.forEach(x=>g.append(eventCard(x,{showDate:true})));sec.append(g);return sec;
  }
 }

 /* ---------- This Week at BRAVAS (homepage) ---------- */
 function renderThisWeek(root){
  const snap=S.snapshot(sched,Date.now(),7);
  const frag=document.createDocumentFragment();
  const week=snap.days.map(d=>S.eventsOn(sched,d.date));
  const feat=[].concat(...week.map(w=>w.specials)).find(x=>x.featuredEvent&&x.slug)||null;
  if(feat){
   const a=el('article','bcal-week-feature');
   a.append(el('p','bcal-eyebrow','FEATURED · '+fmtShort.format(asDate(feat.date)).toUpperCase()));
   const h=el('h3','',feat.title);a.append(h);
   if(feat.performers.length)a.append(el('p','bcal-card-with','With '+feat.performers.join(' & ')));
   const l=el('a','bcal-btn','View event');l.href=pageUrl(feat.slug);a.append(l);
   frag.append(a);
  }
  const ul=el('ol','bcal-week');
  week.forEach((w,i)=>{
   const li=el('li','bcal-week-day'+(i===0?' is-today':''));
   const d=asDate(w.date);
   const date=el('div','bcal-week-date');
   date.append(el('span','',WEEK[d.getUTCDay()].slice(0,3).toUpperCase()),el('strong','',String(d.getUTCDate())));
   if(i===0)date.append(el('em','bcal-today-badge','TODAY'));
   const body=el('div','bcal-week-body');
   if(!w.open)body.append(el('p','bcal-week-title bcal-week-title--closed',w.day.source==='closure'&&w.day.title!=='Closed'?w.day.title:'Closed'));
   else{
    const items=w.specials.concat(w.recurring?[w.recurring]:[]);
    items.forEach(x=>{
     const row=el('p','bcal-week-title');
     if(x.tentative)row.textContent='Tentative: '+x.title;else if(x.slug){const a=el('a','',x.title);a.href=pageUrl(x.slug);row.append(a);}else row.textContent=x.title;
     body.append(row);
     const sub=x.performers.length?'With '+x.performers.join(' & '):(x.source==='weekly'&&x.time?x.time:'');
     if(sub)body.append(el('p','bcal-week-sub',sub));
    });
   }
   li.append(date,body);ul.append(li);
  });
  frag.append(ul);
  const foot=el('p','bcal-week-foot');const all=el('a','textlink','Full entertainment calendar ↗');all.href='/events/#calendar';foot.append(all);frag.append(foot);
  root.replaceChildren(frag);root.classList.add('bcal-weekwrap');
 }

 /* Operating hours: every public hours line is filled from the one config in flyers.json.
    The static text in each page is the no-JavaScript fallback and is kept identical by tests. */
 function fillHours(){
  document.querySelectorAll('[data-hours-day]').forEach(n=>{n.textContent=S.hoursLabel(sched.hours[n.dataset.hoursDay]);});
  document.querySelectorAll('[data-hours-summary]').forEach(n=>{
   const frag=document.createDocumentFragment();
   S.hoursSummary(sched).forEach((g,i)=>{if(i)frag.append(document.createElement('br'));frag.append(document.createTextNode(g.days+' \u00b7 '+g.label));});
   n.replaceChildren(frag);
  });
 }
 function renderRoster(root){
  const list=Object.values(sched.artists||{}).filter(a=>a&&a.active!==false);
  const today=S.easternNow(Date.now()).date;
  const frag=document.createDocumentFragment();
  const g=el('ul','bcal-roster');
  list.forEach(a=>{
   const li=el('li','bcal-roster-item');
   const m=a.media&&a.media.approval==='approved'&&S.safeMedia(a.media.thumb||a.media.flyer)?a.media:null;
   const t=el('div','bcal-thumb bcal-thumb--artist');
   if(m){const im=el('img','');im.src=m.thumb||m.flyer;im.alt=a.name;im.loading='lazy';im.width=96;im.height=96;im.addEventListener('error',()=>t.replaceChildren(brandCard()));t.append(im);}else t.append(brandCard());
   const body=el('div','bcal-roster-body');body.append(el('h3','bcal-roster-name',a.name));
   const next=S.artistAppearances(sched,a.id,today,365)[0];
   if(next){const p=el('p','bcal-roster-next','Next at BRAVAS: ');const l=el('a','',fmtShort.format(asDate(next.date)));l.href=pageUrl(next.slug);p.append(l);body.append(p);}
   else body.append(el('p','bcal-roster-next','Dates to be announced'));
   li.append(t,body);g.append(li);
  });
  frag.append(g);root.replaceChildren(frag);
 }
 const cals=[...document.querySelectorAll('[data-bravas-calendar]')].map(r=>new Calendar(r));
 const weeks=[...document.querySelectorAll('[data-this-week]')];
 const rosters=[...document.querySelectorAll('[data-roster]')];
 const ups=[...document.querySelectorAll('[data-upcoming-flyers]')];
 /* Homepage: the next confirmed entertainment as real flyers. Confirmed bookings with approved artwork only. */
 function renderUpcoming(root){
  const today=S.easternNow(Date.now()).date;const list=[];
  for(let i=0;i<400&&list.length<4;i++){const date=S.addDays(today,i);S.eventsOn(sched,date).specials.forEach(x=>{if(x.open&&!x.tentative&&x.slug&&x.media&&x.media.thumb&&S.safeMedia(x.media.thumb)&&list.length<4)list.push(x);});}
  if(!list.length){root.hidden=true;return;}
  root.hidden=false;
  const grid=el('div','bcal-upgrid');
  list.forEach((x,i)=>{
   const card=el('article','bcal-upcard'+(i===0?' is-first':''));
   const f=el('a','bcal-upflyer');f.href=pageUrl(x.slug);f.setAttribute('aria-label',x.title+' flyer. Opens the full flyer.');fvAttrs(f,x,x.date);
   const im=el('img','');im.src=(x.media.src&&S.safeMedia(x.media.src))?x.media.src:x.media.thumb;im.alt=x.media.alt||x.title+' flyer';im.loading=i<2?'eager':'lazy';im.decoding='async';im.width=480;im.height=600;im.addEventListener('error',()=>card.remove());f.append(im);
   const body=el('div','bcal-upbody');body.append(el('p','bcal-update',fmt.format(asDate(x.date)).toUpperCase()));
   const h=el('h3','bcal-uptitle');const a=el('a','',x.title);a.href=pageUrl(x.slug);h.append(a);body.append(h);
   if(x.performers&&x.performers.length)body.append(el('p','bcal-card-with','With '+x.performers.join(' & ')));
   const tm=timeText(x);if(tm)body.append(el('p','bcal-wtime',tm));
   if(x.lead)body.append(el('p','bcal-card-lead',x.lead));
   const r=el('a','bcal-link','Reserve your seat ↗');r.href=x.reserve;r.setAttribute('aria-label','Reserve your seat for '+x.title+' on '+fmtShort.format(asDate(x.date)));body.append(r);
   card.append(f,body);grid.append(card);
  });
  root.replaceChildren(grid);
 }

 /* The full calendar stays closed until a visitor asks for it (or arrives by a shared calendar link). */
 const gate=document.querySelector('[data-calendar-gate]');
 const full=gate?gate.querySelector('[data-calendar-full]'):null;
 const openBtn=gate?gate.querySelector('[data-calendar-open]'):null;
 function openCalendar(scroll){
  if(!full||!full.hidden)return;
  full.hidden=false;if(openBtn){openBtn.hidden=true;openBtn.setAttribute('aria-expanded','true');}
  cals.forEach(c=>c.render());
  if(scroll){try{full.scrollIntoView({behavior:'smooth',block:'start'});}catch(_){}}
 }
 function closeCalendar(){
  if(!full||full.hidden)return;
  full.hidden=true;if(openBtn){openBtn.hidden=false;openBtn.setAttribute('aria-expanded','false');openBtn.focus();}
  try{history.replaceState(null,'',location.pathname);}catch(_){}
 }
 if(gate&&full){
  if(openBtn)openBtn.addEventListener('click',()=>openCalendar(true));
  gate.querySelectorAll('[data-calendar-close]').forEach(b=>b.addEventListener('click',closeCalendar));
  const q=new URLSearchParams(location.search);
  if(location.hash==='#calendar'||q.has('month')||q.has('date')||q.has('view'))openCalendar(false);
  window.addEventListener('hashchange',()=>{if(location.hash==='#calendar')openCalendar(true);});
 }

 let loading=false,lastSig='';
 /* Events that came only from the live feed have no generated detail page yet: do not link to a page that does not exist. */
 let liveIds=[];function liveOnly(slug){return liveIds.some(id=>String(slug).indexOf(id)>=0);}
 function renderAll(){if(!sched)return;fillHours();cals.forEach(c=>{if(!c.root.closest('[hidden]'))c.render();});weeks.forEach(renderThisWeek);ups.forEach(renderUpcoming);rosters.forEach(renderRoster);}
 async function refresh(){
  if(loading)return;loading=true;
  try{
   const r=await fetch(FEED,{cache:'no-cache'});if(!r.ok)throw Error('Feed unavailable ('+r.status+')');
   const text=await r.text();let reg={};try{const ar=await fetch(ARTISTS,{cache:'no-cache'});if(ar.ok)reg=await ar.json();}catch(_){}
   let data=JSON.parse(text);const staticIds=new Set((data.flyers||[]).concat(data.recurring||[]).map(x=>x&&x.id));
   /* Live feed (off unless settings.liveFeed.enabled): approved, released records from the management dashboard. Any problem returns the static file untouched. */
   if(!DEMO&&window.BravasLive){try{data=await window.BravasLive.merge(data,{S,artists:S.artistMap(reg)});}catch(_){}}
   liveIds=(data.flyers||[]).concat(data.recurring||[]).map(x=>x&&x.id).filter(id=>id&&!staticIds.has(id));
   const merged=JSON.stringify(data);const sig=merged.length+':'+merged.slice(0,2000)+merged.slice(-2000)+S.easternNow(Date.now()).date;
   if(sched&&sig===lastSig)return;/* nothing changed: leave the page (and the visitor's focus) alone */
   lastSig=sig;
   sched=S.compile(data,{artists:S.artistMap(reg)});
   const keep=document.activeElement&&document.activeElement.dataset?document.activeElement.dataset.date:null;
   cals.forEach(c=>{if(keep&&c.root.contains(document.activeElement))c.focusDate=keep;});
   renderAll();
  }catch(e){console.warn('BRAVAS calendar:',e.message);}
  finally{loading=false;}
 }
 if(cals.length||weeks.length||ups.length||rosters.length||document.querySelector('[data-hours-day],[data-hours-summary]')){
  refresh();
  /* Re-render at Eastern midnight so "today" and the week strip roll over, even on a page left open. */
  setInterval(()=>{if(!document.hidden)refresh();},60000);
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)refresh();});
 }
})();
