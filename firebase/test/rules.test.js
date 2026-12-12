// Run: cd firebase && npm install && npm test   (starts the local Firestore emulator; touches no real project)
const {test,before,after,beforeEach}=require('node:test');
const fs=require('fs'),path=require('path');
const {initializeTestEnvironment,assertSucceeds,assertFails}=require('@firebase/rules-unit-testing');
const {doc,getDoc,setDoc,deleteDoc,getDocs,collection,query,where,setLogLevel,Timestamp}=require('firebase/firestore');
setLogLevel('error');
let env;
const past=()=>Timestamp.fromMillis(Date.now()-3600e3), future=()=>Timestamp.fromMillis(Date.now()+30*86400e3);
const wed=Timestamp.fromMillis(Date.UTC(2027,2,3,12)), tue=Timestamp.fromMillis(Date.UTC(2027,2,2,12)), thu=Timestamp.fromMillis(Date.UTC(2027,2,4,12));
const ev=(o={})=>Object.assign({id:'e1',kind:'entry',entry:'{"title":"x"}',eventDay:thu,publishAt:past(),rev:1},o);
const item=(state,o={})=>Object.assign({id:'i1',title:'T',approval:{state},bookingStatus:'confirmed'},o);
before(async()=>{
  env=await initializeTestEnvironment({projectId:'demo-bravas',firestore:{rules:fs.readFileSync(path.join(__dirname,'../firestore.rules'),'utf8'),host:'127.0.0.1',port:8080}});
});
after(async()=>{await env.cleanup();});
beforeEach(async()=>{
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async c=>{
    const d=c.firestore();
    await setDoc(doc(d,'scheduleRoles/ed'),{role:'editor'});await setDoc(doc(d,'scheduleRoles/ap'),{role:'approver'});await setDoc(doc(d,'scheduleRoles/ow'),{role:'owner'});
    await setDoc(doc(d,'publicEvents/live'),ev({id:'live'}));
    await setDoc(doc(d,'publicEvents/soon'),ev({id:'soon',publishAt:future()}));
    await setDoc(doc(d,'scheduleItems/tent'),item('draft',{id:'tent',bookingStatus:'tentative'}));
    await setDoc(doc(d,'scheduleItems/sub'),item('submitted',{id:'sub'}));
  });
});
const as=u=>env.authenticatedContext(u).firestore();
const anon=()=>env.unauthenticatedContext().firestore();

