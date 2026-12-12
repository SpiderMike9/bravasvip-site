/* Scheduling dashboard rules: node --test tests/dashboard.test.js */
'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('fs'),path=require('path');
const S=require('../assets/bravas-schedule.js');
const D=require('../staff/schedule/logic.js');
const root=path.join(__dirname,'..');
const ARTISTS=S.artistMap(JSON.parse(fs.readFileSync(path.join(root,'assets/artists/artists.json'),'utf8')));
const live=JSON.parse(fs.readFileSync(path.join(root,'assets/flyers/flyers.json'),'utf8'));
const ctx={artists:ARTISTS,today:'2026-12-11',now:1e12};
const ed={uid:'e1',email:'ed@x',role:'editor'},ap={uid:'a1',email:'ap@x',role:'approver'},ow={uid:'o1',email:'ow@x',role:'owner'};
const mk=o=>Object.assign(D.blank(ed,'2027-03-04'),{title:'Throwback Thursday with DJ Ike',artists:['dj-ike'],bookingStatus:'confirmed',date:'2027-03-04'},o);
const FLY='data:image/webp;base64,'+Buffer.from('x'.repeat(300)).toString('base64');

test('tentative items cannot be submitted and are never in a bundle', ()=>{
 const t=mk({bookingStatus:'tentative'});
 assert.throws(()=>D.act(t,'submit',ed,ctx),/Tentative bookings stay private/);
 assert.equal(D.publicForm(t,ctx),null);
 const b=D.makeBundle([Object.assign(t,{approval:{state:'approved'}})],ctx,ap);
 assert.equal(b.entries.length,0);assert.equal(b.skipped[0].reason,'tentative');
});
test('approval flow: editor submits, a different approver approves, editor cannot approve', ()=>{
 let it=mk();
 it=D.act(it,'submit',ed,ctx);assert.equal(it.approval.state,'submitted');
 assert.throws(()=>D.act(it,'approve',ed,ctx),/Only an approver/);
 const other=D.act(it,'approve',ap,ctx);assert.equal(other.approval.state,'approved');
 assert.throws(()=>D.act(D.act(mk(),'submit',ap,ctx),'approve',ap,ctx),/second person/,'no self-approval for approvers');
 assert.equal(D.act(D.act(mk(),'submit',ow,ctx),'approve',ow,ctx).approval.state,'approved','owner may self-approve');
});
test('editing an approved event sends it back to draft', ()=>{
 const a=D.act(D.act(mk(),'submit',ed,ctx),'approve',ap,ctx);
 const edited=D.act(Object.assign({},a,{title:'New title'}),'save',ed,ctx);
 assert.equal(edited.approval.state,'draft');
});
test('reject needs a reason', ()=>{
 const s=D.act(mk(),'submit',ed,ctx);
 assert.throws(()=>D.act(s,'reject',ap,ctx),/Say why/);
 assert.equal(D.act(s,'reject',ap,ctx,'wrong date').approval.state,'rejected');
});
test('Tuesdays stay closed: single dates, weekly patterns and approvals', ()=>{
 const tue='2027-03-02';assert.equal(S.weekdayOf(tue),'tuesday');
 assert.match(D.check(mk({date:tue}),ctx).errors.join(),/Tuesdays are closed/);
 assert.throws(()=>D.act(mk({date:tue}),'submit',ed,ctx),/Tuesdays are closed/);
 const rule=mk({kind:'recurring',date:'',rule:{freq:'weekly',weekday:'tuesday'}});
 assert.match(D.check(rule,ctx).errors.join(),/includes Tuesdays/);
 const custom=mk({kind:'recurring',date:'',rule:{freq:'custom',dates:['2027-03-03','2027-03-09']}});
 assert.match(D.check(custom,ctx).errors.join(),/includes Tuesdays/);
 const prev=mk({date:tue});
 assert.throws(()=>D.act(Object.assign({},prev,{tuesdayOk:true}),'save',ed,Object.assign({previous:prev},ctx)),/Only an owner/);
 assert.equal(D.act(Object.assign({},prev,{tuesdayOk:true}),'save',ow,Object.assign({previous:prev},ctx)).tuesdayOk,true);
 assert.equal(D.check(mk({date:tue,tuesdayOk:true}),ctx).errors.length,0,'once an owner has ticked it');
 assert.equal(D.check(mk({kind:'recurring',date:'',rule:{freq:'weekly',weekday:'friday'}}),ctx).errors.length,0);
});
test('prohibited alcohol wording blocks submission, in any casing and phrasing', ()=>{
 ['Two-for-One beer night','$2 Tuesday','Happy hour with DJ Ike','$10 shots all night','House tequila special'].forEach(t=>{
  const it=mk({title:'DJ night',lead:t});assert.ok(D.check(it,ctx).errors.length,t);assert.throws(()=>D.act(it,'submit',ed,ctx),/Fix first/);});
 assert.equal(D.check(mk({lead:'Live DJ entertainment all night.'}),ctx).errors.length,0);
});
test('flyers: pending until a second person approves; replacement keeps the old one; withdraw and rollback work', ()=>{
 let it=D.act(mk(),'attach-flyer',ed,Object.assign({dataUrl:FLY,name:'a.webp'},ctx));
 assert.equal(it.flyer.status,'pending');
 assert.equal(D.publicForm(D.act(D.act(Object.assign({},it,{flyer:Object.assign({},it.flyer,{status:'approved'})}),'submit',ed,ctx),'approve',ap,ctx),ctx).file!==null,true);
 it=D.act(D.act(it,'submit',ed,ctx).flyer?it:it,'approve-flyer',ap,ctx);assert.equal(it.flyer.status,'approved');
 assert.throws(()=>D.act(D.act(mk(),'attach-flyer',ap,Object.assign({dataUrl:FLY},ctx)),'approve-flyer',ap,ctx),/second person/);
 const re=D.act(it,'attach-flyer',ed,Object.assign({dataUrl:FLY.replace('eA','eB'),name:'b.webp'},ctx));
 assert.equal(re.flyer.previous.length,1);assert.equal(re.flyer.status,'pending');
 const back=D.act(re,'rollback-flyer',ed,ctx);assert.equal(back.flyer.name,'a.webp');
 assert.equal(D.act(it,'withdraw-flyer',ap,ctx).flyer.status,'withdrawn');
 assert.throws(()=>D.act(mk(),'attach-flyer',ed,Object.assign({dataUrl:'data:text/html;base64,AAAA'},ctx)),/must be an image/);
 assert.throws(()=>D.act(mk(),'attach-flyer',ed,Object.assign({dataUrl:'data:image/webp;base64,'+'A'.repeat(900000)},ctx)),/too large/);
});
test('an unapproved flyer never reaches the bundle; an approved one does with a safe path', ()=>{
 const base=D.act(D.act(mk(),'submit',ed,ctx),'approve',ap,ctx);
 const pend=Object.assign({},base,{flyer:{status:'pending',dataUrl:FLY}});
 assert.equal(D.publicForm(pend,ctx).file,null);assert.equal(D.publicForm(pend,ctx).entry.flyer,undefined);
 const ok=Object.assign({},base,{flyer:{status:'approved',dataUrl:FLY}});
 const p=D.publicForm(ok,ctx);assert.match(p.entry.flyer.src,/^\/assets\/flyers\/events\/[a-z0-9-]+\.webp$/);assert.ok(S.safeSrc(p.entry.flyer.src));
});
test('cancelling needs approval before the public notice; export is approver-only', ()=>{
 const a=D.act(D.act(mk(),'submit',ed,ctx),'approve',ap,ctx);
 const c=D.act(a,'cancel',ed,ctx);assert.equal(c.approval.state,'submitted');assert.equal(c.bookingStatus,'cancelled');
 assert.throws(()=>D.makeBundle([a],ctx,ed),/Only an approver/);
});
test('future publication: publishOn in the future becomes SCHEDULED', ()=>{
 const a=D.act(D.act(mk({publishOn:'2027-02-01'}),'submit',ed,ctx),'approve',ap,ctx);
 assert.equal(D.publicForm(a,ctx).entry.status,'SCHEDULED');
 assert.equal(D.publicForm(D.act(D.act(mk(),'submit',ed,ctx),'approve',ap,ctx),ctx).entry.status,'PUBLISHED');
});
test('exported entries and rules pass the same public-feed validation the website uses', ()=>{
 const single=D.act(D.act(mk(),'submit',ed,ctx),'approve',ap,ctx);
 const series=D.act(D.act(mk({kind:'recurring',date:'',title:'Friday Live DJ',artists:[],rule:{freq:'weekly',weekday:'friday',from:'2027-02-05',until:'2027-06-25',exceptions:[{date:'2027-03-05',action:'cancel'}]}}),'submit',ed,ctx),'approve',ap,ctx);
 const b=D.makeBundle([single,series],ctx,ap);
 assert.equal(b.entries.length,1);assert.equal(b.recurring.length,1);
 const merged=Object.assign({},live,{flyers:live.flyers.concat(b.entries),recurring:b.recurring});
 const v=S.validate(merged,{artists:ARTISTS,publicFeed:true});assert.deepEqual(v.errors,[]);
 const sc=S.compile(merged,{artists:ARTISTS,today:'2026-12-11'});
 assert.equal(S.eventsOn(sc,'2027-03-04').specials[0].title,'Throwback Thursday with DJ Ike');
 assert.equal(S.eventsOn(sc,'2027-03-12').specials.some(x=>x.title==='Friday Live DJ'),true);
 assert.equal(S.eventsOn(sc,'2027-03-05').specials.length,0,'exception cancels that Friday');
});
test('scheduling 12+ months ahead and multi-artist assignment are accepted', ()=>{
 const far=mk({date:'2028-02-03',artists:['dj-ike','dj-juice']});
 assert.deepEqual(D.check(far,ctx).errors,[]);
});
