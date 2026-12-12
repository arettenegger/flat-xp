/**
 * E-Mails des Kontaktformulars als gestaltetes HTML (mit Text-Fassung für einfache Mailprogramme).
 *  - notifyMail:       Anfrage an Flat-XP – übersichtlich wie ein Formular, mit Antworten-Button
 *  - confirmationMail: Bestätigung an den Absender mit Kopie der Nachricht
 * Nur Tabellen und Inline-Styles, damit es in Outlook, Gmail, Apple Mail usw. gleich aussieht.
 */
const fs = require('fs');
const path = require('path');

const C = { green: '#346533', deep: '#1d3a1d', paper: '#f6f3ec', card: '#fffdf9', line: '#e2dccd', ink: '#1c1f1b', text: '#33362f', muted: '#6f7268', amber: '#9a5a1c' };
const FONT = "Arial, 'Helvetica Neue', Helvetica, sans-serif";
const SERIF = "Georgia, 'Times New Roman', serif";
const h = s => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const nl = s => h(s).replace(/\r?\n/g, '<br>');
const site = () => JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'content', 'site.json'), 'utf8'));

function layout({ preheader, eyebrow, title, body, footer, s }) {
  return `<!doctype html>
<html lang="de"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="color-scheme" content="light"><title>${h(title)}</title></head>
<body style="margin:0;padding:0;background:${C.paper};-webkit-text-size-adjust:100%;">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;">${h(preheader)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:${C.paper};">
<tr><td align="center" style="padding:28px 12px;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:600px;">
    <tr><td align="center" style="padding:0 0 18px;">
      <a href="${h(s.url)}/home/" style="text-decoration:none;"><img src="${h(s.url)}/uploads/2018/06/logo-with-label-star.png" width="195" height="74" alt="Flat-XP – Dual Purpose Flat Coated Retriever" style="display:block;border:0;width:195px;height:auto;font:bold 18px ${FONT};color:${C.green};"></a>
    </td></tr>
    <tr><td style="background:${C.card};border:1px solid ${C.line};border-radius:16px;overflow:hidden;">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
        <tr><td style="height:6px;background:${C.green};border-radius:16px 16px 0 0;font-size:0;line-height:0;">&nbsp;</td></tr>
        <tr><td style="padding:30px 32px 8px;font-family:${FONT};">
          <p style="margin:0 0 10px;font:bold 11px/1 ${FONT};letter-spacing:2px;text-transform:uppercase;color:${C.amber};">${h(eyebrow)}</p>
          <h1 style="margin:0 0 18px;font:normal 28px/1.2 ${SERIF};color:${C.ink};">${h(title)}</h1>
        </td></tr>
        ${body}
      </table>
    </td></tr>
    <tr><td align="center" style="padding:20px 16px 0;font:12px/1.6 ${FONT};color:${C.muted};">
      ${footer}<br>
      <a href="${h(s.url)}/home/" style="color:${C.green};text-decoration:none;">flat-xp.at</a> · ${h(s.address)} · <a href="tel:${h(s.phoneLink)}" style="color:${C.green};text-decoration:none;">${h(s.phone)}</a>
    </td></tr>
  </table>
</td></tr></table>
</body></html>`;
}

// Zeilen wie in einem Formular: Bezeichnung links/oben, Wert darunter
function fieldRows(rows) {
  return rows.filter(r => r[1]).map(([label, value, link]) => `
          <tr><td style="padding:12px 18px;border-top:1px solid ${C.line};font-family:${FONT};">
            <p style="margin:0 0 3px;font:bold 11px/1.3 ${FONT};letter-spacing:1px;text-transform:uppercase;color:${C.muted};">${h(label)}</p>
            <p style="margin:0;font:15px/1.5 ${FONT};color:${C.ink};">${link ? `<a href="${h(link)}" style="color:${C.green};">${h(value)}</a>` : h(value)}</p>
          </td></tr>`).join('');
}
const formBox = (rows, message) => `
        <tr><td style="padding:4px 32px 8px;">
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:${C.paper};border:1px solid ${C.line};border-radius:12px;">
            ${fieldRows(rows).replace(`border-top:1px solid ${C.line};`, '')}
            <tr><td style="padding:14px 18px 18px;border-top:1px solid ${C.line};font-family:${FONT};">
              <p style="margin:0 0 6px;font:bold 11px/1.3 ${FONT};letter-spacing:1px;text-transform:uppercase;color:${C.muted};">Nachricht</p>
              <p style="margin:0;font:15px/1.6 ${FONT};color:${C.ink};">${nl(message)}</p>
            </td></tr>
          </table>
        </td></tr>`;
