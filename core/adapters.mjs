import {readFileSync, existsSync} from 'node:fs';
import {join, resolve, relative} from 'node:path';
export const read = file => readFileSync(file, 'utf8').replace(/^\uFEFF/, '');
export const json = file => JSON.parse(read(file));
const lines = value => value.split(/\r?\n/);
const assert = (ok, label) => { if (!ok) throw Error('Invalid schema: ' + label); };

export function url(value) {
  try {
    const u = new URL(value);
    if (!/^https?:$/.test(u.protocol) || u.username || u.password) return null;
    for (const k of [...u.searchParams.keys()]) if (/^(utm_.+|gh_src|source|ref|referral|sourceId)$/i.test(k)) u.searchParams.delete(k);
    u.searchParams.sort(); u.hash = '';
    return u.href;
  } catch { return null; }
}
export function pipeline(value, source) {
  assert(/^# Pipeline\b/m.test(value), source);
  return lines(value).flatMap((line, index) => {
    const m = /^- \[([ xX])\] (.+)$/.exec(line);
    if (!m) return [];
    const [url, company, role, location, ...metadata] = m[2].split(/\s+\|\s+/);
    return [{url, company, role, location, metadata, status: m[1] === ' ' ? 'Pending' : 'Processed', source: source + ':' + (index + 1)}];
  });
}
export function history(value, source) {
  const [header, ...rows] = lines(value);
  assert(header.split('\t').slice(0, 7).join('\t') === 'url\tfirst_seen\tportal\ttitle\tcompany\tstatus\tlocation', source);
  return rows.filter(Boolean).map((line, index) => {
    const [link, firstSeen, portal, role, company, status, location, ...extra] = line.split('\t');
    assert(url(link) && firstSeen && status, source + ':' + (index + 2));
    return {url: link, firstSeen, portal, role, company, status, location, extra, source: source + ':' + (index + 2)};
  });
}
export function csvRows(value) {
  const rows = [];
  let row = [], cell = '', quoted = false;
  for (let i = 0; i < value.length; i++) {
    const c = value[i];
    if (c === '"' && quoted && value[i + 1] === '"') { cell += '"'; i++; }
    else if (c === '"') { assert(quoted || !cell, 'CSV quoting'); quoted = !quoted; }
    else if (!quoted && [',', '\n', '\r'].includes(c)) {
      row.push(cell); cell = '';
      if (c === ',') continue;
      if (c === '\r' && value[i + 1] === '\n') i++;
      if (row.some(Boolean)) rows.push(row);
      row = [];
    } else cell += c;
  }
  assert(!quoted, 'CSV quoting');
  if (row.length || cell) rows.push([...row, cell]);
  return rows;
}
export function aiTracker(value, source) {
  const [header, ...rows] = csvRows(value);
  assert(['company','role','status','source'].every(k => header?.includes(k)), source);
  return rows.map((row, index) => {
    assert(row.length === header.length, source + ' record ' + (index + 2));
    const item = Object.fromEntries(header.map((k, i) => [k, row[i]]));
    assert(item.company && item.role && item.status, source);
    return {...item, url: url(item.source), source: source + ' record ' + (index + 2), tracker: true};
  });
}
export function seen(data, source) {
  assert(data?.seen && typeof data.seen === 'object' && !Array.isArray(data.seen), source);
  return Object.entries(data.seen).map(([key, row]) => {
    assert(row.title && row.company && url(row.url ?? key) && row.status, source);
    return {...row, role: row.title, url: row.url ?? key, source: source + ' ' + key};
  });
}
export function queue(data, source) {
  assert(Array.isArray(data?.jobs) && data.jobs.length === data.count, source);
  return data.jobs.map(row => {
    assert(row.employer && row.title && url(row.identity_url || row.url), source);
    return {...row, company: row.employer, role: row.title, officialUrl: row.identity_url,
      status: row.workflow_status, source: source + ' #' + row.queue_order};
  });
}
export function tracker(root, parser) {
  const file = join(root, 'data/applications.md');
  const input = lines(read(file)), columns = parser.resolveColumns(input);
  return input.flatMap((line, index) => {
    if (!/^\|\s*\d+\s*\|/.test(line)) return [];
    const row = parser.parseTrackerRow(line, columns);
    assert(row?.company && row.role && row.status, file + ':' + (index + 1));
    const report = /\]\(([^)]+)\)/.exec(row.report)?.[1];
    const target = report && resolve(root, 'data', report);
    const rel = target && relative(root, target);
    const body = target && rel && !rel.startsWith('..') && existsSync(target) ? read(target) : '';
    const url = /\*\*URL:\*\*\s*(https?:\/\/[^\s>)]+)/.exec(body)?.[1];
    const requisitionId = /(?:^|\b(?:req(?:uisition)?(?: ID)?|job ID|reference)\s*[:#]?\s*)([A-Z]{1,4}\d{4,}|\d{6,})(?=\s*[;,)]|$)/i.exec(row.notes)?.[1];
    return [{...row, url, requisitionId, tracker: true, source: file + ':' + (index + 1)}];
  });
}

