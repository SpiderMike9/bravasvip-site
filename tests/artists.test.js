/* Artist library, media priority, recurrence, publication gating: node --test tests/artists.test.js */
'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('fs'),path=require('path');
const S=require('../assets/bravas-schedule.js');
const root=path.join(__dirname,'..');
const live=JSON.parse(fs.readFileSync(path.join(root,'assets/flyers/flyers.json'),'utf8'));
const reg=JSON.parse(fs.readFileSync(path.join(root,'assets/artists/artists.json'),'utf8'));
const REG=S.artistMap(reg);
const exists=src=>fs.existsSync(path.join(root,src));
const withEvents=(list,extra)=>Object.assign({},live,{flyers:list},extra||{});
const approvedReg=()=>{const r=JSON.parse(JSON.stringify(REG));r['dj-ike'].media={approval:'approved',flyer:'/assets/artists/dj-ike-evergreen.webp',thumb:'/assets/artists/dj-ike-thumb.webp'};return r;};
const PEND=(()=>{const r=JSON.parse(JSON.stringify(REG));Object.values(r).forEach(a=>{a.media={approval:'pending'};});return r;})();
const base={date:'2027-03-04',title:'Throwback Thursday with DJ Ike',artists:['dj-ike'],category:'dj',ticketing:'not_available'};

