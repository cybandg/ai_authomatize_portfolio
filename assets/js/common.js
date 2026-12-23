/* ============================================================
 common.js — site chrome (header with language switcher, footer),
 contacts widget, reveal animations, confetti, shared helpers.

 Config sources (in order of trust):
   1. <body data-lang="ru" data-langs='["ru","en"]'>
   2. URL segment (/ru/... -> ru)
   3. fallback 'en'
 Strings: <script type="application/json" id="i18n-data"> -> .common
 (injected by build.js from locales/<lang>/common.json -> js.common)

 ALL CONTACTS ARE CONFIGURED IN THE CONTACTS ARRAY BELOW.
 Entries with an empty `value` are hidden everywhere.
 ============================================================ */
 (function () {
  'use strict';

  // --- contacts config: single source of truth for the whole site ---
  var CONTACTS = [
    {
      id: 'email', icon: '✉️', label: 'Email  ',
      value: 'elfimov.engineer@gmail.com',
      href: 'mailto:elfimov.engineer@gmail.com'
    },
    {
      id: 'tg', icon: '📨', label: 'Telegram  ',
      value: '@CybandG_16',
      href: 'https://t.me/CybandG_16'
    },
    {
      id: 'github', icon: '📦', label: 'GitHub  ',
      value: 'CybandG',
      href: 'https://github.com/CybandG'
    }
  ].filter(function (c) { return c.value; });

  function esc(s) {
    return String(s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;')
      .replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  var body = document.body;
  var root = body.getAttribute('data-root') || './';

  // ---------- language config (robust, never throws) ----------
  var DEFAULT_LANGS = ['ru', 'en'];

  function parseJsonSafe(text, fallback) {
    try { return JSON.parse(text); } catch (e) { return fallback; }
  }

  var langs = parseJsonSafe(body.getAttribute('data-langs'), null);
  if (!Array.isArray(langs) || !langs.length) {
    langs = DEFAULT_LANGS;
    console.warn('[i18n] data-langs missing or invalid, using default list: ' + langs.join(', '));
  }

  // Detect language from URL: find a path segment that is a known locale
  function detectLangFromUrl() {
    var parts = window.location.pathname.split('/');
    for (var i = 0; i < parts.length; i++) {
      if (langs.indexOf(parts[i]) !== -1) { return parts[i]; }
    }
    return null;
  }

  var langAttr = body.getAttribute('data-lang');
  var lang = (langAttr && langs.indexOf(langAttr) !== -1) ? langAttr : detectLangFromUrl();
  if (!lang) {
    lang = 'en';
    console.warn('[i18n] Language not detected from attributes or URL, falling back to "en"');
  }
  console.log('[i18n] Page language: ' + lang + ' (attr: ' + langAttr + ', url-detected: ' + detectLangFromUrl() + ')');

  // ---------- localized strings ----------
  var i18nNode = document.getElementById('i18n-data');
  var i18nAll = i18nNode ? parseJsonSafe(i18nNode.textContent, {}) : {};
  var T = i18nAll.common || {};
  if (!Object.keys(T).length) {
    console.warn('[i18n] No i18n-data found or empty, using built-in English fallback strings');
  }
  var FALLBACK = {
    brand: 'Andrey Elfimov',
    brandSub: 'AI engineer · process automation',
    navCases: 'Cases',
    navExperience: 'Experience',
    navStack: 'Stack',
    navContact: 'Contact',
    footerTagline: 'AI engineer for business process automation',
    widgetTitle: 'How to reach me',
    widgetNote: '⧉ — copy contact to clipboard · ↗ — open mail, messenger or page',
    copied: 'Copied: ',
    copyTitle: 'Copy',
    openTitle: 'Open'
  };
  function t(key) { return T[key] || FALLBACK[key] || key; }

  // Expose for page-level demo scripts (case pages read window.I18N.<section>)
  window.SITE_LANG = lang;
  window.SITE_LANGS = langs;
  window.I18N = i18nAll;

  // home page of the current language, clean URL
  var home = root + lang + '/';

  // ---------- language switcher ----------
  // Relative path of the current page inside its language folder:
  //   /base/ru/cases/x/  -> "cases/x/"
  //   /base/ru/          -> ""
  //   /base/ru/index.html-> ""
  function currentPageRel() {
    var marker = '/' + lang + '/';
    var p = window.location.pathname;
    var i = p.indexOf(marker);
    if (i === -1) { return ''; }
    var rel = p.slice(i + marker.length);
    if (rel === 'index.html') { return ''; }
    if (!rel.endsWith('/') && rel.length) { rel += '/'; } // /ru/cases/x -> x/
    return rel;
  }

  function saveLangPref(l) {
    try {
      localStorage.setItem('site_lang', l);
      console.log('[i18n] Language preference saved: ' + l);
    } catch (e) {
      console.warn('[i18n] Could not save language preference:', e);
    }
  }

  var pageRel = currentPageRel();
  var switcherHtml = langs.map(function (l) {
    if (l === lang) {
      return '<span class="lang-btn active" aria-current="true">' + l.toUpperCase() + '</span>';
    }
    var href = root + l + '/' + pageRel;
    return '<a class="lang-btn" data-lang="' + l + '" hreflang="' + l + '" href="' + href + '">' + l.toUpperCase() + '</a>';
  }).join('');
  console.log('[i18n] Switcher base: root="' + root + '", pageRel="' + pageRel + '"');

  // ---------- header (single site header, sticky per main.css) ----------
  var header = document.createElement('header');
  header.className = 'site-header';
  header.innerHTML =
    '<div class="site-header-in">' +
      '<a class="logo" href="' + home + '">' +
        '<span class="logo-mark">AE</span>' +
        '<span class="logo-tx">' + esc(t('brand')) +
          '<span class="logo-sub">' + esc(t('brandSub')) + '</span>' +
        '</span>' +
      '</a>' +
      '<nav class="top-nav">' +
        '<a href="' + home + '#cases">' + esc(t('navCases')) + '</a>' +
        '<a href="' + home + '#experience">' + esc(t('navExperience')) + '</a>' +
        '<a href="' + home + '#stack">' + esc(t('navStack')) + '</a>' +
        '<a data-contacts-open>' + esc(t('navContact')) + '</a>' +
      '</nav>' +
      '<nav class="lang-switch" aria-label="Language">' + switcherHtml + '</nav>' +
    '</div>';
  body.insertBefore(header, body.firstChild);

  header.querySelectorAll('.lang-btn[data-lang]').forEach(function (el) {
    el.addEventListener('click', function () {
      saveLangPref(el.getAttribute('data-lang'));
      // navigation itself is a normal link click — no preventDefault
    });
  });

  // ---------- footer ----------
  var footLinks = CONTACTS.map(function (c) {
    var ext = c.href.indexOf('http') === 0 ? ' target="_blank" rel="noopener"' : '';
    return '<a href="' + esc(c.href) + '"' + ext + '>' + esc(c.label) + '</a>';
  }).join('');
  var footer = document.createElement('footer');
  footer.className = 'site-footer';
  footer.innerHTML =
    '<div class="wrap site-footer-in">' +
      '<span>© ' + new Date().getFullYear() + ' ' + esc(t('brand')) + ' · ' + esc(t('footerTagline')) + '</span>' +
      '<span class="foot-links">' + footLinks + '</span>' +
    '</div>';
  body.appendChild(footer);

  // ---------- toast ----------
  var toastEl = null;
  function toast(msg) {
    if (!toastEl) {
      toastEl = document.createElement('div');
      toastEl.className = 'toast';
      document.body.appendChild(toastEl);
    }
    toastEl.textContent = msg;
    toastEl.classList.add('show');
    clearTimeout(toast._t);
    toast._t = setTimeout(function () { toastEl.classList.remove('show'); }, 1700);
  }

  // ---------- clipboard ----------
  function copyText(text) {
    function done() {
      toast(t('copied') + text);
      console.log('[common] contact copied to clipboard');
    }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(done, function () { legacyCopy(text); done(); });
    } else {
      legacyCopy(text);
      done();
    }
  }
  // fallback for old browsers / http contexts
  function legacyCopy(text) {
    var ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    try { document.execCommand('copy'); } catch (e) { /* ignore */ }
    ta.remove();
  }

  // ---------- contact row renderer (widget + contacts section) ----------
  function contactRow(c) {
    var d = document.createElement('div');
    d.className = 'c-row';
    var ext = c.href.indexOf('http') === 0 ? ' target="_blank" rel="noopener"' : '';
    d.innerHTML =
      '<span class="c-ic">' + c.icon + '</span>' +
      '<span class="c-tx">' +
        '<span class="c-label">' + esc(c.label) + '</span>' +
        '<span class="c-value">' + esc(c.value) + '</span>' +
      '</span>' +
      '<span class="c-actions">' +
        '<button class="icon-btn" data-copy="' + esc(c.value) + '" title="' + esc(t('copyTitle')) + '">⧉</button>' +
        '<a class="icon-btn" href="' + esc(c.href) + '"' + ext + ' title="' + esc(t('openTitle')) + '">↗</a>' +
      '</span>';
    return d;
  }

  // ---------- contacts widget (modal) ----------
  var overlay = document.createElement('div');
  overlay.className = 'cw-overlay';
  overlay.innerHTML =
    '<div class="cw-modal">' +
      '<div class="cw-head"><b>' + esc(t('widgetTitle')) + '</b>' +
        '<button class="icon-btn" id="cwClose" aria-label="Close">✕</button></div>' +
      '<div class="cw-list"></div>' +
      '<div class="cw-note">' + esc(t('widgetNote')) + '</div>' +
    '</div>';
  body.appendChild(overlay);
  var cwList = overlay.querySelector('.cw-list');
  CONTACTS.forEach(function (c) { cwList.appendChild(contactRow(c)); });

  function openCw() { overlay.classList.add('open'); }
  function closeCw() { overlay.classList.remove('open'); }
  overlay.addEventListener('click', function (e) { if (e.target === overlay) { closeCw(); } });
  overlay.querySelector('#cwClose').addEventListener('click', closeCw);
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') { closeCw(); } });

  // contacts section on the main page (if present)
  var sectionList = document.getElementById('contactList');
  if (sectionList) {
    CONTACTS.forEach(function (c) { sectionList.appendChild(contactRow(c)); });
  }

  // delegated clicks: open widget + copy buttons anywhere on the page
  document.addEventListener('click', function (e) {
    var opener = e.target.closest('[data-contacts-open]');
    if (opener) { e.preventDefault(); openCw(); return; }
    var cp = e.target.closest('[data-copy]');
    if (cp) { e.preventDefault(); copyText(cp.getAttribute('data-copy')); }
  });

  window.ContactsWidget = { open: openCw, close: closeCw };

  // ---------- reveal-on-scroll ----------
  if ('IntersectionObserver' in window) {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        if (e.isIntersecting) {
          e.target.classList.add('revealed');
          io.unobserve(e.target);
        }
      });
    }, { threshold: 0.12 });
    document.querySelectorAll('[data-reveal]').forEach(function (el) { io.observe(el); });
  } else {
    document.querySelectorAll('[data-reveal]').forEach(function (el) { el.classList.add('revealed'); });
  }

  // ---------- helpers ----------
  window.sleep = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };

  window.confettiBurst = function (host, count) {
    count = count || 70;
    var colors = ['#38bdf8', '#8b5cf6', '#34d399', '#fbbf24', '#f472b6'];
    for (var i = 0; i < count; i++) {
      var p = document.createElement('i');
      p.className = 'cf-piece';
      p.style.left = (Math.random() * 100) + '%';
      p.style.background = colors[i % colors.length];
      p.style.setProperty('--dx', (Math.random() * 160 - 80) + 'px');
      p.style.setProperty('--rot', (Math.random() * 720 - 360) + 'deg');
      p.style.animationDelay = (Math.random() * 0.25) + 's';
      p.style.animationDuration = (1.2 + Math.random() * 0.9) + 's';
      host.appendChild(p);
      (function (node) { setTimeout(function () { node.remove(); }, 2600); })(p);
    }
  };

  console.log('[common] site chrome initialized, lang: ' + lang + ', contacts visible: ' + CONTACTS.length);
})();