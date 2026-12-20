import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import {acquireFileLockAsync,replaceFileAtomic} from '../core/shared-lock.mjs';
import {writeJsonBounded} from '../core/json-stream.mjs';
export const read=p=>JSON.parse(fs.readFileSync(p,'utf8').replace(/^\uFEFF/,''));
export const hash=v=>crypto.createHash('sha256').update(typeof v==='string'||Buffer.isBuffer(v)?v:JSON.stringify(v)).digest('hex');
export const save=(file,v)=>{fs.mkdirSync(path.dirname(file),{recursive:true});const tmp=file+'.'+process.pid+'.tmp';writeJsonBounded(tmp,v);replaceFileAtomic(tmp,file);};
export function confined(base,relative){if(typeof relative!=='string'||!relative||path.isAbsolute(relative)||relative.split(/[\\/]/).includes('..'))throw Error('Use a private-workspace relative path');const target=path.resolve(base,relative),root=fs.realpathSync(base);let existing=target;while(!fs.existsSync(existing))existing=path.dirname(existing);const physical=fs.realpathSync(existing);if(physical!==root&&!physical.startsWith(root+path.sep))throw Error('Path leaves private workspace');return target;}
export const jobHash=j=>hash([j.company,j.role,j.officialUrl,j.requisitionId,j.description,j.location,j.deadline]);
export function profile(base,permission){const p=read(path.join(base,'profile.json'));if(p.confirmed!==true)throw Error('Confirm the new user profile before this operation');if(permission&&p.permissions?.[permission]!==true)throw Error('User permission required: '+permission);return p;}
export function currentJob(base,id,{ready=false}={}){const q=read(path.join(base,'queue.json')),j=q.vacancies.find(j=>j.id===id);if(!j)throw Error('Unknown vacancy ID');if(ready&&(j.status!=='READY'||!j.preparation_allowed||j.review?.job_hash!==jobHash(j)||j.review?.profile_hash!==hash(read(path.join(base,'profile.json')))))throw Error('A current READY review is required');return j;}
export async function updateQueue(base,fn){const release=await acquireFileLockAsync(path.join(base,'queue.lock'));try{const q=read(path.join(base,'queue.json')),result=fn(q);q.updated_at=new Date().toISOString();save(path.join(base,'queue.json'),q);return result;}finally{release();}}
