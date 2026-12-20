import fs from 'node:fs';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {read,profile,currentJob,jobHash,hash,confined,save} from './state.mjs';
const builder=fileURLToPath(new URL('../tools/documents.py',import.meta.url));
export function prepareDocuments(base,planPath,{render=true,python=process.env.BRIDGE_PYTHON??'python'}={}){
 const p=profile(base,'document_generation'),plan=read(confined(base,planPath)),j=currentJob(base,plan.id,{ready:true});
 if(plan.job_hash!==jobHash(j)||plan.profile_hash!==hash(p))throw Error('Document plan is stale');
 if(plan.template_layout_confirmed!==true)throw Error('Confirm the template layout with the user first');
 if(!plan.cv_replacements?.length||!plan.letter_replacements?.length)throw Error('Tailored CV and letter replacements are required');
 for(const edit of [...plan.cv_replacements,...plan.letter_replacements])if(!edit.evidence_ids?.length||edit.evidence_ids.some(id=>!p.evidence.some(e=>e.id===id)))throw Error('Every document edit needs confirmed evidence IDs');
 confined(base,plan.cv_template);confined(base,plan.letter_template);
 const input=path.join(base,'reports',j.id+'-document-request.json');save(input,{...plan,company:j.company,title:j.role});
 const result=spawnSync(python,[builder,base,path.relative(base,input),...(render?['--render']:[])],{encoding:'utf8',timeout:180000,env:process.env});
 if(result.status!==0)throw Error((result.stderr||result.error?.message||result.stdout||'Document builder failed').slice(0,3000));
 return JSON.parse(result.stdout.trim());
}
export function acceptDocuments(base,id){profile(base,'document_generation');const j=currentJob(base,id,{ready:true}),index=read(path.join(base,'checkpoint.json')),item=index.packages?.[id];if(!item||item.status!=='RENDERED_AWAITING_VISUAL_REVIEW')throw Error('Render documents before approving their visual review');if(item.job_hash!==jobHash(j)||item.profile_hash!==hash(read(path.join(base,'profile.json'))))throw Error('Document package is stale');for(const f of item.files)if(hash(fs.readFileSync(confined(base,f.path)))!==f.sha256)throw Error('Package file changed');item.status='VALIDATED';item.visual_review='USER_OR_AGENT_CONFIRMED';item.reviewed_at=new Date().toISOString();save(path.join(base,'checkpoint.json'),index);return item;}
