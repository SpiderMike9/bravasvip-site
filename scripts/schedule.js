#!/usr/bin/env node
/* BRAVAS scheduling workflow (internal). Keeps tentative bookings in a PRIVATE file that is never committed,
   and publishes only confirmed events into the public assets/flyers/flyers.json.
   Private file: ./private/schedule.private.json (git-ignored) or $BRAVAS_PRIVATE_SCHEDULE.
   Run with no arguments for help. Nothing here deploys anything or touches payments, ticketing or automations. */
'use strict';
const fs=require('fs'),path=require('path');
const S=require('../assets/bravas-schedule.js');
const root=path.join(__dirname,'..');
const PRIV=process.env.BRAVAS_PRIVATE_SCHEDULE||path.join(root,'private/schedule.private.json');
const PUB=path.join(root,'assets/flyers/flyers.json');
const reg=JSON.parse(fs.readFileSync(path.join(root,'assets/artists/artists.json'),'utf8'));
const ARTISTS=S.artistMap(reg);
const exists=src=>fs.existsSync(path.join(root,src));
const die=m=>{console.error('✗ '+m);process.exit(1);};
const load=()=>fs.existsSync(PRIV)?JSON.parse(fs.readFileSync(PRIV,'utf8')):{entries:[]};
const save=d=>{fs.mkdirSync(path.dirname(PRIV),{recursive:true});fs.writeFileSync(PRIV,JSON.stringify(d,null,2)+'\n');};
function opts(a){const o={_:[]};for(let i=0;i<a.length;i++){if(a[i].startsWith('--')){o[a[i].slice(2)]=a[i+1]!==undefined&&!a[i+1].startsWith('--')?a[++i]:true;}else o._.push(a[i]);}return o;}
const find=(d,id)=>d.entries.find(e=>e.id===id)||die('no entry with id "'+id+'". Run: agenda');
const [cmd,...rest]=process.argv.slice(2);const o=opts(rest);
const ids=s=>String(s||'').split(',').map(x=>x.trim()).filter(Boolean);
function checkArtists(list){list.forEach(a=>{if(!ARTISTS[a])die('artist "'+a+'" is not in the artist library (assets/artists/artists.json). Register them once there first.');});}

