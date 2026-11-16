#!/usr/bin/env node
/**
 * Static multilingual site builder (clean URLs edition).
 * New locale = new folder in /locales with the same JSON files, then `node build.js`.
 *
 * Page id rules:
 *   src/index.html                  -> id "index"              -> /<lang>/
 *   src/cases/task-autogen/index.html -> id "cases/task-autogen" -> /<lang>/cases/task-autogen/
 *   src/cases/x/about.html          -> id "cases/x/about"      -> /<lang>/cases/x/about/
 *   files starting with "_" are partials and are NOT built.
 *
 * Root index.html = locale-adaptive redirect page (x-default).
 */
const fs = require('fs');
const path = require('path');

// ---- site identity ----
const SITE_URL = 'https://cybandg.github.io';      // origin, no trailing slash
const BASE_PATH = '/ai_authomatize_portfolio';     // GitHub Pages project subpath; '' for custom domain
const DEFAULT_LANG = 'ru';                         // dictionary source-of-truth / fallback locale
const DEFAULT_REDIRECT_LANG = 'en';                // where visitors land when no language matches

const ROOT = __dirname;
const LOCALES_DIR = path.join(ROOT, 'locales');
const SRC_DIR = path.join(ROOT, 'src');
const ASSETS_DIR = path.join(ROOT, 'assets');
const DIST_DIR = path.join(ROOT, 'dist');

// ---------- helpers ----------

function walk(dir, base = '') {
  let out = [];
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const rel = base ? `${base}/${entry.name}` : entry.name;
    if (entry.isDirectory()) out = out.concat(walk(path.join(dir, entry.name), rel));
    else out.push(rel);
  }
  return out;
}

/** True if any path segment starts with "_" (partial files/dirs are not pages). */
function isPartial(relPath) {
  return relPath.split('/').some((seg) => seg.startsWith('_'));
}

/**
 * Convert a template file path (without .html) to a canonical page id:
 *   "index"                    -> "index"
 *   "cases/task-autogen/index" -> "cases/task-autogen"
 *   "cases/x/about"            -> "cases/x/about"
 */
function toPageId(fileNoExt) {
  if (fileNoExt === 'index') return 'index';
  if (fileNoExt.endsWith('/index')) return fileNoExt.slice(0, -'/index'.length);
  return fileNoExt;
}

function deepMerge(a, b) {
  const out = { ...a };
  for (const [k, v] of Object.entries(b || {})) {
    out[k] = (v && typeof v === 'object' && !Array.isArray(v) &&
              a && typeof a[k] === 'object' && !Array.isArray(a[k]))
      ? deepMerge(a[k], v)
      : v;
  }
  return out;
}

function loadLocales() {
  const locales = {};
  for (const lang of fs.readdirSync(LOCALES_DIR)) {
    const langDir = path.join(LOCALES_DIR, lang);
    if (!fs.statSync(langDir).isDirectory()) continue;
    const commonFile = path.join(langDir, 'common.json');
    if (!fs.existsSync(commonFile)) {
      throw new Error(`Locale "${lang}" has no common.json`);
    }
    const common = JSON.parse(fs.readFileSync(commonFile, 'utf8'));
    const pages = {};
    for (const rel of walk(langDir)) {
      if (!rel.endsWith('.json') || rel === 'common.json' || isPartial(rel)) continue;
      pages[toPageId(rel.slice(0, -5))] = JSON.parse(fs.readFileSync(path.join(langDir, rel), 'utf8'));
    }
    locales[lang] = { common, pages };
  }
  if (!locales[DEFAULT_LANG]) throw new Error(`Default locale folder "${DEFAULT_LANG}" not found`);
  return locales;
}

function pageDict(locale, pageId) {
  return deepMerge(locale.common, locale.pages[pageId] || {});
}

function resolve(dict, key) {
  return key.split('.').reduce((o, p) => (o == null ? undefined : o[p]), dict);
}

function collectKeys(obj, prefix = '') {
  let keys = [];
  for (const [k, v] of Object.entries(obj)) {
    const full = prefix ? `${prefix}.${k}` : k;
    if (v !== null && typeof v === 'object' && !Array.isArray(v)) keys = keys.concat(collectKeys(v, full));
    else keys.push(full);
  }
  return keys;
}

