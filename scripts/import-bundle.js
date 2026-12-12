#!/usr/bin/env node
// Usage: node scripts/import-bundle.js <bundle.json>
// Applies an approved dashboard package to assets/flyers/flyers.json and assets/flyers/events/. Never commits.
const fs=require('fs'),path=require('path');
const S=require('../assets/bravas-schedule.js');
const root=path.join(__dirname,'..');
function importBundle(file,opts={}){
  const dir=opts.root||root;
  const b=JSON.parse(fs.readFileSync(file,'utf8'));
  if(b.format!=='bravas-schedule-bundle/1')throw new Error('Unknown bundle format');
  const fp=path.join(dir,'assets/flyers/flyers.json');
  const data=JSON.parse(fs.readFileSync(fp,'utf8'));
  const artists=S.artistMap(JSON.parse(fs.readFileSync(path.join(dir,'assets/artists/artists.json'),'utf8')));
  const ids=new Set((b.entries||[]).map(e=>e.id));
  data.flyers=(data.flyers||[]).filter(e=>!ids.has(e.id)).concat(b.entries||[]);
  const rids=new Set((b.recurring||[]).map(e=>e.id));
  data.recurring=(data.recurring||[]).filter(e=>!rids.has(e.id)).concat(b.recurring||[]);
  const errs=S.validate(data,{artists,publicFeed:true,assetExists:p=>(b.files||[]).some(f=>f.path===p)||fs.existsSync(path.join(dir,p))});
  if(errs.length)throw new Error('Package fails validation:\n'+errs.map(e=>typeof e==='string'?e:e.message||JSON.stringify(e)).join('\n'));
  for(const f of b.files||[]){
    if(!/^\/assets\/flyers\/events\/[a-z0-9-]+\.webp$/.test(f.path))throw new Error('Bad flyer path '+f.path);
    const m=/^data:image\/(webp|jpeg|png);base64,(.+)$/.exec(f.dataUrl||'');if(!m)throw new Error('Bad flyer data '+f.path);
    const out=path.join(dir,f.path);fs.mkdirSync(path.dirname(out),{recursive:true});fs.writeFileSync(out,Buffer.from(m[2],'base64'));
  }
  fs.writeFileSync(fp,JSON.stringify(data,null,2)+'\n');
  return {entries:(b.entries||[]).length,recurring:(b.recurring||[]).length,files:(b.files||[]).length};
}
module.exports={importBundle};
if(require.main===module){
  const file=process.argv[2];
  if(!file){console.error('Usage: node scripts/import-bundle.js <bundle.json>');process.exit(2);}
  try{console.log('Imported',importBundle(file),'\nNext: node scripts/build-event-pages.js, node scripts/compliance-scan.js, review flyers, open a PR. Nothing was committed.');}
  catch(e){console.error(e.message);process.exit(1);}
}
