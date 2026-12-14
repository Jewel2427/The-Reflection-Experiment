// Tree data: returns ONLY the names (and dates) of people who submitted the Lead Inquiry form.
// Runs on Netlify, so the LeadConnector API key never reaches the browser or the public repo.
//
// Private settings (Netlify > Site configuration > Environment variables, or a local .env that is never committed):
//   GHL_API_KEY      Private Integration token from LeadConnector / GoHighLevel (scope: forms.readonly)
//   GHL_LOCATION_ID  Your sub-account (location) ID
//   GHL_FORM_ID      The Lead Inquiry form ID
//   TREE_PASSCODE    The passcode you type to unlock the Tree page
import { createHash, timingSafeEqual } from 'node:crypto';

const API = 'https://services.leadconnectorhq.com/forms/submissions';
const MAX_PAGES = 20; // up to 2,000 submissions

const json = (status, body) => new Response(JSON.stringify(body), {
  status,
  headers: { 'content-type': 'application/json', 'cache-control': 'no-store', 'x-robots-tag': 'noindex' },
});

function sameSecret(given, expected) {
  const a = createHash('sha256').update(String(given)).digest();
  const b = createHash('sha256').update(String(expected)).digest();
  return timingSafeEqual(a, b);
}

const clean = (v) => (typeof v === 'string' ? v.trim().replace(/\s+/g, ' ').slice(0, 60) : '');

export function toLeaf(s) {
  const o = s.others || {};
  let first = clean(o.first_name || o.firstName || s.firstName);
  let last = clean(o.last_name || o.lastName || s.lastName);
  if (!first && !last) {
    const parts = clean(s.name || o.full_name || '').split(' ').filter(Boolean);
    if (parts.length > 1) { last = parts.pop(); first = parts.join(' '); }
    else first = parts[0] || '';
  }
  return { id: String(s.id || s.contactId || ''), first, last, date: s.createdAt || null };
}

export default async (req) => {
  if (req.method !== 'GET') return json(405, { error: 'Method not allowed' });

  const env = (k) => (globalThis.Netlify?.env?.get?.(k) ?? process.env[k] ?? '').trim();
  const KEY = env('GHL_API_KEY'), LOC = env('GHL_LOCATION_ID'), FORM = env('GHL_FORM_ID'), PASS = env('TREE_PASSCODE');
  if (!KEY || !LOC || !FORM || !PASS) return json(503, { error: 'not_configured' });

  const given = req.headers.get('x-tree-passcode') || '';
  if (!given || !sameSecret(given, PASS)) return json(401, { error: 'wrong_passcode' });

  const leaves = [];
  try {
    for (let page = 1; page <= MAX_PAGES; page++) {
      const url = `${API}?locationId=${encodeURIComponent(LOC)}&formId=${encodeURIComponent(FORM)}&limit=100&page=${page}`;
      const r = await fetch(url, { headers: { Authorization: `Bearer ${KEY}`, Version: '2021-07-28', Accept: 'application/json' } });
      if (!r.ok) return json(502, { error: 'upstream', status: r.status });
      const data = await r.json();
      const subs = Array.isArray(data.submissions) ? data.submissions : [];
      subs.forEach((s) => { const l = toLeaf(s); if (l.id && (l.first || l.last)) leaves.push(l); });
      if (subs.length < 100 || !data.meta?.nextPage) break;
    }
  } catch (e) {
    return json(502, { error: 'upstream' });
  }

  leaves.sort((a, b) => String(b.date).localeCompare(String(a.date)));
  return json(200, { leaves, updated: new Date().toISOString() });
};

export const config = { path: '/api/leaves' };
