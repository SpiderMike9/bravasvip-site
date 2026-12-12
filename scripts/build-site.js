'use strict';
// Allowlist build: copies ONLY public website files into dist/ for GitHub Pages (Actions deploy).
// Default is "not published". Add a path here only if the public site needs it.
const fs=require('fs'),path=require('path');
const root=path.join(__dirname,'..'),defaultOut=path.join(root,'dist');
const ROOT_FILES=['index.html','404.html','CNAME','robots.txt','sitemap.xml'];
const DIRS=['events','live','membership','menu','privacy','join','apply','reserve','requests','artists','pay'];
const FILES=['staff/index.html','staff/host/index.html']; // redirect pages only (to the Firebase host board)
// Everything in assets/ is published EXCEPT the NEVER list (kept: QR codes, all flyer art, mood images).
const ASSET_DIRS=['assets','assets/flyers','assets/flyers/weekly','assets/artists'];
const NEVER=[/README/i,/\.(md|log|bak|zip|csv|xlsx|docx|pdf|pem|key|env)$/i,/(^|\/)\./,
  /assets\/flyers\/twins-birthday-2026-12-02\./]; // removed drink-price flyer: stays out of the site
const BLOCKED=(()=>{try{return JSON.parse(fs.readFileSync(path.join(root,'compliance/blocked-flyers.json'),'utf8')).blocked||[];}catch(e){return[];}})();
function never(rel){return NEVER.some(r=>r.test(rel))||BLOCKED.some(b=>rel.endsWith('/'+b.file));}
function copy(rel,out){const s=path.join(root,rel);if(!fs.existsSync(s))return false;if(never(rel))return false;
  fs.mkdirSync(path.dirname(path.join(out,rel)),{recursive:true});fs.copyFileSync(s,path.join(out,rel));return true;}
function walk(rel,out){const d=path.join(root,rel);if(!fs.existsSync(d))return;
  for(const e of fs.readdirSync(d,{withFileTypes:true})){const r=rel+'/'+e.name;
    if(e.isDirectory())walk(r,out);else copy(r,out);}}
function build(dest){
  const out=dest||defaultOut;fs.rmSync(out,{recursive:true,force:true});fs.mkdirSync(out,{recursive:true});
  ROOT_FILES.forEach(f=>copy(f,out));FILES.forEach(f=>copy(f,out));DIRS.forEach(d=>walk(d,out));
  // assets: files directly in assets/, plus flyers and flyers/weekly (non-recursive per dir)
  for(const d of ASSET_DIRS){const full=path.join(root,d);if(!fs.existsSync(full))continue;
    for(const e of fs.readdirSync(full,{withFileTypes:true}))if(e.isFile())copy(d+'/'+e.name,out);}
  return out;}
function list(dir){const o=[];(function w(d){for(const e of fs.readdirSync(d,{withFileTypes:true})){const p=path.join(d,e.name);e.isDirectory()?w(p):o.push(path.relative(dir,p).split(path.sep).join('/'));}})(dir);return o.sort();}
if(require.main===module){const out=build();const pub=list(out);
  if(process.argv.includes('--manifest'))fs.writeFileSync(path.join(root,'dist-manifest.txt'),pub.join('\n')+'\n');
  console.log(`dist/ built from allowlist: ${pub.length} public files`);}
module.exports={build,list,never};
