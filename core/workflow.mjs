import {createHash} from 'node:crypto';
import {url} from './adapters.mjs';
export const hash = value => createHash('sha256').update(value).digest('hex');
export const dimensions = ['location_work_pattern','clearance_citizenship','current_authorisation',
  'future_sponsorship','degree_experience','salary','contract_duration','other_vetoes'];
export const weights = {essentials:35, demonstrated_experience:25, practical_capabilities:20,
  qualifications_seniority:10, transferable_responsibilities:10};
export const secondaryWeights = {technical:30, experience:25, behavioral:15, alignment:30};
const text = x => typeof x === 'string' ? x : '';
const quoteIn = (body, quote) => text(quote).trim() && text(body).includes(quote);

export function normalize(row) {
  return {...row, company: text(row.company ?? row.employer).trim(), role: text(row.role ?? row.title ?? row.vacancy).trim(),
    url: url(row.url ?? row.queue_url), officialUrl: url(row.officialUrl ?? row.official_url),
    applicationUrl: url(row.applicationUrl ?? row.application_url),
    requisitionId: String(row.requisitionId ?? row.requisition_id ?? row.reqId ?? ''),
    location: text(row.location), deadline: text(row.deadline), salary: row.salary ?? null,
    description: text(row.description), completeDescription: row.completeDescription === true,
    verification: row.verification ?? 'UNKNOWN', status: text(row.status)};
}

export function identity(native, bindings) {
  const companyNumbers = new Map(Object.entries(bindings).map(([name, id]) => [native.company(name), String(id)]));
  return job => {
    const company = job.company_number || companyNumbers.get(native.company(job.company)) || native.company(job.company);
    const urls = [job.url, job.officialUrl, job.applicationUrl].filter(Boolean);
    const strong = new Set(urls.flatMap(link => [link, native.key(link)]).filter(Boolean));
    const ids = new Set(job.requisitionId ? [job.requisitionId.toLowerCase()] : []);
    for (const key of strong) {
      if (/^(workday|greenhouse|lever|ashby|vacancy|workable|teamtailor):/.test(key)) ids.add(key.split(':').at(-1));
    }
    if (company) for (const id of ids) strong.add('req:' + company + ':' + id);
    return {strong, ids, weak: company && job.role ? company + '/' + native.role(job.role) : ''};
  };
}

function makeIndex(key) {
  const index = new Map();
  return {
    add(job) {
      const {strong, weak} = key(job);
      for (const item of [...strong, weak].filter(Boolean)) {
        if (!index.has(item)) index.set(item, []);
        index.get(item).push(job);
      }
    },
    find(job) {
      const {strong, weak, ids} = key(job);
      const hits = new Map();
      for (const id of strong) for (const row of index.get(id) ?? []) hits.set(row, {row, id, type:'identity'});
      for (const row of index.get(weak) ?? []) {
        if (hits.has(row)) continue;
        const previous = key(row);
        if (ids.size && previous.ids.size && ![...ids].some(id => previous.ids.has(id))) continue;
        if (!row.tracker && row.location && job.location && row.location.toLowerCase() !== job.location.toLowerCase()) continue;
        hits.set(row, {row, id:weak, type:'company/title'});
      }
      return [...hits.values()];
    },
  };
}
export function dedup(candidates, prior, key) {
  const past = makeIndex(key), fresh = makeIndex(key), membership = new Map();
  for (const job of prior) past.add(job);
  for (const job of candidates) {
    const hits = fresh.find(job);
    const strongGroups = [...new Set(hits.filter(hit => hit.type === 'identity').map(hit => membership.get(hit.row)))];
    const weakGroups = [...new Set(hits.filter(hit => hit.type === 'company/title').map(hit => membership.get(hit.row)))];
    const group = strongGroups.shift() ?? (weakGroups.length === 1 && weakGroups[0].every(
      row => hits.some(hit => hit.row === row)) ? weakGroups[0] : []);
    for (const other of strongGroups) {
      for (const row of other) { group.push(row); membership.set(row, group); }
      other.length = 0;
    }
    group.push(job); membership.set(job, group); fresh.add(job);
  }
  return [...new Set(membership.values())].map(group => {
    const quality = job => Number(job.verification === 'OPEN') * 8 + Number(!!job.officialUrl) * 4 +
      Number(job.completeDescription) * 2 + Number(!job.nativeFilter);
    const job = [...group].sort((a, b) => quality(b) - quality(a))[0];
    const matched = [...new Map(group.flatMap(row => past.find(row)).map(hit => [hit.row.source, hit])).values()]
      .map(({row, id, type}) => ({source:row.source, status:row.status, tracker:!!row.tracker, id, type,
        blocking:!(row.tracker && /^rejected$/i.test(row.status) && type !== 'identity')}));
    // A secondary sighting cannot bypass a primary scanner veto for the same vacancy.
    const nativeFilter = group.find(row => row.nativeFilter && !row.nativeFilter.reason.startsWith('Native history'))?.nativeFilter ??
      (group.every(row => row.nativeFilter) ? job.nativeFilter : undefined);
    const provenance = group.map(row => ({source:row.source, url:row.url, officialUrl:row.officialUrl, status:row.status}));
    const k = key(job);
    return {...job, nativeFilter, matched, provenance, key:[...k.strong][0] ?? k.weak,
      priorApplicationStatus: matched.filter(m => m.tracker).map(m => m.status).join(' | ') ||
        'No match in available application records'};
  });
}

