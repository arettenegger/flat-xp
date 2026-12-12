/**
 * Gemeinsamer Renderer: wird von build.js (statische Seite für SiteGround)
 * und server.js (Node/Express) genutzt. Liefert für jede URL fertiges HTML.
 */
const fs = require('fs');
const path = require('path');
const ejs = require('ejs');

const ROOT = path.join(__dirname, '..');
const VIEWS = path.join(ROOT, 'views');
const POSTS_PER_PAGE = 12;
const MONTHS = ['Jänner', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'];

function readJsonDir(dir) {
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir).filter(f => f.endsWith('.json'))
    .map(f => JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')));
}

function loadContent() {
  const site = JSON.parse(fs.readFileSync(path.join(ROOT, 'content', 'site.json'), 'utf8'));
  const pages = readJsonDir(path.join(ROOT, 'content', 'pages'));
  const posts = readJsonDir(path.join(ROOT, 'content', 'posts'))
    .sort((a, b) => new Date(b.date) - new Date(a.date));
  // Beiträge ohne Auszug: Text aus dem Inhalt nehmen
  for (const p of posts) {
    // Titelbild nur verwenden, wenn die Datei existiert
    if (p.image && p.image.startsWith('/') && !fs.existsSync(path.join(ROOT, 'public', decodeURIComponent(p.image)))) p.image = null;
    if (!p.excerpt) {
      p.excerpt = p.html.replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&')
        .replace(/\s+/g, ' ').replace(/\s+([,.!?:;)])/g, '$1').trim().slice(0, 300);
    }
    // Viele Beiträge heißen nur wie ihr Datum: dann den ersten Satz als Überschrift verwenden
    const text = p.excerpt.replace(/^\s*\d{1,2}\.\s?\d{1,2}\.\s?\d{2,4}:?\s*/, '').trim();
    if (/^\s*\d{1,2}\.\s?\d{1,2}\.\s?\d{2,4}\s*$/.test(p.title) && text) {
      const m = text.match(/^(.{12,110}?(?<!\d)[.!?])\s+(?=[A-ZÄÖÜ„"])/);
      const cut = m ? '' : text.slice(0, 80).replace(/\s+\S*$/, '');
      let head = m ? m[1] : cut + ' …';
      head = head.replace(/\s+([!?])/g, '$1').replace(/[.]$/, '');
      p.headline = head;
      p.teaser = m ? text.slice(m[0].length) : '… ' + text.slice(cut.length).trim();
    } else {
      p.headline = p.title;
      p.teaser = text;
    }
  }
  return { site, pages, posts };
}

const fmtDate = d => { const x = new Date(d); return `${x.getDate()}. ${MONTHS[x.getMonth()]} ${x.getFullYear()}`; };
const fmtMonth = d => { const x = new Date(d); return `${MONTHS[x.getMonth()]} ${x.getFullYear()}`; };

function view(name, data) {
  return ejs.render(fs.readFileSync(path.join(VIEWS, name + '.ejs'), 'utf8'), data, {
    filename: path.join(VIEWS, name + '.ejs'),
  });
}

// Bilder im sichtbaren Bereich nicht verzögert laden
function eagerFirst(html, n = 4) {
  let i = 0;
  return html.replace(/ loading="lazy"/g, m => (i++ < n ? '' : m));
}

// Bilder ohne Beschreibung bekommen einen Alternativtext aus der Überschrift (Barrierefreiheit, Bildersuche)
function fillAlt(html, headline) {
  const base = plain(headline).replace(/"/g, '');
  let n = 0;
  return (html || '').replace(/<img\b([^>]*)>/g, (m, attrs) => {
    if (/\balt="[^"]+"/.test(attrs)) return m;
    const w = +((attrs.match(/\bwidth="(\d+)"/) || [])[1] || 0);
    if (w && w < 60) return m.includes('alt=') ? m : '<img alt=""' + attrs + '>'; // kleine Symbole bleiben dekorativ
    n++;
    const alt = n === 1 ? base + ' – Flat Coated Retriever von Flat-XP' : base + ' – Foto ' + n;
    return '<img' + attrs.replace(/\salt=""/, '') + ' alt="' + alt + '">';
  });
}

// Galerie-Bilder: statt des kleinen Vorschaubilds das verlinkte große Bild anzeigen (scharf)
function sharpImages(html) {
  return (html || '').replace(/(<a href="([^"]+)" class="lb"[^>]*>\s*<img[^>]*?\bsrc=")([^"]+)"/g,
    (m, pre, full, thumb) => (/\.(jpe?g|png|webp)(\?|$)/i.test(full) ? pre + full + '"' : m));
}

function firstImage(html) {
  const m = (html || '').match(/<img[^>]+src="([^"]+)"/);
  return m ? m[1] : null;
}

/* ---------- Galerien: Titel, Jahr und Thema je Galerie ---------- */
const GALLERY_META = {
  'alpha-orion-aus-unserm-a-wurf': { title: 'Alpha Orion aus unserem A-Wurf', cat: 'welpen' },
  'unser-b-wurf-13-10-2006': { title: 'Unser B-Wurf', year: 2006, cat: 'welpen' },
  'unser-b-wurf-entwickelt-sich-praechtig': { title: 'Der B-Wurf wird groß', year: 2006, cat: 'welpen' },
  'meet-the-parents-2006': { title: 'Meet the Parents', year: 2006, cat: 'treffen' },
  'dummytraining-2007': { title: 'Dummytraining', year: 2007, cat: 'training' },
  'unser-c-wurf': { title: 'Unser C-Wurf', year: 2009, cat: 'welpen' },
  'die-gelehrigen-c-chens': { title: 'Die gelehrigen C-Chens', year: 2010, cat: 'welpen' },
  'unser-d-wurf': { title: 'Unser D-Wurf', year: 2012, cat: 'welpen' },
  'daisy-galerien-darling': { title: 'Daisy – Darling Desdemona', cat: 'hunde' },
  'css-2010': { title: 'Clubsiegerschau', year: 2010, cat: 'treffen' },
  'welpentreffen-2010': { title: 'Welpentreffen', year: 2010, cat: 'treffen' },
  'welpentreffen-2011': { title: 'Welpentreffen', year: 2011, cat: 'treffen' },
  'oktobertreffen-2015': { title: 'Oktobertreffen', year: 2015, cat: 'treffen' },
  'unsere-hunde': { title: 'Unsere Hunde', cat: 'hunde' },
};
/* ---------- Unvergessen: unsere Hunde in Erinnerung ---------- */
const MEMORIAL = [
  { slug: 'undine-2', name: 'Undine', full: 'Undine vom Retrieverzwinger', titles: 'Österreichischer Champion und Veteranen-Champion', nick: 'unsere Lady', born: '2001-04-11', died: '2012-10-19', img: 'uploads%2F2017%2F06%2Fundine-1.webp' },
  { slug: 'anna-2', name: 'Anna', full: 'Anna Karenina Flat-XP', nick: 'unser Seelchen', born: '2004-11-21', died: '2014-08-04', img: 'uploads%2F2017%2F06%2Fanna-1.webp' },
  { slug: 'ally-mcbeal', name: 'Ally', full: 'Ally McBeal Flat-XP', titles: 'Österreichischer Champion mit Arbeitsprüfung', nick: 'unsere Arbeiterin', born: '2004-11-21', died: '2016-10-20', img: 'uploads%2F2017%2F09%2Fallynew1-1.webp' },
  { slug: 'lilith', name: 'Lilith', full: 'Wonderful Thunderbird to Flat-XP', born: '2014-07-13', died: '2024-05-30', img: 'uploads%2F2021%2F03%2FLilith.webp' },
  { slug: 'daisy-3', name: 'Daisy', full: 'Darling Desdemona Flat-XP', born: '2012-03-28', died: '2026-02-06', img: 'uploads%2F2017%2F07%2FDaisy-PORTRAIT-1.webp', pos: '50% 20%' },
];
const longDate = iso => { const [y, m, d] = iso.split('-').map(Number); return `${d}. ${MONTHS[m - 1]} ${y}`; };
const shortDate = iso => iso.split('-').reverse().join('.');
// Rechtliche Seiten: eigener Kopf, Abschnitte mit Sprungmarken, englische Fassung eingeklappt
const LEGAL = {
  impressum: { title: 'Impressum', lead: 'Angaben zur Betreiberin dieser Website und rechtliche Hinweise.', enLabel: 'English version – Site Notice' },
  datenschutz: { title: 'Datenschutzerklärung', lead: 'Welche Daten beim Besuch dieser Website verarbeitet werden und welche Rechte Sie haben.', enLabel: 'English version – Privacy Policy' },
};
function legalParts(slug, html) {
  html = html.replace(/^\s*<div class="fx-section"><div class="fx-row"><div class="fx-col w-1-1">/, '').replace(/<\/div><\/div><\/div>\s*$/, '');
  // E-Mail-Adressen und Telefonnummern anklickbar machen
  const link = s => s
    .replace(/(^|[\s>])([\w.+-]+@[\w-]+(?:\.[\w-]+)+)(?=[\s<,;)]|\.(?:\s|<|$)|$)/g, '$1<a href="mailto:$2">$2</a>')
    .replace(/((?:Telefon|Telephone|Tel\.?):\s*)(\+[\d ()/-]{6,}\d)/g, (m, pre, num) => `${pre}<a href="tel:${num.replace(/[^\d+]/g, '')}">${num}</a>`);
  const parts = html.split(/<h1[^>]*>[\s\S]*?<\/h1>/);
  const de = link((parts.length > 1 ? parts[1] : parts[0]).trim());
  let en = link((parts[2] || '').trim());
  const used = new Set();
  const idOf = t => {
    let id = plain(t).toLowerCase().replace(/^\d+\.\s*/, '').replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss')
      .replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'abschnitt';
    while (used.has(id)) id += '-2';
    used.add(id);
    return id;
  };
  const toc = [];
  const secs = de.split(/(?=<h2[\s>])/).filter(s => s.trim()).map(s => {
    const m = s.match(/^<h2[^>]*>([\s\S]*?)<\/h2>/);
    if (!m) return `<section class="legal-sec">${s}</section>`;
    const id = idOf(m[1]);
    toc.push({ id, text: plain(m[1]).replace(/^\d+\.\s*/, '').replace(/:$/, '') });
    return `<section class="legal-sec" id="${id}">${s.replace(/^<h2[^>]*>([\s\S]*?):?\s*<\/h2>/, '<h2>$1</h2>')}</section>`;
  });
  let body = secs.join('\n');
  // Impressum: Betreiberin und Kontakt als Karten nebeneinander
  if (slug === 'impressum' && secs.length > 2) body = `<div class="legal-cards">${secs.slice(0, 2).join('')}</div>\n` + secs.slice(2).join('\n');
  en = en.replace(/<(\/?)h3/g, '<$1h4').replace(/<(\/?)h2/g, '<$1h3');
  return { html: body, toc: slug === 'datenschutz' ? toc : [], en };
}

function memorialList(pages) {
  const all = pages.map(p => p.html).join('\n');
  return MEMORIAL.map(m => {
    const [by, bm, bd] = m.born.split('-').map(Number), [dy, dm, dd] = m.died.split('-').map(Number);
    const age = dy - by - (dm < bm || (dm === bm && dd < bd) ? 1 : 0);
    // Foto-Adresse (mit Zugriffsschlüssel) aus den bestehenden Inhalten holen
    const at = all.indexOf('/o/' + m.img + '?');
    const img = at < 0 ? '' : all.slice(all.lastIndexOf('https://', at), all.indexOf('"', at)).replace(/&amp;/g, '&');
    return { ...m, url: '/' + m.slug + '/', age, img, bornLong: longDate(m.born), diedLong: longDate(m.died), bornShort: shortDate(m.born), diedShort: shortDate(m.died) };
  });
}

const GALLERY_CATS = { welpen: 'Würfe & Welpen', treffen: 'Treffen & Ausstellungen', training: 'Training', hunde: 'Unsere Hunde' };
function galleryList(site, pages) {
  return site.galleries.map(slug => pages.find(p => p.slug === slug)).filter(Boolean).map(p => {
    const meta = GALLERY_META[p.slug] || {};
    const full = [...p.html.matchAll(/<a href="([^"]+)" class="lb"/g)].map(m => m[1].replace(/&amp;/g, '&'));
    const thumbs = [...p.html.matchAll(/<figure>[\s\S]*?<img[^>]+src="([^"]+)"/g)].map(m => m[1]);
    return {
      slug: p.slug, title: meta.title || p.title, year: meta.year || null, cat: meta.cat || 'hunde', catLabel: GALLERY_CATS[meta.cat || 'hunde'],
      image: full[0] || firstImage(p.html), thumbs: thumbs.slice(1, 4), count: (p.html.match(/<figure>/g) || []).length,
    };
  });
}

/* ---------- SEO-Helfer ---------- */
const cutText = (s, n = 158) => (s.length <= n ? s : s.slice(0, n).replace(/[\s,;:–-]+\S*$/, '') + ' …');
const abs = (site, u) => (/^https?:\/\//.test(u) ? u : site.url + u);
const plain = html => (html || '').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();

// erstes "echtes" Foto (keine Icons/Logos) für Vorschaubilder
function shareImage(html) {
  const fb = (html || '').match(/<img[^>]+src="(https:\/\/firebasestorage\.googleapis\.com\/[^"]+)"/);
  for (const m of (html || '').matchAll(/<img[^>]+src="(\/uploads\/[^"]+)"[^>]*>/g)) {
    const w = (m[0].match(/width="(\d+)"/) || [])[1];
    if (/icon|logo|\/2017\/06\/\d+-1\.png/i.test(m[1]) || (w && +w < 150)) continue;
    const exists = u => fs.existsSync(path.join(ROOT, 'public', decodeURIComponent(u)));
    const full = m[1].replace(/-\d+x\d+(\.\w+)$/, '$1'); // möglichst Originalgröße
    if (full !== m[1] && exists(full)) return full;
    if (exists(m[1])) return m[1];
  }
  return fb ? fb[1].replace(/&amp;/g, '&') : null;
}

function business(site) {
  const m = /^(\d{4})\s+(.+?)\s+[–-]\s+(.+)$/.exec(site.address) || [];
  return {
    '@type': 'LocalBusiness',
    '@id': site.url + '/#zucht',
    name: 'Flat-XP – Flat Coated Retriever Zucht',
    alternateName: 'Flat-XP Dual Purpose',
    description: 'Dual Purpose Flat Coated Retriever Zucht in Admont, Steiermark – ÖKV-Gütesiegel, behördlich gemeldete Zucht.',
    url: site.url + '/home/',
    logo: site.url + '/uploads/2018/06/logo-with-label-star.png',
    image: site.url + '/uploads/2020/08/KLEIN_Gruppenbild_flat_xp.jpg',
    founder: { '@type': 'Person', name: site.owner },
    telephone: site.phoneLink,
    email: site.email,
    address: { '@type': 'PostalAddress', streetAddress: m[3], postalCode: m[1], addressLocality: m[2], addressRegion: 'Steiermark', addressCountry: 'AT' },
    areaServed: 'AT',
  };
}

const crumbs = (site, items) => ({
  '@type': 'BreadcrumbList',
  itemListElement: items.map((it, i) => ({ '@type': 'ListItem', position: i + 1, name: it[0], item: site.url + it[1] })),
});

/** Liefert eine Liste aller Routen: { url, render() } */
function routes() {
  const c = loadContent();
  const { site, pages, posts } = c;
  const base = { site, fmtDate, fmtMonth, year: new Date().getFullYear() };
  const DEFAULT_IMAGE = '/uploads/2020/08/KLEIN_Gruppenbild_flat_xp.jpg';
  const page = (url, tpl, data) => ({
    url,
    lastmod: data.lastmod,
    render: () => {
      const seo = {
        ogImage: abs(site, data.image || DEFAULT_IMAGE),
        ogType: data.ogType || 'website',
        jsonld: data.jsonld ? JSON.stringify({ '@context': 'https://schema.org', '@graph': [].concat(data.jsonld) }).replace(/</g, '\\u003c') : null,
      };
      return view('layout', { ...base, ...data, ...seo, current: url, body: view(tpl, { ...base, ...data, current: url }) });
    },
  });
  const list = [];

  // Intro (Startseite mit Animation)
  list.push({ url: '/', render: () => view('intro', { ...base, title: 'Flat-XP – Dual Purpose Flat Coated Retriever aus Admont, Österreich' }) });

  // Inhaltsseiten
  const WUERFE = '/bisherige-wuerfe-bei-flat-xp/';
  for (const p of pages) {
    const url = `/${p.slug}/`;
    const description = p.description || cutText(plain(p.html));
    const common = { title: p.seoTitle || `${p.title} | Flat-XP`, description, image: shareImage(p.html), lastmod: p.modified };
    if (p.slug === 'home') {
      list.push(page(url, 'page', {
        ...common, image: DEFAULT_IMAGE,
        jsonld: [{ '@type': 'WebSite', '@id': site.url + '/#website', url: site.url + '/', name: 'Flat-XP', inLanguage: 'de-AT', publisher: { '@id': site.url + '/#zucht' } }, business(site)],
        html: p.html.replace('<!--NEWS-->', view('timeline', { ...base, posts: posts.slice(0, site.homeNewsCount).map(x => ({ ...x, thumb: x.image || shareImage(x.html) })) })),
      }));
      continue;
    }
    const trail = [['Home', '/home/']];
    if (/^[a-z]-wurf$/.test(p.slug)) trail.push(['Würfe', WUERFE]);
    else if (site.galleries.includes(p.slug)) trail.push(['Galerien', '/galerien/']);
    const mem = MEMORIAL.some(m => m.slug === p.slug) ? memorialList(pages) : null;
    const memCur = mem && mem.find(m => m.slug === p.slug);
    if (memCur) trail.push(['Unvergessen', '/unvergessen/']);
    trail.push([memCur ? memCur.name : LEGAL[p.slug] ? LEGAL[p.slug].title : p.title, url]);
    let galleryNav = null;
    const gi = site.galleries.indexOf(p.slug);
    if (gi > -1) {
      const all = galleryList(site, pages);
      const cur = all.find(g => g.slug === p.slug);
      galleryNav = {
        prev: all[gi - 1] || null, next: all[gi + 1] || null, count: cur ? cur.count : 0, catLabel: cur ? cur.catLabel : '',
        title: cur ? cur.title : p.title, year: cur ? cur.year : null, pos: gi + 1, total: all.length,
      };
    }
    let html = sharpImages(p.html);
    if (galleryNav) {
      // Überschrift steht im Galerie-Kopf – im Inhalt nicht doppelt
      // (eine Unterzeile darunter bleibt als kurze Einleitung erhalten)
      html = html.replace(/<div class="fx-title[^"]*">\s*<h[1-3][^>]*>[\s\S]*?<\/h[1-3]>([\s\S]*?)<\/div>/,
        (m, rest) => (rest.trim() ? '<div class="gal-intro">' + rest.trim() + '</div>' : ''));
      // Fotos weiter unten erst beim Hinscrollen laden
      html = eagerFirst(html.replace(/<img (?![^>]*\bloading=)/g, '<img loading="lazy" decoding="async" '), 6);
    } else if (LEGAL[p.slug]) {
      const l = LEGAL[p.slug];
      html = view('legal', { ...l, kind: p.slug, ...legalParts(p.slug, p.html), updated: p.modified ? longDate(p.modified.slice(0, 10)) : '' });
    } else if (p.slug === 'unvergessen') {
      html = view('memorial', { mode: 'index', dogs: memorialList(pages) });
    } else if (memCur) {
      // alter Kopf und Foto-Spalte entfallen – beides steht jetzt im Erinnerungs-Kopf
      let body = p.html
        .replace(/<div class="fx-col w-1-1">[\s\S]*?<hr class="fx-sep"><\/div>/, '')
        .replace(/<div class="fx-col w-1-[23]"><div style="text-align:center"><span class="fx-img"[^>]*>[\s\S]*?<\/span><\/div><\/div>/, '')
        .replace(/<div class="fx-col w-1-1"><\/div>/g, '')
        .replace(/<div class="fx-col w-(?:1-2|2-3)">/, '<div class="fx-col w-1-1 mem-text">');
      const others = mem.filter(m => m.slug !== p.slug);
      html = view('memorial', { mode: 'head', dog: memCur }) + '<div class="mem-body">' + body + '</div>' + view('memorial', { mode: 'others', dogs: others });
    } else html = eagerFirst(html);
    list.push(page(url, 'page', { ...common, trail, galleryNav, jsonld: [crumbs(site, trail)], html }));
  }

  // News-Übersicht mit Seitennummerierung
  const pagesCount = Math.max(1, Math.ceil(posts.length / POSTS_PER_PAGE));
  // Archiv für die Seitenleiste: je Jahr Anzahl und die Seite, auf der das Jahr beginnt
  const archive = [];
  posts.forEach((x, i) => {
    const y = new Date(x.date).getFullYear();
    let a = archive.find(e => e.year === y);
    if (!a) { const pg = Math.floor(i / POSTS_PER_PAGE) + 1; a = { year: y, count: 0, url: pg === 1 ? '/blog/' : `/blog/page/${pg}/` }; archive.push(a); }
    a.count++;
  });
  for (let i = 1; i <= pagesCount; i++) {
    const url = i === 1 ? '/blog/' : `/blog/page/${i}/`;
    list.push(page(url, 'blog', {
      title: i === 1 ? 'News aus unserer Zucht | Flat-XP Flat Coated Retriever' : `News – Seite ${i} | Flat-XP`,
      description: i === 1
        ? 'Neuigkeiten von Flat-XP: Würfe, Welpen, Prüfungen und Erlebnisse mit unseren Flat Coated Retrievern aus Admont.'
        : `Ältere News von Flat-XP, Seite ${i}: Würfe, Flat Coated Retriever Welpen, Prüfungen und Treffen unserer Zucht aus Admont.`,
      posts: posts.slice((i - 1) * POSTS_PER_PAGE, i * POSTS_PER_PAGE).map(x => ({ ...x, thumb: x.image || shareImage(x.html) })), pageNo: i, pagesCount, totalPosts: posts.length, archive,
      trail: i === 1 ? [['Home', '/home/'], ['News', '/blog/']] : [['Home', '/home/'], ['News', '/blog/'], [`Seite ${i}`, url]],
    }));
  }

  // Einzelne Beiträge
  const norm = s => plain(s).toLowerCase().replace(/[^a-z0-9äöüß]+/g, '');
  // Überschrift am Anfang des Textes entfernen, wenn sie den Titel nur wiederholt
  const dropLeadTitle = (html, headline) => html.replace(/^(\s*(?:<div[^>]*>\s*)*)(?:<div class="fx-title">\s*)?<h[1-3][^>]*>([\s\S]*?)<\/h[1-3]>(?:\s*<\/div>)?/, (m, pre, t) => {
    const a = norm(t), b = norm(headline);
    return a && b && (a === b || a.startsWith(b) || b.startsWith(a)) ? pre : m;
  });
  const imgBase = u => decodeURIComponent(String(u).split('?')[0]).split('/').pop().replace(/\.\w+$/, '').replace(/-\d+x\d+$/, '');
  posts.forEach((p, i) => {
    const url = `/${p.slug}/`;
    const image = p.image || shareImage(p.html);
    // Titelbild nur zeigen, wenn es nicht ohnehin im Text steht
    const cover = p.image && !decodeURIComponent(p.html).includes(imgBase(p.image)) ? p.image : null;
    const near = new Set([p.slug, posts[i - 1] && posts[i - 1].slug, posts[i + 1] && posts[i + 1].slug]);
    const related = posts.filter(x => !near.has(x.slug)).slice(0, 3).map(x => ({ ...x, thumb: x.image || shareImage(x.html) }));
    list.push(page(url, 'post', {
      title: p.seoTitle || `${p.headline} – News | Flat-XP`, description: p.description || cutText(p.excerpt || plain(p.html)),
      post: { ...p, html: fillAlt(sharpImages(dropLeadTitle(p.html, p.headline)), p.headline) }, cover, related, archive,
      image, ogType: 'article', lastmod: p.modified || p.date,
      newer: posts[i - 1], older: posts[i + 1],
      trail: [['Home', '/home/'], ['News', '/blog/'], [p.title, url]],
      jsonld: [{
        '@type': 'BlogPosting', headline: p.headline, datePublished: p.date, dateModified: p.modified || p.date,
        mainEntityOfPage: site.url + url, image: abs(site, image || DEFAULT_IMAGE),
        author: { '@type': 'Person', name: site.owner }, publisher: { '@id': site.url + '/#zucht' },
        description: p.description || cutText(p.excerpt || plain(p.html)), inLanguage: 'de-AT',
        ...(p.keyword ? { keywords: p.keyword } : {}),
      }, crumbs(site, [['Home', '/home/'], ['News', '/blog/'], [p.title, url]])],
    }));
  });

  // Galerie-Übersicht
  const galleries = galleryList(site, pages);
  list.push(page('/galerien/', 'galerien', {
    title: 'Fotogalerien | Flat-XP Flat Coated Retriever', description: 'Fotogalerien von Flat-XP: Welpen, Training, Welpentreffen und Ausstellungen unserer Flat Coated Retriever aus Admont.',
    image: galleries[0] && galleries[0].image ? galleries[0].image : null, galleries, cats: GALLERY_CATS,
    trail: [['Home', '/home/'], ['Galerien', '/galerien/']],
  }));

  // Kontakt
  list.push(page('/kontakt/', 'kontakt', {
    title: 'Kontakt | Flat-XP Flat Coated Retriever Admont',
    description: `Kontakt zu Flat-XP – ${site.owner}, ${site.address}. Anfragen zu Welpen, Würfen und Deckrüden.`,
    trail: [['Home', '/home/'], ['Kontakt', '/kontakt/']],
    jsonld: [business(site), crumbs(site, [['Home', '/home/'], ['Kontakt', '/kontakt/']])],
  }));
  list.push(page('/kontakt/danke/', 'danke', { title: 'Danke | Flat-XP', description: '', noindex: true }));

  // 404
  list.push(page('/404.html', 'notfound', { title: 'Seite nicht gefunden | Flat-XP', description: '', noindex: true }));

  return list;
}

module.exports = { routes, loadContent };
