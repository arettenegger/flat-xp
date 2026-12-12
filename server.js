/**
 * Node.js/Express-Server
 *  - lokal:     npm run dev   (rendert jede Seite frisch aus content/)
 *  - SiteGround: npm run build, dann npm start
 *                → liefert die fertige Seite aus dist/ (mit WebP-Bildern) aus;
 *                  fehlt dist/, wird wie lokal live gerendert.
 *
 * Kontaktformular-Versand per SMTP, Zugangsdaten über Umgebungsvariablen:
 *   SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, MAIL_TO
 */
const path = require('path');
const express = require('express');
const { routes } = require('./src/render');
const stats = require('./src/stats');
const { notifyMail, confirmationMail } = require('./src/mail');

const fs = require('fs');

const PORT = process.env.PORT || 3000;
// Entwicklungsmodus nur ausdrücklich (npm run dev); sonst gilt Produktion
const DEV = process.argv.includes('--dev') || process.env.NODE_ENV === 'development';
const DIST = path.join(__dirname, 'dist');
const STATIC = !DEV && fs.existsSync(path.join(DIST, 'index.html'));
const app = express();

app.disable('x-powered-by');
app.set('trust proxy', true);
app.use((req, res, next) => {
  res.set({ 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'strict-origin-when-cross-origin', 'X-Frame-Options': 'SAMEORIGIN' });
  // www.flat-xp.at → flat-xp.at
  if (/^www\.flat-xp\.at$/i.test(req.hostname)) return res.redirect(301, 'https://flat-xp.at' + req.originalUrl);
  next();
});

// Alte WordPress-Pfade
app.get(/^\/wp-content\/uploads\/(.*)$/, (req, res) => res.redirect(301, '/uploads/' + req.params[0]));
app.get(/^\/Purpose\/(.*)$/i, (req, res) => res.redirect(301, '/' + req.params[0]));
app.get(/^\/(feed|comments\/feed)\/?$/, (req, res) => res.redirect(301, '/blog/'));
app.get(/^\/(author|category|tag)\/.*$/, (req, res) => res.redirect(301, '/blog/'));
app.get(/^\/galerien\/[^/]+\/?$/, (req, res) => res.redirect(301, '/galerien/'));
app.all(/^\/(wp-admin|wp-login\.php|xmlrpc\.php|wp-json)/, (req, res) => res.sendStatus(410));

const cache = (res, file) => {
  if (/\.html$/.test(file)) res.set('Cache-Control', 'no-cache');
  else if (/\.(webp|jpe?g|png|gif|svg|woff2?)$/i.test(file)) res.set('Cache-Control', 'public, max-age=31536000');
  else res.set('Cache-Control', 'public, max-age=2592000');
};
/* ---------- Verwaltung: Firebase-Anmeldung prüfen, dann GitHub-Zugriff weiterreichen ----------
   Umgebungsvariablen: FIREBASE_PROJECT_ID, ADMIN_EMAILS (Komma-Liste), GITHUB_TOKEN;
   Content Creator stehen in config/editors.json (optional zusätzlich EDITOR_EMAILS)
   (Fine-grained Token nur für das Repo: Contents read/write, Actions read).
   Rollen: ADMIN_EMAILS dürfen alles. EDITOR_EMAILS (Content Creator) dürfen nur News-Beiträge
   anlegen und ändern und Bilder hochladen – nichts löschen, keine Seiten oder Einstellungen. */