test('anonymous visitors cannot read private scheduling records',async()=>{
  await assertFails(getDoc(doc(anon(),'scheduleItems/tent')));
  await assertFails(getDocs(collection(anon(),'scheduleItems')));
  await assertFails(getDocs(collection(anon(),'scheduleAudit')));
  await assertFails(getDocs(collection(anon(),'publicHistory')));
});
test('signed-in users without a role cannot read private records',async()=>{
  await assertFails(getDoc(doc(as('stranger'),'scheduleItems/tent')));
});
test('public can read a published record but not a future-dated one',async()=>{
  await assertSucceeds(getDoc(doc(anon(),'publicEvents/live')));
  await assertFails(getDoc(doc(anon(),'publicEvents/soon')));
});
test('public list query returns only released records',async()=>{
  const q=query(collection(anon(),'publicEvents'),where('publishAt','<=',Timestamp.fromMillis(Date.now()-60e3)));
  await assertSucceeds(getDocs(q));
  await assertFails(getDocs(collection(anon(),'publicEvents')));            // unfiltered scan must be refused
  await assertFails(getDocs(query(collection(anon(),'publicEvents'),where('publishAt','<=',Timestamp.fromMillis(Date.now()+86400e3*60)))));
});
test('editors can draft and submit but cannot approve, publish or write public records',async()=>{
  const d=as('ed');
  await assertSucceeds(setDoc(doc(d,'scheduleItems/n1'),item('draft',{id:'n1'})));
  await assertSucceeds(setDoc(doc(d,'scheduleItems/n2'),item('submitted',{id:'n2'})));
  await assertFails(setDoc(doc(d,'scheduleItems/n3'),item('approved',{id:'n3'})));
  await assertFails(setDoc(doc(d,'scheduleItems/sub'),item('approved',{id:'sub'})));
  await assertFails(setDoc(doc(d,'scheduleItems/n4'),item('draft',{id:'n4',flyer:{status:'approved',dataUrl:'data:image/webp;base64,AA'}})));
  await assertFails(setDoc(doc(d,'publicEvents/x'),ev({id:'x'})));
  await assertFails(deleteDoc(doc(d,'publicEvents/live')));
});
test('approvers can approve and publish',async()=>{
  const d=as('ap');
  await assertSucceeds(setDoc(doc(d,'scheduleItems/sub'),item('approved',{id:'sub'})));
  await assertSucceeds(setDoc(doc(d,'publicEvents/new1'),ev({id:'new1'})));
  await assertSucceeds(deleteDoc(doc(d,'publicEvents/live')));                 // withdraw
});
test('public records reject extra or private fields and mismatched ids',async()=>{
  const d=as('ap');
  await assertFails(setDoc(doc(d,'publicEvents/p1'),ev({id:'p1',notes:'private note'})));
  await assertFails(setDoc(doc(d,'publicEvents/p2'),ev({id:'other'})));
  await assertFails(setDoc(doc(d,'publicEvents/p3'),ev({id:'p3',eventDay:Timestamp.fromMillis(Date.UTC(2027,2,4,9))})));  // not noon UTC
});
test('Tuesday closures: approver cannot publish a Tuesday; owner can only with explicit tuesdayOk',async()=>{
  await assertFails(setDoc(doc(as('ap'),'publicEvents/t1'),ev({id:'t1',eventDay:tue})));
  await assertFails(setDoc(doc(as('ap'),'publicEvents/t2'),ev({id:'t2',eventDay:tue,tuesdayOk:true})));
  await assertFails(setDoc(doc(as('ow'),'publicEvents/t3'),ev({id:'t3',eventDay:tue})));
  await assertSucceeds(setDoc(doc(as('ow'),'publicEvents/t4'),ev({id:'t4',eventDay:tue,tuesdayOk:true})));
  await assertSucceeds(setDoc(doc(as('ap'),'publicEvents/w1'),ev({id:'w1',eventDay:wed})));
  await assertFails(setDoc(doc(as('ap'),'publicEvents/r1'),{id:'r1',kind:'rule',entry:'{}',weekdays:['friday','tuesday'],publishAt:past(),rev:1}));
  await assertSucceeds(setDoc(doc(as('ap'),'publicEvents/r2'),{id:'r2',kind:'rule',entry:'{}',weekdays:['friday'],publishAt:past(),rev:1}));
});
test('only owners can switch on a Tuesday flag on a private item',async()=>{
  await assertFails(setDoc(doc(as('ed'),'scheduleItems/n5'),item('draft',{id:'n5',tuesdayOk:true})));
  await assertSucceeds(setDoc(doc(as('ow'),'scheduleItems/n5'),item('draft',{id:'n5',tuesdayOk:true})));
});
test('role documents cannot be written from a browser',async()=>{
  await assertFails(setDoc(doc(as('ed'),'scheduleRoles/ed'),{role:'owner'}));
  await assertFails(setDoc(doc(as('ow'),'scheduleRoles/new'),{role:'owner'}));
  await assertSucceeds(getDoc(doc(as('ed'),'scheduleRoles/ed')));
  await assertFails(getDoc(doc(as('ed'),'scheduleRoles/ap')));
});
test('history and audit are append-only and approver-readable',async()=>{
  const h={id:'e1',rev:1,action:'publish',snapshot:'{}',by:'ap',at:1};
  await assertSucceeds(setDoc(doc(as('ap'),'publicHistory/e1__1'),h));
  await assertFails(setDoc(doc(as('ap'),'publicHistory/e1__1'),h));          // no overwrite
  await assertFails(deleteDoc(doc(as('ap'),'publicHistory/e1__1')));
  await assertFails(setDoc(doc(as('ed'),'publicHistory/e1__2'),h));
  await assertSucceeds(setDoc(doc(as('ed'),'scheduleAudit/a1'),{action:'x'}));
  await assertFails(getDoc(doc(as('ed'),'scheduleAudit/a1')));
});
test('flyer documents follow the same release time and size rules',async()=>{
  const f=o=>Object.assign({id:'e1',dataUrl:'data:image/webp;base64,AAAA',publishAt:past(),rev:1},o);
  await assertSucceeds(setDoc(doc(as('ap'),'publicFlyers/e1'),f()));
  await assertFails(setDoc(doc(as('ap'),'publicFlyers/e2'),f({id:'e2',dataUrl:'<script>'})));
  await assertFails(setDoc(doc(as('ed'),'publicFlyers/e3'),f({id:'e3'})));
  await env.withSecurityRulesDisabled(async c=>setDoc(doc(c.firestore(),'publicFlyers/e9'),f({id:'e9',publishAt:future()})));
  await assertSucceeds(getDoc(doc(anon(),'publicFlyers/e1')));
  await assertFails(getDoc(doc(anon(),'publicFlyers/e9')));
});

