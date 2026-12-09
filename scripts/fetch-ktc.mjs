// Scrapes KeepTradeCut dynasty + redraft values and writes data/ktc.json.
// Run by .github/workflows/ktc.yml. Requires Node 18+ (global fetch).
// Exits non-zero (leaving the existing file untouched) if the dynasty pull fails.
import { writeFile, mkdir, readFile } from 'node:fs/promises';

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36';
const PAGES = {
  dynasty: 'https://keeptradecut.com/dynasty-rankings?page=0&filters=QB|WR|RB|TE|RDP&format=2',
  redraft: 'https://keeptradecut.com/fantasy-rankings?page=0&filters=QB|WR|RB|TE&format=2'
};

// Parse a balanced JSON array starting at html[start] === '['.
function parseArrayAt(html, start) {
  let depth = 0, inStr = null, esc = false;
  for (let i = start; i < html.length; i++) {
    const c = html[i];
    if (esc) { esc = false; continue; }
    if (inStr) { if (c === '\\') esc = true; else if (c === inStr) inStr = null; continue; }
    if (c === '"' || c === "'") { inStr = c; continue; }
    if (c === '[') depth++;
    else if (c === ']' && --depth === 0) {
      try { return JSON.parse(html.slice(start, i + 1)); } catch { return null; }
    }
  }
  return null;
}

// Find the player array: first the classic `var playersArray = [...]`, then any
// array literal whose first object has a playerName key.
function extractPlayersArray(html) {
  const idx = html.indexOf('playersArray');
  if (idx >= 0) {
    const a = parseArrayAt(html, html.indexOf('[', idx));
    if (Array.isArray(a) && a.length >= 50) return a;
  }
  const re = /\[\s*\{\s*"playerName"/g;
  let m;
  while ((m = re.exec(html))) {
    const a = parseArrayAt(html, m.index);
    if (Array.isArray(a) && a.length >= 50) return a;
  }
  return null;
}

function diagnose(kind, status, html) {
  const title = (html.match(/<title>([^<]*)<\/title>/i) || [])[1];
  const markers = ['playersArray', 'playerName', 'superflexValues', 'oneQBValues', 'onePlayer',
    '__NEXT_DATA__', 'Just a moment', 'cf-chl', 'challenge-platform', 'Attention Required'];
  console.log(`[${kind}] status=${status} bytes=${html.length} title=${JSON.stringify(title)}`);
  for (const k of markers) {
    const i = html.indexOf(k);
    console.log(`  ${k}: ${i < 0 ? '-' : 'at ' + i + ' :: ' + JSON.stringify(html.slice(Math.max(0, i - 80), i + 160))}`);
  }
}

const slimVals = v => v && v.value ? { value: v.value, overallTrend: v.overallTrend ?? null } : null;

// KTC (late Nov 2026) stopped inlining players: the page ships `playersArray = []` and loads
// /<route>-rankings/player-pool?v=<playersVersion>&sr=<schemaRev> via dataCache.js. That
// endpoint 403s without the page's session cookie + Referer, so we fetch the page first.
const ROUTES = { dynasty: 'dynasty', redraft: 'fantasy' };

function cookieHeader(res) {
  const raw = typeof res.headers.getSetCookie === 'function' ? res.headers.getSetCookie() : [];
  return raw.map(c => c.split(';')[0]).join('; ');
}

async function schemaRev(html) {
  const src = (html.match(/src="([^"]*dataCache\.js[^"]*)"/) || [])[1];
  if (!src) return '2';
  try {
    const js = await (await fetch(new URL(src, 'https://keeptradecut.com'), { headers: { 'User-Agent': UA } })).text();
    return (js.match(/KTC_DATA_CACHE_SCHEMA_REV\s*=\s*['"]?([^'";\s]+)/) || [])[1] || '2';
  } catch { return '2'; }
}

function parseIds(html) {
  const m = html.match(/var filteredPlayersIds = (\[[^\]]*\])/);
  try { return m ? JSON.parse(m[1]) : null; } catch { return null; }
}

async function fetchPool(kind, pageRes, html) {
  const version = (html.match(/playersVersion = '([^']+)'/) || [])[1];
  if (!version) return null;
  const url = `https://keeptradecut.com/${ROUTES[kind]}-rankings/player-pool?v=${encodeURIComponent(version)}&sr=${encodeURIComponent(await schemaRev(html))}`;
  const res = await fetch(url, {
    headers: {
      'User-Agent': UA, 'Accept': 'application/json, */*', 'Accept-Language': 'en-US,en;q=0.9',
      'Referer': PAGES[kind], 'Cookie': cookieHeader(pageRes), 'X-KTC-Players-Version': version
    }
  });
  if (!res.ok) { console.warn(`[${kind}] player-pool HTTP ${res.status}`); return null; }
  let pool = await res.json();
  if (!Array.isArray(pool)) pool = Object.values(pool).find(Array.isArray) || [];
  // Match the page's own filter (positions/format from the URL), same as ktcFilterPlayerPool.
  const ids = parseIds(html);
  if (ids && ids.length) { const want = new Set(ids); const f = pool.filter(p => want.has(p.playerID)); if (f.length >= 50) pool = f; }
  return pool;
}

async function pull(kind) {
  const res = await fetch(PAGES[kind], {
    headers: { 'User-Agent': UA, 'Accept': 'text/html,application/xhtml+xml', 'Accept-Language': 'en-US,en;q=0.9' }
  });
  if (!res.ok) throw new Error(`${kind}: HTTP ${res.status}`);
  const html = await res.text();
  let arr = extractPlayersArray(html);                    // old inline format, if it ever returns
  if (!Array.isArray(arr) || arr.length < 50) arr = await fetchPool(kind, res, html);
  if (!Array.isArray(arr) || arr.length < 50) {
    diagnose(kind, res.status, html);
    throw new Error(`${kind}: player data not found (inline or player-pool)`);
  }
  const rows = arr.map(p => ({
    playerName: p.playerName,
    position: p.position,
    oneQBValues: slimVals(p.oneQBValues),
    superflexValues: slimVals(p.superflexValues)
  })).filter(p => p.playerName && (p.oneQBValues || p.superflexValues));
  // Pool comes in roster order, not rank order; keep the old value-descending order.
  const v = p => (p.superflexValues?.value ?? p.oneQBValues?.value ?? 0);
  rows.sort((a, b) => v(b) - v(a));
  if (rows.length < 50) throw new Error(`${kind}: only ${rows.length} rows with values`);
  return rows;
}

const dynasty = await pull('dynasty'); // let this throw — no point writing without it
let redraft = [];
try { redraft = await pull('redraft'); }
catch (err) {
  console.warn('Redraft pull failed, keeping previous redraft data:', err.message);
  try { redraft = JSON.parse(await readFile('data/ktc.json', 'utf8')).redraft || []; } catch {}
}

await mkdir('data', { recursive: true });
await writeFile('data/ktc.json', JSON.stringify({ updated: new Date().toISOString(), dynasty, redraft }));
console.log(`Wrote ${dynasty.length} dynasty / ${redraft.length} redraft rows`);
