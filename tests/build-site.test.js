'use strict';
const test=require('node:test'),assert=require('node:assert'),fs=require('fs'),os=require('os'),path=require('path'),http=require('http');
const {build,list}=require('../scripts/build-site.js');
const root=path.join(__dirname,'..');
const dist=build(fs.mkdtempSync(path.join(os.tmpdir(),'bravas-sec-')));
const pub=new Set(list(dist));
function serve(dir){return new Promise(r=>{const s=http.createServer((q,a)=>{let p=decodeURIComponent(q.url.split('?')[0]);let f=path.join(dir,p);
  if(!f.startsWith(dir)){a.statusCode=403;return a.end();}
  if(fs.existsSync(f)&&fs.statSync(f).isDirectory())f=path.join(f,'index.html');
  if(!fs.existsSync(f)){a.statusCode=404;return a.end('nf');}a.end(fs.readFileSync(f));}).listen(0,()=>r(s));});}
test('every page and asset the production site uses is published',()=>{
  for(const f of ['index.html','CNAME','robots.txt','sitemap.xml','events/index.html','menu/index.html','membership/index.html','live/index.html','privacy/index.html','join/index.html','apply/index.html','reserve/index.html','requests/index.html','artists/index.html','pay/index.html','staff/index.html','staff/host/index.html','assets/site.css','assets/events-feed.js','assets/bravas-schedule.js','assets/flyers/flyers.json','assets/live.json','assets/live.js','assets/flyers/weekly/members-monday.webp','assets/bravas-join-qr.png','assets/bravas-pay-qr.png'])
    assert.ok(pub.has(f),'missing from deploy: '+f);
});
test('every flyer image named in flyers.json is published, except none removed',()=>{
  const j=fs.readFileSync(path.join(root,'assets/flyers/flyers.json'),'utf8');
  for(const m of j.matchAll(/"src":\s*"\/([^"]+)"/g))assert.ok(pub.has(m[1]),'flyers.json image not published: '+m[1]);
});
test('internal and removed files are not published',()=>{
  for(const f of ['tests/schedule.test.js','tests/compliance-guard.test.js','tests/menu-privacy.test.js','scripts/validate-events.js','scripts/build-site.js','assets/flyers/README.md','assets/flyers/twins-birthday-2026-12-02.webp','.github/workflows/validate-events.yml','_headers','_redirects','staff/js/fb.js','staff/staff.css','package.json'])
    assert.ok(!pub.has(f),'should not be published: '+f);
  for(const f of pub)assert.ok(!/^(tests|scripts|\.github|node_modules|compliance|firebase|docs)\//.test(f)&&!/(^|\/)\./.test(f),'internal path published: '+f);
});
test('deployed artifact: public pages 200, excluded paths 404, no new broken links',async()=>{
  const s=await serve(dist);const port=s.address().port;
  const get=p=>new Promise(r=>http.get({port,path:p},x=>{x.resume();r(x.statusCode);}));
  try{
    for(const p of ['/','/events/','/menu/','/membership/','/live/','/privacy/','/join/','/apply/','/reserve/','/requests/','/artists/','/pay/','/staff/','/staff/host/','/assets/flyers/flyers.json','/assets/flyers/weekly/members-monday.webp','/robots.txt','/sitemap.xml'])
      assert.strictEqual(await get(p),200,p);
    for(const p of ['/tests/schedule.test.js','/scripts/validate-events.js','/scripts/build-site.js','/assets/flyers/README.md','/assets/flyers/twins-birthday-2026-12-02.webp','/.github/workflows/validate-events.yml','/staff/js/fb.js','/_headers','/_redirects','/.git/config','/package.json','/dist-manifest.txt'])
      assert.strictEqual(await get(p),404,p);
    // links: every local href/src in published html resolves in dist, or was already unresolved in the repo itself
    const bad=[];
    const resolves=(base,l,dir)=>{let p=l.split('#')[0].split('?')[0];if(!p||/^(https?:|mailto:|tel:|data:|javascript:|sms:)/.test(l)||p.startsWith('//'))return true;
      let f=p.startsWith('/')?path.join(dir,p):path.join(dir,path.dirname(base),p);
      return fs.existsSync(f)&&(!fs.statSync(f).isDirectory()||fs.existsSync(path.join(f,'index.html')));};
    for(const rel of pub)if(rel.endsWith('.html'))for(const m of fs.readFileSync(path.join(dist,rel),'utf8').matchAll(/(?:href|src)="([^"]+)"/g))
      if(!resolves(rel,m[1],dist)&&resolves(rel,m[1],root))bad.push(rel+' -> '+m[1]);
    assert.deepStrictEqual(bad,[],'links that work in the repo but would break in the deploy');
    // asset paths named inside published scripts/json
    const miss=[];
    for(const rel of pub)if(/\.(js|json|html|css)$/.test(rel))for(const m of fs.readFileSync(path.join(dist,rel),'utf8').matchAll(/["'(]\/(assets\/[A-Za-z0-9_\-./]+\.(?:webp|jpg|jpeg|png|svg|json|js|css))/g))
      if(!pub.has(m[1])&&fs.existsSync(path.join(root,m[1])))miss.push(rel+' -> '+m[1]);
    assert.deepStrictEqual(miss,[],'asset named by a published file but not deployed');
  }finally{s.close();}
});
