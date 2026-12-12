// Management scenario, scripted in a real browser (Chrome via Playwright). Run: node e2e/scenario.js [outDir]
// WHAT IS REAL: the dashboard UI and logic, the publish payload, the public site build (dist/), the live reader and the public events page.
// WHAT IS SIMULATED: the dashboard store is the browser demo store (not Firebase), and the Firestore REST endpoint the public site reads is a
// small in-memory mock that enforces the same release-time rule as firestore.rules. The harness copies the records the dashboard published
// into that mock (this is the step store-firebase.js performs against real Firebase). All data is labeled demo data.
const fs=require('fs'),path=require('path'),http=require('http');
const {chromium}=require('playwright');
const {build}=require('../scripts/build-site.js');
const root=path.join(__dirname,'..');
const outDir=process.argv[2]||'/home/claude/shots/e2e';fs.mkdirSync(outDir,{recursive:true});
const MIME={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.webp':'image/webp','.jpg':'image/jpeg','.png':'image/png','.xml':'text/xml','.txt':'text/plain'};
function serve(dir,port){return new Promise(res=>{const s=http.createServer((q,r)=>{let p=decodeURIComponent(q.url.split('?')[0]);let f=path.join(dir,p);if(fs.existsSync(f)&&fs.statSync(f).isDirectory())f=path.join(f,'index.html');if(!fs.existsSync(f)){r.statusCode=404;return r.end();}r.setHeader('content-type',MIME[path.extname(f)]||'application/octet-stream');r.end(fs.readFileSync(f));}).listen(port,'127.0.0.1',()=>res(s));});}
const results=[];const ok=(name,pass,detail)=>{results.push({name,pass:!!pass,detail:detail||''});console.log((pass?'PASS ':'FAIL ')+name+(detail?' — '+detail:''));};
// ---- mock Firestore (what the public site can read) ----
let mockNow=Date.now();const db={events:{},flyers:{}};
const ts=ms=>new Date(ms).toISOString();
function syncFromDashboard(pub){db.events={};db.flyers={};Object.entries(pub||{}).forEach(([id,r])=>{db.events[id]=r.doc;if(r.flyer)db.flyers[id]=r.flyer;});}
async function mockRoute(route){
  const u=route.request().url();const j=o=>route.fulfill({status:200,contentType:'application/json',headers:{'access-control-allow-origin':'*'},body:JSON.stringify(o)});
  if(route.request().method()==='OPTIONS')return route.fulfill({status:204,headers:{'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'*'}});
  if(u.includes(':runQuery')){
    const rows=Object.values(db.events).filter(d=>d.publishAt<=mockNow).map(d=>({document:{name:'x/'+d.id,fields:{kind:{stringValue:d.kind},entry:{stringValue:d.entry},publishAt:{timestampValue:ts(d.publishAt)},rev:{integerValue:String(d.rev||1)},hasFlyer:{booleanValue:!!d.hasFlyer}}}}));
    return j(rows.length?rows:[{readTime:ts(mockNow)}]);
  }
  const m=/publicFlyers\/([^?]+)/.exec(u);
  if(m){const f=db.flyers[decodeURIComponent(m[1])];if(!f||f.publishAt>mockNow)return route.fulfill({status:403,headers:{'access-control-allow-origin':'*'},body:'{}'});return j({fields:{dataUrl:{stringValue:f.dataUrl}}});}
  return route.fulfill({status:403,headers:{'access-control-allow-origin':'*'},body:'{}'});
}
(async()=>{
  const dist=build(fs.mkdtempSync(path.join(require('os').tmpdir(),'bravas-e2e-')));const fj=path.join(dist,'assets/flyers/flyers.json');const feed=JSON.parse(fs.readFileSync(fj,'utf8'));feed.settings=feed.settings||{};feed.settings.liveFeed={enabled:true};fs.writeFileSync(fj,JSON.stringify(feed));
  const s1=await serve(root,8801),s2=await serve(dist,8802);
  const browser=await chromium.launch({executablePath:'/usr/bin/google-chrome',args:['--no-sandbox']});
  const flyerFile=path.join(root,'preview-demo/demo-official-flyer.webp'),flyer2=path.join(root,'preview-demo/demo-evergreen-dj-ike.webp');
  for(const dev of [{n:'desktop',vp:{width:1280,height:900}},{n:'mobile',vp:{width:390,height:844},mobile:true}]){
    console.log('\n=== '+dev.n+' ===');
    const ctx=await browser.newContext({viewport:dev.vp,isMobile:!!dev.mobile,hasTouch:!!dev.mobile});const pg=await ctx.newPage();
    const shot=async n=>pg.screenshot({path:path.join(outDir,dev.n+'-'+n+'.png'),fullPage:false});
    pg.on('dialog',d=>d.accept('demo reason'));
    await pg.goto('http://127.0.0.1:8801/staff/schedule/?demo=1');await pg.waitForSelector('#v-app:not([hidden])');
    const pub=()=>pg.evaluate(()=>{try{return (JSON.parse(localStorage.getItem('bravas-schedule-demo-v1'))||{}).__pub||{};}catch(e){return{};}});
    const toast=()=>pg.locator('#msg').innerText().catch(()=>'');
    const setRole=async r=>{await pg.selectOption('#roleSel select',r);await pg.waitForSelector('#v-app:not([hidden])');};
    // 0. unauthorized: an editor cannot approve
    await setRole('editor');
    await pg.click('#add-btn');await pg.fill('#f-title','Role check (demo)');
    ok(dev.n+': editor sees no Approve button in the editor',await pg.locator('#b-approve').isHidden());
    await pg.click('#ed-close');
    await setRole('owner');
    // 1. Archie (owner) schedules DJ Ike six months ahead
    await pg.click('#add-btn');await pg.fill('#f-title','DJ Ike Live (demo)');await pg.fill('#f-lead','Demo booking: DJ Ike on the decks. Demonstration data only.');
    await pg.selectOption('#f-booking','confirmed');await pg.check('#f-artists input[value="dj-ike"]');
    await pg.fill('#f-date','2027-06-10');await pg.fill('#f-publishOn','2027-05-01');
    await pg.waitForTimeout(300);await shot('1-new-event');
    await pg.click('#b-submit');await pg.waitForTimeout(300);
    ok(dev.n+': event submitted for approval',/Submitted/.test(await toast()),await toast());
    // 2. recurring appearance
    await pg.click('#add-btn');await pg.selectOption('#f-kind','recurring');await pg.fill('#f-title','DJ Ike Thursdays (demo)');await pg.fill('#f-lead','Demo recurring appearance.');
    await pg.selectOption('#f-booking','confirmed');await pg.check('#f-artists input[value="dj-ike"]');await pg.selectOption('#r-freq','monthly');await pg.selectOption('#r-weekday','thursday');await pg.selectOption('#r-nth','2');await pg.fill('#r-from','2027-07-01');await pg.fill('#f-publishOn2','2027-05-01');
    await pg.waitForTimeout(300);await shot('2-recurring');
    await pg.click('#b-submit');await pg.waitForTimeout(300);
    ok(dev.n+': recurring appearance submitted',/Submitted/.test(await toast()),await toast());
    // 3. approve both
    for(let i=0;i<2;i++){
      await pg.click('[data-tab="approvals"]');await pg.locator('#t-approvals .it button:has-text("Open")').first().click();await pg.waitForTimeout(200);
      if(i===0)await shot('3-approve');
      await pg.click('#b-approve');await pg.waitForTimeout(400);
    }
    let p1=await pub();syncFromDashboard(p1);
    ok(dev.n+': both approved events are in the published set',Object.keys(p1).length===2,Object.keys(p1).join(', '));
    // 4. official flyer uploaded later; artwork needs its own approval, then the event is re-approved before the flyer goes live
    const openItem=async name=>{await pg.click('[data-tab="agenda"]');await pg.locator('#t-agenda .it:has-text("'+name+'") button:has-text("Open")').click();await pg.waitForTimeout(200);};
    const approveFromQueue=async name=>{await pg.click('[data-tab="approvals"]');await pg.locator('#t-approvals .it:has-text("'+name+'") button:has-text("Open")').click();await pg.waitForTimeout(150);await pg.click('#b-approve');await pg.waitForTimeout(400);};
    await openItem('DJ Ike Live');
    await pg.setInputFiles('#fl-file',flyerFile);await pg.waitForTimeout(800);
    ok(dev.n+': flyer waits for approval, not public yet',/Not public until approved/i.test(await pg.locator('#fl-state').innerText()),await pg.locator('#fl-state').innerText());
    await pg.click('#b-save');await pg.waitForTimeout(300);
    await openItem('DJ Ike Live');await pg.click('#fl-approve');await pg.waitForTimeout(400);await shot('4-flyer-approved');
    ok(dev.n+': flyer approved by an approver/owner',/Flyer approved/i.test(await pg.locator('#fl-state').innerText()),await pg.locator('#fl-state').innerText());
    await pg.click('#b-submit');await pg.waitForTimeout(300);await approveFromQueue('DJ Ike Live');
    p1=await pub();syncFromDashboard(p1);
    const rec=Object.values(p1).find(r=>/DJ Ike Live/.test(r.doc.entry));
    ok(dev.n+': flyer is attached to the published record',!!(rec&&rec.flyer&&rec.doc.hasFlyer));
    // 5. public staging site: before publication date, nothing; after, event appears automatically
    const site=await ctx.newPage();await site.route('https://firestore.googleapis.com/**',mockRoute);
    const visit=async(iso,tag,month)=>{mockNow=Date.parse(iso);await site.clock.install({time:new Date(iso)});await site.evaluate(()=>{try{sessionStorage.clear();localStorage.clear();}catch(e){}}).catch(()=>{});await site.goto('http://127.0.0.1:8802/events/');await site.waitForTimeout(1500);const t=await site.locator('.bcal-month').first().innerText().catch(()=>'')+'\n'+await site.locator('body').innerText();{const hit=site.getByText(/DJ Ike (Live|Replace) \(demo\)/).first();if(await hit.count())await hit.scrollIntoViewIfNeeded().catch(()=>{});else await site.locator('.bcal-month').first().scrollIntoViewIfNeeded().catch(()=>{});}await site.screenshot({path:path.join(outDir,dev.n+'-public-'+tag+'.png')});return t;};
    let t=await visit('2027-04-20T12:00:00-04:00','before');
    ok(dev.n+': public site does NOT show the event before its publication date',!/DJ Ike Live \(demo\)/.test(t));
    t=await visit('2027-05-02T09:00:00-04:00','after');
    ok(dev.n+': public site shows the event automatically after its publication date',/DJ Ike Live \(demo\)/.test(t));
    ok(dev.n+': live-only event does not link to a detail page that does not exist',(await site.locator('a[href*="2027-06-10-dj-ike-live-demo"]').count())===0);
    // 6. cancellation (approved like any public change)
    await openItem('DJ Ike Live');await pg.click('#b-cancel');await pg.waitForTimeout(400);await approveFromQueue('DJ Ike Live');
    p1=await pub();syncFromDashboard(p1);
    t=await visit('2027-05-02T09:30:00-04:00','cancelled');
    ok(dev.n+': cancelled event disappears from the public site',!/DJ Ike Live \(demo\)/.test(t));
    // 7. reschedule one occurrence of the series
    await openItem('DJ Ike Thursdays');
    await pg.selectOption('#x-action','reschedule');await pg.fill('#x-date','2027-07-08');await pg.fill('#x-extra','2027-07-15');await pg.click('#x-add');await pg.waitForTimeout(200);
    await pg.click('#b-submit');await pg.waitForTimeout(300);await approveFromQueue('DJ Ike Thursdays');
    p1=await pub();syncFromDashboard(p1);
    const rr=Object.values(p1).find(r=>/Thursdays/.test(r.doc.entry));
    ok(dev.n+': reschedule is stored on the recurring series and republished',!!(rr&&/2027-07-15/.test(rr.doc.entry)&&rr.doc.rev>=2),rr?('rev '+rr.doc.rev):'missing');
    // 8. artwork replacement on a new event date (a cancelled event is closed), with the earlier version kept
    await pg.click('#add-btn');await pg.fill('#f-title','DJ Ike Replace (demo)');await pg.selectOption('#f-booking','confirmed');await pg.check('#f-artists input[value="dj-ike"]');await pg.fill('#f-date','2027-08-12');await pg.fill('#f-publishOn','2027-05-01');
    await pg.setInputFiles('#fl-file',flyerFile);await pg.waitForTimeout(700);await pg.click('#b-save');await pg.waitForTimeout(300);
    await openItem('DJ Ike Replace');await pg.click('#fl-approve');await pg.waitForTimeout(300);await pg.click('#b-submit');await pg.waitForTimeout(300);await approveFromQueue('DJ Ike Replace');
    await openItem('DJ Ike Replace');await pg.setInputFiles('#fl-file',flyer2);await pg.waitForTimeout(800);await pg.click('#b-save');await pg.waitForTimeout(300);
    await openItem('DJ Ike Replace');
    ok(dev.n+': replacement flyer keeps the earlier version',/earlier version/i.test(await pg.locator('#fl-state').innerText()),await pg.locator('#fl-state').innerText());
    await pg.click('#fl-approve');await pg.waitForTimeout(300);await pg.click('#b-submit');await pg.waitForTimeout(300);await approveFromQueue('DJ Ike Replace');
    p1=await pub();syncFromDashboard(p1);const rp=Object.values(p1).find(r=>/Replace/.test(r.doc.entry));
    ok(dev.n+': replacement artwork republished (new revision)',!!(rp&&rp.doc.rev>=2&&rp.flyer),rp?('rev '+rp.doc.rev):'missing');
    t=await visit('2027-08-01T10:00:00-04:00','replaced',8);
    ok(dev.n+': public site shows the replaced event',/DJ Ike Replace \(demo\)/.test(t));
    await pg.click('[data-tab="publish"]');await pg.waitForTimeout(500);await shot('5-live-panel');
    await ctx.close();
  }
  await browser.close();s1.close();s2.close();fs.rmSync(dist,{recursive:true,force:true});
  fs.writeFileSync(path.join(outDir,'results.json'),JSON.stringify(results,null,1));
  const bad=results.filter(r=>!r.pass);console.log('\n'+(results.length-bad.length)+'/'+results.length+' checks passed');process.exit(bad.length?1:0);
})().catch(e=>{console.error(e);process.exit(2);});
