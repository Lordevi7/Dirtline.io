import { GHOST_SAMPLE_LIMIT } from './solo-modes.js';
const DB_NAME='dirtline.best-ghosts.v1';
export function validGhost(g) {
  return Boolean(g && Number.isFinite(g.time) && g.time>0 && g.time<3600 && typeof g.setup==='string'
    && g.setup.length<=250 && Array.isArray(g.samples) && g.samples.length>=2 && g.samples.length<=GHOST_SAMPLE_LIMIT
    && g.samples.every((p,i)=>Array.isArray(p)&&p.length===5&&p.every(Number.isFinite)&&p[0]>=0&&p[0]<=g.time+.1
      && (!i||p[0]>g.samples[i-1][0])) && g.samples[0][0]<.1 && Math.abs(g.samples.at(-1)[0]-g.time)<.1);
}
export function createGhostStore(indexed = globalThis.indexedDB) {
  let opening, connection;
  function open(){
    if(!indexed)return Promise.resolve(null);
    return opening??=new Promise(resolve=>{
      let settled=false;const finish=db=>{if(settled){db?.close();return;}settled=true;clearTimeout(timer);connection=db;resolve(db);};
      const timer=setTimeout(()=>finish(null),1500);
      try{const r=indexed.open(DB_NAME,1);r.onupgradeneeded=()=>r.result.createObjectStore('laps');r.onerror=()=>finish(null);r.onblocked=()=>finish(null);r.onsuccess=()=>finish(r.result);}catch{finish(null);}
    });
  }
  function clear() {
    connection?.close(); connection = null; opening = undefined;
    if (!indexed) return Promise.resolve(true);
    return new Promise(resolve => {
      try {
        const request = indexed.deleteDatabase(DB_NAME);
        request.onsuccess = () => resolve(true);
        request.onerror = () => resolve(false);
        request.onblocked = () => globalThis.alert?.('Close other Dirtline tabs to finish resetting the game.');
      } catch { resolve(false); }
    });
  }
  async function transaction(course,ghost){
    if(!Number.isInteger(course)||course<0||course>=12||ghost&&!validGhost(ghost))return null;
    const db=await open();if(!db)return null;
    return new Promise(resolve=>{
      let value=null,done=false;const finish=v=>{if(!done){done=true;clearTimeout(timer);resolve(v);}};
      const timer=setTimeout(()=>finish(null),1500);
      try{
        const tx=db.transaction('laps',ghost?'readwrite':'readonly'),store=tx.objectStore('laps'),r=store.get(course);
        r.onsuccess=()=>{const old=validGhost(r.result)?r.result:null;value=old;if(ghost&&(!old||ghost.time<old.time)){store.put(ghost,course);value=ghost;}};
        tx.oncomplete=()=>finish(value);tx.onerror=tx.onabort=()=>finish(null);
      }catch{finish(null);}
    });
  }
  return {get:course=>transaction(course),putBest:(course,ghost)=>transaction(course,ghost),clear};
}
