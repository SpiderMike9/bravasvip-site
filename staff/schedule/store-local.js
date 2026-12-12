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
  async list(){return Object.values(read());},
  async save(item){const o=read();o[item.id]=item;write(o);},
  async remove(id){const o=read();delete o[id];write(o);},
  async audit(){},
  async signOut(){}
 };
}
