#!/usr/bin/env node
// Builds dist/ from an explicit ALLOWLIST: only what the public website needs. Anything not listed is not published.
// GitHub Pages "deploy from branch" publishes the WHOLE repo, so until Pages is switched to the Actions deploy
// (.github/workflows/pages-deploy.yml) every file in the repo is public. This script is what that deploy runs.
// Usage: node scripts/build-site.js [--check]
const fs=require('fs'),path=require('path');
const root=path.join(__dirname,'..'),defaultOut=path.join(root,'dist'),out=defaultOut;

// 1. Root files published as-is.
const ALLOW_ROOT_FILES=['index.html','404.html','CNAME','robots.txt','sitemap.xml'];
// 2. Whole directories (public pages). Each is a folder of generated or hand-written public HTML.
const ALLOW_DIRS=['events','live','membership','menu','privacy','join','apply','reserve','requests','artists','pay'];
// 3. Individual files (the /staff redirects only; the management app is NOT public).
const ALLOW_FILES=['staff/index.html','staff/host/index.html'];
// 4. Shared site assets. Code and styles are listed by extension; images must be referenced by a published page,
//    script or JSON file. This is how orphan, unapproved or blocked artwork stays out even if it sits in the repo.
const ASSET_CODE=/^assets\/([^/]+\.(css|js|json)|(flyers\/flyers|artists\/artists)\.json)$/;
const ASSET_IMG=/\.(webp|jpe?g|png|gif|svg)$/i;
const ASSET_ROOTS=['assets'];
// Never published even if some rule above would match.
const NEVER=[/(^|\/)README[^/]*\.md$/i,/\.test\.js$/,/\.private\./,/(^|\/)\.env/,/\.(key|pem|log|bak|zip|csv|xlsx|docx|pdf)$/i,/quarantine/i,/(^|\/)node_modules\//,/(^|\/)\.git(\/|$)/];
const BLOCKED=(()=>{try{return JSON.parse(fs.readFileSync(path.join(root,'compliance/blocked-flyers.json'),'utf8')).blocked||[];}catch(e){return[];}})();

const rel=p=>path.relative(root,p).split(path.sep).join('/');
const walk=d=>fs.readdirSync(d).flatMap(f=>{const p=path.join(d,f);return fs.statSync(p).isDirectory()?walk(p):[p];});
const never=r=>NEVER.some(re=>re.test(r))||BLOCKED.some(b=>r.endsWith('/'+b.file));

function candidates(){
  const set=new Set();
  ALLOW_ROOT_FILES.filter(f=>fs.existsSync(path.join(root,f))).forEach(f=>set.add(f));
  ALLOW_FILES.filter(f=>fs.existsSync(path.join(root,f))).forEach(f=>set.add(f));
  ALLOW_DIRS.filter(d=>fs.existsSync(path.join(root,d))).forEach(d=>walk(path.join(root,d)).forEach(p=>set.add(rel(p))));
  ASSET_ROOTS.filter(d=>fs.existsSync(path.join(root,d))).forEach(d=>walk(path.join(root,d)).forEach(p=>{const r=rel(p);if(ASSET_CODE.test(r)||ASSET_IMG.test(r))set.add(r);}));
  return [...set].filter(r=>!never(r)).sort();
}
// Images (and any other asset) are kept only when a published text file mentions their file name.
function select(){
  const all=candidates();
  const text=all.filter(r=>/\.(html|css|js|json|xml|txt)$/.test(r)||r==='CNAME');
  const blob=text.map(r=>fs.readFileSync(path.join(root,r),'utf8')).join('\n');
  return all.filter(r=>!ASSET_IMG.test(r)||!r.startsWith('assets/')||blob.includes(path.basename(r)));
}
function build(dest){
  const out=dest||defaultOut;fs.rmSync(out,{recursive:true,force:true});fs.mkdirSync(out,{recursive:true});
  const files=select();
  files.forEach(r=>{const d=path.join(out,r);fs.mkdirSync(path.dirname(d),{recursive:true});fs.copyFileSync(path.join(root,r),d);});
  return out;
}
module.exports={build,select,candidates,ALLOW_ROOT_FILES,ALLOW_DIRS,ALLOW_FILES};
if(require.main===module){
  build();
  const built=walk(out).map(p=>path.relative(out,p).split(path.sep).join('/'));
  const bad=built.filter(never);
  if(bad.length){console.error('✗ forbidden files in dist: '+bad.join(', '));process.exit(1);}
  const allowed=new Set(select());
  const extra=built.filter(f=>!allowed.has(f));
  if(extra.length){console.error('✗ files not on the allowlist: '+extra.join(', '));process.exit(1);}
  const skipped=walk(root).map(rel).filter(r=>!/^(\.git|node_modules|dist)(\/|$)/.test(r)&&!allowed.has(r));
  console.log('✓ dist/ built from allowlist: '+built.length+' public files; '+skipped.length+' repo files NOT published');
  if(process.argv.includes('--manifest'))fs.writeFileSync(path.join(out,'..','dist-manifest.txt'),built.join('\n')+'\n');
  if(process.argv.includes('--check'))fs.rmSync(out,{recursive:true,force:true});
}
