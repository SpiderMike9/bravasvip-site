/* BRAVAS flyer viewer: opens any flyer full size in an accessible overlay with a close button.
   Works by event delegation so it covers the calendar, the daily flyer player and event pages. Links still work with JavaScript off. */
(function(){
 'use strict';
 var SEL='a.flyer,a.bcal-page-flyer,a.calendar-flyer-link,[data-full]';
 var box=null,lastFocus=null;
 function build(){
  box=document.createElement('div');box.className='fv';box.hidden=true;box.setAttribute('role','dialog');box.setAttribute('aria-modal','true');box.setAttribute('aria-label','Flyer');
  box.innerHTML='<button type="button" class="fv-close" aria-label="Close flyer">Close ✕</button><div class="fv-stage"><img class="fv-img" alt=""></div><p class="fv-hint">Pinch to zoom · tap outside or press Esc to close</p>';
  document.body.appendChild(box);
  box.addEventListener('click',function(e){if(e.target.closest('.fv-close')||e.target===box||e.target.classList.contains('fv-stage'))close();});
  box.addEventListener('keydown',function(e){if(e.key==='Tab'){e.preventDefault();box.querySelector('.fv-close').focus();}});
 }
 function open(src,alt){
  if(!box)build();
  var im=box.querySelector('.fv-img');im.alt=alt||'Flyer';im.src=src;
  lastFocus=document.activeElement;box.hidden=false;document.documentElement.classList.add('fv-open');
  box.querySelector('.fv-close').focus();
 }
 function close(){if(!box||box.hidden)return;box.hidden=true;document.documentElement.classList.remove('fv-open');box.querySelector('.fv-img').removeAttribute('src');if(lastFocus&&lastFocus.focus)lastFocus.focus();}
 function target(t){
  var n=t.closest(SEL);if(!n)return null;
  if(n.matches('[data-full]'))return{src:n.getAttribute('data-full'),alt:n.getAttribute('alt')||(n.querySelector('img')&&n.querySelector('img').alt)||''};
  var href=n.getAttribute('href')||'';if(!/\.(webp|jpe?g|png)(\?|$)/i.test(href))return null;
  var im=n.querySelector('img');return{src:href,alt:im?im.alt:n.getAttribute('aria-label')||''};
 }
 document.addEventListener('click',function(e){
  if(e.defaultPrevented||e.button>0||e.metaKey||e.ctrlKey||e.shiftKey)return;
  var r=target(e.target);if(!r)return;e.preventDefault();open(r.src,r.alt);
 });
 document.addEventListener('keydown',function(e){
  if(e.key==='Escape')close();
  if((e.key==='Enter'||e.key===' ')&&e.target.matches&&e.target.matches('[data-full]')){var r=target(e.target);if(r){e.preventDefault();open(r.src,r.alt);}}
 });
})();
