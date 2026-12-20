// Additive v1 verification contract. Never derives stable codes from prose or heuristics into facts.
export const reasonCodes = Object.freeze([
  'CLEARANCE_UNRESOLVED','CLEARANCE_HELD_REQUIRED','SPONSORSHIP_UNRESOLVED','SPONSORSHIP_REFUSED',
  'CURRENT_PERMISSION_UNVERIFIED','GRADUATION_WINDOW_UNRESOLVED','GRADUATION_YEAR_CONFLICT',
  'LATER_INTAKE_BACKUP','DEADLINE_CONFLICT','AVAILABILITY_UNVERIFIED','ACCESS_BLOCKED','EXPERIENCE_MISMATCH','OFF_PROFILE'
]);
const https = value => {try {const u=new URL(value);return u.protocol==='https:'&&!u.username&&!u.password&&!u.hash;}catch{return false;}};
export const candidateEvidenceInstruction = 'source_url is an employer/public HTTPS evidence URL, or an empty string when none exists. For CURRENT_PERMISSION_UNVERIFIED, use status UNRESOLVED, a specific question and source_url "" for local candidate declarations. Never put a local file path in source_url, invent a public URL, or treat candidate declarations as official immigration verification.';
export const verificationSchema = {
  type:'object',additionalProperties:false,required:['version','reasons'],properties:{version:{const:1},reasons:{type:'array',maxItems:32,items:{
    type:'object',additionalProperties:false,required:['code','status','origin','source_url','excerpt','observed_at','question'],properties:{
      code:{type:'string',pattern:'^[A-Z][A-Z0-9_]{1,63}$'},status:{enum:['VERIFIED','UNRESOLVED','HEURISTIC']},origin:{enum:['CODEX','CLAUDE','DISCOVERY']},
      source_url:{type:'string',pattern:'^(?:https://[^\\s]+)?$',description:candidateEvidenceInstruction},excerpt:{type:'string',maxLength:2000},observed_at:{type:'string'},question:{type:'string',maxLength:2000}
    }
  }}}
};
export function validateVerification(value) {
  if(value===undefined)return null; // legacy records remain unchanged
  if(!value||value.version!==1||!Array.isArray(value.reasons)||value.reasons.length>32||Object.keys(value).some(k=>!['version','reasons'].includes(k)))throw Error('Invalid verification envelope');
  for(const r of value.reasons){
    if(!r||Object.keys(r).sort().join(',')!=='code,excerpt,observed_at,origin,question,source_url,status'||!(/^[A-Z][A-Z0-9_]{1,63}$/).test(r.code)||
      !['VERIFIED','UNRESOLVED','HEURISTIC'].includes(r.status)||!['CODEX','CLAUDE','DISCOVERY'].includes(r.origin)||
      ['source_url','excerpt','observed_at','question'].some(k=>typeof r[k]!=='string')||r.excerpt.length>2000||r.question.length>2000||
      !Number.isFinite(Date.parse(r.observed_at))||(r.source_url&&!https(r.source_url)))throw Error('Invalid verification reason');
    if(r.origin==='DISCOVERY'&&r.status!=='HEURISTIC')throw Error('Discovery reasons must remain HEURISTIC');
    if(r.status==='VERIFIED'&&(!r.source_url||!r.excerpt.trim()))throw Error('Verified reason requires official evidence URL and excerpt');
    if(r.status==='UNRESOLVED'&&!r.question.trim())throw Error('Unresolved reason requires a question');
  }
  return structuredClone(value); // unknown syntactically valid codes are retained, never interpreted as exclusions
}

// Boundary compatibility for saved/model responses, not a relaxation of v1 validation.
// Only a known local candidate reference for the unresolved personal-permission question
// can move out of the employer URL field. The caller persists the returned provenance.
export function normalizeCandidateVerification(value,{candidateSources=[]}={}) {
  const verification=structuredClone(value),normalizations=[];
  const local=value=>typeof value==='string'&&/^[a-z]:[\\/]/i.test(value);
  const key=value=>value.replaceAll('\\','/').toLowerCase();
  const sources=Array.isArray(candidateSources)?candidateSources.filter(s=>s&&['profile','memory','corrections','cv'].includes(s.kind)&&local(s.path)):[];
  if(Array.isArray(verification?.reasons))for(const [reason_index,r] of verification.reasons.entries()){
    if(!r||r.code!=='CURRENT_PERMISSION_UNVERIFIED'||r.status!=='UNRESOLVED'||!local(r.source_url))continue;
    const source=sources.find(s=>key(s.path)===key(r.source_url));if(!source)continue;
    normalizations.push({reason_index,code:r.code,original_source_url:r.source_url,source_kind:'LOCAL_CANDIDATE_CONTEXT',candidate_source_kind:source.kind,candidate_source_sha256:source.sha256??null,status:'UNRESOLVED',action:'Moved known local reference out of employer source_url; raw response retained'});
    r.source_url='';
  }
  validateVerification(verification); // all other malformed fields/references still fail closed
  return {verification,normalizations};
}