const cmds={
 add(){
  if(!o.date||!S.isRealDate(o.date))die('--date YYYY-MM-DD is required.');if(!o.title)die('--title is required.');
  const d=load();const id=o.id||S.slugify(o.date+'-'+o.title);if(d.entries.some(e=>e.id===id))die('id "'+id+'" already exists. Pass --id to choose another.');
  const e={id,date:o.date,title:o.title,bookingStatus:o.status||'tentative',status:'DRAFT',ticketing:'not_available'};
  if(o.artist){e.artists=ids(o.artist);checkArtists(e.artists);}
  if(o.category){if(!S.CATEGORIES.includes(o.category))die('category must be one of '+S.CATEGORIES.join(', '));e.category=o.category;}
  if(o.lead)e.lead=o.lead;if(o.publishOn){if(!S.isRealDate(o.publishOn))die('--publishOn must be a real date.');e.publishOn=o.publishOn;}
  if(o.additional)e.additional=true;
  if(!S.BOOKING.includes(e.bookingStatus))die('--status must be one of '+S.BOOKING.join(', '));
  d.entries.push(e);save(d);console.log('✓ added '+id+' (private, '+e.bookingStatus+'). Nothing is public yet.');
 },
 agenda(){
  const d=load();const by={};d.entries.forEach(e=>(by[e.date]=by[e.date]||[]).push(e));
  Object.keys(by).sort().forEach(date=>{
   const conflict=by[date].filter(e=>!['cancelled','rescheduled'].includes(e.bookingStatus)&&!e.additional).length>1;
   by[date].forEach(e=>console.log(date+'  '+(e.bookingStatus||'').padEnd(11)+(e.status||'').padEnd(10)+e.id+' · '+e.title+(e.artists?' · '+e.artists.join(','):'')+(e.flyer?' · flyer:'+e.flyer.status:'')+(conflict?'   ⚠ CONFLICT: several events on this date (use --additional if intended)':'')));
  });
  if(!d.entries.length)console.log('No private entries yet. Add one with: node scripts/schedule.js add --date 2027-03-04 --title "..." [--artist dj-ike]');
 },
 confirm(){const d=load();const e=find(d,rest[0]);e.bookingStatus='confirmed';save(d);console.log('✓ '+e.id+' is confirmed (still private until you run publish).');},
 cancel(){const d=load();const e=find(d,rest[0]);e.bookingStatus='cancelled';save(d);console.log('✓ '+e.id+' cancelled. Run publish to take it off the public calendar.');},
 reschedule(){const d=load();const e=find(d,rest[0]);const to=rest[1];if(!S.isRealDate(to))die('give the new date: reschedule <id> YYYY-MM-DD');
  const n=Object.assign({},e,{id:S.slugify(to+'-'+e.title),date:to,bookingStatus:'confirmed',status:'DRAFT',publishOn:undefined});
  e.bookingStatus='rescheduled';e.rescheduledTo=to;d.entries.push(n);save(d);console.log('✓ '+e.id+' marked rescheduled; new entry '+n.id+' created (private).');},
 substitute(){const d=load();const e=find(d,rest[0]);const a=ids(rest[1]);if(!a.length)die('substitute <id> <artist-id[,..]>');checkArtists(a);e.artists=a;save(d);console.log('✓ '+e.id+' now features '+a.join(', ')+'.');},
 archive(){const d=load();const e=find(d,rest[0]);e.status='ARCHIVED';save(d);console.log('✓ archived '+e.id+'.');},
 'attach-flyer'(){const d=load();const e=find(d,rest[0]);const src=rest[1];
  if(!S.safeMedia(src)||!exists(src))die('flyer file must exist under /assets/flyers/ or /assets/artists/ in the repo: '+src);
  if(e.flyer)(e.flyer.previous=e.flyer.previous||[]).push({src:e.flyer.src,status:e.flyer.status});
  e.flyer={src,status:'pending',previous:(e.flyer&&e.flyer.previous)||[]};save(d);console.log('✓ attached as PENDING (not shown publicly). Preview it, then: approve-flyer '+e.id);},
 'approve-flyer'(){const d=load();const e=find(d,rest[0]);if(!e.flyer)die('no flyer attached.');e.flyer.status='approved';save(d);console.log('✓ flyer approved for '+e.id+'. Run publish to make it live.');},
 'withdraw-flyer'(){const d=load();const e=find(d,rest[0]);if(!e.flyer)die('no flyer attached.');e.flyer.status='withdrawn';save(d);console.log('✓ flyer withdrawn; the event returns to its evergreen artist artwork or the branded card. Run publish.');},
 'rollback-flyer'(){const d=load();const e=find(d,rest[0]);const p=e.flyer&&e.flyer.previous&&e.flyer.previous.pop();if(!p)die('no earlier flyer kept.');e.flyer.src=p.src;e.flyer.status='pending';save(d);console.log('✓ restored previous artwork as PENDING; approve-flyer to show it.');},
 publish(){
  const d=load();const pub=JSON.parse(fs.readFileSync(PUB,'utf8'));let n=0;
  d.entries.forEach(e=>{
   if(e.bookingStatus==='tentative'||e.status==='ARCHIVED'&&!pub.flyers.some(x=>x.id===e.id))return;
   const out=JSON.parse(JSON.stringify(e));
   if(out.publishOn&&out.publishOn>S.easternNow(Date.now()).date)out.status='SCHEDULED';else out.status='PUBLISHED';
   if(out.flyer&&out.flyer.status!=='approved'){delete out.flyer;}
   const i=pub.flyers.findIndex(x=>x.id===out.id);if(i>=0)pub.flyers[i]=out;else pub.flyers.push(out);n++;
  });
  pub.flyers.sort((a,b)=>a.date<b.date?-1:a.date>b.date?1:0);
  const {errors}=S.validate(pub,{assetExists:exists,artists:ARTISTS,publicFeed:true});
  if(errors.length){errors.forEach(m=>console.error('✗ '+m));die('not written: fix the problems above.');}
  fs.writeFileSync(PUB,JSON.stringify(pub,null,2)+'\n');
  console.log('✓ '+n+' confirmed entr'+(n===1?'y':'ies')+' written to assets/flyers/flyers.json. Next: node scripts/build-event-pages.js, review, commit to a branch. Tentative bookings were NOT copied.');
 }
};
if(!cmd||!cmds[cmd]){console.log(`BRAVAS scheduling (private file: ${path.relative(root,PRIV)})
  add --date D --title T [--artist dj-ike] [--category dj] [--status tentative|confirmed] [--publishOn D] [--additional]
  agenda                      private agenda with conflicts
  confirm|cancel|archive <id>
  reschedule <id> <newDate>   substitute <id> <artist[,..]>
  attach-flyer <id> <path>    approve-flyer|withdraw-flyer|rollback-flyer <id>
  publish                     copy CONFIRMED entries into the public feed (validated; never tentative)`);process.exit(cmd?1:0);}
cmds[cmd]();
