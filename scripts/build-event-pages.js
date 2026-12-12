#!/usr/bin/env node
/* Builds one shareable page per published event: /events/<slug>/index.html (real URL, real title and
   social-preview tags, readable without JavaScript). Source of truth: assets/flyers/flyers.json.
   Run: node scripts/build-event-pages.js          (write pages + sitemap)
        node scripts/build-event-pages.js --check  (exit 1 if committed pages are out of date) */
'use strict';
const fs=require('fs'),path=require('path');
const S=require('../assets/bravas-schedule.js');
const root=path.join(__dirname,'..');
const SITE='https://bravasvip.com';
const esc=t=>String(t).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
const long=new Intl.DateTimeFormat('en-US',{timeZone:'UTC',weekday:'long',month:'long',day:'numeric',year:'numeric'});
const asDate=d=>new Date(d+'T12:00:00Z');

function shell(){
 const src=fs.readFileSync(path.join(root,'events/index.html'),'utf8');
 const head=src.slice(src.indexOf('<header class="mast">'),src.indexOf('</header>')+9);
 const foot=src.slice(src.indexOf('<div class="mobile-actions">'),src.indexOf('</footer>')+9);
 if(!head||!foot)throw new Error('Could not read header/footer from events/index.html');
 return {head,foot};
}
function page(ev,sh){
 const url=SITE+'/events/'+ev.slug+'/';
 const when=long.format(asDate(ev.date));
 const desc=(ev.lead||ev.title+' at BRAVAS in downtown Wilson, NC.').replace(/\s+/g,' ');
 const meta=desc.length>155?desc.slice(0,152).replace(/\s+\S*$/,'')+'…':desc;
 const img=ev.src?SITE+ev.src:SITE+'/assets/brand-room.jpg';
 const ld={'@context':'https://schema.org','@type':'Event',name:ev.title,startDate:ev.startsAt||ev.date,
  eventStatus:'https://schema.org/EventScheduled',eventAttendanceMode:'https://schema.org/OfflineEventAttendanceMode',
  location:{'@type':'Place',name:'BRAVAS',address:{'@type':'PostalAddress',streetAddress:'113-A Goldsboro St.',addressLocality:'Wilson',addressRegion:'NC',addressCountry:'US'}},
  description:ev.lead||undefined,image:ev.src?[SITE+ev.src]:undefined,url:url};
 if(ev.endsAt)ld.endDate=ev.endsAt;
 if(ev.performers.length)ld.performer=ev.performers.map(n=>({'@type':'Person',name:n}));
 const facts=S.facts(ev);
 const monthLink='/events/?month='+ev.date.slice(0,7)+'&date='+ev.date+'#calendar';
 const dl=facts.length?'<dl class="bcal-facts bcal-facts--page">'+facts.map(r=>'<dt>'+esc(r[0])+'</dt><dd>'+esc(r[1])+'</dd>').join('')+'</dl>':'';
 const cat=ev.category?'<span class="bcal-badge bcal-badge--'+ev.category+'">'+esc(S.CATEGORY_LABELS[ev.category])+'</span>':'';
 const art=ev.media&&ev.media.src?ev.media:null;
 const flyer=art?'<a class="bcal-page-flyer" href="'+esc(art.src)+'" target="_blank" rel="noopener"><img src="'+esc(art.src)+'" alt="'+esc(art.alt||ev.alt||ev.title)+'" width="1122" height="1402" decoding="async"></a>':'<div class="bcal-brandcard bcal-brandcard--page" role="img" aria-label="BRAVAS event"><span>BRAVAS</span><small>Wilson, NC</small></div>';
 return '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><meta name="theme-color" content="#171014">'
 +'<title>'+esc(ev.title)+' | BRAVAS · Wilson, NC</title><meta name="description" content="'+esc(meta)+'"><link rel="canonical" href="'+url+'">'
 +'<meta property="og:title" content="'+esc(ev.title)+' | BRAVAS"><meta property="og:description" content="'+esc(meta)+'"><meta property="og:type" content="website"><meta property="og:url" content="'+url+'"><meta property="og:image" content="'+esc(img)+'"><meta name="twitter:card" content="summary_large_image">'
 +'<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin><link href="https://fonts.googleapis.com/css2?family=Cormorant+Garamond:ital,wght@0,400;0,500;0,600;1,400;1,500&family=Manrope:wght@400;500;600;700&display=swap" rel="stylesheet">'
 +'<link rel="stylesheet" href="/assets/editorial.css"><link rel="stylesheet" href="/assets/visual.css"><link rel="stylesheet" href="/assets/calendar.css">'
 +'<script type="application/ld+json">'+JSON.stringify(ld).replace(/</g,'\\u003c')+'</script></head><body>'
 +'<a class="skip-link" href="#main-content">Skip to content</a>'+sh.head
 +'<main id="main-content" class="wrap detail-page bcal-eventpage" data-event-date="'+ev.date+'">'
 +'<p class="eyebrow"><a href="'+monthLink+'">← ENTERTAINMENT CALENDAR</a></p>'
 +'<p class="bcal-page-date">'+esc(when.toUpperCase())+'</p><p class="bcal-past" hidden>This event has passed. See the calendar for what\'s next.</p>'
 +'<h1>'+esc(ev.title)+'</h1>'+cat
 +(ev.performers.length?'<p class="bcal-page-with">With '+esc(ev.performers.join(' & '))+'</p>':'')
 +(ev.lead?'<p class="deck">'+esc(ev.lead)+'</p>':'')+dl+flyer
 +'<div class="bcal-actions bcal-actions--page"><a class="bcal-btn" href="'+esc(ev.reserve)+'">Reserve your seat ↗</a><a class="bcal-link" href="'+monthLink+'">View on the calendar</a><a class="bcal-link" href="/events/'+ev.slug+'/event.ics" download>Add to calendar</a><button type="button" class="bcal-link bcal-sharebtn" data-share data-share-title="'+esc(ev.title)+'" hidden>Share this event</button></div>'
 +'<p class="bcal-fine">Reservations are subject to confirmation and capacity. Share link: <a href="'+url+'">'+url+'</a></p>'
 +'</main>'+sh.foot+'<script src="/assets/motion.js" defer></script><script src="/assets/event-page.js" defer></script><script src="/assets/flyer-viewer.js" defer></script></body></html>\n';
}
function build(){
 const data=JSON.parse(fs.readFileSync(path.join(root,'assets/flyers/flyers.json'),'utf8'));
 const reg=JSON.parse(fs.readFileSync(path.join(root,'assets/artists/artists.json'),'utf8'));const sched=S.compile(data,{artists:S.artistMap(reg)});const sh=shell();const out={};
 const slugs=Object.keys(sched.bySlug).concat(S.ruleSlugs(sched,sched.rules.reduce((m,r)=>r.from&&r.from<m?r.from:m,'2026-12-01'),730)).sort();
 slugs.forEach(slug=>{const ev=S.eventBySlug(sched,slug);if(ev&&ev.open){out['events/'+slug+'/index.html']=page(ev,sh);out['events/'+slug+'/event.ics']=S.icsFor(ev);}});
 /* sitemap: keep hand-maintained entries, replace generated event URLs */
 const sm=fs.readFileSync(path.join(root,'sitemap.xml'),'utf8').replace(/<url><loc>https:\/\/bravasvip\.com\/events\/[a-z0-9-]+\/<\/loc><\/url>/g,'');
 const urls=Object.keys(out).filter(f=>f.endsWith('index.html')).map(f=>'<url><loc>'+SITE+'/'+f.replace('index.html','')+'</loc></url>').join('');
 out['sitemap.xml']=sm.replace('</urlset>',urls+'</urlset>');
 return out;
}
module.exports={build};
if(require.main===module){
 const check=process.argv.includes('--check');const out=build();let stale=[];
 const gen=Object.keys(out).filter(f=>f!=='sitemap.xml');
 gen.concat(['sitemap.xml']).forEach(f=>{const p=path.join(root,f);const cur=fs.existsSync(p)?fs.readFileSync(p,'utf8'):null;if(cur!==out[f])stale.push(f);});
 /* generated folders no longer backed by a published event are stale too */
 const eventsDir=path.join(root,'events');
 fs.readdirSync(eventsDir,{withFileTypes:true}).filter(d=>d.isDirectory()).forEach(d=>{if(!out['events/'+d.name+'/index.html'])stale.push('events/'+d.name+'/ (no matching published event)');});
 if(check){
  if(stale.length){console.error('✗ Event pages are out of date: '+stale.join(', ')+'\nRun: node scripts/build-event-pages.js');process.exit(1);}
  console.log('✓ '+gen.length+' event pages are up to date.');
 }else{
  gen.concat(['sitemap.xml']).forEach(f=>{const p=path.join(root,f);fs.mkdirSync(path.dirname(p),{recursive:true});fs.writeFileSync(p,out[f]);});
  console.log('Wrote '+gen.length+' event pages and sitemap.xml.');
 }
}