// ---- Phase 6 additions: unauthorized access and restricted artwork ----
test('anonymous and role-less users cannot write anything, anywhere',async()=>{
  for(const d of [anon(),as('stranger')]){
    await assertFails(setDoc(doc(d,'publicEvents/x'),ev({id:'x'})));
    await assertFails(setDoc(doc(d,'publicFlyers/x'),{id:'x',publishAt:past(),rev:1,image:'data:image/webp;base64,AAAA'}));
    await assertFails(setDoc(doc(d,'scheduleItems/x'),item('draft',{id:'x'})));
    await assertFails(setDoc(doc(d,'scheduleRoles/stranger'),{role:'owner'}));
    await assertFails(setDoc(doc(d,'scheduleAudit/x'),{a:1}));
    await assertFails(deleteDoc(doc(d,'publicEvents/live')));
  }
});
test('collections that are not in the rules are denied by default',async()=>{
  await assertFails(getDoc(doc(anon(),'members/any')));
  await assertFails(getDocs(collection(as('ap'),'payments')));
  await assertFails(setDoc(doc(as('ow'),'members/any'),{a:1}));
});
test('unapproved or future-dated flyer artwork is not readable by the public, a list query or a stranger',async()=>{
  await env.withSecurityRulesDisabled(async c=>{
    await setDoc(doc(c.firestore(),'publicFlyers/embargo'),{id:'embargo',publishAt:future(),rev:1,image:'data:image/webp;base64,AAAA'});
    await setDoc(doc(c.firestore(),'publicFlyers/out'),{id:'out',publishAt:past(),rev:1,image:'data:image/webp;base64,AAAA'});
  });
  await assertFails(getDoc(doc(anon(),'publicFlyers/embargo')));
  await assertFails(getDoc(doc(as('stranger'),'publicFlyers/embargo')));
  await assertSucceeds(getDoc(doc(anon(),'publicFlyers/out')));
  await assertFails(getDocs(collection(anon(),'publicFlyers')));
  await assertSucceeds(getDocs(query(collection(anon(),'publicFlyers'),where('publishAt','<=',Timestamp.now()))));
});
test('editors cannot read the audit log or publication history, and cannot publish artwork',async()=>{
  await assertFails(getDocs(collection(as('ed'),'scheduleAudit')));
  await assertFails(getDocs(collection(as('ed'),'publicHistory')));
  await assertFails(setDoc(doc(as('ed'),'publicFlyers/new'),{id:'new',publishAt:past(),rev:1,image:'data:image/webp;base64,AAAA'}));
});
test('a user cannot read another user\'s role document',async()=>{
  await assertFails(getDoc(doc(as('stranger'),'scheduleRoles/ow')));
  await assertSucceeds(getDoc(doc(as('ed'),'scheduleRoles/ed')));
});
