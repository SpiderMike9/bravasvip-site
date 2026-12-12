const test=require('node:test'),assert=require('node:assert'),fs=require('fs'),path=require('path');
const {build,select}=require('../scripts/build-site.js');
const root=path.join(__dirname,'..');
const walk=d=>fs.readdirSync(d).flatMap(f=>{const p=path.join(d,f);return fs.statSync(p).isDirectory()?walk(p):[p];});
test('allowlist build publishes the public site and nothing private',()=>{
  const out=build(fs.mkdtempSync(path.join(require('os').tmpdir(),'bravas-dist-')));
  try{
    const files=walk(out).map(p=>path.relative(out,p).split(path.sep).join('/'));
    ['index.html','events/index.html','menu/index.html','assets/flyers/flyers.json','assets/live-feed.js','CNAME','robots.txt','sitemap.xml','staff/index.html'].forEach(f=>assert.ok(files.includes(f),f+' must be in dist'));
    // Directories and files that must never be public.
    ['tests/','scripts/','firebase/','compliance/','preview-demo/','docs/','private/','.github/','staff/schedule/','staff/js/','staff/staff.css','package.json','dist-manifest.txt'].forEach(p=>assert.ok(!files.some(f=>f===p||f.startsWith(p)),p+' must not be in dist'));
    files.forEach(f=>assert.ok(!/README|\.private\.|quarantine|\.env|\.(pem|key|csv|xlsx|docx|pdf|log|bak|zip)$/i.test(f),'forbidden file in dist: '+f));
  }finally{fs.rmSync(out,{recursive:true,force:true});}
});
test('only artwork referenced by a published page is published; blocked and orphan flyers are not',()=>{
  const sel=select();
  const blocked=JSON.parse(fs.readFileSync(path.join(root,'compliance/blocked-flyers.json'),'utf8')).blocked;
  blocked.forEach(b=>assert.ok(!sel.some(r=>r.endsWith(b.file)),'blocked flyer published: '+b.file));
  assert.ok(!sel.includes('assets/flyers/twins-birthday-2026-12-02.webp')||fs.readFileSync(path.join(root,'assets/flyers/flyers.json'),'utf8').includes('twins-birthday-2026-12-02.webp'),'orphan flyer must not be published');
  const flyers=JSON.parse(fs.readFileSync(path.join(root,'assets/flyers/flyers.json'),'utf8'));
  const blob=JSON.stringify(flyers);
  sel.filter(r=>r.startsWith('assets/flyers/')&&/\.(webp|jpe?g|png)$/.test(r)).forEach(r=>assert.ok(blob.includes(path.basename(r))||sel.some(o=>/\.html$/.test(o)&&fs.readFileSync(path.join(root,o),'utf8').includes(path.basename(r))),'unreferenced flyer published: '+r));
});
test('every image a published page references is in the build (no broken links)',()=>{
  const sel=new Set(select());
  const html=[...sel].filter(r=>r.endsWith('.html'));
  const missing=[];
  html.forEach(h=>{const t=fs.readFileSync(path.join(root,h),'utf8');for(const m of t.matchAll(/(?:src|href|content)="\/(assets\/[^"?#]+\.(?:webp|jpe?g|png|css|js|json))/g)){if(!fs.existsSync(path.join(root,m[1]))||!sel.has(m[1]))missing.push(h+' -> '+m[1]);}});
  assert.deepStrictEqual(missing,[]);
});