export function officialGeography(location) {
  // Multi-office strings use several separators across providers: "A · B", "A | B", "A; B", "A ; B", "A / B" and newlines.
  const offices = String(location ?? '').replaceAll('_',' ').split(/\s+[·|/]\s+|\s*;\s*|\s*\n\s*/).map(x=>x.trim()).filter(Boolean);
  const classify = office => {
    if (/\bunited kingdom\b|\buk\b|\bgbr\b|\broyaume[- ]uni\b|(?:^|,\s*)gb(?=\s*,|$)/i.test(office)) return 'UK';
    if (/\b(?:australia|new south wales|united states|usa|singapore|japan|canada|india|germany|france|portugal|ireland|netherlands|spain|italy|sweden|poland|latvia|lithuania|estonia|brazil|mexico|china|hong kong|south korea|taiwan|switzerland|israel|finland|denmark|norway|indonesia|malaysia|thailand|philippines|austria|belgium|argentina|chile|colombia|costa rica|south africa|united arab emirates|saudi arabia|new zealand|ontario|quebec|british columbia|alberta|new york|san francisco|seattle|boston|chicago|austin|denver|sunnyvale|mountain view|toronto|vancouver|montreal|bangalore|bengaluru|pune|hyderabad|chennai|dublin|amsterdam|berlin|munich|paris|lisbon|madrid|barcelona|tel aviv|s[aã]o paulo|warsaw|krakow|prague|bucharest|budapest|tokyo|sydney|melbourne|dubai)\b/i.test(office)
        && !/\bnorthern ireland\b/i.test(office)) return 'NON_UK';
    if (/(?:^|,\s*)(?:US|CA|AU|IN|DE|FR|PT|IE|NL|ES|IT|SE|PL|BR|MX|CN|HK|KR|TW|CH|IL|FI|DK|NO|ID|MY|TH|PH|AT|BE|AR|CL|CO|CR|ZA|AE|UAE|SA|NZ)$/i.test(office) ||
        /,\s*(?:TX|NY|WA|AZ|GA|CO|PA|NV|WI|MN|FL|IL|MA|NJ|OH|OR|UT|VA|MO|NC|MD|MI|TN|CT|NH|NM|NE|OK|DC|ON|BC|QC|AB|NSW|VIC|QLD)$/i.test(office) ||
        /^(?:California|Ohio|Oregon|Texas|Florida|New York|Washington State|Sydney|Warsaw)(?:\s*\(Remote\)|\s+-\s+Remote)?$/i.test(office) ||
        /\bremote\s*\((?:MX|US|AU|CA|DE|PL)\)\s*$/i.test(office)) return 'NON_UK';
    return /\b(?:england|scotland|wales|northern ireland|london|brighton|leeds|bristol|manchester|edinburgh|belfast|cardiff|crewe|farnborough|preston|liverpool|tewkesbury|leicester|coventry|birmingham|glasgow|southampton|salford|warwick|newcastle upon tyne|nottingham|reading|cambridge|oxford|sheffield|aberdeen|dundee|swindon|milton keynes|northampton|bury|blackpool|doncaster|derby|bath|exeter|plymouth|norwich|ipswich|guildford|basingstoke|bracknell|slough|watford|stevenage|luton|chelmsford|maidstone|canterbury|portsmouth|bournemouth|poole|gloucester|cheltenham|worcester|hereford|telford|stoke-on-trent|wolverhampton|solihull|warrington|chester|stockport|bolton|wigan|huddersfield|bradford|wakefield|hull|lincoln|peterborough|sunderland|middlesbrough|carlisle|lancaster|swansea|stirling|inverness|livingston|eastleigh|winnersh|weybridge|epsom|croydon|harrogate|knutsford|gatwick|heathrow|newmarket|epping|billericay|kingston upon thames|greater london|greater manchester|west midlands|east midlands|yorkshire|berkshire|surrey|hampshire|kent|essex|sussex|lancashire|cheshire|merseyside|tyne (?:and|&) wear|hertfordshire|oxfordshire|buckinghamshire|cambridgeshire|suffolk|norfolk|devon|cornwall|somerset|wiltshire|dorset)\b/i.test(office) ? 'UK' : 'UNKNOWN';
  };
  const countries = offices.map(classify);
  if (countries.includes('UK')) return 'UK';
  return countries.length && countries.every(value=>value === 'NON_UK') ? 'NON_UK' : 'UNKNOWN';
}

