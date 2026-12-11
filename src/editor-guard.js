/**
 * Prüfung der GitHub-Anfragen von Content Creators (EDITOR_EMAILS).
 *
 * Erlaubt ist nur der Speicher-Ablauf der Verwaltung für News-Beiträge:
 *   1. POST git/blobs     – Dateiinhalt hochladen (ändert noch nichts)
 *   2. POST git/trees     – nur Dateien unter content/posts/*.json oder public/uploads/JJJJ/MM/*.jpg|png|webp,
 *                           nichts löschen, Basis muss der aktuelle Stand von main sein
 *   3. POST git/commits   – nur mit einem Baum aus Schritt 2, Eltern = der Stand, auf dem er geprüft wurde
 *   4. PATCH git/refs/heads/main – nur auf einen Commit aus Schritt 3, ohne force
 * Alles andere (Seiten, Einstellungen, Löschen, andere Branches) wird abgelehnt.
 */
const POST_PATH = /^content\/posts\/[a-z0-9][a-z0-9-]{0,80}\.json$/;
const UPLOAD_PATH = /^public\/uploads\/\d{4}\/\d{2}\/[a-z0-9][a-z0-9._-]{0,120}\.(jpe?g|png|webp)$/;
const LIMIT = 500; // gemerkte Bäume/Commits (Speicher begrenzen)

const no = message => ({ ok: false, message });
const remember = (coll, key, val) => {
  if (coll instanceof Map) coll.set(key, val); else coll.add(key);
  if (coll.size > LIMIT) coll.delete(coll.keys().next().value);
};

async function checkEditor({ method, url, body, repo, branch, state, headState }) {
  const base = `/repos/${repo}/git/`;
  const path = url.split('?')[0];
  if (method === 'POST' && path === base + 'blobs') {
    if (typeof body.content !== 'string' || body.encoding !== 'base64') return no('Ungültiger Inhalt.');
    return { ok: true };
  }
  if (method === 'POST' && path === base + 'trees') {
    const entries = Array.isArray(body.tree) ? body.tree : [];
    if (!entries.length) return no('Keine Änderungen.');
    for (const e of entries) {
      if (!e || e.mode !== '100644' || e.type !== 'blob') return no('Nicht erlaubt.');
      if (!e.sha) return no('Content Creator dürfen nichts löschen.');
      if (!POST_PATH.test(e.path) && !UPLOAD_PATH.test(e.path)) return no('Content Creator dürfen nur News-Beiträge und Bilder speichern.');
    }
    const cur = await headState();
    if (body.base_tree !== cur.tree) return no('Der Stand hat sich geändert – bitte erneut speichern.');
    return { ok: true, after: res => res && res.sha && remember(state.trees, res.sha, cur.head) };
  }
  if (method === 'POST' && path === base + 'commits') {
    const parent = state.trees.get(body.tree);
    if (!parent) return no('Nicht erlaubt.');
    if (!Array.isArray(body.parents) || body.parents.length !== 1 || body.parents[0] !== parent) return no('Nicht erlaubt.');
    return { ok: true, after: res => res && res.sha && remember(state.commits, res.sha) };
  }
  if (method === 'PATCH' && path === base + `refs/heads/${branch}`) {
    if (body.force) return no('Nicht erlaubt.');
    if (!state.commits.has(body.sha)) return no('Nicht erlaubt.');
    return { ok: true };
  }
  return no('Content Creator dürfen nur News-Beiträge und Bilder speichern.');
}

module.exports = { checkEditor, POST_PATH, UPLOAD_PATH };
