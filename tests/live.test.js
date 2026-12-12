const test=require('node:test'),assert=require('node:assert');
const S=require('../assets/bravas-schedule.js'),D=require('../staff/schedule/logic.js'),L=require('../assets/live-feed.js');
const artists=S.artistMap(require('../assets/artists/artists.json'));
const NOW=Date.UTC(2026,11,11,17);const ctx={artists,today:'2026-12-11',now:NOW};
const base=o=>Object.assign(D.blank({uid:'a',email:'a@b'},'2027-03-04'),{id:'x',title:'Throwback with DJ Ike',lead:'Live DJ.',artists:['dj-ike'],bookingStatus:'confirmed',approval:{state:'approved'}},o);
const feed={_help:'',settings:{liveFeed:{enabled:true}},weekly:require('../assets/flyers/flyers.json').weekly,flyers:[],recurring:[]};
const row=(o,pa)=>({document:{fields:{kind:{stringValue:'entry'},entry:{stringValue:JSON.stringify(o)},publishAt:{timestampValue:new Date(pa).toISOString()}}}});
const fakeFetch=body=>async()=>({ok:true,json:async()=>body});
const noCache={getItem:()=>null,setItem:()=>{}};

test('livePayload: only approved, confirmed, non-cancelled items; whitelisted fields only',()=>{
  assert.equal(D.livePayload(base({approval:{state:'submitted'}}),ctx),null);
  assert.equal(D.livePayload(base({bookingStatus:'tentative'}),ctx),null);
  assert.equal(D.livePayload(base({bookingStatus:'cancelled'}),ctx),null);
  const p=D.livePayload(base({notes:'PRIVATE deposit note'}),ctx);
  assert.ok(p&&!/PRIVATE|deposit|notes/.test(JSON.stringify(p)));
  assert.deepEqual(Object.keys(p.doc).sort(),['entry','eventDay','hasFlyer','id','kind','publishAt','tuesdayOk']);
});
test('livePayload: publish-on in the future gives a future release time; otherwise immediate',()=>{
  const later=D.livePayload(base({publishOn:'2027-02-01'}),ctx);assert.equal(later.doc.publishAt,Date.UTC(2027,1,1,5));
  const now=D.livePayload(base(),ctx);assert.ok(now.doc.publishAt<NOW);
});
test('livePayload: Tuesday guard and recurring weekdays',()=>{
  assert.equal(D.livePayload(base({date:'2027-03-02'}),ctx),null);                       // Tuesday, not approved by owner
  assert.ok(D.livePayload(base({date:'2027-03-02',tuesdayOk:true}),ctx).doc.tuesdayOk);
  const rec=D.livePayload(base({kind:'recurring',date:'',rule:{freq:'weekly',weekday:'friday'}}),ctx);
  assert.deepEqual(rec.doc.weekdays,['friday']);
});
test('flyer rides along only when approved',()=>{
  const f={status:'pending',dataUrl:'data:image/webp;base64,AAAA'};
  assert.equal(D.livePayload(base({flyer:f}),ctx).flyer,null);
  const p=D.livePayload(base({flyer:Object.assign({},f,{status:'approved'})}),ctx);assert.ok(p.flyer&&p.doc.hasFlyer);
});
test('live feed is off unless settings.liveFeed.enabled',async()=>{
  let called=false;const d=Object.assign({},feed,{settings:{}});
  const out=await L.merge(d,{fetch:async()=>{called=true;},cache:noCache,now:NOW});
  assert.equal(out,d);assert.equal(called,false);
});
test('live feed merges released records and survives failures',async()=>{
  const e={id:'x',date:'2027-03-04',title:'Throwback with DJ Ike',category:'dj',ticketing:'not_available',status:'PUBLISHED',bookingStatus:'confirmed',artists:['dj-ike']};
  const out=await L.merge(feed,{fetch:fakeFetch([row(e,NOW-1000)]),cache:noCache,now:NOW,S,artists,loadFlyers:false});
  assert.equal(out.flyers.length,1);
  const snap=S.compile(out,{artists,today:'2027-03-01'});assert.equal(snap.errors.length,0);
  for(const bad of [async()=>{throw new Error('offline');},async()=>({ok:false,status:429}),async()=>({ok:true,json:async()=>{throw new Error('junk');}})]){
    assert.equal(await L.merge(feed,{fetch:bad,cache:noCache,now:NOW,S,artists}),feed);
  }
});
test('live feed refuses unreleased, tentative, cancelled or private-field records',async()=>{
  const e=o=>Object.assign({id:'y',date:'2027-03-04',title:'T',category:'dj',ticketing:'not_available',status:'PUBLISHED',bookingStatus:'confirmed'},o);
  const rows=[row(e({id:'f'}),NOW+86400e3),row(e({id:'t',bookingStatus:'tentative'}),NOW-1),row(e({id:'c',bookingStatus:'cancelled'}),NOW-1),row(e({id:'n',notes:'deposit'}),NOW-1),row(e({id:'ok'}),NOW-1)];
  const out=await L.merge(feed,{fetch:fakeFetch(rows),cache:noCache,now:NOW,S,artists,loadFlyers:false});
  assert.deepEqual(out.flyers.map(f=>f.id),['ok']);
});
test('an invalid live record cannot break the static schedule',async()=>{
  const out=await L.merge(feed,{fetch:fakeFetch([row({id:'z',date:'not-a-date',title:'x'},NOW-1)]),cache:noCache,now:NOW,S,artists,loadFlyers:false});
  assert.deepEqual(out.flyers.map(f=>f.id),[]);
});
test('a Tuesday record is dropped unless explicitly open',async()=>{
  const e={id:'tue',date:'2027-03-02',title:'Tuesday night',category:'dj',ticketing:'not_available',status:'PUBLISHED',bookingStatus:'confirmed'};
  const out=await L.merge(feed,{fetch:fakeFetch([row(e,NOW-1)]),cache:noCache,now:NOW,S,artists,loadFlyers:false});
  assert.deepEqual(out.flyers.map(f=>f.id),[]);
  const open=await L.merge(feed,{fetch:fakeFetch([row(Object.assign({},e,{open:true}),NOW-1)]),cache:noCache,now:NOW,S,artists,loadFlyers:false});
  assert.deepEqual(open.flyers.map(f=>f.id),['tue']);
});
