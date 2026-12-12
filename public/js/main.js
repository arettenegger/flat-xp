/* Flat-XP – kleine Helfer: Menü, Slider, Lightbox, Nach-oben-Button */
(function () {
  'use strict';

  /* ---- Menü (sticky + mobil) ---- */
  var nav = document.querySelector('.main-nav');
  if (nav) {
    var toggle = nav.querySelector('.nav-toggle');
    if (toggle) toggle.addEventListener('click', function () {
      var open = nav.classList.toggle('open');
      toggle.setAttribute('aria-expanded', open);
    });
    nav.querySelectorAll('.has-sub > a').forEach(function (a) {
      a.addEventListener('click', function (e) {
        e.preventDefault();
        a.parentNode.classList.toggle('open');
      });
    });
    var navTop = nav.offsetTop;
    var onScroll = function () {
      nav.classList.toggle('stuck', window.scrollY > navTop + 10);
      var t = document.querySelector('.to-top');
      if (t) t.classList.toggle('show', window.scrollY > 400);
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();
  }
  var top = document.querySelector('.to-top');
  if (top) top.addEventListener('click', function (e) { e.preventDefault(); window.scrollTo({ top: 0, behavior: 'smooth' }); });

  /* ---- Einblenden beim Scrollen ---- */
  if ('IntersectionObserver' in window && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    var targets = document.querySelectorAll('.fx-col, .post-card, .gallery-card, .fx-gallery figure');
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (!en.isIntersecting) return;
        en.target.classList.add('in');
        io.unobserve(en.target);
      });
    }, { rootMargin: '0px 0px -8% 0px' });
    targets.forEach(function (el, i) {
      var r = el.getBoundingClientRect();
      if (r.top < window.innerHeight) return; // schon sichtbar → nicht verstecken
      el.classList.add('reveal');
      el.style.transitionDelay = (i % 4) * 70 + 'ms';
      io.observe(el);
    });
  }

  /* ---- Slider (Startseite): Pfeile, Fortschrittsbalken, Pause, Wischen, Tastatur ---- */
  var ICON = {
    prev: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m15 5-7 7 7 7"/></svg>',
    next: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m9 5 7 7-7 7"/></svg>',
    pause: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5v14M15 5v14"/></svg>',
    play: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.5v13l11-6.5z"/></svg>'
  };
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  document.querySelectorAll('.fx-slider').forEach(function (slider) {
    var slides = slider.querySelectorAll('.fx-slide');
    var dots = slider.querySelector('.fx-dots');
    if (!slides.length || !dots) return;
    var DELAY = 6000, i = 0, timer, paused = reduce, hover = false;
    var pad = function (n) { return (n < 10 ? '0' : '') + n; };
    slider.setAttribute('role', 'region');
    slider.setAttribute('aria-roledescription', 'Karussell');
    slider.setAttribute('aria-label', 'Bilder aus unseren Galerien');
    slider.tabIndex = 0;
    slider.style.setProperty('--slide-time', DELAY + 'ms');
    slides.forEach(function (sl, n) {
      sl.setAttribute('aria-roledescription', 'Folie');
      sl.setAttribute('aria-label', (n + 1) + ' von ' + slides.length);
      var b = document.createElement('button');
      b.type = 'button';
      b.setAttribute('aria-label', 'Bild ' + (n + 1) + (sl.querySelector('figcaption') ? ': ' + sl.querySelector('figcaption').textContent : ''));
      b.innerHTML = '<span></span>';
      b.addEventListener('click', function () { show(n); restart(); });
      dots.appendChild(b);
    });
    var ui = document.createElement('div');
    ui.className = 'fx-slider-ui';
    ui.innerHTML = '<span class="fx-count" aria-hidden="true"><b>01</b> / ' + pad(slides.length) + '</span>' +
      '<button type="button" class="fx-pause"></button>' +
      '<button type="button" class="fx-prev" aria-label="Vorheriges Bild">' + ICON.prev + '</button>' +
      '<button type="button" class="fx-next" aria-label="Nächstes Bild">' + ICON.next + '</button>';
    slider.appendChild(ui);
    var countEl = ui.querySelector('.fx-count b'), pauseBtn = ui.querySelector('.fx-pause');
    ui.querySelector('.fx-prev').onclick = function () { show(i - 1); restart(); };
    ui.querySelector('.fx-next').onclick = function () { show(i + 1); restart(); };
    pauseBtn.onclick = function () { paused = !paused; restart(); };

    function show(n) {
      slides[i].classList.remove('active'); dots.children[i].classList.remove('active');
      slides[i].setAttribute('aria-hidden', 'true');
      i = (n + slides.length) % slides.length;
      slides[i].classList.add('active'); dots.children[i].classList.add('active');
      slides[i].removeAttribute('aria-hidden');
      countEl.textContent = pad(i + 1);
    }
    function restart() {
      clearTimeout(timer);
      var running = !paused && !hover && !document.hidden;
      slider.classList.toggle('is-paused', !running);
      pauseBtn.innerHTML = paused ? ICON.play : ICON.pause;
      pauseBtn.setAttribute('aria-label', paused ? 'Automatisches Wechseln starten' : 'Automatisches Wechseln anhalten');
      // Fortschrittsbalken neu starten
      var bar = dots.children[i].firstChild; bar.style.animation = 'none'; void bar.offsetWidth; bar.style.animation = '';
      if (running) timer = setTimeout(function () { show(i + 1); restart(); }, DELAY);
    }
    slider.addEventListener('mouseenter', function () { hover = true; restart(); });
    slider.addEventListener('mouseleave', function () { hover = false; restart(); });
    slider.addEventListener('focusin', function () { hover = true; restart(); });
    slider.addEventListener('focusout', function (e) { if (!slider.contains(e.relatedTarget)) { hover = false; restart(); } });
    document.addEventListener('visibilitychange', restart);
    slider.addEventListener('keydown', function (e) {
      if (e.key === 'ArrowLeft') { show(i - 1); restart(); }
      if (e.key === 'ArrowRight') { show(i + 1); restart(); }
    });
    var tx = null;
    slider.addEventListener('touchstart', function (e) { tx = e.touches[0].clientX; }, { passive: true });
    slider.addEventListener('touchend', function (e) {
      if (tx === null) return;
      var dx = e.changedTouches[0].clientX - tx; tx = null;
      if (Math.abs(dx) > 40) { show(i + (dx < 0 ? 1 : -1)); restart(); }
    });
    slides.forEach(function (sl, n) { if (n) sl.setAttribute('aria-hidden', 'true'); });
    slides[0].classList.add('active'); dots.children[0].classList.add('active');
    restart();
  });

  /* ---- News-Leiste (Startseite): Pfeile + Zustand am Ende ---- */
  document.querySelectorAll('.tl-wrap').forEach(function (wrap) {
    var list = wrap.querySelector('.timeline'), prev = wrap.querySelector('.tl-prev'), next = wrap.querySelector('.tl-next');
    if (!list || !prev || !next) return;
    var step = function () { var it = list.querySelector('.tl-item'); return it ? it.getBoundingClientRect().width + 22 : list.clientWidth; };
    var update = function () {
      var max = list.scrollWidth - list.clientWidth - 2;
      prev.disabled = list.scrollLeft <= 2;
      next.disabled = list.scrollLeft >= max;
      list.classList.toggle('at-end', list.scrollLeft >= max);
    };
    prev.addEventListener('click', function () { list.scrollBy({ left: -step(), behavior: 'smooth' }); });
    next.addEventListener('click', function () { list.scrollBy({ left: step(), behavior: 'smooth' }); });
    list.addEventListener('scroll', update, { passive: true });
    window.addEventListener('resize', update);
    update();
  });

  /* ---- Lightbox (Wischen, Tastatur, Fokus zurückgeben, Nachbarbilder vorladen) ---- */
  var links = Array.prototype.slice.call(document.querySelectorAll('a.lb'));
  if (!links.length) return;
  var box, img, count, cap, playBtn, idx = 0, opener = null, tx = null, timer = null;
  var reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  function build() {
    box = document.createElement('div');
    box.className = 'lightbox';
    box.setAttribute('role', 'dialog');
    box.setAttribute('aria-modal', 'true');
    box.setAttribute('aria-label', 'Bildergalerie');
    box.innerHTML = '<img alt=""><button class="lb-close" aria-label="Schließen">&times;</button>' +
      '<button class="lb-prev" aria-label="Vorheriges Bild">&#8249;</button><button class="lb-next" aria-label="Nächstes Bild">&#8250;</button>' +
      '<div class="lb-bar"><button class="lb-play" aria-label="Diashow starten" hidden></button><span class="lb-count" aria-live="polite"></span><span class="lb-cap"></span></div>';
    img = box.querySelector('img'); count = box.querySelector('.lb-count'); cap = box.querySelector('.lb-cap'); playBtn = box.querySelector('.lb-play');
    playBtn.onclick = function () { if (timer) stopShow(); else startShow(); };
    img.addEventListener('load', function () { img.classList.remove('loading'); });
    box.addEventListener('click', function (e) { if (e.target === box) close(); });
    box.querySelector('.lb-close').onclick = close;
    box.querySelector('.lb-prev').onclick = function () { stopShow(); open(idx - 1); };
    box.querySelector('.lb-next').onclick = function () { stopShow(); open(idx + 1); };
    box.addEventListener('touchstart', function (e) { tx = e.touches[0].clientX; }, { passive: true });
    box.addEventListener('touchend', function (e) {
      if (tx === null) return;
      var dx = e.changedTouches[0].clientX - tx; tx = null;
      if (Math.abs(dx) > 50) { stopShow(); open(idx + (dx < 0 ? 1 : -1)); }
    });
    document.body.appendChild(box);
  }
  function preload(n) { var i = new Image(); i.src = links[(n + links.length) % links.length].getAttribute('href'); }
  function open(n) {
    if (!box) build();
    var wasOpen = box.style.display === 'flex';
    idx = (n + links.length) % links.length;
    img.classList.add('loading');
    img.src = links[idx].getAttribute('href');
    if (img.complete) img.classList.remove('loading');
    var inner = links[idx].querySelector('img');
    img.alt = inner ? inner.alt : '';
    count.textContent = (idx + 1) + ' / ' + links.length;
    var fc = links[idx].closest('figure') && links[idx].closest('figure').querySelector('figcaption');
    cap.textContent = fc ? fc.textContent.trim() : '';
    playBtn.hidden = links.length < 3;
    box.style.display = 'flex';
    document.body.style.overflow = 'hidden';
    if (!wasOpen) box.querySelector('.lb-close').focus();
    if (links.length > 1) { preload(idx + 1); preload(idx - 1); }
  }
  // Diashow: alle 4 Sekunden weiter, Pause per Knopf, Stopp bei Bedienung
  function startShow() {
    if (!box) build();
    stopShow();
    timer = setInterval(function () { open(idx + 1); }, reduced ? 6000 : 4000);
    box.classList.add('playing'); playBtn.setAttribute('aria-label', 'Diashow anhalten');
  }
  function stopShow() {
    if (timer) { clearInterval(timer); timer = null; }
    if (box) { box.classList.remove('playing'); playBtn.setAttribute('aria-label', 'Diashow starten'); }
  }
  function close() {
    stopShow();
    box.style.display = 'none'; document.body.style.overflow = '';
    if (opener) { opener.focus(); opener = null; }
  }
  var play = document.querySelector('[data-gal-play]');
  if (play) play.addEventListener('click', function () { opener = play; open(0); startShow(); });
  links.forEach(function (a, n) {
    a.addEventListener('click', function (e) { e.preventDefault(); opener = a; open(n); });
  });
  document.addEventListener('keydown', function (e) {
    if (!box || box.style.display === 'none' || box.style.display === '') return;
    if (e.key === 'Escape') close();
    if (e.key === 'ArrowLeft') { stopShow(); open(idx - 1); }
    if (e.key === 'ArrowRight') { stopShow(); open(idx + 1); }
    if (e.key === ' ' && document.activeElement !== playBtn) { e.preventDefault(); if (timer) stopShow(); else startShow(); }
    if (e.key === 'Tab') { // Fokus in der Lightbox halten
      var f = box.querySelectorAll('button'), first = f[0], last = f[f.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    }
  });
})();