const button = (href, label) => `
        <tr><td style="padding:18px 32px 30px;">
          <table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr>
            <td style="background:${C.green};border-radius:999px;"><a href="${h(href)}" style="display:inline-block;padding:13px 26px;font:bold 14px/1 ${FONT};color:#ffffff;text-decoration:none;border-radius:999px;">${h(label)}</a></td>
          </tr></table>
        </td></tr>`;
const para = html => `<tr><td style="padding:0 32px 14px;font:16px/1.6 ${FONT};color:${C.text};">${html}</td></tr>`;

/** Anfrage an Flat-XP */
function notifyMail(f, when = new Date()) {
  const s = site();
  const date = when.toLocaleString('de-AT', { timeZone: 'Europe/Vienna', dateStyle: 'long', timeStyle: 'short' });
  const rows = [
    ['Thema', f.betreff || 'Kontaktanfrage'],
    ['Name', f.name],
    ['E-Mail', f.email, 'mailto:' + f.email],
    ['Telefon', f.telefon, f.telefon ? 'tel:' + f.telefon.replace(/[^\d+]/g, '') : ''],
    ['Eingegangen', date + ' Uhr'],
  ];
  const reply = `mailto:${f.email}?subject=${encodeURIComponent('Re: ' + (f.betreff || 'Ihre Anfrage bei Flat-XP'))}`;
  const html = layout({
    s, preheader: `${f.name}: ${f.nachricht.slice(0, 90)}`,
    eyebrow: 'Neue Anfrage über die Website', title: f.betreff || 'Kontaktanfrage',
    body: para(`<strong style="color:${C.ink};">${h(f.name)}</strong> hat Ihnen über das Kontaktformular geschrieben.`) + formBox(rows, f.nachricht) + button(reply, `${f.name} antworten`),
    footer: 'Gesendet über das Kontaktformular auf flat-xp.at. „Antworten“ geht direkt an den Absender.',
  });
  const text = `Neue Anfrage über flat-xp.at\n\n${rows.filter(r => r[1]).map(r => `${r[0]}: ${r[1]}`).join('\n')}\n\nNachricht:\n${f.nachricht}\n`;
  return { html, text };
}

/** Bestätigung an den Absender */
function confirmationMail(f) {
  const s = site();
  const rows = [['Thema', f.betreff || 'Kontaktanfrage'], ['Name', f.name], ['E-Mail', f.email], ['Telefon', f.telefon]];
  const html = layout({
    s, preheader: 'Vielen Dank – Ihre Nachricht ist bei uns angekommen. Wir melden uns so bald wie möglich.',
    eyebrow: 'Nachricht erhalten', title: 'Vielen Dank für Ihre Nachricht!',
    body: para(`Guten Tag ${h(f.name)},`)
      + para('Ihre Nachricht ist bei uns angekommen. Wir melden uns so bald wie möglich bei Ihnen – meist innerhalb weniger Tage.')
      + para(`Ist es dringend? Dann rufen Sie uns gerne an: <a href="tel:${h(s.phoneLink)}" style="color:${C.green};font-weight:bold;">${h(s.phone)}</a>`)
      + para(`Herzliche Grüße<br><strong style="color:${C.ink};">${h(s.owner)}</strong><br><span style="color:${C.muted};">Flat-XP – ${h(s.tagline)}</span>`)
      + `<tr><td style="padding:10px 32px 8px;font:bold 11px/1 ${FONT};letter-spacing:2px;text-transform:uppercase;color:${C.amber};">Ihre Angaben</td></tr>`
      + formBox(rows, f.nachricht)
      + button(s.url + '/home/', 'Zur Website von Flat-XP'),
    footer: 'Diese E-Mail wurde automatisch versendet. Falls Sie uns nicht geschrieben haben, können Sie sie einfach ignorieren.',
  });
  const text = `Guten Tag ${f.name},

vielen Dank für Ihre Nachricht! Sie ist bei uns angekommen, und wir melden uns so bald wie möglich bei Ihnen.

Ist es dringend? Dann rufen Sie uns gerne an: ${s.phone}

Herzliche Grüße
${s.owner}
Flat-XP – ${s.tagline}
${s.url}

---------- Ihre Angaben ----------
${rows.filter(r => r[1]).map(r => `${r[0]}: ${r[1]}`).join('\n')}

${f.nachricht}
----------------------------------

Diese E-Mail wurde automatisch versendet. Falls Sie uns nicht geschrieben haben, können Sie sie einfach ignorieren.`;
  return { html, text };
}

module.exports = { notifyMail, confirmationMail };
