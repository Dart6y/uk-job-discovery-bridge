// Connect to a user-started local Chrome session. Inspect/fill only; never click Submit.
import path from 'node:path';
import fs from 'node:fs';
import {read,save,profile,currentJob,confined,hash,jobHash} from './state.mjs';
const norm=s=>String(s??'').replace(/\s+/g,' ').trim().toLowerCase();
export function cdpEndpoint(value){const u=new URL(value);if(u.protocol!=='http:'||!['localhost','127.0.0.1','[::1]'].includes(u.hostname)||u.username||u.password||u.search||u.hash||u.pathname!=='/')throw Error('CDP must be an explicit local HTTP Chrome endpoint');return u.origin;}
async function labels(locator){return locator.evaluate(el=>({type:el.type??el.tagName.toLowerCase(),label:(el.labels?.length?[...el.labels].map(x=>x.innerText).join(' '):el.getAttribute('aria-label')||el.getAttribute('placeholder')||el.name||el.id||'').replace(/\s+/g,' ').trim()}));}
export async function browserStep(base,id,{planPath,cdp=process.env.BRIDGE_CDP_URL,connect}={}){
 const p=profile(base,'browser_form_filling'),j=currentJob(base,id,{ready:true});if(!cdp)throw Error('Set BRIDGE_CDP_URL after starting your own Chrome debugging profile');
 const endpoint=cdpEndpoint(cdp),plan=planPath?read(confined(base,planPath)):null;
 if(plan&&(plan.id!==id||plan.job_hash!==jobHash(j)||plan.profile_hash!==hash(p)))throw Error('Browser plan is stale');
 const start=new URL(plan?.url??j.officialUrl),official=new URL(j.officialUrl),approved=new Set([official.origin,...(p.browser?.allowed_origins??[])]);
 if(start.protocol!=='https:'||start.username||start.password||!approved.has(start.origin))throw Error('Browser target origin needs explicit approval');
 const connectFn=connect??(await import('playwright-core')).chromium.connectOverCDP.bind((await import('playwright-core')).chromium);
 const browser=await connectFn(endpoint);let page;
 try{
  const context=browser.contexts()[0];if(!context)throw Error('No user Chrome context');
  page=context.pages().find(x=>x.url()===start.href)??await context.newPage();
  await page.route('**/*',async route=>{const req=route.request();if(req.isNavigationRequest()&&req.frame()===page.mainFrame()&&!approved.has(new URL(req.url()).origin))return route.abort();return route.continue();});
  if(page.url()!==start.href)await page.goto(start.href,{waitUntil:'domcontentloaded',timeout:20000});
  if(!approved.has(new URL(page.url()).origin))throw Error('Navigation left approved origins');
  const body=norm(await page.locator('body').innerText());if(!body.includes(norm(j.company))||!body.includes(norm(j.role)))throw Error('Visible company/role does not match the queue');
  const controls=await page.locator('input:not([type=password]):not([type=hidden]),textarea,select').evaluateAll(elements=>elements.map(el=>({id:el.id,name:el.name,type:el.type??el.tagName.toLowerCase(),label:(el.labels?.length?[...el.labels].map(x=>x.innerText).join(' '):el.getAttribute('aria-label')||el.getAttribute('placeholder')||el.name||el.id||'').replace(/\s+/g,' ').trim(),required:el.required,options:el.options?[...el.options].map(o=>({text:o.text,value:o.value})):undefined})));
  const actions=[];
  if(plan){
   if(!Array.isArray(plan.fields)||plan.fields.length>100||(plan.uploads??[]).length>2)throw Error('Invalid form plan bounds');
   for(const f of plan.fields){const control=page.locator(f.selector);if(await control.count()!==1)throw Error('A field selector must resolve exactly once');const live=await labels(control);if(norm(live.label)!==norm(f.expected_label)||/password|passport|national insurance|social security|share code|one.time|bank account|card number|security code/i.test(live.label)||['password','hidden','file','submit','button'].includes(live.type))throw Error('Sensitive or mismatched field needs user handling');let value;
    if(f.profile_path){if(!/^(candidate|eligibility|preferences)\.[A-Za-z_]+$/.test(f.profile_path))throw Error('Only confirmed profile fields are supported');value=f.profile_path.split('.').reduce((o,k)=>o?.[k],p);}
    else{const answers=read(path.join(base,'answers.json')),a=answers.find(a=>a.id===f.answer_id&&a.confirmed===true&&norm(a.question)===norm(live.label));if(!a?.evidence_ids?.length||a.evidence_ids.some(id=>!p.evidence.some(e=>e.id===id)))throw Error('A confirmed question-specific answer with evidence is required');value=a.answer;}
    if(value===null||value===undefined||typeof value==='object')throw Error('Unconfirmed field value');if(['checkbox','radio'].includes(live.type)&&typeof value!=='boolean')throw Error('Checkbox/radio values must be confirmed booleans');if(live.type==='radio'&&value===false)throw Error('Choose the correct radio option explicitly');actions.push({kind:'field',control,type:live.type,value:String(value),label:live.label});
   }
   const uploads=plan.uploads??[];if(uploads.length){const pack=read(path.join(base,'checkpoint.json')).packages?.[id];if(pack?.status!=='VALIDATED'||pack.job_hash!==jobHash(j)||pack.profile_hash!==hash(p))throw Error('Current visually validated documents required');for(const u of uploads){const f=pack.files.find(f=>f.path===u.path&&/\.(pdf|docx)$/i.test(f.path));if(!f||hash(fs.readFileSync(confined(base,f.path)))!==f.sha256)throw Error('Unrecognised or changed upload');const control=page.locator(u.selector);if(await control.count()!==1||(await labels(control)).type!=='file')throw Error('Upload selector is not one file input');actions.push({kind:'upload',control,file:confined(base,f.path),label:u.selector});}}
   // Validate the whole plan before interacting with any field.
   for(const a of actions){if(a.kind==='upload')await a.control.setInputFiles(a.file);else if(a.type==='select-one')await a.control.selectOption(a.value);else if(['checkbox','radio'].includes(a.type)){if(!['true','false'].includes(a.value))throw Error('Checkbox/radio values must be confirmed booleans');if(a.value==='true')await a.control.check();else await a.control.uncheck();}else await a.control.fill(a.value);}
  }
  const snapshot={id,url:page.url(),at:new Date().toISOString(),job_hash:jobHash(j),profile_hash:hash(p),state:plan?'FILLED_NOT_SUBMITTED':'INSPECTED',controls,completed_actions:actions.map(a=>({kind:a.kind,label:a.label})),submission_performed:false};
  const file=path.join(base,'applications',id+'-browser.json');save(file,snapshot);await page.screenshot({path:path.join(base,'applications',id+'-review.png'),fullPage:true});return snapshot;
 }finally{if(page)await page.unroute('**/*');await browser.close();}
}
export async function recordOutcome(base,record){
 profile(base);
 if(!['SUBMITTED','REJECTED','WITHDRAWN','INTERVIEW','OFFER'].includes(record.status)||record.confirmed!==true||typeof record.evidence!=='string'||!record.evidence.trim())throw Error('A confirmed outcome and evidence are required');
 const {updateQueue}=await import('./state.mjs');
 return updateQueue(base,q=>{
  const j=q.vacancies.find(r=>r.id===record.id);if(!j)throw Error('Unknown vacancy ID');
  if(['SUBMITTED','REJECTED','ALREADY_APPLIED'].includes(j.status)&&record.status==='SUBMITTED')throw Error('Submission already recorded; do not repeat it');
  const historyPath=path.join(base,'history.json'),history=read(historyPath);
  // History is written before the queue. Replaying an interrupted checkpoint must not append twice.
  const existing=history.some(r=>r.officialUrl===j.officialUrl&&r.status===record.status&&r.evidence===record.evidence);
  if(!existing){history.push({company:j.company,title:j.role,officialUrl:j.officialUrl,requisitionId:j.requisitionId,status:record.status,evidence:record.evidence,at:new Date().toISOString()});save(historyPath,history);}
  save(path.join(base,'applications',j.id+'-outcome.json'),record);
  j.status=record.status;j.active=false;j.preparation_allowed=false;return {id:j.id,status:record.status};
 });
}
