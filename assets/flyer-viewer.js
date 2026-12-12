/* BRAVAS flyer viewer: opens a flyer full size in an accessible overlay, without leaving the page.
   Gallery: any element carrying data-fv-src joins one gallery (previous / next, arrow keys, swipe).
   Zoom: + / - buttons, double tap, keys + - 0. Shows the event details and a reservation button when the element carries them.
   Legacy single-image triggers (a.flyer, a.bcal-page-flyer, [data-full]) still open one image. Links work with JavaScript off. */
(function(){
 'use strict';
 var SEL='[data-fv-src],a.flyer,a.bcal-page-flyer,a.calendar-flyer-link,[data-full]';
 var box=null,img,cap,capTitle,capMeta,capWith,reserve,detail,count,prevB,nextB,stage;
 var items=[],idx=0,scale=1,baseW=0,lastKey=null,lastFocus=null,lastY=0,sx=0,sy=0,lastTap=0;
 function mk(tag,cls,text){var n=document.createElement(tag);if(cls)n.className=cls;if(text)n.textContent=text;return n;}
 function btn(cls,label,text){var b=mk('button','fv-btn '+cls,text);b.type='button';b.setAttribute('aria-label',label);return b;}
 function okUrl(u){try{var x=new URL(u,location.href);return x.protocol==='https:'||x.origin===location.origin?x.href:'';}catch(_){return '';}}
 function build(){
  box=mk('div','fv');box.hidden=true;box.setAttribute('role','dialog');box.setAttribute('aria-modal','true');box.setAttribute('aria-label','Event flyer');
  var bar=mk('div','fv-bar');count=mk('span','fv-count');
  var zo=btn('fv-zo','Zoom out','−'),zi=btn('fv-zi','Zoom in','+'),zr=btn('fv-zr','Reset zoom','Fit'),cl=btn('fv-close','Close flyer','Close ✕');
  var tools=mk('div','fv-tools');tools.append(zo,zi,zr);bar.append(count,tools,cl);
  stage=mk('div','fv-stage');img=mk('img','fv-img');stage.append(img);
  prevB=btn('fv-prev','Previous flyer','‹');nextB=btn('fv-next','Next flyer','›');
  cap=mk('div','fv-cap');capTitle=mk('h2','fv-title');capMeta=mk('p','fv-meta');capWith=mk('p','fv-with');
  var acts=mk('div','fv-acts');reserve=mk('a','fv-reserve','Reserve your seat');reserve.rel='noopener';detail=mk('a','fv-detail','Event details');acts.append(reserve,detail);
  cap.append(capTitle,capMeta,capWith,acts);
  box.append(bar,stage,prevB,nextB,cap,mk('p','fv-hint','Swipe or use ← → for more flyers · double tap to zoom · Esc to close'));
  document.body.appendChild(box);
  box.addEventListener('click',function(e){
   if(e.target.closest('.fv-close')||e.target===box||e.target===stage){close();return;}
   if(e.target.closest('.fv-prev'))go(-1);else if(e.target.closest('.fv-next'))go(1);
   else if(e.target.closest('.fv-zi'))zoom(scale+.5);else if(e.target.closest('.fv-zo'))zoom(scale-.5);else if(e.target.closest('.fv-zr'))zoom(1);
  });
  img.addEventListener('dblclick',function(){zoom(scale>1?1:2.5);});
  img.addEventListener('load',function(){baseW=0;measure();});
  stage.addEventListener('touchstart',function(e){if(e.touches.length===1){sx=e.touches[0].clientX;sy=e.touches[0].clientY;}},{passive:true});
  stage.addEventListener('touchend',function(e){
   var t=e.changedTouches[0];if(!t)return;var dx=t.clientX-sx,dy=t.clientY-sy,now=Date.now();
   if(Math.abs(dx)<12&&Math.abs(dy)<12){if(now-lastTap<320){zoom(scale>1?1:2.5);lastTap=0;}else lastTap=now;return;}
   if(scale===1&&Math.abs(dx)>50&&Math.abs(dx)>Math.abs(dy)*1.5)go(dx<0?1:-1);
  },{passive:true});
  box.addEventListener('keydown',function(e){
   if(e.key==='Escape'){close();}
   else if(e.key==='ArrowLeft'){e.preventDefault();go(-1);}
   else if(e.key==='ArrowRight'){e.preventDefault();go(1);}
   else if(e.key==='+'||e.key==='='){e.preventDefault();zoom(scale+.5);}
   else if(e.key==='-'){e.preventDefault();zoom(scale-.5);}
   else if(e.key==='0'){e.preventDefault();zoom(1);}
   else if(e.key==='Tab'){
    var f=[].slice.call(box.querySelectorAll('button:not([hidden]):not([disabled]),a[href]:not([hidden])')).filter(function(n){return n.getClientRects().length;});
    if(!f.length)return;var first=f[0],last=f[f.length-1];
    if(e.shiftKey&&document.activeElement===first){e.preventDefault();last.focus();}
    else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first.focus();}
   }
  });
 }
 function measure(){if(!baseW&&scale===1&&img.clientWidth)baseW=img.clientWidth;}
 function zoom(s){
  s=Math.max(1,Math.min(4,Math.round(s*2)/2));scale=s;measure();
  if(s===1){img.style.maxWidth='';img.style.maxHeight='';img.style.width='';stage.classList.remove('is-zoomed');}
  else{img.style.maxWidth='none';img.style.maxHeight='none';img.style.width=Math.round((baseW||img.clientWidth||300)*s)+'px';stage.classList.add('is-zoomed');}
  if(s===1){stage.scrollLeft=0;stage.scrollTop=0;}
 }
 function show(i){
  var it=items[i];if(!it)return;idx=i;scale=1;baseW=0;img.style.maxWidth='';img.style.maxHeight='';img.style.width='';stage.classList.remove('is-zoomed');
  img.alt=it.alt||it.title||'BRAVAS flyer';img.src=it.src;
  capTitle.textContent=it.title||'';capTitle.hidden=!it.title;
  var meta=[it.date,it.time].filter(Boolean).join(' · ');capMeta.textContent=meta;capMeta.hidden=!meta;
  capWith.textContent=it.with?('With '+it.with):'';capWith.hidden=!it.with;
  var r=okUrl(it.reserve);reserve.hidden=!r;if(r)reserve.href=r;
  var d=okUrl(it.page);detail.hidden=!d;if(d)detail.href=d;
  count.textContent=items.length>1?(i+1)+' of '+items.length:'';
  prevB.hidden=nextB.hidden=items.length<2;
  stage.scrollLeft=0;stage.scrollTop=0;
 }
 function go(d){if(items.length<2)return;show((idx+d+items.length)%items.length);}
 function read(n){
  var d=n.dataset||{};
  if(d.fvSrc)return{key:d.fvKey||d.fvSrc,src:d.fvSrc,alt:d.fvAlt,title:d.fvTitle,date:d.fvDate,time:d.fvTime,with:d.fvWith,reserve:d.fvReserve,page:d.fvPage};
  return null;
 }
 function visible(n){return n.getClientRects().length>0&&!n.closest('[hidden]');}
 function gallery(){
  var seen={},out=[];
  [].slice.call(document.querySelectorAll('[data-fv-src]')).forEach(function(n){
   if(!visible(n))return;var r=read(n);if(!r||!/\.(webp|jpe?g|png)(\?|$)/i.test(r.src)&&r.src.indexOf('/img/')<0)return;
   if(seen[r.key])return;seen[r.key]=1;out.push(r);
  });
  return out;
 }
 function open(list,start,key){
  if(!box)build();
  items=list;lastKey=key||null;lastFocus=document.activeElement;lastY=window.pageYOffset;
  box.hidden=false;document.documentElement.classList.add('fv-open');
  show(start);box.querySelector('.fv-close').focus();
 }
 function close(){
  if(!box||box.hidden)return;
  box.hidden=true;document.documentElement.classList.remove('fv-open');img.removeAttribute('src');
  var back=lastFocus&&document.contains(lastFocus)?lastFocus:(lastKey?document.querySelector('[data-fv-key="'+lastKey.replace(/"/g,'')+'"]'):null);
  if(back&&back.focus)back.focus({preventScroll:true});
  window.scrollTo(window.pageXOffset,lastY);
 }
 function legacy(n){
  if(n.matches('[data-full]'))return{src:n.getAttribute('data-full'),alt:n.getAttribute('alt')||(n.querySelector('img')&&n.querySelector('img').alt)||''};
  var href=n.getAttribute('href')||'';if(!/\.(webp|jpe?g|png)(\?|$)/i.test(href))return null;
  var im=n.querySelector('img');return{src:href,alt:im?im.alt:n.getAttribute('aria-label')||''};
 }
 function activate(n,e){
  var g=n.closest('[data-fv-src]');
  if(g){
   var list=gallery(),r=read(g),i=-1;
   list.forEach(function(x,k){if(x.key===r.key)i=k;});
   if(i<0){list.push(r);i=list.length-1;}
   e.preventDefault();open(list,i,r.key);return true;
  }
  var one=legacy(n);if(!one)return false;
  e.preventDefault();open([{key:one.src,src:one.src,alt:one.alt,title:one.alt}],0,null);return true;
 }
 document.addEventListener('click',function(e){
  if(e.defaultPrevented||e.button>0||e.metaKey||e.ctrlKey||e.shiftKey)return;
  var n=e.target.closest&&e.target.closest(SEL);if(!n||(box&&box.contains(n)))return;
  activate(n,e);
 });
 document.addEventListener('keydown',function(e){
  if((e.key==='Enter'||e.key===' ')&&e.target.matches&&e.target.matches('[data-full]')){activate(e.target,e);}
 });
})();
