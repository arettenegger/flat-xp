/* Kontaktformular: Prüfung direkt am Feld, Fokus auf erstes Fehlerfeld, Lade-Zustand beim Senden */
(function () {
  'use strict';
  var form = document.querySelector('.contact-form');
  if (!form) return;
  var btn = form.querySelector('button[type=submit]');
  var label = btn && btn.querySelector('.label');
  var emailOk = function (v) { return /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v); };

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
    if (btn) { btn.disabled = true; btn.classList.add('loading'); if (label) label.textContent = 'Wird gesendet …'; }
  });
  // Zurück-Navigation (bfcache): Knopf wieder aktivieren
  window.addEventListener('pageshow', function () {
    if (btn) { btn.disabled = false; btn.classList.remove('loading'); if (label) label.textContent = 'Nachricht senden'; }
  });
})();
