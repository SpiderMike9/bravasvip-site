#!/usr/bin/env node
// Builds dist/ = only what the public site needs. GitHub Pages (branch deploy) publishes the whole repo, so until hosting
// moves to a build-based deploy (Cloudflare Pages or a GitHub Actions Pages deploy) these folders ARE public. This script
// proves what a build-based deploy would exclude. Usage: node scripts/build-site.js [--check]
const fs=require('fs'),path=require('path');
const root=path.join(__dirname,'..'),out=path.join(root,'dist');
const EXCLUDE=['.git','.github','tests','scripts','firebase','compliance','preview-demo','docs','private','node_modules','dist','package.json','package-lock.json'];
const EXCLUDE_FILES=[/^README\.md$/i,/\/README(-[A-Z]+)?\.md$/,/\.test\.js$/,/\.private\./];
function copy(src,dst,rel){
  for(const f of fs.readdirSync(src)){
    const r=rel?rel+'/'+f:f;
    if(!rel&&EXCLUDE.includes(f))continue;
    if(EXCLUDE_FILES.some(re=>re.test(r)))continue;
    const s=path.join(src,f),d=path.join(dst,f),st=fs.statSync(s);
    if(st.isDirectory()){fs.mkdirSync(d,{recursive:true});copy(s,d,r);}else{fs.mkdirSync(path.dirname(d),{recursive:true});fs.copyFileSync(s,d);}
  }
}
function build(){fs.rmSync(out,{recursive:true,force:true});fs.mkdirSync(out);copy(root,out,'');return out;}
module.exports={build,EXCLUDE};
if(require.main===module){
  build();
  const bad=EXCLUDE.filter(x=>fs.existsSync(path.join(out,x)));
  if(bad.length){console.error('✗ excluded paths leaked into dist: '+bad.join(', '));process.exit(1);}
  const n=(function c(d){return fs.readdirSync(d).reduce((a,f)=>{const p=path.join(d,f);return a+(fs.statSync(p).isDirectory()?c(p):1);},0);})(out);
  console.log('✓ dist/ built: '+n+' public files; excluded: '+EXCLUDE.join(', '));
  if(process.argv.includes('--check'))fs.rmSync(out,{recursive:true,force:true});
}