/** Clean relative path of a page inside its language folder: 'index' -> '', 'cases/x' -> 'cases/x/' */
function pageRelPath(pageId) {
  return pageId === 'index' ? '' : pageId + '/';
}

/** Public (SEO) URL: origin + base path + /<lang>/[case-path/] */
function pageUrl(lang, pageId) {
  return `${SITE_URL}${BASE_PATH}/${lang}/${pageRelPath(pageId)}`;
}

function rootUrl() {
  return `${SITE_URL}${BASE_PATH}/`;
}

function hreflangTags(pageId, langs) {
  const lines = langs.map(
    (l) => `  <link rel="alternate" hreflang="${l}" href="${pageUrl(l, pageId)}">`
  );
  lines.push(`  <link rel="alternate" hreflang="x-default" href="${rootUrl()}">`);
  return lines.join('\n');
}

function langSwitch(pageId, currentLang, langs, rootPrefix) {
  return langs
    .map((l) =>
      l === currentLang
        ? `<span class="lang-btn active" aria-current="true">${l.toUpperCase()}</span>`
        : `<a class="lang-btn" data-lang="${l}" hreflang="${l}" href="${rootPrefix}${l}/${pageRelPath(pageId)}">${l.toUpperCase()}</a>`
    )
    .join('\n        ');
}

/** Serialize for inline <script type="application/json"> (raw text, escape "<" only). */
function safeJson(obj) {
  return JSON.stringify(obj || {}).replace(/</g, '\\u003c');
}