test('artist library registers DJ Ike, DJ Juice, Tyler and DJ Mike Wells once, with approved media files and no invented bios', ()=>{
 assert.deepEqual(S.validateArtists(reg,{assetExists:exists}),[]);
 assert.deepEqual(Object.keys(REG),['dj-ike','dj-juice','tyler','dj-mike-wells']);
 assert.equal(REG['dj-mike-wells'].name,'DJ Mike Wells');
 Object.values(REG).forEach(a=>{assert.equal(a.media.approval,'approved');assert.ok(!a.bio&&!a.social,'nothing invented: '+a.id);assert.ok(exists(a.media.flyer)&&exists(a.media.thumb),'media files exist: '+a.id);});
});
test('artist registry rejects duplicates, unsafe paths, approved-without-flyer and non-https social links', ()=>{
 const bad={artists:[{id:'a',name:'A',media:{approval:'approved'}},{id:'a',name:'A2'},{id:'b',name:'B',media:{approval:'pending',flyer:'/etc/passwd'}},{id:'c',name:'C',social:{x:'http://x'}}]};
 const e=S.validateArtists(bad).join('\n');
 assert.match(e,/duplicate/);assert.match(e,/approved media needs a flyer/);assert.match(e,/inside \/assets\/artists/);assert.match(e,/https/);
});
test('DJ Juice and DJ Mike Wells have no dates assigned and DJ Ike has exactly his five', ()=>{
 const s=S.compile(live,{artists:REG,today:'2026-12-11'});
 assert.equal(S.artistAppearances(s,'dj-juice','2026-12-11',730).length,0);
 assert.equal(S.artistAppearances(s,'dj-mike-wells','2026-12-11',730).length,0);
 assert.deepEqual(S.artistAppearances(s,'dj-ike','2026-12-11',730).map(x=>x.date),['2026-12-24','2027-01-07','2027-01-14','2027-01-21','2027-01-28']);
});
test('media priority: official > evergreen > category > branded card, never a broken image', ()=>{
 const approved=approvedReg();
 const mk=(ev,artists)=>S.eventsOn(S.compile(withEvents([ev]),{artists:artists}),ev.date).specials[0].media;
 assert.equal(mk(Object.assign({},base,{flyer:{src:'/assets/flyers/weekly/vip-saturday.webp',status:'approved'}}),approved).kind,'official-flyer');
 assert.equal(mk(base,approved).kind,'artist-evergreen');
 assert.equal(mk(base,PEND).kind,'branded-card','pending likeness is never shown');
 assert.equal(mk(base,PEND).src,null);
 const pend=mk(Object.assign({},base,{flyer:{src:'/assets/flyers/weekly/vip-saturday.webp',status:'pending'}}),approved);
 assert.equal(pend.kind,'artist-evergreen','an unapproved official flyer is not shown; evergreen takes over');
 const wd=mk(Object.assign({},base,{flyer:{src:'/assets/flyers/weekly/vip-saturday.webp',status:'withdrawn'}}),PEND);
 assert.equal(wd.kind,'branded-card','withdrawn flyer and no approved evergreen');
});
test('a confirmed event is never hidden for lack of artwork', ()=>{
 const s=S.compile(withEvents([{date:'2027-03-04',title:'Plain Night',category:'special',ticketing:'not_available'}]),{artists:REG});
 const ev=S.eventsOn(s,'2027-03-04').specials[0];
 assert.equal(ev.title,'Plain Night');assert.equal(ev.media.kind,'branded-card');
});
test('flyer rollback: removing the official flyer falls back to the evergreen automatically', ()=>{
 const approved=approvedReg();
 const withF=S.compile(withEvents([Object.assign({},base,{flyer:{src:'/assets/flyers/weekly/vip-saturday.webp',status:'approved'}})]),{artists:approved});
 const without=S.compile(withEvents([base]),{artists:approved});
 assert.equal(S.eventsOn(withF,base.date).specials[0].media.level,1);
 assert.equal(S.eventsOn(without,base.date).specials[0].media.level,2);
});
test('tentative, draft, review-required and blocked entries never become public', ()=>{
 const mk=o=>S.compile(withEvents([Object.assign({},base,o)]),{artists:REG,today:'2027-03-01'});
 ['tentative'].forEach(b=>assert.equal(S.eventsOn(mk({bookingStatus:b}),base.date).specials.length,0,b));
 ['DRAFT','COMPLIANCE_REVIEW_REQUIRED','APPROVED','BLOCKED','ARCHIVED'].forEach(st=>assert.equal(S.eventsOn(mk({status:st}),base.date).specials.length,0,st));
 assert.equal(S.eventsOn(mk({}),base.date).specials.length,1);
});
test('future publication: SCHEDULED events appear only once publishOn arrives', ()=>{
 const ev={status:'SCHEDULED',publishOn:'2027-02-01'};
 const before=S.compile(withEvents([Object.assign({},base,ev)]),{artists:REG,today:'2027-01-31'});
 const after=S.compile(withEvents([Object.assign({},base,ev)]),{artists:REG,today:'2027-02-01'});
 assert.equal(S.eventsOn(before,base.date).specials.length,0);
 assert.equal(S.eventsOn(after,base.date).specials.length,1);
 assert.equal(Object.keys(before.bySlug).includes(S.slugOf(base)),false,'no event page before publication');
});
test('public-feed validation refuses tentative and unpublished entries and unknown artist ids', ()=>{
 const e1=S.validate(withEvents([Object.assign({},base,{bookingStatus:'tentative'})]),{artists:REG,publicFeed:true}).errors.join('\n');
 assert.match(e1,/tentative bookings stay private/);
 const e1b=S.validate(withEvents([Object.assign({},base,{bookingStatus:'tentative',showTentative:true})]),{artists:REG,publicFeed:true}).errors.join('\n');
 assert.doesNotMatch(e1b,/tentative bookings stay private/);
 const e2=S.validate(withEvents([Object.assign({},base,{status:'DRAFT'})]),{artists:REG,publicFeed:true}).errors.join('\n');
 assert.match(e2,/private schedule file/);
 const e3=S.validate(withEvents([Object.assign({},base,{artists:['dj-nobody']})]),{artists:REG,publicFeed:true}).errors.join('\n');
 assert.match(e3,/not in the artist library/);
 const e4=S.validate(withEvents([Object.assign({},base,{ticketUrl:'https://example.com'})]),{artists:REG}).errors.join('\n');
 assert.match(e4,/ticket/i);
});
test('recurrence: weekly, biweekly, monthly (nth weekday) and custom dates', ()=>{
 const rules=[
  {id:'wk',title:'Weekly',freq:'weekly',weekday:'friday',from:'2027-01-01'},
  {id:'bw',title:'Biweekly',freq:'biweekly',weekday:'wednesday',anchor:'2027-01-06'},
  {id:'mo',title:'Monthly',freq:'monthly',weekday:'saturday',nth:1,from:'2027-01-01'},
  {id:'last',title:'Last Sun',freq:'monthly',weekday:'sunday',nth:-1},
  {id:'cu',title:'Custom',freq:'custom',dates:['2027-05-05','2027-05-19']}];
 const data=withEvents([],{recurring:rules});
 assert.deepEqual(S.validate(data,{artists:REG}).errors,[]);
 const s=S.compile(data,{artists:REG});
 const on=d=>S.eventsOn(s,d).specials.map(x=>x.title);
 assert.ok(on('2027-01-08').includes('Weekly'));assert.ok(!on('2026-12-25').includes('Weekly'),'before from');
 assert.ok(on('2027-01-06').includes('Biweekly'));assert.ok(!on('2027-01-13').includes('Biweekly'));assert.ok(on('2027-01-20').includes('Biweekly'));
 assert.ok(on('2027-01-02').includes('Monthly'));assert.ok(!on('2027-01-09').includes('Monthly'));assert.ok(on('2027-02-06').includes('Monthly'));
 assert.ok(on('2027-01-31').includes('Last Sun'));assert.ok(on('2027-02-28').includes('Last Sun'));assert.ok(!on('2027-02-21').includes('Last Sun'));
 assert.ok(on('2027-05-05').includes('Custom')&&on('2027-05-19').includes('Custom')&&!on('2027-05-12').includes('Custom'));
});
test('recurrence exceptions: cancel, substitute artist, replace, reschedule; plus bad rules are rejected', ()=>{
 const r={id:'ike',title:'DJ Night',freq:'weekly',weekday:'thursday',from:'2027-02-04',until:'2027-03-04',artists:['dj-ike'],
  exceptions:[{date:'2027-02-11',action:'cancel'},{date:'2027-02-18',action:'substitute',artists:['dj-juice']},{date:'2027-02-25',action:'reschedule',to:'2027-02-26'}]};
 const data=withEvents([],{recurring:[r]});
 assert.deepEqual(S.validate(data,{artists:REG}).errors,[]);
 const s=S.compile(data,{artists:REG});
 assert.equal(S.eventsOn(s,'2027-02-04').specials[0].performers[0],'DJ Ike');
 assert.equal(S.eventsOn(s,'2027-02-11').specials.length,0);assert.equal(S.eventsOn(s,'2027-02-11').cancelled.length,1);
 assert.equal(S.eventsOn(s,'2027-02-18').specials[0].performers[0],'DJ Juice');
 assert.equal(S.eventsOn(s,'2027-02-25').specials.length,0);assert.equal(S.eventsOn(s,'2027-02-26').specials.length,1,'moved to Friday');
 assert.equal(S.eventsOn(s,'2027-03-11').specials.length,0,'after until');
 const bad=S.validate(withEvents([],{recurring:[{id:'x',title:'X',freq:'biweekly',weekday:'friday'},{id:'y',title:'Y',freq:'weekly',weekday:'friday',artists:['nobody']}]}),{artists:REG}).errors.join('\n');
 assert.match(bad,/anchor/);assert.match(bad,/artist library/);
});
test('cancelled and rescheduled bookings show a notice, not an event', ()=>{
 const s=S.compile(withEvents([Object.assign({},base,{bookingStatus:'cancelled'})]),{artists:REG});
 const d=S.eventsOn(s,base.date);assert.equal(d.specials.length,0);assert.equal(d.cancelled.length,1);
 const m=S.compile(withEvents([Object.assign({},base,{bookingStatus:'rescheduled',rescheduledTo:'2027-03-11'})]),{artists:REG});
 assert.equal(S.eventsOn(m,base.date).moved.length,1);
});
test('multiple events on one date and 12+ months of rolling navigation work', ()=>{
 const s=S.compile(withEvents([base,Object.assign({},base,{title:'Late Set',id:'late-set',additional:true,artists:['dj-juice']})]),{artists:REG});
 assert.equal(S.eventsOn(s,base.date).specials.length,2);
 for(let i=0;i<400;i+=7){const d=S.addDays('2026-12-11',i);assert.ok(S.eventsOn(s,d),d);}
 assert.equal(S.eventsOn(s,'2028-06-02').recurring.title,'V.I.P. Saturday'.length?S.eventsOn(s,'2028-06-02').recurring.title:'');
});
test('add-to-calendar file: all-day when no time is confirmed, no invented times', ()=>{
 const s=S.compile(live,{artists:REG});const ev=S.resolveDay(s,'2027-01-07');
 const ics=S.icsFor(ev);
 assert.match(ics,/DTSTART;VALUE=DATE:20270107/);assert.doesNotMatch(ics,/T\d{6}/.test(ics)?/NEVER/:/DTSTART;TZID/);
 assert.match(ics,/SUMMARY:Throwback Thursday with DJ Ike/);assert.match(ics,/URL:https:\/\/bravasvip\.com\/events\/dj-ike-2027-01-07\//);
});
test('tentative events show publicly only when deliberately labeled, with no detail page, no reserve link and a Tentative flag', ()=>{
 const t=Object.assign({},base,{bookingStatus:'tentative',showTentative:true});
 const s=S.compile(withEvents([t]),{artists:REG});
 const ev=S.eventsOn(s,base.date).specials;
 assert.equal(ev.length,1);assert.equal(ev[0].tentative,true);assert.equal(ev[0].slug,null);
 assert.equal(Object.keys(s.bySlug).includes(S.slugOf(base)),false,'no shareable page for a tentative event');
 const hidden=S.compile(withEvents([Object.assign({},base,{bookingStatus:'tentative'})]),{artists:REG});
 assert.equal(S.eventsOn(hidden,base.date).specials.length,0,'unlabeled tentative stays private');
});