export function explicitPostingVetoes(description, policy = {}) {
  const lines = description.split(/[\r\n]+|(?<=[.!?;])\s+|,\s+(?:but|whereas)\s+/i).map(line=>line.trim()).filter(Boolean);
  const rules = [
    ['clearance', policy.exclude_mandatory_sc_dv,
      /\b(?:must (?:either )?(?:have|hold|be)|require[sd]?)\b.{0,70}\b(?:SC|DV)\b.{0,24}\bclear(?:ed|ance)\b|\beligibility (?:for|to obtain)\s+(?:active\s+)?(?:SC|DV)\s+clearance.{0,70}\brequired\b|^\s*[-*•]?\s*(?:SC|DV) or (?:SC|DV) clearance\s*\(or eligibility to obtain\)/i],
    ['sponsorship', policy.exclude_explicit_sponsorship_refusal,
      /\b(?:cannot|can not|unable to|not able to|do not|does not|will not|won['’]t)\s+(?:offer|provide|support)\s+(?:[a-z -]{0,16}\s)?(?:visa\s+)?sponsorship\b/i],
  ];
  return rules.flatMap(([dimension, enabled, pattern])=>enabled ?
    lines.filter(line=>pattern.test(line) &&
      !(dimension === 'clearance' && /\b(?:SC|DV)\s+clearance\s+(?:is\s+)?(?:preferred|desirable|advantageous|optional|not required)\b/i.test(line)) &&
      !(dimension === 'sponsorship' && /\bsponsorship\s+(?:is\s+)?(?:not required|unnecessary)\b/i.test(line)))
      .map(excerpt=>({dimension,excerpt})) : []);
}

const nonUkScope = /\b(?:united states|usa|canada|india|australia|germany|france|ireland|netherlands|poland|spain|portugal|singapore|israel|mexico|brazil|outside (?:of )?the (?:UK|United Kingdom))\b/i;
// A refusal only vetoes when it is unconditional and applies to UK employment.
export function conditionalSponsorship(line) {
  const value = String(line ?? '');
  if (/\b(?:unless|except|excluding|may (?:not )?be able|may be (?:able|possible|available|considered)|might|in (?:some|certain|exceptional) (?:cases|circumstances)|case[- ]by[- ]case|will be considered|can be considered|where (?:possible|appropriate)|for (?:some|certain) roles|subject to)\b/i.test(value)) return true;
  return (nonUkScope.test(value) || /\b(?:US|U\.S\.)(?=[\s,.;)]|$)/.test(value)) &&!/\b(?:UK|United Kingdom|England|Scotland|Wales|Britain|British)\b/.test(value);
}
const equivalentRoute = /\b(?:or equivalent|equivalent (?:practical |professional |relevant )?experience|or (?:a )?(?:relevant )?degree|or (?:an? )?(?:internship|placement)|internships?|placements?|academic|personal projects?|demonstrable (?:skills|knowledge)|transferable|training will be provided|no (?:prior )?experience (?:is )?(?:required|necessary)|graduates?)\b/i;
export function softVeto(item) {
  if (item.dimension === 'sponsorship' && conditionalSponsorship(item.excerpt)) {
    return 'Conditional or non-UK sponsorship statement; exact UK role position needs confirmation';
  }
  const excerpt = String(item.excerpt ?? '');
  const yearsAt = excerpt.search(/\d+\+?\s+years?/i);
  const afterYears = yearsAt < 0 ? excerpt : excerpt.slice(yearsAt);
  if (['commercial_experience','professional_experience'].includes(item.dimension) &&
      (equivalentRoute.test(afterYears) && !/^\S+\s+years?\s+(?:of\s+)?(?:\w+\s+){0,3}experience\s+and\b/i.test(afterYears) ||
       /\bequivalent (?:practical |professional |relevant )?experience\b/i.test(excerpt))) {
    return 'Experience requirement offers an equivalent or alternative route; reviewer must judge internship, academic and project evidence';
  }
  return null;
}

function hasPublishedSalary(value) {
  if (typeof value === 'number') return Number.isFinite(value) && value > 0;
  if (typeof value === 'string') return /(?:[£$€]|\b(?:GBP|USD|EUR)\s*)\s*\d|\d(?:[,.]\d+)*\s*(?:GBP|USD|EUR)\b/i.test(value);
  if (!value || typeof value !== 'object') return false;
  return ['value','min','max','minValue','maxValue','amount','salaryRange'].some(key=>hasPublishedSalary(value[key]));
}

export function postingWindowUnconfirmed(job, policy) {
  const deadline = typeof job.deadline === 'string' && /^\d{4}-\d{2}-\d{2}/.test(job.deadline) ? job.deadline.slice(0,10) : '';
  if (deadline && policy.date && deadline >= policy.date) return false;
  if (job.freshnessPending) return true;
  if (!job.source?.startsWith('AI Job Search') || !Number.isInteger(policy.aiFreshDays) || policy.aiFreshDays < 1) return false;
  const officialPosted = Date.parse(job.datePosted);
  return !Number.isFinite(officialPosted) || officialPosted < (policy.now ?? Date.parse(policy.date+'T00:00:00Z')) - policy.aiFreshDays*86400000;
}

export function evaluate(job, review, policy) {
  const checks = [];
  const check = (dimension, result, reason, quote = '', source = job.officialUrl ?? job.source) =>
    checks.push({dimension, result, reason, quote, source});
  const finish = decision => ({decision, checks});
  const prior = job.matched.filter(hit=>hit.blocking !== false);
  if (prior.length) {
    for (const hit of prior) check(hit.tracker ? 'prior_application' : 'deduplication', 'FAIL',
      'Existing record matched by ' + hit.type + ' (' + hit.id + ')', hit.status, hit.source);
    return finish('EXCLUDED');
  }
  for (const hit of job.matched.filter(item=>item.blocking === false)) {
    check('prior_application','UNKNOWN','Rejection history has a matching title but no proven same requisition',hit.status,hit.source);
  }
  if (job.nativeFilter) {
    check('scanner', 'FAIL', job.nativeFilter.reason, job.nativeFilter.quote, job.nativeFilter.source);
    return finish('EXCLUDED');
  }
  check('posting', job.verification === 'OPEN' ? 'PASS' : job.verification === 'CLOSED' ? 'FAIL' : 'UNKNOWN',
    'Official posting liveness', job.verificationEvidence);
  if (job.verification !== 'OPEN' || !job.officialUrl) return finish(job.verification === 'CLOSED' ? 'EXCLUDED' : 'REVIEW');
  if (job.deadline && policy.date && /^\d{4}-\d{2}-\d{2}/.test(job.deadline) && job.deadline.slice(0,10) < policy.date) {
    check('deadline','FAIL','Published deadline has passed',job.deadline);
    return finish('EXCLUDED');
  }
  if (postingWindowUnconfirmed(job,policy)) {
    check('posting_window','UNKNOWN','Official future deadline or recent publication remains unconfirmed under the saved window');
  }
  if (job.scopeUnconfirmed) check('sponsor_universe','UNKNOWN','Employer has no verified match in the approved legal-entity universe');
  const fast = policy.fast(job, policy.eligibility);
  const vetoes = new Map([...fast.evidence,...(job.completeDescription ?
    explicitPostingVetoes(job.description,policy.eligibility) : [])].map(item=>[item.dimension+'|'+item.excerpt,item]));
  // Conditional or non-UK sponsorship wording and equivalent-experience routes are review items, not hard vetoes.
  for (const [id,item] of vetoes) {
    const softened = softVeto(item);
    if (softened) { vetoes.delete(id); check(item.dimension, 'UNKNOWN', softened, item.excerpt); }
  }
  for (const item of vetoes.values()) check(item.dimension, 'FAIL', 'Configured CareerOps veto', item.excerpt);
  if (vetoes.size) return finish('EXCLUDED');
  const current = job.completeDescription && review?.descriptionHash === hash(job.description) && review?.policyHash === policy.hash;
  for (const dimension of dimensions) {
    const item = current && review.gates?.[dimension];
    if (item && ['PASS','FAIL'].includes(item.result) && text(item.reason).trim() && quoteIn(job.description, item.quote)) {
      check(dimension, item.result, item.reason, item.quote);
    } else check(dimension, 'UNKNOWN', 'Exact evidence and assessment required');
  }
  if (!hasPublishedSalary(job.salary) || !job.location.trim()) check('published_metadata', 'UNKNOWN', 'Numeric salary or location unconfirmed');
  if (job.titleEvidencePending) check('description_discovery','UNKNOWN','Saved description-based title filter has not been evaluated');
  if (checks.some(row => row.result === 'FAIL')) return finish('EXCLUDED');
  return finish(checks.some(row => row.result === 'UNKNOWN') ? 'REVIEW' : 'ELIGIBLE');
}

export function rank(job, assessment, review, evidence, masterKey) {
  if (assessment.decision !== 'ELIGIBLE') return null;
  const strengths = review?.evidence, gaps = review?.gaps;
  if (!Array.isArray(strengths) || !strengths.length || !Array.isArray(gaps)) return null;
  if (!strengths.every(item => text(item.reason).trim() && quoteIn(job.description, item.requirement) &&
      Object.hasOwn(evidence, item.source) && quoteIn(evidence[item.source], item.quote) &&
      (!masterKey || (item.source === masterKey ? quoteIn(evidence[masterKey],item.quote) :
        quoteIn(evidence[masterKey],item.masterQuote))))) return null;
  if (!gaps.every(item => text(item.reason).trim() && quoteIn(job.description, item.requirement))) return null;
  const weighted = (rubric, scores) => {
    if (!Object.keys(rubric).every(key => Number.isFinite(scores?.[key]) && scores[key] >= 0 && scores[key] <= 100)) return null;
    return Math.round(Object.entries(rubric).reduce((sum, [key, weight]) => sum + scores[key] * weight, 0)) / 100;
  };
  const score = weighted(weights, review.fit);
  return score === null ? null : {score, secondaryScore:weighted(secondaryWeights, review.secondaryFit), strengths, gaps};
}

