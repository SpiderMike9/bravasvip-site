/* Live store: Firebase Auth + Firestore in the existing bravas-host-board project (free Spark plan, no Storage).
   Reuses /staff/js/fb.js so there is one Firebase config and one staff gate. NOT exercised against a real project yet:
   it needs the rules in firebase/schedule.rules.txt published and a role document per person (see firebase/README-SCHEDULE.md). */
const FS='https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';
const AU='https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js';
export async function createFirebaseStore(){
 const fb=await import('/staff/js/fb.js');
 const fs=await import(FS);const au=await import(AU);
 const {db,auth}=fb;
 let current=null,role=null;
 return {
  mode:'live',
  async signIn(email,pw){return au.signInWithEmailAndPassword(auth,email,pw);},
  async signOut(){return au.signOut(auth);},
  /* resolves {state:'signedOut'|'denied'|'ready',...} every time sign-in changes */
  watch(cb){
   return fb.watchStaff({
    onSignedOut(){current=null;role=null;cb({state:'signedOut'});},
    onDenied(u){cb({state:'denied',email:u.email,why:'This account is not BRAVAS staff.'});},
    async onStaff(u){
     try{
      const r=await fs.getDoc(fs.doc(db,'scheduleRoles',u.uid));
      const rl=r.exists()?r.data().role:null;
      if(!['editor','approver','owner'].includes(rl)){cb({state:'denied',email:u.email,why:'You are staff but have not been given a scheduling role. Ask an owner.'});return;}
      current={uid:u.uid,email:u.email||''};role=rl;cb({state:'ready',user:current,role:rl});
     }catch(e){cb({state:'denied',email:u.email,why:'Could not check your scheduling role ('+(e.code||e.message)+').'});}
    },
    onError(e){cb({state:'denied',why:'Sign-in check failed: '+(e.code||e.message)});}
   });
  },
  async list(){const s=await fs.getDocs(fs.collection(db,'scheduleItems'));return s.docs.map(d=>d.data());},
  async save(item){await fs.setDoc(fs.doc(db,'scheduleItems',item.id),item);},
  async remove(id){await fs.deleteDoc(fs.doc(db,'scheduleItems',id));},
  /* ---- live publication: private snapshot history first, then the public record ---- */
  async publish(payload,by){
   const d=payload.doc,ts=ms=>fs.Timestamp.fromMillis(ms);
   const cur=await fs.getDoc(fs.doc(db,'publicEvents',d.id));const rev=(cur.exists()?cur.data().rev:0)+1;
   const pub=Object.assign({},d,{rev,publishAt:ts(d.publishAt),updatedBy:by||'',updatedAt:fs.serverTimestamp()});if(d.eventDay)pub.eventDay=ts(d.eventDay);
   await fs.setDoc(fs.doc(db,'publicHistory',d.id+'__'+rev),{id:d.id,rev,action:'publish',snapshot:JSON.stringify(Object.assign({},d,{rev})),flyer:payload.flyer?payload.flyer.dataUrl:'',by:by||'',at:Date.now()});
   if(payload.flyer)await fs.setDoc(fs.doc(db,'publicFlyers',d.id),{id:d.id,dataUrl:payload.flyer.dataUrl,publishAt:ts(d.publishAt),rev});
   else if((cur.exists()&&cur.data().hasFlyer))await fs.deleteDoc(fs.doc(db,'publicFlyers',d.id));
   await fs.setDoc(fs.doc(db,'publicEvents',d.id),pub);return rev;
  },
  async unpublish(id,by){
   const cur=await fs.getDoc(fs.doc(db,'publicEvents',id));if(!cur.exists())return;
   await fs.setDoc(fs.doc(db,'publicHistory',id+'__'+(cur.data().rev+1)),{id,rev:cur.data().rev+1,action:'withdraw',snapshot:cur.data().entry,flyer:'',by:by||'',at:Date.now()});
   await fs.deleteDoc(fs.doc(db,'publicEvents',id));try{await fs.deleteDoc(fs.doc(db,'publicFlyers',id));}catch(_){}
  },
  async publicList(){const s=await fs.getDocs(fs.collection(db,'publicEvents'));return s.docs.map(x=>{const v=x.data();return Object.assign({},v,{publishAt:v.publishAt&&v.publishAt.toMillis?v.publishAt.toMillis():v.publishAt});});},
  async history(id){const s=await fs.getDocs(fs.query(fs.collection(db,'publicHistory'),fs.where('id','==',id)));return s.docs.map(x=>x.data()).sort((a,b)=>b.rev-a.rev);},
  async rollbackTo(id,rev,by){const h=(await this.history(id)).find(x=>x.rev===rev&&x.action==='publish');if(!h)throw new Error('That version is not in the history.');
   const doc=JSON.parse(h.snapshot);delete doc.rev;return this.publish({doc,flyer:h.flyer?{id,dataUrl:h.flyer,publishAt:doc.publishAt}:null},by);},
  async audit(action,detail){try{await fs.addDoc(fs.collection(db,'scheduleAudit'),{action,uid:current.uid,email:current.email,atMs:Date.now(),at:fs.serverTimestamp(),detail:detail||''});}catch(_){}}
 };
}
