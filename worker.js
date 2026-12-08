/* افحص أرضي — Cloudflare Worker: serves the site and answers /api/* by reading data services that browsers
   cannot query directly (no CORS). Results are cached at the edge for 30 days. */
const DAY = 86400;

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    if (!url.pathname.startsWith('/api/')) return env.ASSETS.fetch(request);
    if (url.pathname === '/api/ovl') return overtureLatest(ctx);
    if (url.pathname === '/api/ovt') return overtureRange(url, ctx);
    const lat = parseFloat(url.searchParams.get('lat')), lon = parseFloat(url.searchParams.get('lon'));
    if (!(Math.abs(lat) <= 90 && Math.abs(lon) <= 180)) return json({ ok: false, error: 'bad coordinates' }, 400);
    const cache = caches.default, key = new Request(url.origin + url.pathname + '?lat=' + lat.toFixed(4) + '&lon=' + lon.toFixed(4));
    const hit = await cache.match(key); if (hit) return hit;
    let out;
    try {
      if (url.pathname === '/api/wtd') out = await waterTable(lat, lon);
      else if (url.pathname === '/api/flood') out = await riverFlood(lat, lon);
      else return json({ ok: false, error: 'unknown endpoint' }, 404);
    } catch (e) { return json({ ok: false, error: String(e && e.message || e) }, 502); }
    const res = json(out, 200, out.ok ? 30 * DAY : 3600);
    if (out.ok) ctx.waitUntil(cache.put(key, res.clone()));
    return res;
  }
};

function json(o, status, maxAge) {
  return new Response(JSON.stringify(o), { status: status || 200, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'public, max-age=' + (maxAge || 0), 'access-control-allow-origin': '*' } });
}

/* Global water-table depth, Fan, Li & Miguez-Macho (2013), Science 339: 940–943 — NetCDF Subset Service point read */
async function waterTable(lat, lon) {
  const base = 'https://vortices.npm.ac.uk/thredds/ncss/grid/usc/water-table-depth/wtd_Europe_and_Asia_CF.nc';
  const tries = [base + '?var=wtd&latitude=' + lat + '&longitude=' + lon + '&accept=csv', base + '?var=WTD&latitude=' + lat + '&longitude=' + lon + '&accept=csv'];
  for (const u of tries) {
    const r = await fetch(u, { cf: { cacheTtl: 30 * DAY } });
    if (!r.ok) continue;
    const txt = await r.text(), lines = txt.trim().split(/\r?\n/);
    if (lines.length < 2) continue;
    const cells = lines[lines.length - 1].split(','), v = parseFloat(cells[cells.length - 1]);
    if (isFinite(v)) return { ok: true, wtd: Math.abs(v), src: 'Fan et al. 2013' };
  }
  return { ok: false, error: 'no value' };
}

/* GloFAS / JRC CEMS river flood hazard, 100-year return period — WMS GetFeatureInfo at the point */
async function riverFlood(lat, lon) {
  const d = 0.002, bbox = [lon - d, lat - d, lon + d, lat + d].join(',');
  const base = 'https://ows.globalfloods.eu/glofas-ows/ows.py?service=WMS&version=1.1.1&request=GetFeatureInfo&layers=FloodHazard100y&query_layers=FloodHazard100y&styles=&srs=EPSG:4326&bbox=' + bbox + '&width=101&height=101&x=50&y=50';
  for (const fmt of ['application/json', 'text/plain', 'text/html']) {
    const r = await fetch(base + '&info_format=' + encodeURIComponent(fmt), { cf: { cacheTtl: 30 * DAY } });
    if (!r.ok) continue;
    const txt = await r.text();
    if (/exception|error/i.test(txt) && !/value|depth|band/i.test(txt)) continue;
    let v = null;
    try { const j = JSON.parse(txt); const p = j.features && j.features[0] && j.features[0].properties; if (p) for (const k in p) { const n = parseFloat(p[k]); if (isFinite(n)) { v = n; break; } } } catch (e) {
      const m = txt.match(/(?:value|depth|band[_ ]?1|GRAY_INDEX)\s*[=:]\s*(-?[\d.]+)/i); if (m) v = parseFloat(m[1]);
    }
    if (v === null && /no\s*(data|features)|feature count\s*:\s*0/i.test(txt)) return { ok: true, depth: 0, src: 'GloFAS FloodHazard100y' };
    if (v !== null) return { ok: true, depth: v < 0 || v > 1000 ? 0 : v, src: 'GloFAS FloodHazard100y' };
  }
  return { ok: false, error: 'no value' };
}

/* Overture Maps places (open data: Meta, Microsoft, Foursquare and others, ODbL/CDLA) — the latest release's PMTiles archive.
   /api/ovl → { ok, rel, url } ; /api/ovt?rel=…&o=offset&n=length → the bytes (a range read through the edge cache). */
const OV_HOST = 'https://overturemaps-extras-us-west-2.s3.us-west-2.amazonaws.com/tiles/';
async function overtureLatest(ctx) {
  const key = new Request('https://cache.ifhas/ovl'), cache = caches.default, hit = await cache.match(key);
  if (hit) return hit;
  let rel = null;
  try { const r = await fetch('https://stac.overturemaps.org/catalog.json'); if (r.ok) { const j = await r.json(); rel = j.latest || ((j.links || []).find(l => l.latest) || {}).href; if (rel) rel = String(rel).replace(/^\.?\/?/, '').replace(/\/catalog\.json$/, ''); } } catch (e) {}
  if (!rel || !/^\d{4}-\d{2}-\d{2}\.\d+$/.test(rel)) return json({ ok: false, error: 'no release' }, 502);
  const res = json({ ok: true, rel, url: OV_HOST + rel + '/places.pmtiles' }, 200, DAY);
  ctx.waitUntil(cache.put(key, res.clone()));
  return res;
}
async function overtureRange(url, ctx) {
  const rel = url.searchParams.get('rel') || '', o = parseInt(url.searchParams.get('o'), 10), n = parseInt(url.searchParams.get('n'), 10);
  if (!/^\d{4}-\d{2}-\d{2}\.\d+$/.test(rel) || !(o >= 0) || !(n > 0 && n <= 4 * 1024 * 1024)) return json({ ok: false, error: 'bad range' }, 400);
  const key = new Request('https://cache.ifhas/ovt/' + rel + '/' + o + '/' + n), cache = caches.default, hit = await cache.match(key);
  if (hit) return hit;
  const r = await fetch(OV_HOST + rel + '/places.pmtiles', { headers: { Range: 'bytes=' + o + '-' + (o + n - 1) } });
  if (!(r.status === 206 || r.status === 200)) return json({ ok: false, error: 'upstream ' + r.status }, 502);
  let body = await r.arrayBuffer();
  if (r.status === 200 && body.byteLength > n) body = body.slice(o, o + n);
  const res = new Response(body, { status: 200, headers: { 'content-type': 'application/octet-stream', 'cache-control': 'public, max-age=' + 30 * DAY, 'access-control-allow-origin': '*' } });
  ctx.waitUntil(cache.put(key, res.clone()));
  return res;
}
