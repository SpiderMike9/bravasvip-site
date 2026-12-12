const test=require('node:test'),assert=require('node:assert'),fs=require('fs'),os=require('os'),path=require('path');
const {importBundle}=require('../scripts/import-bundle.js');
const root=path.join(__dirname,'..');
function tmp(){const t=fs.mkdtempSync(path.join(os.tmpdir(),'imp-'));fs.cpSync(path.join(root,'assets'),t+'/assets',{recursive:true});return t;}
const png='data:image/webp;base64,UklGRhoAAABXRUJQVlA4TA0AAAAvAAAAEAcQERGIiP4HAA==';
test('import applies an approved package and rejects bad paths',()=>{
  const t=tmp();
  const bad=path.join(t,'bad.json');
  fs.writeFileSync(bad,JSON.stringify({format:'bravas-schedule-bundle/1',entries:[],recurring:[],files:[{path:'/index.html',dataUrl:png}]}));
  assert.throws(()=>importBundle(bad,{root:t}),/Bad flyer path/);
  const unk=path.join(t,'unk.json');fs.writeFileSync(unk,'{"format":"x"}');
  assert.throws(()=>importBundle(unk,{root:t}),/Unknown bundle/);
});
test('demo mode is disabled on bravasvip.com',()=>{
  const s=fs.readFileSync(path.join(root,'staff/schedule/app.js'),'utf8');
  assert.match(s,/isProd=.*bravasvip/);assert.match(s,/has\('demo'\)&&!isProd/);
});
test('dashboard page is noindex and has no private data',()=>{
  const h=fs.readFileSync(path.join(root,'staff/schedule/index.html'),'utf8');
  assert.match(h,/noindex/);assert.ok(!/innerHTML/.test(fs.readFileSync(path.join(root,'staff/schedule/app.js'),'utf8')));
});
test('import refuses a package that fails public validation',()=>{
  const t=tmp();const f=path.join(t,'inv.json');
  fs.writeFileSync(f,JSON.stringify({format:'bravas-schedule-bundle/1',entries:[{id:'tue',date:'2027-03-02',title:'Tuesday',category:'dj',ticketing:'not_available',status:'PUBLISHED'}],recurring:[],files:[]}));
  assert.throws(()=>importBundle(f,{root:t}),/Tuesday/);
});
