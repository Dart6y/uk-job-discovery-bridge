// Portable agent workbench. External actions require explicit private-profile permissions.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {normalize,identity,dedup} from './core/workflow.mjs';
import {url} from './core/adapters.mjs';
import {acquireFileLockAsync,replaceFileAtomic} from './core/shared-lock.mjs';
import {writeJsonBounded} from './core/json-stream.mjs';
import {jobHash} from './runtime/state.mjs';
export const root=path.dirname(fileURLToPath(import.meta.url));
const read=file=>JSON.parse(fs.readFileSync(file,'utf8').replace(/^\uFEFF/,''));
const digest=value=>crypto.createHash('sha256').update(value).digest('hex');
const norm=value=>String(value??'').toLowerCase().replace(/[^a-z0-9]/g,'');
const canonical=value=>url(value)?.replace(/\/apply\/?$/,'').replace(/\/$/,'')??'';
const key=identity({company:norm,role:norm,key:canonical},{});
const directories=['input','documents','reports','captures','applications'];
export function initialise(directory,{cv}={}){
 fs.mkdirSync(directory,{recursive:true});
 for(const name of directories)fs.mkdirSync(path.join(directory,name),{recursive:true});
 const profile=path.join(directory,'profile.json');
 if(!fs.existsSync(profile))fs.copyFileSync(path.join(root,'examples/profile.example.json'),profile);
 for(const [name,value] of [['queue.json',{version:1,vacancies:[]}],['history.json',[]],['answers.json',[]],['sources.json',{max_requests:10,sources:[]}]]){
  const file=path.join(directory,name);if(!fs.existsSync(file))writeJsonBounded(file,value);
 }
 if(cv){
  const source=fs.realpathSync(cv),extension=path.extname(source).toLowerCase();
  if(!['.pdf','.docx','.txt','.md'].includes(extension))throw Error('CV must be PDF, DOCX, TXT or Markdown');
  if(!fs.statSync(source).isFile()||fs.statSync(source).size>20000000)throw Error('CV is not a regular file within the 20 MB limit');
  const target=path.join(directory,'input','cv'+extension),sha=digest(fs.readFileSync(source));
  if(fs.existsSync(target)&&digest(fs.readFileSync(target))!==sha)throw Error('Existing CV differs; preserve it and resolve the version with the user');
  if(!fs.existsSync(target))fs.copyFileSync(source,target);
  const manifest=path.join(directory,'input','cv-manifest.json');
  writeJsonBounded(manifest,{file:path.basename(target),sha256:sha,imported_at:new Date().toISOString(),evidence_status:'USER_SUPPLIED_NOT_EXTRACTED_OR_CONFIRMED'});
 }
 return {profile,queue:path.join(directory,'queue.json'),message:'Local files prepared. Read AGENTS.md, extract CV facts with your agent and ask the onboarding questions before live work.'};
}
function safeJob(raw){
 const job=normalize(raw),link=job.officialUrl||job.applicationUrl||job.url;
 if(!job.company||!job.role||!link)throw Error('Each vacancy needs company, role/title and an official posting URL');
 const u=new URL(link);
 if(u.protocol!=='https:'||u.username||u.password||/^(localhost|127\.|10\.|192\.168\.|169\.254\.|0\.|\[)/i.test(u.hostname)||/^172\.(?:1[6-9]|2\d|3[01])\./.test(u.hostname))throw Error('Use a public credential-free HTTPS posting URL');
 return {...job,officialUrl:link,requisitionId:job.requisitionId||'url:'+canonical(link),source:typeof raw.source==='string'?raw.source:'agent-supplied'};
}
export async function importJobs(directory,rows){
 if(!Array.isArray(rows)||rows.length>1000)throw Error('Expected at most 1000 vacancy objects');
 const jobs=rows.map(safeJob); // Validate every row before any write.
 if(!fs.existsSync(path.join(directory,'profile.json')))throw Error('Run init before importing vacancies');
 const release=await acquireFileLockAsync(path.join(directory,'queue.lock'));
 try{
  const q=read(path.join(directory,'queue.json')),history=read(path.join(directory,'history.json'));
  if(!Array.isArray(history))throw Error('history.json must be an array');
  const submitted=history.filter(r=>['SUBMITTED','APPLIED','REJECTED'].includes(String(r.status).toUpperCase())).map((r,i)=>({...safeJob(r),tracker:true,source:'private/history.json#'+i}));
  const prior=q.vacancies.map(r=>({...r,tracker:false,source:'private/queue.json#'+r.id}));
  const unique=dedup(jobs,[...submitted,...prior],key),now=new Date().toISOString();let added=0,reused=0,historyBlocked=0,changed=0;
  for(const job of unique){
   const blocked=job.matched.some(m=>m.tracker&&m.blocking!==false);
   const oldMatch=job.matched.find(m=>m.source.startsWith('private/queue.json#'));
   if(oldMatch){const existing=q.vacancies.find(r=>r.id===oldMatch.source.split('#')[1]);if(!existing)throw Error('Queue identity conflict');if(['SUBMITTED','APPLIED','REJECTED','CLOSED','ALREADY_APPLIED','INTERVIEW','OFFER','WITHDRAWN'].includes(existing.status)){reused++;continue;}if(jobHash(existing)===jobHash(job)&&!blocked){reused++;continue;}const historyFile=path.join(directory,'reports',existing.id+'-'+jobHash(existing)+'.json');if(!fs.existsSync(historyFile))writeJsonBounded(historyFile,existing);Object.assign(existing,job,{status:blocked?'ALREADY_APPLIED':'REVIEW',active:!blocked,preparation_allowed:false,updated_at:now});delete existing.review;changed++;if(blocked)historyBlocked++;continue;}
   const id=digest(job.key).slice(0,24);
   // Supplied metadata is evidence, never permission to apply or an eligibility pass.
   q.vacancies.push({...job,id,status:blocked?'ALREADY_APPLIED':'REVIEW',active:!blocked,preparation_allowed:false,first_seen:now,open_questions:blocked?[]:['Verify current official description, candidate fit, eligibility and application history.']});
   added++;if(blocked)historyBlocked++;
  }
  q.updated_at=now;
  const file=path.join(directory,'queue.json'),temp=file+'.'+process.pid+'.tmp';
  writeJsonBounded(temp,q);replaceFileAtomic(temp,file);
  return {received:jobs.length,unique:unique.length,added,reused,changed,history_blocked:historyBlocked,total:q.vacancies.length};
 }finally{release();}
}
export function demo(){
 const input=read(path.join(root,'examples/jobs.synthetic.json'));
 const result=dedup(input.map(safeJob),[],key);
 return {network_requests:0,synthetic:true,input:input.length,unique:result.length,roles:result.map(j=>({role:j.role,requisition:j.requisitionId,sightings:j.provenance.length,status:'REVIEW'}))};
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 try{
  const [command,...args]=process.argv.slice(2),privateDir=path.join(root,'private');
  let result;
  if(command==='init'){if(args.length&&!(args.length===2&&args[0]==='--cv'))throw Error('Use: node cli.mjs init [--cv PATH]');result=initialise(privateDir,{cv:args[1]});}
  else if(command==='import'){if(args.length!==1)throw Error('Use: node cli.mjs import PATH_TO_JOBS_JSON');result=await importJobs(privateDir,read(path.resolve(args[0])));}
  else if(command==='queue'){const q=read(path.join(privateDir,'queue.json'));result={total:q.vacancies.length,counts:q.vacancies.reduce((m,r)=>(m[r.status]=(m[r.status]??0)+1,m),{})};}
  else if(command==='demo')result=demo();
  else if(command==='discover'){const {discover}=await import('./runtime/discovery.mjs');const found=await discover(privateDir);const intake=await importJobs(privateDir,found.jobs);result={...intake,requests:found.requests,source_errors:found.errors};}
  else if(command==='review-context'){const {reviewContext}=await import('./runtime/reviews.mjs');result=reviewContext(privateDir,args[0]);}
  else if(command==='review'){const {applyReviews}=await import('./runtime/reviews.mjs');const {confined}=await import('./runtime/state.mjs');result=await applyReviews(privateDir,read(confined(privateDir,args[0])));}
  else if(command==='documents'){const {prepareDocuments}=await import('./runtime/documents.mjs');result=prepareDocuments(privateDir,args[0]);}
  else if(command==='approve-documents'){if(args[1]!=='--visual-reviewed')throw Error('Inspect all rendered page images, then pass --visual-reviewed');const {acceptDocuments}=await import('./runtime/documents.mjs');result=acceptDocuments(privateDir,args[0]);}
  else if(command==='browser-inspect'){const {browserStep}=await import('./runtime/browser.mjs');result=await browserStep(privateDir,args[0]);}
  else if(command==='browser-fill'){const {browserStep}=await import('./runtime/browser.mjs');const {confined}=await import('./runtime/state.mjs');const plan=read(confined(privateDir,args[0]));result=await browserStep(privateDir,plan.id,{planPath:args[0]});}
  else if(command==='record-outcome'){const {recordOutcome}=await import('./runtime/browser.mjs');const {confined}=await import('./runtime/state.mjs');result=await recordOutcome(privateDir,read(confined(privateDir,args[0])));}
  else if(command==='doctor'){const {spawnSync}=await import('node:child_process');const py=spawnSync(process.env.BRIDGE_PYTHON??'python',['-c','import pypdf,lxml;print("ready")'],{encoding:'utf8'});result={node:process.version,node_supported:Number(process.versions.node.split('.')[0])>=24,document_python:py.status===0,chrome_cdp_configured:!!process.env.BRIDGE_CDP_URL,notes:['Rendering requires LibreOffice or Windows Word, plus Poppler.','Chrome must be started by the user with a dedicated local debugging profile.']};}
  else throw Error('Commands: init, demo, import, queue, discover, review-context, review, documents, approve-documents, browser-inspect, browser-fill, record-outcome, doctor. See README.md.');
  console.log(JSON.stringify(result,null,2));
 }catch(error){console.error(error.message);process.exitCode=1;}
}