const REPO = process.env.GITHUB_REPO || 'arettenegger/flat-xp';
const BRANCH = 'main';
const emailList = v => (v || '').toLowerCase().split(',').map(s => s.trim()).filter(Boolean);
const ADMINS = emailList(process.env.ADMIN_EMAILS);
// Content Creator: aus config/editors.json und/oder der Umgebungsvariablen EDITOR_EMAILS
const EDITORS = (() => {
  let file = [];
  try { file = JSON.parse(fs.readFileSync(path.join(__dirname, 'config', 'editors.json'), 'utf8')).editors || []; } catch (e) { /* keine Datei */ }
  return [...new Set([...file.map(x => String(x).trim().toLowerCase()).filter(Boolean), ...emailList(process.env.EDITOR_EMAILS)])];
})();
// Content Creator hat Vorrang: wer dort steht, ist eingeschränkt – auch wenn er zusätzlich in ADMIN_EMAILS steht
const roleOf = email => { const e = String(email || '').toLowerCase(); return EDITORS.includes(e) ? 'editor' : ADMINS.includes(e) ? 'admin' : null; };
const { checkEditor } = require('./src/editor-guard');
const ghApi = async (url, opts = {}) => fetch('https://api.github.com' + url, {
  ...opts,
  headers: {
    Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28',
    Authorization: 'Bearer ' + process.env.GITHUB_TOKEN, 'User-Agent': 'flat-xp-admin',
    ...(opts.body ? { 'Content-Type': 'application/json' } : {}),
  },
});
// aktueller Stand von main (für die Prüfung der Editor-Änderungen)
async function headState() {
  const ref = await (await ghApi(`/repos/${REPO}/git/ref/heads/${BRANCH}`)).json();
  const commit = await (await ghApi(`/repos/${REPO}/git/commits/${ref.object.sha}`)).json();
  return { head: ref.object.sha, tree: commit.tree.sha };
}
const editorState = { trees: new Map(), commits: new Set() }; // geprüfte Bäume (→ Basis-Commit) und Commits
let joseLib, jwks;
async function verifyFirebase(idToken) {
  const pid = process.env.FIREBASE_PROJECT_ID;
  if (!pid) throw Object.assign(new Error('FIREBASE_PROJECT_ID ist am Server nicht gesetzt.'), { status: 500 });
  joseLib = joseLib || await import('jose');
  jwks = jwks || joseLib.createRemoteJWKSet(new URL('https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com'));
  const { payload } = await joseLib.jwtVerify(idToken, jwks, { issuer: 'https://securetoken.google.com/' + pid, audience: pid });
  return payload;
}
app.use('/admin/api/github', express.json({ limit: '25mb' }), async (req, res) => {
  try {
    if (!process.env.GITHUB_TOKEN) return res.status(500).json({ message: 'GITHUB_TOKEN ist am Server nicht gesetzt.' });
    if (!ADMINS.length && !EDITORS.length) return res.status(403).json({ message: 'ADMIN_EMAILS ist am Server nicht gesetzt – niemand darf ändern.' });
    const m = /^Bearer (.+)$/.exec(req.get('authorization') || '');
    let user;
    try { user = await verifyFirebase(m && m[1]); } catch (e) {
      return res.status(e.status || 401).json({ message: e.status ? e.message : 'Anmeldung abgelaufen – bitte neu anmelden.' });
    }
    const role = roleOf(user.email);
    if (!role) return res.status(403).json({ message: `Das Konto ${user.email} hat keinen Zugriff auf die Verwaltung.` });
    // Rolle für die Oberfläche
    if (req.url === '/me') return res.set('Cache-Control', 'no-store').json({ email: user.email, role });
    // nur dieses Repository, nur die benötigten Methoden
    if (!req.url.startsWith(`/repos/${REPO}/`) || !['GET', 'POST', 'PATCH'].includes(req.method)) return res.status(403).json({ message: 'Nicht erlaubt.' });
    let after = null;
    if (role === 'editor' && req.method !== 'GET') {
      const v = await checkEditor({ method: req.method, url: req.url, body: req.body || {}, repo: REPO, branch: BRANCH, state: editorState, headState });
      if (!v.ok) return res.status(403).json({ message: v.message });
      after = v.after;
    }
    const r = await ghApi(req.url, { method: req.method, body: req.method !== 'GET' ? JSON.stringify(req.body) : undefined });
    const buf = Buffer.from(await r.arrayBuffer());
    if (after && r.ok) { try { after(JSON.parse(buf.toString('utf8'))); } catch (e) { /* egal */ } }
    res.status(r.status).set('Cache-Control', 'no-store').type(r.headers.get('content-type') || 'application/json').send(buf);
  } catch (e) {
    console.error(e);
    res.status(502).json({ message: 'GitHub nicht erreichbar.' });
  }
});

// Webstatistik für die Verwaltung (Admins und Content Creator, nur lesen)
app.get('/admin/api/stats', async (req, res) => {
  const m = /^Bearer (.+)$/.exec(req.get('authorization') || '');
  let user;
  try { user = await verifyFirebase(m && m[1]); } catch (e) {
    return res.status(e.status || 401).json({ message: e.status ? e.message : 'Anmeldung abgelaufen – bitte neu anmelden.' });
  }
  if (!roleOf(user.email)) return res.status(403).json({ message: `Das Konto ${user.email} hat keinen Zugriff auf die Verwaltung.` });
  res.set('Cache-Control', 'no-store').json(stats.report(+req.query.days || 30));
});

