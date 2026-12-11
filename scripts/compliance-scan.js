#!/usr/bin/env node
/* BRAVAS promotion compliance gate (a safety net, NOT legal review).
   Fails when public website content contains wording that looks like a prohibited or unapproved
   alcohol promotion, when a public flyer image has not been reviewed by a person, or when a
   quarantined flyer could become public again.
   Run: node scripts/compliance-scan.js            (exit 1 = blocking problem)
   Text scanning cannot read pictures and cannot decide what is lawful. Flagged or passed, every
   alcohol-related offer still needs management approval and compliance review before it is published. */
'use strict';
const fs=require('fs'),path=require('path');
const root=path.join(__dirname,'..');
const gh=!!process.env.GITHUB_ACTIONS;

const {BLOCK,REVIEW}=require('./compliance-patterns.js');

const rel=f=>path.relative(root,f).split(path.sep).join('/');
const problems=[],reviews=[],machine=[];
const fail=(file,msg)=>problems.push({file,msg});

/* ---- 1. public text files ---- */
const STRICT=/^(index\.html|events\/.*\.html|membership\/index\.html|live\/index\.html|assets\/flyers\/flyers\.json)$/;
const REVIEW_ONLY=/^(menu\/index\.html|privacy\/index\.html)$/;
function walk(dir,out){fs.readdirSync(dir,{withFileTypes:true}).forEach(d=>{
 if(['.git','node_modules','staff','tests','compliance','scripts','.github'].includes(d.name))return;
 const p=path.join(dir,d.name);if(d.isDirectory())walk(p,out);else out.push(p);});return out;}
const textOf=f=>{
 const raw=fs.readFileSync(f,'utf8');
 if(f.endsWith('.json')){const o=[];(function w(v){if(typeof v==='string')o.push(v);else if(Array.isArray(v))v.forEach(w);else if(v&&typeof v==='object')Object.values(v).forEach(w);})(JSON.parse(raw));return o;}
 return [raw.replace(/<script[\s\S]*?<\/script>/gi,' ').replace(/<style[\s\S]*?<\/style>/gi,' ').replace(/<[^>]+>/g,' ').replace(/&amp;/g,'&').replace(/&nbsp;/g,' ')];
};
walk(root,[]).forEach(f=>{
 const r=rel(f);const strict=STRICT.test(r),soft=REVIEW_ONLY.test(r);
 if(!strict&&!soft)return;
 textOf(f).forEach(t=>{
  BLOCK.forEach(([label,re])=>{const m=re.exec(t);if(m){(strict?fail:(file,msg)=>reviews.push({file,msg}))(r,'possible prohibited or unapproved alcohol promotion ('+label+'): "'+m[0].trim()+'"');}});
  REVIEW.forEach(([label,re])=>{const m=re.exec(t);if(m)reviews.push({file:r,msg:label+': "'+m[0].trim()+'"'});});
 });
});

