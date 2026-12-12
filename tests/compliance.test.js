/* Compliance gate tests: node --test tests/compliance.test.js */
'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('fs'),path=require('path'),cp=require('child_process');
const root=path.join(__dirname,'..');
const {BLOCK}=require('../scripts/compliance-patterns.js');
const S=require('../assets/bravas-schedule.js');
const live=JSON.parse(fs.readFileSync(path.join(root,'assets/flyers/flyers.json'),'utf8'));
const hit=t=>BLOCK.some(([,re])=>re.test(t));
const run=(script,args)=>cp.spawnSync(process.execPath,[path.join(root,'scripts',script)].concat(args||[]),{cwd:root,encoding:'utf8',env:Object.assign({},process.env,{GITHUB_ACTIONS:''})});

test('prohibited and unapproved drink wording is caught', ()=>{
 ['$10 shots all night','$12 shots of Don all night','Two-for-one beer','2 for 1 beer night','2-4-1 drinks','BOGO beer','Buy one get one free','Buy 1, get 1 free','Happy Hour 5-7','$2 vodka','$2 Tuesday','Vodka $2 all night','House tequila special','house vodka','Free drinks for ladies','free shots','Unlimited mimosas','bottomless champagne','Drink specials','Half price drinks','alcohol package','drink package','$5 margaritas','$8 pitchers']
  .forEach(t=>assert.ok(hit(t),'should flag: '+t));
});
test('ordinary entertainment, food and admission wording is not flagged', ()=>{
 ['Free fish plate for each member','Ladies free until 11 PM','Members free · Guest cover at the door','BRAVAS Tuesday — Live DJ Night','Free food for all members','Doors open at 7 PM','$40 / month membership','No entry fee','Live guitar and drums','Opens 2 PM · Last entry 1 AM','Call/text 252-230-1860','Overly Loaded food truck on site']
  .forEach(t=>assert.ok(!hit(t),'should not flag: '+t));
});
test('the shipped public files pass the compliance scan', ()=>{
 const r=run('compliance-scan.js');assert.equal(r.status,0,r.stderr);
});
test('no public flyer data contains drink promotions, even in blocked or draft entries', ()=>{
 const all=[];(function w(v){if(typeof v==='string')all.push(v);else if(Array.isArray(v))v.forEach(w);else if(v&&typeof v==='object')Object.values(v).forEach(w);})(live);
 all.forEach(t=>assert.ok(!hit(t),'flagged: '+t));
});
test('blocked flyers are absent from the public tree and never referenced', ()=>{
 const man=JSON.parse(fs.readFileSync(path.join(root,'compliance/blocked-flyers.json'),'utf8')).blocked;
 assert.ok(man.length>=2,'both Dec 2 and Dec 3 flyers are on the block list');
 assert.ok(!fs.existsSync(path.join(root,'compliance/quarantine')),'GitHub Pages would serve this folder');
 const refs=[];Object.values(live.weekly).forEach(w=>w.src&&refs.push(w.src));live.flyers.forEach(f=>f.src&&refs.push(f.src));
 man.forEach(b=>{
  assert.ok(!refs.some(r=>r.endsWith(b.file)),b.file+' referenced publicly');
  assert.ok(!fs.existsSync(path.join(root,'assets/flyers',b.file)),b.file+' restored to public folder');
 });
 assert.equal(S.safeSrc('/compliance/quarantine/'+man[0].file),false);
});
test('a flyer file with no review record fails the gate', ()=>{
 const f=path.join(root,'assets/flyers/zz-test-unreviewed.webp');
 fs.writeFileSync(f,'x');
 try{const r=run('compliance-scan.js');assert.equal(r.status,1);assert.match(r.stderr,/zz-test-unreviewed.webp: flyer image has no review record/);}
 finally{fs.unlinkSync(f);}
});
test('protected Overly Loaded records are untouched', ()=>{
 const fx=JSON.parse(fs.readFileSync(path.join(__dirname,'fixtures/protected-overly-loaded.json'),'utf8')).records;
 assert.ok(fx.length>=5);
 fx.forEach(rec=>{
  const now=live.flyers.filter(f=>f.date===rec.date);
  assert.equal(now.length,1,'exactly one record for '+rec.date);
  assert.deepEqual(now[0],rec,'record for '+rec.date+' was changed');
 });
});
test('every blocked or unpublished status stays off the public pages', ()=>{
 const gen=require('../scripts/build-event-pages.js').build();
 const slugs=Object.keys(gen).filter(k=>k.endsWith('index.html'));
 const sched=S.compile(live);
 assert.equal(slugs.length,Object.keys(sched.bySlug).length);
 assert.equal(Object.keys(gen).filter(k=>k.endsWith('.ics')).length,slugs.length,'one calendar file per event page');
 live.flyers.filter(f=>f.status&&f.status!=='PUBLISHED').forEach(f=>assert.ok(!slugs.some(s=>s.includes(S.slugOf(f))),'unpublished event got a page'));
});
test('generated event pages and sitemap are in sync with flyers.json', ()=>{
 const r=run('build-event-pages.js',['--check']);assert.equal(r.status,0,r.stderr);
});
test('public hours text matches the one hours config on every page', ()=>{
 const sched=S.compile(live);
 const summary=S.hoursSummary(sched).map(g=>g.days+' · '+g.label).join('<br>').replace(/&/g,'&amp;');
 ['index.html','membership/index.html'].forEach(f=>{
  const html=fs.readFileSync(path.join(root,f),'utf8');
  const m=/data-hours-summary>([^<]*(?:<br>[^<]*)*)<\/p>/.exec(html);
  assert.ok(m,f+' has an hours summary');
  assert.equal(m[1].replace(/&amp;/g,'&').replace(/&/g,'&amp;'),summary,f);
 });
 const ev=fs.readFileSync(path.join(root,'events/index.html'),'utf8');
 const re=/data-hours-day="(\w+)">([^<]*)</g;let m,n=0;
 while((m=re.exec(ev))){n++;assert.equal(m[2],S.hoursLabel(sched.hours[m[1]]),m[1]);}
 assert.ok(n>=4);
});
test('Tuesday is shown as closed and Members Monday messaging is gone from public pages', ()=>{
 const files=['index.html','events/index.html','membership/index.html','live/index.html','menu/index.html','assets/flyers/flyers.json','assets/events-feed.js','assets/bravas-calendar.js'];
 files.forEach(f=>{const t=fs.readFileSync(path.join(root,f),'utf8');
  assert.doesNotMatch(t,/members monday|BRAVAS Tuesday|\$2 Tuesday/i,f);});
 assert.match(fs.readFileSync(path.join(root,'events/index.html'),'utf8'),/Closed Tuesdays/);
 assert.match(fs.readFileSync(path.join(root,'index.html'),'utf8'),/Tue · Closed/);
 assert.match(fs.readFileSync(path.join(root,'membership/index.html'),'utf8'),/Tue · Closed/);
});
test('preview-demo is labeled, noindexed, hostname-guarded and never leaks into the public feed or sitemap', ()=>{
 const demo=fs.readFileSync(path.join(root,'preview-demo/index.html'),'utf8');
 assert.match(demo,/noindex,nofollow/);assert.match(demo,/PREVIEW ONLY/);assert.match(demo,/bravasvip\\\.com\$/);
 assert.doesNotMatch(fs.readFileSync(path.join(root,'sitemap.xml'),'utf8'),/preview-demo/);
 ['assets/flyers/flyers.json','assets/artists/artists.json'].forEach(f=>assert.doesNotMatch(fs.readFileSync(path.join(root,f),'utf8'),/preview-demo/,f));
 const bad=S.validate(Object.assign({},live,{flyers:[{date:'2027-03-04',title:'X',flyer:{src:'/preview-demo/demo-official-flyer.webp',status:'approved'},ticketing:'not_available'}]}),{publicFeed:true,assetExists:()=>true}).errors.join();
 assert.match(bad,/preview-demo/);
});
