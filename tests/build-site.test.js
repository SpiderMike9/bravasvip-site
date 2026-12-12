const test=require('node:test'),assert=require('node:assert'),fs=require('fs'),path=require('path');
const {build,EXCLUDE}=require('../scripts/build-site.js');
test('a build-based deploy publishes no private, demo, compliance or test files',()=>{
  const out=build();
  try{
    EXCLUDE.forEach(x=>assert.ok(!fs.existsSync(path.join(out,x)),x+' must not be in dist'));
    ['index.html','events/index.html','assets/flyers/flyers.json','assets/live-feed.js','CNAME','staff/schedule/index.html'].forEach(f=>assert.ok(fs.existsSync(path.join(out,f)),f+' must be in dist'));
    const walk=d=>fs.readdirSync(d).flatMap(f=>{const p=path.join(d,f);return fs.statSync(p).isDirectory()?walk(p):[p];});
    walk(out).forEach(f=>assert.ok(!/README|\.private\.|quarantine/i.test(f),f));
  }finally{fs.rmSync(out,{recursive:true,force:true});}
});
