/**
 * Favicons aus der Hundekopf-Linie des Logos erzeugen (einmalig ausführen: node tools/favicon.js).
 * Ergebnis in public/: favicon.ico (16/32/48), favicon-32.png, apple-touch-icon.png (180),
 * icon-192.png, icon-512.png. Die Strichstärke wird je Größe passend gewählt, damit die Linie auch bei 16 px gut sichtbar bleibt.
 */
const fs = require('fs');
const path = require('path');
const sharp = require('sharp');

const ROOT = path.join(__dirname, '..');
const SRC = path.join(ROOT, 'public/uploads/2017/06/logo-big.png');
const OUT = path.join(ROOT, 'public');
const GREEN = { r: 0x34, g: 0x65, b: 0x33 };

// Linie der Vorlage auf Strichstärke "stroke" (in Pixeln der Zielgröße) verdicken:
// runde Pinselspitze, direkt auf den Pixeln der Vorlage (494 × 274) – danach sauber verkleinert
async function boldLine(stroke, inner) {
  const { data, info } = await sharp(SRC).extractChannel('alpha').raw().toBuffer({ resolveWithObject: true });
  const { width: W, height: H } = info;
  const scale = W / inner;                                  // Vorlagen-Pixel je Ziel-Pixel
  const r = Math.max(0, Math.round((stroke * scale - 10) / 2)); // Vorlage hat ca. 10 px Strich
  const P = r + 2, w = W + 2 * P, h = H + 2 * P;
  const out = Buffer.alloc(w * h);
  const disk = [];
  for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) if (dx * dx + dy * dy <= r * r) disk.push(dy * w + dx);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    if (data[y * W + x] < 128) continue;
    const c = (y + P) * w + (x + P);
    for (const o of disk) out[c + o] = 255;
  }
  return sharp(out, { raw: { width: w, height: h, channels: 1 } }).png().toBuffer();
}

// weiße Linie auf grünem, abgerundetem Quadrat
async function icon(size, { stroke, radius = 0.22, pad = 0.14 } = {}) {
  const inner = Math.round(size * (1 - pad * 2));
  const mask = await sharp(await boldLine(stroke, inner)).trim({ threshold: 1 })
    .resize(inner, inner, { fit: 'inside', kernel: 'lanczos3' }).png().toBuffer();
  const mm = await sharp(mask).metadata();
  const line = await sharp({ create: { width: mm.width, height: mm.height, channels: 3, background: '#ffffff' } })
    .joinChannel(await sharp(mask).extractChannel(0).raw().toBuffer(), { raw: { width: mm.width, height: mm.height, channels: 1 } })
    .png().toBuffer();
  const r = Math.round(size * radius);
  const bg = Buffer.from(`<svg width="${size}" height="${size}"><rect width="${size}" height="${size}" rx="${r}" fill="rgb(${GREEN.r},${GREEN.g},${GREEN.b})"/></svg>`);
  return sharp(bg).composite([{ input: line, left: Math.round((size - mm.width) / 2), top: Math.round((size - mm.height) / 2) }]).png().toBuffer();
}

// ICO-Datei mit eingebetteten PNGs
function ico(pngs) {
  const head = Buffer.alloc(6 + 16 * pngs.length);
  head.writeUInt16LE(0, 0); head.writeUInt16LE(1, 2); head.writeUInt16LE(pngs.length, 4);
  let offset = head.length;
  pngs.forEach(({ size, buf }, i) => {
    const o = 6 + i * 16;
    head.writeUInt8(size >= 256 ? 0 : size, o); head.writeUInt8(size >= 256 ? 0 : size, o + 1);
    head.writeUInt16LE(1, o + 4); head.writeUInt16LE(32, o + 6);
    head.writeUInt32LE(buf.length, o + 8); head.writeUInt32LE(offset, o + 12);
    offset += buf.length;
  });
  return Buffer.concat([head, ...pngs.map(p => p.buf)]);
}

(async () => {
  const small = [16, 32, 48];
  const strokes = { 16: 1.7, 32: 2.6, 48: 3.4 };
  const pngs = [];
  for (const s of small) pngs.push({ size: s, buf: await icon(s, { stroke: strokes[s], pad: 0.08, radius: 0.2 }) });
  fs.writeFileSync(path.join(OUT, 'favicon.ico'), ico(pngs));
  fs.writeFileSync(path.join(OUT, 'favicon-32.png'), pngs[1].buf);
  // Apple: ohne Rundung (iOS rundet selbst)
  fs.writeFileSync(path.join(OUT, 'apple-touch-icon.png'), await icon(180, { stroke: 7, radius: 0, pad: 0.16 }));
  fs.writeFileSync(path.join(OUT, 'icon-192.png'), await icon(192, { stroke: 7.5 }));
  fs.writeFileSync(path.join(OUT, 'icon-512.png'), await icon(512, { stroke: 18, radius: 0, pad: 0.22 }));
  console.log('Favicons geschrieben.');
})();
