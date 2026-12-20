// Bounded-memory JSON staging for the large authoritative state and catalogue.
import fs from 'node:fs';
import path from 'node:path';
export function writeJsonBounded(file,value){
 fs.mkdirSync(path.dirname(file),{recursive:true});const fd=fs.openSync(file,'w'),chunks=[],ancestors=new Set();let size=0;
 const flush=()=>{if(!chunks.length)return;const b=Buffer.from(chunks.join(''),'utf8');let at=0;while(at<b.length)at+=fs.writeSync(fd,b,at,b.length-at);chunks.length=0;size=0;};
 const emit=s=>{chunks.push(s);size+=s.length;if(size>=262144)flush();};
 function visit(v){
  if(v===null||typeof v!=='object'){emit(JSON.stringify(v)??'null');return;}
  if(ancestors.has(v))throw Error('Circular JSON staging value');ancestors.add(v);
  if(Array.isArray(v)){emit('[');for(let i=0;i<v.length;i++){if(i)emit(',');visit(v[i]);}emit(']');}
  else {emit('{');let first=true;for(const k of Object.keys(v)){if(['undefined','function','symbol'].includes(typeof v[k]))continue;if(!first)emit(',');first=false;emit(JSON.stringify(k));emit(':');visit(v[k]);}emit('}');}
  ancestors.delete(v);
 }
 try{visit(value);emit('\n');flush();}finally{fs.closeSync(fd);}
}