/** Serialize for a double-quoted HTML attribute value (entities ARE decoded there). */
function safeJsonAttr(obj) {
  return JSON.stringify(obj || {})
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

/**
 * Replace placeholders:
 *   {{page:pageId}} -> relative clean link to a page in the CURRENT language
 *   {{key}}         -> dictionary value (builtins win, fallback to default locale)
 */
function render(template, dict, fallbackDict, lang, pageId, builtins, rootPrefix) {
  let out = template.replace(/\{\{page:([\w\/-]+)\}\}/g, (match, targetId) => {
    return `${rootPrefix}${lang}/${pageRelPath(toPageId(targetId))}`;
  });
  return out.replace(/\{\{\s*([\w.]+)\s*\}\}/g, (match, key) => {
    if (key in builtins) return builtins[key];
    let value = resolve(dict, key);
    if (value === undefined) {
      value = resolve(fallbackDict, key);
      if (value !== undefined) {
        console.warn(`[i18n] ${lang}/${pageId}: missing key "${key}", fallback to "${DEFAULT_LANG}"`);
      } else {
        console.warn(`[i18n] ${lang}/${pageId}: key "${key}" not found in ANY locale, left as-is`);
        return match;
      }
    }
    return String(value);
  });
}

/** Root locale-adaptive page: saved preference -> browser language -> fallback. */
function buildRootRedirectPage(langs) {
  const links = langs
    .map((l) => `<li><a href="${l}/" hreflang="${l}" data-lang="${l}">${l.toUpperCase()}</a></li>`)
    .join('\n      ');

  return `<!DOCTYPE html>
<html lang="${DEFAULT_REDIRECT_LANG}">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Andrey Elfimov — AI Automation Engineer</title>
  <meta name="description" content="Portfolio of Andrey Elfimov: AI-agent code generation, productivity anomaly radar, Redmine inside team chat.">
  <link rel="canonical" href="${rootUrl()}">
${hreflangTags('index', langs)}
  <script>
    (function () {
      'use strict';
      var SUPPORTED = ${JSON.stringify(langs)};
      var FALLBACK = '${DEFAULT_REDIRECT_LANG}';
      var target = FALLBACK;

      try {
        var saved = localStorage.getItem('site_lang');
        if (saved && SUPPORTED.indexOf(saved) !== -1) {
          target = saved;
        } else {
          var prefs = navigator.languages || [navigator.language || ''];
          for (var i = 0; i < prefs.length; i++) {
            var code = String(prefs[i]).toLowerCase().split('-')[0];
            if (SUPPORTED.indexOf(code) !== -1) { target = code; break; }
          }
        }
      } catch (e) {
        console.warn('[i18n] Language detection failed, using fallback:', e);
      }

      console.log('[i18n] Redirecting to locale: ' + target);
      // replace(): no history entry, Back button won't bounce through the root
      window.location.replace(target + '/');
    })();
  </script>
  <style>
    body { font-family: system-ui, sans-serif; background: #041019; color: #e2e8f0;
           display: flex; min-height: 100vh; align-items: center; justify-content: center; margin: 0; }
    main { text-align: center; }
    ul { list-style: none; padding: 0; display: flex; gap: 16px; justify-content: center; }
    a { color: #38bdf8; font-size: 20px; font-weight: 700; text-decoration: none; }
    a:hover { text-decoration: underline; }
  </style>
</head>
<body>
  <main>
    <h1>Andrey Elfimov — Portfolio</h1>
    <p>Redirecting to your language…</p>
    <ul>
      ${links}
    </ul>
    <noscript><p>JavaScript is disabled — please pick your language above.</p></noscript>
  </main>
  <script>
    // Save manual choice made on the fallback list as well
    document.querySelectorAll('a[data-lang]').forEach(function (a) {
      a.addEventListener('click', function () {
        try { localStorage.setItem('site_lang', a.getAttribute('data-lang')); } catch (e) {}
      });
    });
  </script>
</body>
</html>`;
}

// ---------- validation ----------

/** Warn about stray HTML outside /src (old site files that the build ignores). */
function checkStrayHtml() {
  const skip = new Set(['dist', 'node_modules', '.git', 'src', 'assets', 'locales']);
  const stray = [];
  for (const entry of fs.readdirSync(ROOT, { withFileTypes: true })) {
    if (entry.name.startsWith('.')) continue;
    if (skip.has(entry.name)) continue;
    if (entry.isFile() && entry.name.endsWith('.html')) stray.push(entry.name);
    if (entry.isDirectory()) {
      for (const rel of walk(path.join(ROOT, entry.name))) {
        if (rel.endsWith('.html')) stray.push(`${entry.name}/${rel}`);
      }
    }
  }
  if (stray.length) {
    console.warn(`[build] WARNING: ${stray.length} HTML file(s) outside /src are NOT built:`);
    stray.forEach((f) => console.warn(`[build]   stray: ${f}`));
    console.warn('[build] Move page templates into /src (e.g. src/cases/task-autogen/index.html).');
  }
}

/** Every template must have a dictionary in the default locale, and vice versa. */
function checkPairing(pages, locales) {
  const pageSet = new Set(pages);
  const dictIds = Object.keys(locales[DEFAULT_LANG].pages);
  for (const pageId of pages) {
    if (!dictIds.includes(pageId)) {
      console.warn(`[build] WARNING: template "${pageId}" has NO dictionary locales/${DEFAULT_LANG}/${pageId}.json`);
    }
  }
  for (const dictId of dictIds) {
    if (!pageSet.has(dictId)) {
      console.warn(`[build] WARNING: dictionary "${dictId}" has NO template src/${dictId}.html or src/${dictId}/index.html (orphan)`);
    }
  }
}

/** Every {{page:...}} link must target an existing template. */
function checkPageLinks(pages) {
  const pageSet = new Set(pages);
  for (const pageId of pages) {
    const file = pageId === 'index' ? 'index.html' : `${pageId}/index.html`;
    const template = fs.readFileSync(path.join(SRC_DIR, file), 'utf8');
    const targets = [...template.matchAll(/\{\{page:([\w\/-]+)\}\}/g)].map((m) => m[1]);
    for (const target of targets) {
      if (!pageSet.has(toPageId(target))) {
        console.warn(`[build] WARNING: ${pageId}: {{page:${target}}} points to a NON-EXISTENT template (link will 404)`);
      }
    }
  }
}

// ---------- build ----------

function build() {
  const locales = loadLocales();
  const langs = Object.keys(locales);
  console.log(`[build] Locales: ${langs.join(', ')}`);
  console.log(`[build] Public base: ${rootUrl()}`);

  if (langs.indexOf(DEFAULT_REDIRECT_LANG) === -1) {
    throw new Error(`DEFAULT_REDIRECT_LANG "${DEFAULT_REDIRECT_LANG}" has no locale folder`);
  }

  const pages = walk(SRC_DIR)
    .filter((f) => f.endsWith('.html') && !isPartial(f))
    .map((f) => toPageId(f.slice(0, -5)));
  console.log(`[build] Pages found in /src: ${pages.length ? pages.join(', ') : '(NONE!)'}`);
  if (!pages.length) {
    throw new Error('No templates found in /src. Expected src/index.html, src/cases/<name>/index.html, ...');
  }

  checkStrayHtml();
  checkPairing(pages, locales);
  checkPageLinks(pages);

  // Translation completeness against the default locale
  for (const pageId of pages) {
    const defaultKeys = collectKeys(pageDict(locales[DEFAULT_LANG], pageId));
    for (const lang of langs) {
      if (lang === DEFAULT_LANG) continue;
      const dict = pageDict(locales[lang], pageId);
      const missing = defaultKeys.filter((k) => resolve(dict, k) === undefined);
      if (missing.length) {
        console.warn(`[i18n] ${lang}/${pageId}: missing ${missing.length} key(s): ${missing.join(', ')}`);
      }
    }
  }

  fs.rmSync(DIST_DIR, { recursive: true, force: true });
  fs.mkdirSync(DIST_DIR, { recursive: true });

  const emitted = [];

  for (const pageId of pages) {
    const srcFile = pageId === 'index' ? 'index.html' : `${pageId}/index.html`;
    const template = fs.readFileSync(path.join(SRC_DIR, srcFile), 'utf8');
    const fbDict = pageDict(locales[DEFAULT_LANG], pageId);

    for (const lang of langs) {
      // Output: dist/<lang>/index.html or dist/<lang>/<pageId>/index.html
      const outDir = pageId === 'index'
        ? path.join(DIST_DIR, lang)
        : path.join(DIST_DIR, lang, pageId);
      const outFile = path.join(outDir, 'index.html');
      const rootPrefix = path.relative(outDir, DIST_DIR).split(path.sep).join('/') + '/';
      const dict = pageDict(locales[lang], pageId);

      const html = render(template, dict, fbDict, lang, pageId, {
        lang,
        langs: safeJsonAttr(langs),
        root: rootPrefix,
        canonical: pageUrl(lang, pageId),
        hreflang: hreflangTags(pageId, langs),
        lang_switch: langSwitch(pageId, lang, langs, rootPrefix),
        i18n: safeJson(dict.js),
      }, rootPrefix);

      fs.mkdirSync(outDir, { recursive: true });
      fs.writeFileSync(outFile, html, 'utf8');
      emitted.push(`/${lang}/${pageRelPath(pageId)}`);
    }
  }

  // Root: locale-adaptive redirect page (x-default)
  fs.writeFileSync(path.join(DIST_DIR, 'index.html'), buildRootRedirectPage(langs), 'utf8');

  // sitemap.xml: root entry + every page in every language, x-default = root
  const rootAlternates = langs
    .map((l) => `    <xhtml:link rel="alternate" hreflang="${l}" href="${pageUrl(l, 'index')}"/>`)
    .concat(`    <xhtml:link rel="alternate" hreflang="x-default" href="${rootUrl()}"/>`)
    .join('\n');
  const entries = [`  <url>\n    <loc>${rootUrl()}</loc>\n${rootAlternates}\n  </url>`];

  for (const pageId of pages) {
    for (const lang of langs) {
      const alternates = langs
        .map((l) => `    <xhtml:link rel="alternate" hreflang="${l}" href="${pageUrl(l, pageId)}"/>`)
        .concat(`    <xhtml:link rel="alternate" hreflang="x-default" href="${rootUrl()}"/>`)
        .join('\n');
      entries.push(`  <url>\n    <loc>${pageUrl(lang, pageId)}</loc>\n${alternates}\n  </url>`);
    }
  }
  fs.writeFileSync(path.join(DIST_DIR, 'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"
        xmlns:xhtml="http://www.w3.org/1999/xhtml">
${entries.join('\n')}
</urlset>`, 'utf8');

  if (fs.existsSync(ASSETS_DIR)) {
    fs.cpSync(ASSETS_DIR, path.join(DIST_DIR, 'assets'), { recursive: true });
  }

  // Disable Jekyll on GitHub Pages (underscore-prefixed files would be skipped otherwise)
  fs.writeFileSync(path.join(DIST_DIR, '.nojekyll'), '', 'utf8');

  console.log('[build] Generated URLs:');
  emitted.forEach((u) => console.log(`[build]   ${u}`));
  console.log(`[build] Done: ${pages.length} page(s) x ${langs.length} locale(s) -> ${DIST_DIR}`);
}

build();