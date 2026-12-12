/* Kontaktformular: Prüfung direkt am Feld, Fokus auf erstes Fehlerfeld, Hinweis je Thema,
   Senden im Hintergrund (Eingaben gehen bei Fehlern nicht verloren), Lade-Zustand */
(function () {
  'use strict';
  var form = document.querySelector('.contact-form');
  if (!form) return;
  var btn = form.querySelector('button[type=submit]');
  var label = btn && btn.querySelector('.label');
  var emailOk = function (v) { return /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v); };
  var alertBox = form.querySelector('.form-alert');
  var hint = document.getElementById('h-msg');

  // Hinweis unter der Nachricht passend zum Thema
  var topics = Array.prototype.slice.call(form.querySelectorAll('input[name=betreff]'));
  function showHint() {
    var cur = topics.filter(function (t) { return t.checked; })[0];
    if (cur && hint && cur.getAttribute('data-hint')) hint.textContent = cur.getAttribute('data-hint');
  }
  topics.forEach(function (t) { t.addEventListener('change', showHint); });
  // Thema über den Link vorwählen, z. B. /kontakt/?thema=deckruede
  var wanted = (location.search.match(/[?&]thema=([a-z]+)/) || [])[1];
  topics.forEach(function (t) { if (wanted && t.getAttribute('data-key') === wanted) t.checked = true; });
  showHint();

  function setBusy(on) {
    if (!btn) return;
    btn.disabled = on; btn.classList.toggle('loading', on);
    if (label) label.textContent = on ? 'Wird gesendet …' : 'Nachricht senden';
  }

  function check(el) {
    if (!el.hasAttribute('required')) return true;
    var ok = el.type === 'checkbox' ? el.checked : el.value.trim() !== '' && (el.type !== 'email' || emailOk(el.value.trim()));
    var field = el.closest('.field');
    var err = field && field.querySelector('.err');
    el.setAttribute('aria-invalid', ok ? 'false' : 'true');
    if (field) field.classList.toggle('invalid', !ok);
    if (err) err.textContent = ok ? '' : err.getAttribute('data-msg');
    return ok;
  }
  var inputs = Array.prototype.slice.call(form.querySelectorAll('[required]'));
  inputs.forEach(function (el) {
    el.addEventListener('blur', function () { if (el.value !== '' || el.getAttribute('aria-invalid') === 'true') check(el); });
    el.addEventListener('input', function () { if (el.getAttribute('aria-invalid') === 'true') check(el); });
    el.addEventListener('change', function () { if (el.type === 'checkbox') check(el); });
  });
  form.addEventListener('submit', function (e) {
    var bad = inputs.filter(function (el) { return !check(el); });
    if (bad.length) { e.preventDefault(); bad[0].focus(); return; }
    if (alertBox) alertBox.hidden = true;
    setBusy(true);
    if (!window.fetch || !window.URLSearchParams || !window.FormData) return; // ältere Browser: normal absenden
    e.preventDefault();
    fetch(form.action, {
      method: 'POST',
      headers: { 'Accept': 'application/json', 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams(new FormData(form)).toString(),
    }).then(function (r) { return r.json().catch(function () { return { ok: false }; }); })
      .then(function (d) {
        if (d && d.ok) { location.href = '/kontakt/danke/'; return; }
        throw new Error((d && d.error) || 'Fehler');
      })
      .catch(function () {
        setBusy(false);
        if (alertBox) { alertBox.hidden = false; alertBox.scrollIntoView({ block: 'center', behavior: 'smooth' }); }
      });
  });
  // Zurück-Navigation (bfcache): Knopf wieder aktivieren
  window.addEventListener('pageshow', function () {
    setBusy(false);
  });
})();
