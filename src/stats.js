/**
 * Eigene Webstatistik – ohne Cookies und ohne Fremdanbieter.
 * Gespeichert werden nur Summen pro Tag (Aufrufe, Besucher, Seiten, Herkunft, Gerät).
 * Besucher werden nur innerhalb eines Tages wiedererkannt: über einen Hash aus
 * IP-Adresse, Browser und einem zufälligen Tages-Schlüssel, der täglich neu erzeugt
 * wird. IP-Adressen werden nie gespeichert.
 *
 * Ablage außerhalb des App-Ordners (übersteht jedes Deployment):
 *   STATS_DIR (Umgebungsvariable) oder ~/flat-xp-stats/stats.json
 */
const fs = require('fs');
const path = require('path');
const os = require('os');
const crypto = require('crypto');

const DIR = process.env.STATS_DIR || path.join(os.homedir(), 'flat-xp-stats');
const FILE = path.join(DIR, 'stats.json');
const KEEP_DAYS = 800; // gut zwei Jahre, damit 12 Monate mit dem Jahr davor verglichen werden können
const MAX_KEYS = 400; // Schutz gegen aufgeblähte Tageslisten
const BOT = /bot|crawl|spider|slurp|facebookexternalhit|headless|lighthouse|pagespeed|preview|monitor|curl|wget|python|java\/|httpclient|axios|node-fetch/i;
const OWN = /(^|\.)flat-xp\.at$|sg-host\.com$|^localhost$|^127\.0\.0\.1$/i;

let data = { days: {}, today: null };
try { data = { days: {}, today: null, ...JSON.parse(fs.readFileSync(FILE, 'utf8')) }; } catch (e) { /* noch keine Daten */ }

// Tag nach österreichischer Zeit (JJJJ-MM-TT)
const dayKey = (d = new Date()) => d.toLocaleDateString('sv-SE', { timeZone: 'Europe/Vienna' });
// Tag, der i Tage vor heute liegt (sommerzeitsicher)
const daysAgo = i => new Date(Date.parse(dayKey() + 'T12:00:00Z') - i * 864e5).toISOString().slice(0, 10);

let seen = new Set();
function todayState() {
  const day = dayKey();
  if (!data.today || data.today.day !== day) {
    data.today = { day, salt: crypto.randomBytes(16).toString('hex'), seen: [] };
    seen = new Set();
  } else if (!seen.size && data.today.seen.length) {
    seen = new Set(data.today.seen);
  }
  return data.today;
}

let timer = null;
function save() {
  if (timer) return;
  timer = setTimeout(() => {
    timer = null;
    try {
      // alte Tage entfernen
      const cut = daysAgo(KEEP_DAYS);
      Object.keys(data.days).forEach(k => { if (k < cut) delete data.days[k]; });
      if (data.today) data.today.seen = [...seen];
      fs.mkdirSync(DIR, { recursive: true });
      const tmp = FILE + '.tmp';
      fs.writeFileSync(tmp, JSON.stringify(data));
      fs.renameSync(tmp, FILE);
    } catch (e) { console.error('Statistik konnte nicht gespeichert werden:', e.message); }
  }, 20000);
  timer.unref && timer.unref();
}
function flush() {
  if (!timer) return;
  clearTimeout(timer);
  timer = null;
  try {
    if (data.today) data.today.seen = [...seen];
    fs.mkdirSync(DIR, { recursive: true });
    fs.writeFileSync(FILE, JSON.stringify(data));
  } catch (e) { /* egal */ }
}
process.on('SIGTERM', () => { flush(); process.exit(0); });
process.on('SIGINT', () => { flush(); process.exit(0); });

function source(ref) {
  let host = '';
  try { host = new URL(ref).hostname.toLowerCase().replace(/^www\./, ''); } catch (e) { return 'Direkt / Lesezeichen'; }
  if (!host || OWN.test(host)) return 'Direkt / Lesezeichen';
  if (/(^|\.)google\./.test(host)) return 'Google';
  if (/(^|\.)bing\.com$/.test(host)) return 'Bing';
  if (/duckduckgo\./.test(host)) return 'DuckDuckGo';
  if (/ecosia\./.test(host)) return 'Ecosia';
  if (/(^|\.)(facebook\.com|fb\.com|fb\.me)$/.test(host)) return 'Facebook';
  if (/instagram\.com$/.test(host)) return 'Instagram';
  return host.slice(0, 60);
}
const device = w => (!w ? 'Unbekannt' : w < 768 ? 'Handy' : w < 1100 ? 'Tablet' : 'Computer');
const inc = (obj, key) => { if (key in obj || Object.keys(obj).length < MAX_KEYS) obj[key] = (obj[key] || 0) + 1; };

// einfache Drosselung je IP
const rate = new Map();
setInterval(() => rate.clear(), 60000).unref();

/** Einen Seitenaufruf zählen. exists(path) prüft, ob es die Seite gibt. */
function hit(req, raw, exists) {
  const ua = req.get('user-agent') || '';
  if (!ua || BOT.test(ua)) return;
  const ip = req.ip || '';
  const n = (rate.get(ip) || 0) + 1;
  rate.set(ip, n);
  if (n > 60) return;
  let b;
  try { b = JSON.parse(String(raw || '')); } catch (e) { return; }
  let p = String(b.p || '').split(/[?#]/)[0];
  try { p = decodeURI(p); } catch (e) { return; }
  if (!/^\/[\w\-/.äöüß]{0,200}$/i.test(p) || p.includes('..') || p.startsWith('/admin')) return;
  if (!p.endsWith('/') && !/\.\w+$/.test(p)) p += '/';
  if (!exists(p)) return;

  const t = todayState();
  const id = crypto.createHash('sha256').update(t.salt + ip + ua).digest('hex').slice(0, 16);
  const isNew = !seen.has(id);
  const d = data.days[t.day] || (data.days[t.day] = { views: 0, visitors: 0, pages: {}, sources: {}, devices: {} });
  d.views++;
  inc(d.pages, p);
  if (isNew) {
    seen.add(id);
    d.visitors++;
    inc(d.sources, source(b.r));
    inc(d.devices, device(+b.w || 0));
  }
  save();
}

/** Tageswerte der letzten n Tage (älteste zuerst), fehlende Tage als 0 */
function report(n) {
  n = Math.max(1, Math.min(KEEP_DAYS, n | 0 || 30));
  const out = [];
  for (let i = n - 1; i >= 0; i--) {
    const k = daysAgo(i);
    out.push({ day: k, ...(data.days[k] || { views: 0, visitors: 0, pages: {}, sources: {}, devices: {} }) });
  }
  const first = Object.keys(data.days).sort()[0] || null;
  return { days: out, since: first };
}

module.exports = { hit, report };
