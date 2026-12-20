import fs from 'node:fs';
import crypto from 'node:crypto';
// Windows readers/scanners can briefly deny replacement. Retry rename itself;
// never delete the destination or fall back to a non-atomic copy.
export function replaceFileAtomic(temp,target,{rename=fs.renameSync,sleep=ms=>Atomics.wait(new Int32Array(new SharedArrayBuffer(4)),0,0,ms)}={}){
 for(let attempt=0;;attempt++)try{return rename(temp,target);}catch(e){
  if(!['EPERM','EBUSY','EACCES'].includes(e.code)||attempt===4)throw e;
  sleep(50*2**attempt);
 }
}
// One lock protocol for the authoritative queue's shared views and Claude's ATS imports.
export function acquireFileLock(file,{timeoutMs=15000}={}){
 const end=Date.now()+timeoutMs,token=crypto.randomUUID();
 for(;;){
  try{const fd=fs.openSync(file,'wx');fs.writeFileSync(fd,JSON.stringify({pid:process.pid,token,at:new Date().toISOString()}));fs.closeSync(fd);
   return ()=>{try{const v=JSON.parse(fs.readFileSync(file,'utf8'));if(v.token===token)fs.unlinkSync(file);}catch{}};
  }catch(e){if(e.code!=='EEXIST')throw e;}
  try{const v=JSON.parse(fs.readFileSync(file,'utf8'));if(Number.isInteger(v.pid)){try{process.kill(v.pid,0);}catch(e){if(e.code==='ESRCH'){fs.unlinkSync(file);continue;}}}}catch{}
  if(Date.now()>=end)throw Error('Shared database lock busy: '+file);
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)),0,0,100);
 }
}
// Await contention without blocking the event loop that may need to release a lease.
// Use the same owner/token protocol as synchronous importers; never steal a live lock.
export async function acquireFileLockAsync(file,{timeoutMs=60000,pollMs=100}={}){
 if(!Number.isFinite(timeoutMs)||timeoutMs<0||timeoutMs>120000)throw Error('Invalid lock timeout');
 const until=Date.now()+timeoutMs;
 for(;;){try{return acquireFileLock(file,{timeoutMs:0});}catch(e){if(!e.message.startsWith('Shared database lock busy:'))throw e;}
  if(Date.now()>=until)throw Error('Shared database lock busy: '+file);
  await new Promise(resolve=>setTimeout(resolve,Math.min(pollMs,Math.max(1,until-Date.now()))));
 }
}
