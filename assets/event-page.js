/* Event page extras: share button and "this event has passed" notice (Eastern time). */
(()=>{
 'use strict';
 const main=document.querySelector('[data-event-date]');if(!main)return;
 try{
  const today=new Intl.DateTimeFormat('en-CA',{timeZone:'America/New_York',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
  if(main.dataset.eventDate<today){const n=main.querySelector('.bcal-past');if(n)n.hidden=false;}
 }catch(_){}
 const b=main.querySelector('[data-share]');if(!b)return;
 const url=location.origin+location.pathname;
 if(navigator.share){b.hidden=false;b.addEventListener('click',()=>{navigator.share({title:b.dataset.shareTitle,url}).catch(()=>{});});}
 else if(navigator.clipboard&&navigator.clipboard.writeText){b.hidden=false;b.textContent='Copy link';b.addEventListener('click',()=>{navigator.clipboard.writeText(url).then(()=>{b.textContent='Link copied';setTimeout(()=>{b.textContent='Copy link';},2500);}).catch(()=>{});});}
})();
