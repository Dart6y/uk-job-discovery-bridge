import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
export function checkRelease(directory=root){
 const manifest=JSON.parse(fs.readFileSync(path.join(directory,'release-manifest.json'),'utf8'));
 if(!Array.isArray(manifest.files)||new Set(manifest.files).size!==manifest.files.length)throw Error('Invalid positive publication manifest');
 const allowed=new Set(manifest.files),errors=[];
 const patterns=[/\b(?:gh[pousr]_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,})\b/,/-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/,/\b[A-Z]:[\\/](?:Users|De-Montfort|CAREER-OPS-PILOT|UK-Job-Discovery-Bridge)[\\/]/i];
 for(const name of allowed){
  if(typeof name!=='string'||name.includes('\\')||path.posix.isAbsolute(name)||name.split('/').some(s=>s==='..')||name.startsWith('private/')){errors.push({path:name,category:'UNSAFE_MANIFEST_PATH'});continue;}
  const file=path.join(directory,name);
  if(!fs.existsSync(file)){errors.push({path:name,category:'MISSING_RELEASE_FILE'});continue;}
  if(fs.lstatSync(file).isSymbolicLink()||!fs.statSync(file).isFile()){errors.push({path:name,category:'NON_REGULAR_RELEASE_FILE'});continue;}
  if(fs.statSync(file).size>1000000){errors.push({path:name,category:'OVERSIZED_RELEASE_FILE'});continue;}
  const text=fs.readFileSync(file,'utf8');
  const realEmail=[...text.matchAll(/\b[A-Z0-9._%+-]+@([A-Z0-9.-]+\.[A-Z]{2,})\b/gi)].some(m=>!/(?:^|\.)example\.(?:org|net|com)$/i.test(m[1]));
  if(realEmail||patterns.some(pattern=>pattern.test(text)))errors.push({path:name,category:'POSSIBLE_PRIVATE_CONTENT'});
 }
 const pruned=new Set(['private','node_modules','.git','graphify-out','__pycache__','.venv']);
 function walk(dir,prefix=''){
  for(const entry of fs.readdirSync(dir,{withFileTypes:true})){
   if(pruned.has(entry.name))continue;
   const relative=prefix+entry.name;
   if(entry.isSymbolicLink()){errors.push({path:relative,category:'SYMLINK_NOT_PUBLISHABLE'});continue;}
   if(entry.isDirectory())walk(path.join(dir,entry.name),relative+'/');
   else if(!allowed.has(relative))errors.push({path:relative,category:'NOT_IN_PUBLICATION_MANIFEST'});
  }
 }
 walk(directory);
 return {pass:errors.length===0,selected_files:allowed.size,private_directories_pruned:true,errors};
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 const result=checkRelease();console.log(JSON.stringify(result,null,2));if(!result.pass)process.exitCode=1;
}