/* ---- 2. flyer images: every public image must have been looked at by a person ---- */
let manifest={images:{}};
try{manifest=JSON.parse(fs.readFileSync(path.join(root,'compliance/image-review.json'),'utf8'));}catch(e){fail('compliance/image-review.json','cannot be read: '+e.message);}
const SRC=/^\/assets\/flyers\/.+\.(png|jpe?g|webp)$/i;
const referenced=new Set();
try{
 const data=JSON.parse(fs.readFileSync(path.join(root,'assets/flyers/flyers.json'),'utf8'));
 Object.values(data.weekly||{}).forEach(w=>{if(w&&w.src)referenced.add(w.src);});
 (data.flyers||[]).forEach(f=>{if(f&&f.src)referenced.add(f.src);if(f&&f.flyer&&f.flyer.src)referenced.add(f.flyer.src);});
}catch(_){}
const flyerDirs=['assets/flyers','assets/flyers/weekly','assets/artists'].filter(d=>fs.existsSync(path.join(root,d)));
/* artist media: an artist's likeness may only be marked approved when a person approved the image file too */
try{
 const reg=JSON.parse(fs.readFileSync(path.join(root,'assets/artists/artists.json'),'utf8'));
 (reg.artists||[]).forEach(a=>{
  const m=a&&a.media;if(!m)return;
  ['flyer','thumb','portrait'].forEach(k=>{if(m[k]){
   const e=manifest.images[m[k]];
   if(!e)fail('assets/artists/artists.json',a.id+': '+m[k]+' has no entry in compliance/image-review.json.');
   else if(m.approval==='approved'&&e.status!=='approved')fail('assets/artists/artists.json',a.id+': media is marked approved but '+m[k]+' is not "approved" in compliance/image-review.json. Management must approve the likeness first.');
  }});
 });
}catch(_){}
const onDisk=[];
flyerDirs.forEach(d=>fs.readdirSync(path.join(root,d)).forEach(n=>{if(/\.(png|jpe?g|webp)$/i.test(n))onDisk.push('/'+d+'/'+n);}));
/* every flyer file that is publicly served (even if unreferenced) must be reviewed */
onDisk.forEach(src=>{
 const e=manifest.images[src];
 if(!e)fail(src.slice(1),'flyer image has no review record. A person must look at it, then add it to compliance/image-review.json (status "approved").');
 else if(!['approved','machine_screened'].includes(e.status))fail(src.slice(1),'flyer image status is "'+e.status+'". Only approved or machine_screened images may be public.');
 else if(e.status==='machine_screened'){machine.push(src.slice(1));if(e.note&&!/Retired/.test(e.note))reviews.push({file:src.slice(1),msg:e.note});}
});
referenced.forEach(src=>{if(!SRC.test(src)||src.includes('..'))fail('assets/flyers/flyers.json','flyer path "'+src+'" is not inside /assets/flyers/.');else if(!onDisk.includes(src))fail('assets/flyers/flyers.json','flyer file is missing: '+src);});

/* ---- 3. quarantine: blocked flyers stay blocked ---- */
const qdir=path.join(root,'compliance/quarantine');
const quarantined=fs.existsSync(qdir)?fs.readdirSync(qdir).filter(n=>/\.(png|jpe?g|webp)$/i.test(n)):[];
quarantined.forEach(n=>{
 onDisk.forEach(src=>{if(path.basename(src)===n)fail(src.slice(1),'a quarantined flyer was restored to the public flyer folder.');});
 referenced.forEach(src=>{if(path.basename(src)===n)fail('assets/flyers/flyers.json','public data references quarantined flyer '+n+'.');});
});
let redirects='';try{redirects=fs.readFileSync(path.join(root,'_redirects'),'utf8');}catch(_){}
if(!/^\/compliance\/\*\s+\S+\s+404!?/m.test(redirects))fail('_redirects','the rule that hides /compliance/* from the public (404) is missing.');

/* ---- report ---- */
if(machine.length)reviews.push({file:'compliance/image-review.json',msg:machine.length+' flyer images are machine-screened only. A person should confirm them and change their status to "approved".'});
const out=m=>console.error(m);
problems.forEach(p=>out(gh?'::error file='+p.file+'::'+p.msg:'✗ '+p.file+': '+p.msg));
reviews.forEach(p=>out(gh?'::warning file='+p.file+'::'+p.msg:'! review: '+p.file+': '+p.msg));
if(problems.length){out('\n'+problems.length+' blocking compliance problem(s). Remove or fix the wording or image. If an alcohol offer is real, it needs management approval and compliance review first; keep it out of this repository until approved.');process.exit(1);}
console.log('✓ Compliance scan passed: no prohibited promotion wording in public files, '+onDisk.length+' flyer images reviewed, quarantine intact.'+(reviews.length?' '+reviews.length+' item(s) for a person to review (see warnings).':''));
console.log('  This is an automated safety net, not legal review.');
