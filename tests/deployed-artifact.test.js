// Serves the generated dist/ artifact exactly as a static host would and checks it from the outside:
// excluded paths return 404, and every local link and asset on every published page resolves.
const test=require('node:test'),assert=require('node:assert'),fs=require('fs'),path=require('path'),http=require('http');
const {build}=require('../scripts/build-site.js');
const MIME={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.webp':'image/webp','.jpg':'image/jpeg','.png':'image/png','.xml':'text/xml','.txt':'text/plain','.ics':'text/calendar'};
function serve(dir){
  return new Promise(res=>{
    const s=http.createServer((q,r)=>{
      let p=decodeURIComponent(q.url.split('?')[0].split('#')[0]);let f=path.join(dir,p);
      if(!f.startsWith(dir)){r.statusCode=403;return r.end();}
      if(fs.existsSync(f)&&fs.statSync(f).isDirectory())f=path.join(f,'index.html');
      if(!fs.existsSync(f)||!fs.statSync(f).isFile()){r.statusCode=404;return r.end('nf');}
      r.setHeader('content-type',MIME[path.extname(f)]||'application/octet-stream');r.end(fs.readFileSync(f));
    }).listen(0,'127.0.0.1',()=>res(s));
  });
}
const get=(port,p)=>new Promise(res=>http.get({host:'127.0.0.1',port,path:p},r=>{let b='';r.on('data',c=>b+=c);r.on('end',()=>res({status:r.statusCode,body:b}));}));
const walk=d=>fs.readdirSync(d).flatMap(f=>{const p=path.join(d,f);return fs.statSync(p).isDirectory()?walk(p):[p];});

test('deployed artifact: private and excluded paths are not reachable',async()=>{
  const out=build(fs.mkdtempSync(path.join(require('os').tmpdir(),'bravas-dist-')));const s=await serve(out);const port=s.address().port;
  try{
    const root=path.join(__dirname,'..');
    const blocked=JSON.parse(fs.readFileSync(path.join(root,'compliance/blocked-flyers.json'),'utf8')).blocked;
    const probes=['/compliance/blocked-flyers.json','/compliance/image-review.json','/compliance/README.md','/tests/live.test.js','/scripts/build-site.js','/firebase/firestore.rules','/firebase/package.json','/.github/workflows/validate-events.yml','/docs/ACCEPTANCE-REPORT.md','/preview-demo/index.html','/preview-demo/demo-flyers.json','/staff/schedule/index.html','/staff/schedule/app.js','/staff/js/fb.js','/package.json','/.git/config','/.gitignore','/assets/flyers/twins-birthday-2026-12-02.webp','/assets/bravas-pay-qr.png','/assets/artists/dj-ike/evergreen.webp',...blocked.map(b=>'/assets/flyers/'+b.file),...blocked.map(b=>'/compliance/quarantine/'+b.file)];
    for(const p of probes){const r=await get(port,p);assert.strictEqual(r.status,404,p+' must be 404 but was '+r.status);}
  }finally{s.close();fs.rmSync(out,{recursive:true,force:true});}
});
test('deployed artifact: public pages and every local link or asset resolve',async()=>{
  const out=build(fs.mkdtempSync(path.join(require('os').tmpdir(),'bravas-dist-')));const s=await serve(out);const port=s.address().port;
  try{
    for(const p of ['/','/menu/','/events/','/membership/','/live/','/privacy/','/robots.txt','/sitemap.xml','/assets/flyers/flyers.json','/staff/']){const r=await get(port,p);assert.strictEqual(r.status,200,p);}
    const pages=walk(out).filter(f=>f.endsWith('.html'));const broken=[];
    for(const f of pages){
      const html=fs.readFileSync(f,'utf8');const rel='/'+path.relative(out,f).split(path.sep).join('/');
      const refs=new Set([...html.matchAll(/(?:src|href)="(\/[^"#?]*)/g)].map(m=>m[1]));
      for(const ref of refs){
        if(/^\/\//.test(ref))continue;
        // /join, /apply, /reserve, /requests, /artists, /pay are host redirects to Tally and Square (_redirects), their pages exist too
        const r=await get(port,ref);if(r.status!==200)broken.push(rel+' -> '+ref+' ('+r.status+')');
      }
    }
    assert.deepStrictEqual(broken,[]);
  }finally{s.close();fs.rmSync(out,{recursive:true,force:true});}
});
test('deployed artifact: every /assets path named inside published scripts and pages exists in the artifact',async()=>{
  const out=build(fs.mkdtempSync(path.join(require('os').tmpdir(),'bravas-dist-')));
  try{
    const files=walk(out);const missing=[];
    files.filter(f=>/\.(js|html|css)$/.test(f)).forEach(f=>{
      const t=fs.readFileSync(f,'utf8');
      for(const m of t.matchAll(/['"(=]\s*(\/assets\/[A-Za-z0-9_\-\/.]+\.(?:json|js|css|webp|jpe?g|png))/g)){
        if(!fs.existsSync(path.join(out,m[1])))missing.push(path.relative(out,f)+' -> '+m[1]);
      }
    });
    assert.deepStrictEqual([...new Set(missing)],[],'runtime files missing from the deploy artifact');
  }finally{fs.rmSync(out,{recursive:true,force:true});}
});