// Verwaltung (/admin/)
app.get('/admin', (req, res, next) => (req.originalUrl === '/admin' ? res.redirect(301, '/admin/') : next()));
app.use('/admin', express.static(path.join(__dirname, 'public', 'admin'), { index: 'index.html' }));
if (STATIC) app.use(express.static(DIST, { index: 'index.html', dotfiles: 'ignore', setHeaders: cache }));
app.use(express.static(path.join(__dirname, 'public'), { index: false, setHeaders: DEV ? undefined : cache }));
app.use(express.urlencoded({ extended: false, limit: '20kb' }));

// Nur lokal: Inhalte als Liste, damit die Verwaltung ohne GitHub getestet werden kann
if (DEV) {
  app.get('/__dev/content', (req, res) => {
    const out = {};
    const walk = d => fs.readdirSync(d, { withFileTypes: true }).forEach(e => {
      const p = path.join(d, e.name);
      if (e.isDirectory()) walk(p); else if (p.endsWith('.json')) out[path.relative(__dirname, p).replace(/\\/g, '/')] = fs.readFileSync(p, 'utf8');
    });
    walk(path.join(__dirname, 'content'));
    res.json(out);
  });
  // Statistik ohne Anmeldung – nur lokal zum Testen der Ansicht
  app.get('/__dev/stats', (req, res) => res.json(stats.report(+req.query.days || 30)));
}

let table = null;
function lookup(url) {
  if (DEV || !table) table = new Map(routes().map(r => [r.url, r]));
  return table.get(url);
}

// Besuchszählung (eigene Statistik, ohne Cookies) – gezählt werden nur Seiten, die es gibt
const pageExists = p => {
  if (!STATIC) return !!lookup(p);
  const f = path.join(DIST, p, 'index.html');
  return f.startsWith(DIST + path.sep) && fs.existsSync(f);
};
app.post('/api/hit', express.text({ type: '*/*', limit: '2kb' }), (req, res) => {
  try { stats.hit(req, req.body, pageExists); } catch (e) { /* Zählung darf nie stören */ }
  res.status(204).end();
});

