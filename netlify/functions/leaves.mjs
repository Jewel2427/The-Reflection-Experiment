// Tree data: returns ONLY the names (and dates) of people who submitted the Lead Inquiry form.
// Runs on Netlify, so the LeadConnector API key never reaches the browser or the public repo.
//
// Private settings (Netlify > Site configuration > Environment variables, or a local .env that is never committed):
//   GHL_API_KEY      Private Integration token from LeadConnector / GoHighLevel (scope: forms.readonly)
//   GHL_LOCATION_ID  Your sub-account (location) ID
//   GHL_FORM_ID      The Lead Inquiry form ID
// The Tree is public for now: no passcode. Results are cached for 60 seconds so visitors
// cannot flood your LeadConnector account with requests.

const API = 'https://services.leadconnectorhq.com/forms/submissions';
const MAX_PAGES = 20; // up to 2,000 submissions

const json = (status, body, cache) => new Response(JSON.stringify(body), {
  status,
  headers: {
    'content-type': 'application/json',
    'cache-control': cache ? 'public, max-age=30' : 'no-store',
    ...(cache ? { 'netlify-cdn-cache-control': 'public, s-maxage=60, stale-while-revalidate=60' } : {}),
    'x-robots-tag': 'noindex',
  },
});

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
  const KEY = env('GHL_API_KEY'), LOC = env('GHL_LOCATION_ID'), FORM = env('GHL_FORM_ID');
  if (!KEY || !LOC || !FORM) return json(503, { error: 'not_configured' });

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
  return json(200, { leaves, updated: new Date().toISOString() }, true);
};

export const config = { path: '/api/leaves' };