/* Galerien: nach Thema filtern */
(function () {
  var bar = document.querySelector('.gal-filter');
  if (!bar) return;
  var cards = document.querySelectorAll('.gal-card');
  bar.addEventListener('click', function (e) {
    var b = e.target.closest('button');
    if (!b) return;
    var cat = b.getAttribute('data-cat');
    bar.querySelectorAll('button').forEach(function (x) { x.setAttribute('aria-pressed', x === b ? 'true' : 'false'); });
    cards.forEach(function (c) { c.hidden = !!cat && c.getAttribute('data-cat') !== cat; });
  });
})();

/* Bilder, die nicht mehr existieren, im Beitrag ausblenden statt als leere Rahmen zu zeigen */
(function () {
  function hide(img) { var box = img.closest('a') || img; box.style.display = 'none'; }
  document.querySelectorAll('.post-body img, .post-cover img').forEach(function (img) {
    if (img.complete && img.naturalWidth === 0) hide(img);
    else img.addEventListener('error', function () { hide(img); }, { once: true });
  });
})();

/* Datenschutz: aktuellen Abschnitt im Inhaltsverzeichnis markieren */
(function () {
  var links = document.querySelectorAll('.legal-toc a');
  if (!links.length) return;
  var secs = Array.prototype.map.call(links, function (a) { return document.getElementById(a.getAttribute('href').slice(1)); });
  var ticking = false;
  function update() {
    ticking = false;
    var cur = 0;
    secs.forEach(function (s, i) { if (s && s.getBoundingClientRect().top <= window.innerHeight * 0.3) cur = i; });
    // ganz unten: letzter Abschnitt, auch wenn er nicht bis nach oben scrollen kann
    if (window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 4) cur = secs.length - 1;
    links.forEach(function (a, i) {
      a.classList.toggle('is-active', i === cur);
      if (i === cur) a.setAttribute('aria-current', 'true'); else a.removeAttribute('aria-current');
    });
  }
  window.addEventListener('scroll', function () { if (!ticking) { ticking = true; requestAnimationFrame(update); } }, { passive: true });
  update();
})();
