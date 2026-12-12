/* Demo store: browser localStorage only. Disabled on bravasvip.com. Never holds real bookings. */
const KEY='bravas-schedule-demo-v1';
export function createLocalStore(){
 const read=()=>{try{return JSON.parse(localStorage.getItem(KEY))||{};}catch(_){return {};}};
 const write=o=>{try{localStorage.setItem(KEY,JSON.stringify(o));}catch(e){throw new Error('Browser storage is full or blocked.');}};
 let role=sessionStorage.getItem('bravas-demo-role')||'owner';
 const user={uid:'demo-'+role,email:'demo-'+role+'@local'};
 return {
  mode:'demo',
  async init(){return {user:{uid:'demo-'+role,email:'demo-'+role+'@local'},role};},
  setRole(r){role=r;sessionStorage.setItem('bravas-demo-role',r);},
  getRole:()=>role,
  async list(){return Object.values(read()).filter(x=>x&&x.approval);},
  async save(item){const o=read();o[item.id]=item;write(o);},
  async remove(id){const o=read();delete o[id];write(o);},
  async audit(){},
  /* live-publication simulation (browser only): public records, flyers and history */
  async publish(payload,by){const o=read();o.__pub=o.__pub||{};o.__hist=o.__hist||[];const cur=o.__pub[payload.doc.id];const rev=(cur?cur.doc.rev:0)+1;
   const rec={doc:Object.assign({},payload.doc,{rev}),flyer:payload.flyer};o.__pub[payload.doc.id]=rec;
   o.__hist.push({id:payload.doc.id,rev,action:'publish',snapshot:JSON.stringify(rec.doc),flyer:payload.flyer?payload.flyer.dataUrl:'',by,at:Date.now()});write(o);return rev;},
  async unpublish(id,by){const o=read();o.__pub=o.__pub||{};o.__hist=o.__hist||[];const cur=o.__pub[id];if(!cur)return;delete o.__pub[id];
   o.__hist.push({id,rev:cur.doc.rev+1,action:'withdraw',snapshot:JSON.stringify(cur.doc),flyer:'',by,at:Date.now()});write(o);},
  async publicList(){const o=read();return Object.values(o.__pub||{}).map(r=>r.doc);},
  async history(id){const o=read();return (o.__hist||[]).filter(h=>h.id===id).sort((a,b)=>b.rev-a.rev);},
  async rollbackTo(id,rev,by){const o=read();const h=(o.__hist||[]).find(x=>x.id===id&&x.rev===rev&&x.action==='publish');if(!h)throw new Error('That version is not in the history.');
   const doc=JSON.parse(h.snapshot);const flyer=h.flyer?{id,dataUrl:h.flyer,publishAt:doc.publishAt}:null;return this.publish({doc,flyer},by);},
  async signOut(){}
 };
}