// Formular-Ziel ist bewusst keine Datei, sonst beantwortet SiteGrounds nginx die Anfrage selbst
app.post(['/kontakt/senden/', '/kontakt/senden', '/kontakt.php'], async (req, res) => {
  const b = req.body || {};
  // Das Formular sendet per fetch und erwartet JSON – ohne JavaScript bleibt es bei Weiterleitung bzw. Text
  const wantsJson = /application\/json/.test(req.get('accept') || '');
  const done = () => (wantsJson ? res.json({ ok: true }) : res.redirect(303, '/kontakt/danke/'));
  const fail = (code, msg) => (wantsJson ? res.status(code).json({ ok: false, error: msg }) : res.status(code).send(msg));
  if (b.website) return done();
  // Felder begrenzen und Zeilenumbrüche aus einzeiligen Angaben entfernen
  const line = (v, max) => String(v || '').replace(/[\r\n\t]+/g, ' ').trim().slice(0, max);
  const f = {
    name: line(b.name, 100).replace(/[<>"]/g, ''), email: line(b.email, 150), telefon: line(b.telefon, 50),
    betreff: line(b.betreff, 150), nachricht: String(b.nachricht || '').trim().slice(0, 5000),
  };
  if (!f.name || !f.nachricht || !/^[^@\s<>"]+@[^@\s<>"]+\.[^@\s<>"]+$/.test(f.email) || !b.dsgvo) {
    return fail(400, 'Bitte Name, gültige E-Mail, Nachricht und Zustimmung angeben.');
  }
  // Schutz vor Missbrauch (die Bestätigung geht an die eingegebene Adresse): höchstens 3 Anfragen je IP in 10 Minuten
  if (!contactAllowed(req.ip || '')) return fail(429, 'Sie haben gerade schon mehrere Nachrichten gesendet. Bitte versuchen Sie es in ein paar Minuten noch einmal.');
  const text = `Name: ${f.name}\nE-Mail: ${f.email}\nTelefon: ${f.telefon}\nBetreff: ${f.betreff}\n\n${f.nachricht}`;
  // Versand: SMTP, falls in SiteGround hinterlegt – sonst über das Mailsystem des Servers (sendmail).
  // MAIL_DRY=1 (nur zum Testen): Mails werden nicht verschickt, sondern im Log ausgegeben.
  const TO = process.env.MAIL_TO || 'info@flat-xp.at';
  const FROM = process.env.MAIL_FROM || process.env.SMTP_USER || 'info@flat-xp.at';
  const SENDMAIL = ['/usr/sbin/sendmail', '/usr/bin/sendmail'].find(x => fs.existsSync(x));
  const DRY = !!process.env.MAIL_DRY;
  if (!DRY && !process.env.SMTP_HOST && !SENDMAIL) {
    console.log('--- Kontaktanfrage (kein Mailversand möglich) ---\n' + text);
    return done();
  }
  const nodemailer = require('nodemailer');
  const t = DRY ? nodemailer.createTransport({ jsonTransport: true })
    : process.env.SMTP_HOST
      ? nodemailer.createTransport({
        host: process.env.SMTP_HOST, port: +(process.env.SMTP_PORT || 465), secure: +(process.env.SMTP_PORT || 465) === 465,
        auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
      })
      : nodemailer.createTransport({ sendmail: true, path: SENDMAIL, newline: 'unix' });
  const via = DRY ? 'Testmodus' : process.env.SMTP_HOST ? 'SMTP' : 'sendmail';
  try {
    const notify = notifyMail(f);
    const info = await t.sendMail({
      from: `Flat-XP Website <${FROM}>`, to: TO,
      replyTo: { name: f.name, address: f.email },
      subject: 'Anfrage über flat-xp.at' + (f.betreff ? ': ' + f.betreff : '') + ' – ' + f.name, text: notify.text, html: notify.html,
    });
    if (DRY) console.log('--- Testmodus: Mail an Flat-XP ---\n' + info.message);
    console.log('Kontaktanfrage gesendet an ' + TO + ' (' + via + ')');
  } catch (e) {
    console.error(e);
    return fail(500, 'Die Nachricht konnte nicht gesendet werden. Bitte direkt an info@flat-xp.at schreiben.');
  }
  // Bestätigung an den Absender – ein Fehler hier ändert nichts daran, dass die Anfrage angekommen ist
  try {
    const mail = confirmationMail(f);
    const info = await t.sendMail({
      from: `Flat-XP <${FROM}>`, to: { name: f.name, address: f.email }, replyTo: TO,
      subject: 'Ihre Nachricht an Flat-XP ist angekommen', text: mail.text, html: mail.html,
      headers: { 'Auto-Submitted': 'auto-replied', 'X-Auto-Response-Suppress': 'All' },
    });
    if (DRY) console.log('--- Testmodus: Bestätigung an Absender ---\n' + info.message);
    console.log('Bestätigung gesendet an den Absender (' + via + ')');
  } catch (e) { console.error('Bestätigung konnte nicht gesendet werden:', e.message); }
  done();
});

// Drosselung des Kontaktformulars je IP
const contactHits = new Map();
function contactAllowed(ip) {
  const now = Date.now();
  const list = (contactHits.get(ip) || []).filter(x => now - x < 600000);
  const ok = list.length < 3;
  if (ok) list.push(now);
  contactHits.set(ip, list);
  return ok;
}
setInterval(() => { const now = Date.now(); for (const [k, v] of contactHits) if (!v.some(x => now - x < 600000)) contactHits.delete(k); }, 600000).unref();


app.get(/.*/, (req, res) => {
  if (STATIC) {
    // dist/ hat jede Seite als Ordner/index.html; was hier ankommt, gibt es nicht
    if (!req.path.endsWith('/') && !/\.\w+$/.test(req.path)) return res.redirect(301, req.path + '/');
    return res.status(404).sendFile('404.html', { root: DIST }); // root nötig: SiteGround-Pfad enthält .nodeapp
  }
  let url = decodeURIComponent(req.path);
  if (!url.endsWith('/') && !/\.\w+$/.test(url)) return res.redirect(301, url + '/');
  const r = lookup(url);
  if (r) return res.type('html').send(r.render());
  res.status(404).type('html').send(lookup('/404.html').render());
});

// Fehler nie mit technischen Details anzeigen
app.use((err, req, res, next) => {
  console.error(err);
  res.status(err.status || 500).type('text').send(err.status === 404 ? 'Seite nicht gefunden.' : 'Es ist ein Fehler aufgetreten.');
});

app.listen(PORT, () => console.log(`Flat-XP läuft auf http://localhost:${PORT}` + (STATIC ? ' (fertige Seite aus dist/)' : DEV ? ' (Entwicklung)' : ' (live gerendert)')));
