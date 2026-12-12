/* BRAVAS live feed: merges approved, published events from the private manager's read-only public feed
   into the static flyers.json data, so routine changes appear without a code release.
   - Static data always loads first and is the baseline; the feed only adds/overrides/removes by event id.
   - If the feed is unreachable or malformed, the last-known-good snapshot (localStorage, at most 3 hours old so a stale copy cannot resurrect removed events) is used, then static only.
   - Only text fields and image URLs from the allowed hosts are accepted; rendering stays DOM-text-only. */
(()=>{
 'use strict';
 const FEED='https://bravas-entertainment.noledgeborns.workers.dev/feed/flyers.json';
 const IMG_PREFIX='https://bravas-entertainment.noledgeborns.workers.dev/img/';
 const KEY='bravas.livefeed.v1', MAX_AGE=3*3600e3, TIMEOUT=6000;
 const ID=/^[a-z0-9][a-z0-9~._-]{0,100}$/i, DATE=/^\d{4}-\d{2}-\d{2}$/;
 const str=(v,n)=>typeof v==='string'&&v.length<=n;
 const okSrc=s=>typeof s==='string'&&(/^\/assets\/flyers\/[a-z0-9._-]+\.(webp|jpe?g|png)$/i.test(s)||(s.startsWith(IMG_PREFIX)&&/^[a-z0-9~._-]+$/i.test(s.slice(IMG_PREFIX.length))));
 const okUrl=u=>typeof u==='string'&&/^https:\/\/(tally\.so|(www\.)?bravasvip\.com)\//.test(u);
 function clean(f){
  if(!f||typeof f!=='object'||!ID.test(f.id||'')||!DATE.test(f.date||'')||!str(f.title,140))return null;
  const o={id:f.id,slug:ID.test(f.slug||'')?f.slug:f.id,date:f.date,title:f.title,status:'PUBLISHED'};
  if(str(f.category,20))o.category=f.category;
  if(str(f.lead,400))o.lead=f.lead;
  if(str(f.alt,300))o.alt=f.alt;
  if(str(f.time,40))o.time=f.time;
  if(str(f.startsAt,40)&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(f.startsAt))o.startsAt=f.startsAt;
  if(str(f.endsAt,40)&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(f.endsAt))o.endsAt=f.endsAt;
  if(Array.isArray(f.rows))o.rows=f.rows.slice(0,8).filter(r=>Array.isArray(r)&&r.length===2&&str(r[0],40)&&str(r[1],160));
  if(Array.isArray(f.artists))o.artists=f.artists.filter(a=>ID.test(a||'')).slice(0,6);
  if(okSrc(f.src))o.src=f.src;
  if(okUrl(f.reserve))o.reserve=f.reserve;
  if(f.featured===true)o.featured=true;
  if(Number.isFinite(f.order))o.order=f.order;
  if(f.edited===true)o.edited=true;
  o.ticketing='not_available';
  return o;
 }
 function sane(j){
  if(!j||typeof j!=='object'||!Array.isArray(j.flyers)||!Array.isArray(j.removed||[]))return null;
  const flyers=j.flyers.map(clean).filter(Boolean);
  const removed=(j.removed||[]).filter(i=>typeof i==='string'&&ID.test(i)).slice(0,500);
  const closures=(Array.isArray(j.closures)?j.closures:[]).filter(c=>c&&DATE.test(c.date||'')&&str(c.title,80)&&c.title).slice(0,200).map(c=>({date:c.date,title:c.title}));
  return {generatedAt:str(j.generatedAt,40)?j.generatedAt:'',flyers,removed,closures,schedule:j.schedule&&typeof j.schedule==='object'?j.schedule:{}};
 }
 const OVERRIDE=['date','startsAt','endsAt','time','title','artists','reserve','featured','order','src','lead','rows'];
 function apply(data,feed){
  const out=Object.assign({},data);
  const list=(Array.isArray(data.flyers)?data.flyers:[]).slice();
  const gone=new Set(feed.removed);
  const idx=new Map();list.forEach((f,i)=>{if(f&&f.id)idx.set(f.id,i);});
  const final=list.filter(f=>!(f&&gone.has(f.id)));
  const pos=new Map();final.forEach((f,i)=>{if(f&&f.id)pos.set(f.id,i);});
  feed.flyers.forEach(f=>{
   if(gone.has(f.id))return;
   if(!pos.has(f.id)&&/^site-/.test(f.id)&&final.some(x=>x&&x.date===f.date&&!x.id))return;/* imported copy of a static entry that has no id */
   if(pos.has(f.id)){
    if(!f.edited)return;/* untouched imported events keep their reviewed static copy */
    const base=Object.assign({},final[pos.get(f.id)]);
    OVERRIDE.forEach(k=>{if(k in f)base[k]=f[k];});
    if(!('src' in f)&&base.src&&f.date!==final[pos.get(f.id)].date){/* keep artwork */}
    final[pos.get(f.id)]=base;
   }else{final.push(f);pos.set(f.id,final.length-1);}
  });
  (feed.closures||[]).forEach(c=>{if(!final.some(x=>x&&x.date===c.date))final.push({id:'closure-'+c.date,date:c.date,title:c.title,closed:true,status:'PUBLISHED'});});/* a closure never hides a real event on that date */
  out.flyers=final;
  const sch=feed.schedule||{};
  if(sch.hours&&data.hours&&data.hours.days){
   const days=Object.assign({},data.hours.days);
   Object.keys(sch.hours).forEach(d=>{const h=sch.hours[d];if(days[d]&&h&&typeof h==='object'&&/^\d{2}:\d{2}$/.test(h.opens||'')&&/^\d{2}:\d{2}$/.test(h.closes||''))days[d]=Object.assign({},days[d],{opens:h.opens,closes:h.closes,status:'confirmed'});});
   out.hours=Object.assign({},data.hours,{days});
  }
  if(sch.weekly&&data.weekly){
   const w=Object.assign({},data.weekly);
   Object.keys(sch.weekly).forEach(d=>{const x=sch.weekly[d];if(!(w[d]&&x))return;const patch={};if(str(x.title,80)&&x.title&&!/details coming soon$/i.test(x.title))patch.title=x.title;if(okSrc(x.src))patch.src=x.src;if(Object.keys(patch).length)w[d]=Object.assign({},w[d],patch);});
   out.weekly=w;
  }
  return out;
 }
 function load(){try{const s=JSON.parse(localStorage.getItem(KEY)||'null');if(s&&s.t&&Date.now()-s.t<MAX_AGE)return sane(s.feed);}catch(_){}return null;}
 function save(feed){try{localStorage.setItem(KEY,JSON.stringify({t:Date.now(),feed}));}catch(_){}}
 async function fetchFeed(){
  const c=new AbortController(),t=setTimeout(()=>c.abort(),TIMEOUT);
  try{const r=await fetch(FEED,{signal:c.signal,cache:'no-cache',credentials:'omit'});if(!r.ok)throw Error('HTTP '+r.status);
   const ct=r.headers.get('content-type')||'';if(!/json/i.test(ct))throw Error('not json');
   const f=sane(await r.json());if(!f)throw Error('invalid feed');return f;}
  finally{clearTimeout(t);}
 }
 window.BravasLive={
  state:{source:'static',generatedAt:'',lastError:''},
  async merge(data,ctx){
   let feed=null;
   try{feed=await fetchFeed();save(feed);this.state={source:'live',generatedAt:feed.generatedAt,lastError:''};}
   catch(e){const snap=load();this.state={source:snap?'snapshot':'static',generatedAt:snap?snap.generatedAt:'',lastError:e.message};feed=snap;console.warn('BRAVAS live feed unavailable ('+e.message+'); using '+this.state.source+' data.');}
   if(!feed)return data;
   try{return apply(data,feed);}catch(e){console.warn('BRAVAS live merge failed:',e.message);return data;}
  },
  _apply:apply,_sane:sane
 };
})();
