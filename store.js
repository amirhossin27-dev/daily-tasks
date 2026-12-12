const connection = new Promise((resolve,reject)=>{
  const req=indexedDB.open('daily-tasks-v1',1);
  req.onupgradeneeded=()=>req.result.createObjectStore('tasks',{keyPath:'id'});
  req.onsuccess=()=>resolve(req.result);
  req.onerror=()=>reject(req.error);
});
export async function all() {
  const db=await connection;
  return new Promise((resolve,reject)=>{
    const r=db.transaction('tasks').objectStore('tasks').getAll();
    r.onsuccess=()=>resolve(r.result); r.onerror=()=>reject(r.error);
  });
}
export async function update(id,change) {
  const db=await connection;
  return new Promise((resolve,reject)=>{
    const tx=db.transaction('tasks','readwrite'), store=tx.objectStore('tasks'), get=store.get(id);
    let next;
    get.onsuccess=()=>{
      next=change(get.result);
      if(next===null) store.delete(id);
      else if(next!==undefined) store.put(next);
    };
    tx.oncomplete=()=>resolve(next); tx.onabort=()=>reject(tx.error);
  });
}
export async function putAll(rows) {
  const db=await connection;
  return new Promise((resolve,reject)=>{
    const tx=db.transaction('tasks','readwrite'), store=tx.objectStore('tasks');
    for(const row of rows) store.put(row);
    tx.oncomplete=()=>resolve(rows.length); tx.onabort=()=>reject(tx.error);
  });
}
