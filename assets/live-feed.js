/* BRAVAS live event feed (OFF by default).
   Reads approved, released event records straight from Firestore (project bravas-host-board) so staff changes appear
   without a website deploy. Turn on with "settings.liveFeed.enabled": true in assets/flyers/flyers.json.
   Fail-safe: any error, timeout, quota problem or invalid record falls back to the static flyers.json untouched.
   The database itself refuses future-dated records (see firebase/firestore.rules); this file also re-checks everything. */
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.BravasLive=api;})(typeof self!=='undefined'?self:this,function(){
'use strict';
const PROJECT='bravas-host-board',KEY='AIzaSyDLoh2DNKWq_WFOD9zfnsScdyDd1tj_gh4';   // web key: public by design, restricted by HTTP referrer in Google Cloud
const BASE='https://firestore.googleapis.com/v1/projects/'+PROJECT+'/databases/(default)/documents';
const TTL=5*60*1000,MAX_FLYERS=4,FLYER_DAYS=10;   // few flyers, cached per browser: Firestore's free outbound data is the tightest quota
const urls={};let inflight=null;   // calendar and events scripts ask at the same moment: share one request
const sv=f=>f&&typeof f.stringValue==='string'?f.stringValue:null;
function withTimeout(fetchFn,url,init,ms){
  const ac=typeof AbortController!=='undefined'?new AbortController():null;const t=setTimeout(()=>ac&&ac.abort(),ms);
  return fetchFn(url,Object.assign({},init,ac?{signal:ac.signal}:{})).finally(()=>clearTimeout(t));
}
async function fetchRecords(fetchFn,nowMs){
  const bound=new Date(nowMs-60000).toISOString();           // 60 s margin for clock differences; the server also enforces release time
  const body={structuredQuery:{from:[{collectionId:'publicEvents'}],where:{fieldFilter:{field:{fieldPath:'publishAt'},op:'LESS_THAN_OR_EQUAL',value:{timestampValue:bound}}},limit:300}};
  const r=await withTimeout(fetchFn,BASE+':runQuery?key='+KEY,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body)},4000);
  if(!r.ok)throw new Error('live feed '+r.status);
  const rows=await r.json();const out=[];
  (Array.isArray(rows)?rows:[]).forEach(row=>{
    const f=row&&row.document&&row.document.fields;if(!f)return;
    const kind=sv(f.kind),raw=sv(f.entry);if(!raw||!['entry','rule'].includes(kind))return;
    const pa=f.publishAt&&f.publishAt.timestampValue?Date.parse(f.publishAt.timestampValue):NaN;
    if(!(pa<=nowMs))return;                                                   // belt and braces: never show an unreleased record
    try{const e=JSON.parse(raw);if(e&&typeof e==='object'&&typeof e.id==='string')out.push({kind,entry:e,rev:f.rev&&f.rev.integerValue?+f.rev.integerValue:0,hasFlyer:!!(f.hasFlyer&&f.hasFlyer.booleanValue)});}catch(_){}
  });
  return out;
}
/* Only things that may ever be public. Anything else is dropped even if it somehow reached the database. */
function allowed(rec){
  const e=rec.entry;
  if(e.bookingStatus&&e.bookingStatus!=='confirmed')return false;           // tentative / cancelled never shown
  if(e.status&&!['PUBLISHED','SCHEDULED'].includes(e.status))return false;
  if(e.notes||e.privateNotes||e.createdBy||e.approval)return false;          // private fields never expected here
  return true;
}
async function merge(data,opts){
  opts=opts||{};
  const cfg=data&&data.settings&&data.settings.liveFeed;
  if(!cfg||cfg.enabled!==true)return data;
  const fetchFn=opts.fetch||(typeof fetch!=='undefined'?fetch.bind(globalThis):null);if(!fetchFn)return data;
  const now=opts.now||Date.now(),S=opts.S;
  let recs=null;const store=opts.cache||(typeof sessionStorage!=='undefined'?sessionStorage:null);
  try{const c=store&&JSON.parse(store.getItem('bravas-live')||'null');if(c&&now-c.at<TTL)recs=c.recs;}catch(_){}
  try{
    if(!recs){recs=await (inflight||(inflight=fetchRecords(fetchFn,now).finally(()=>{inflight=null;})));try{store&&store.setItem('bravas-live',JSON.stringify({at:now,recs}));}catch(_){}}
    recs=recs.filter(allowed);
    const mk=rs=>{const ids=new Set(rs.map(r=>r.entry.id));return Object.assign({},data,{
      flyers:(data.flyers||[]).filter(f=>!ids.has(f.id)).concat(rs.filter(r=>r.kind==='entry').map(r=>r.entry)),
      recurring:(data.recurring||[]).filter(f=>!ids.has(f.id)).concat(rs.filter(r=>r.kind==='rule').map(r=>r.entry))});};
    if(S&&S.validate){                                                        // one bad live record is dropped; it never breaks the page
      const vopts={artists:opts.artists,publicFeed:true};const base=S.validate(data,vopts).errors.length;
      recs=recs.filter(r=>S.validate(mk([r]),vopts).errors.length<=base);
    }
    const merged=mk(recs);
    if(opts.loadFlyers!==false)await loadFlyers(fetchFn,recs,now,opts.today);
    return merged;
  }catch(e){if(typeof console!=='undefined')console.warn('BRAVAS live feed unavailable; using static schedule.');return data;}
}
async function loadFlyers(fetchFn,recs,now,today){
  if(typeof URL==='undefined'||typeof Blob==='undefined'||typeof atob==='undefined')return;
  const horizon=new Date(now+FLYER_DAYS*86400e3).toISOString().slice(0,10),from=today||new Date(now-864e5).toISOString().slice(0,10);
  const want=recs.filter(r=>r.hasFlyer&&r.kind==='entry'&&r.entry.date>=from&&r.entry.date<=horizon&&r.entry.flyer&&r.entry.flyer.src).sort((a,b)=>a.entry.date<b.entry.date?-1:1).slice(0,MAX_FLYERS);
  await Promise.all(want.map(async r=>{
    const p=r.entry.flyer.src;if(urls[p])return;
    const ck='bravas-fl-'+r.entry.id+'-'+r.rev;let d=null;
    try{d=localStorage.getItem(ck);}catch(_){}
    try{
      if(!d){
        const x=await withTimeout(fetchFn,BASE+'/publicFlyers/'+encodeURIComponent(r.entry.id)+'?key='+KEY,{},4000);if(!x.ok)return;
        const j=await x.json();d=sv(j&&j.fields&&j.fields.dataUrl);
        try{Object.keys(localStorage).filter(k=>k.indexOf('bravas-fl-'+r.entry.id+'-')===0).forEach(k=>localStorage.removeItem(k));localStorage.setItem(ck,d);}catch(_){}
      }
      const m=d&&/^data:image\/(webp|png|jpeg);base64,([A-Za-z0-9+\/=]+)$/.exec(d);if(!m)return;
      const bin=atob(m[2]),arr=new Uint8Array(bin.length);for(let i=0;i<bin.length;i++)arr[i]=bin.charCodeAt(i);
      urls[p]=URL.createObjectURL(new Blob([arr],{type:'image/'+m[1]}));
    }catch(_){}
  }));
}
return {merge,fetchRecords,allowed,flyerUrl:p=>urls[p]||p,_urls:urls};
});
