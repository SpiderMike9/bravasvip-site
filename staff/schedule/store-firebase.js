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
  async audit(action,detail){try{await fs.addDoc(fs.collection(db,'scheduleAudit'),{action,uid:current.uid,email:current.email,atMs:Date.now(),at:fs.serverTimestamp(),detail:detail||''});}catch(_){}}
 };
}
