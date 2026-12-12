/* Besuchszählung für die eigene Webstatistik: keine Cookies, keine Fremdanbieter */
(function () {
  try {
    if (navigator.webdriver) return;
    var d = JSON.stringify({ p: location.pathname, r: document.referrer || '', w: window.innerWidth });
    if (navigator.sendBeacon) navigator.sendBeacon('/api/hit', d);
    else fetch('/api/hit', { method: 'POST', body: d, keepalive: true });
  } catch (e) { /* Zählung darf nie stören */ }
})();
