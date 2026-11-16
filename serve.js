#!/usr/bin/env node
/**
 * Local static server for the built site (clean URLs edition).
 * Serves /dist under the same BASE_PATH as production GitHub Pages.
 *
 * Behaves like GitHub Pages:
 *   /ru/                -> dist/ru/index.html
 *   /ru                 -> 301 /ru/
 *   /ru/index.html      -> 301 /ru/   (avoid duplicate URLs)
 *   /ru/cases/x/        -> dist/ru/cases/x/index.html
 *
 * Usage: node build.js && node serve.js
 */
const http = require('http');
const fs = require('fs');
const path = require('path');

const PORT = 8080;
const BASE_PATH = '/ai_authomatize_portfolio'; // must match build.js
const DIST_DIR = path.join(__dirname, 'dist');

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.ico': 'image/x-icon',
  '.mp4': 'video/mp4',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8',
};

if (!fs.existsSync(DIST_DIR)) {
  console.error('[serve] dist/ not found. Run "node build.js" first.');
  process.exit(1);
}

function redirect(res, location, code) {
  res.writeHead(code || 301, { Location: location });
  res.end();
}

const server = http.createServer((req, res) => {
  const urlPath = decodeURIComponent(req.url.split('?')[0]);

  // Bare domain root -> mounted base path
  if (urlPath === '/' || urlPath === BASE_PATH) {
    redirect(res, BASE_PATH + '/', 302);
    return;
  }

  if (!urlPath.startsWith(BASE_PATH + '/')) {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('404: site is mounted at ' + BASE_PATH + '/');
    console.log(`[serve] 404 ${req.url} (outside base path)`);
    return;
  }

  const rel = urlPath.slice(BASE_PATH.length + 1); // path inside the site, no leading slash

  // Canonicalize explicit index.html requests: /ru/index.html -> /ru/, / -> stays /
  if (rel === 'index.html') {
    redirect(res, BASE_PATH + '/');
    console.log(`[serve] 301 ${req.url} -> ${BASE_PATH}/`);
    return;
  }
  if (rel.endsWith('/index.html')) {
    const clean = BASE_PATH + '/' + rel.slice(0, -'index.html'.length);
    redirect(res, clean);
    console.log(`[serve] 301 ${req.url} -> ${clean}`);
    return;
  }

  let filePath = path.normalize(path.join(DIST_DIR, rel));

  // Path traversal guard: never serve anything outside dist
  if (!filePath.startsWith(DIST_DIR)) {
    res.writeHead(403, { 'Content-Type': 'text/plain' });
    res.end('403: forbidden');
    console.warn(`[serve] 403 blocked traversal attempt: ${req.url}`);
    return;
  }

  // Directory without trailing slash -> redirect so relative links resolve correctly
  if (fs.existsSync(filePath) && fs.statSync(filePath).isDirectory() && !urlPath.endsWith('/')) {
    redirect(res, urlPath + '/');
    console.log(`[serve] 301 ${req.url} -> ${urlPath}/`);
    return;
  }

  if (fs.existsSync(filePath) && fs.statSync(filePath).isDirectory()) {
    filePath = path.join(filePath, 'index.html');
  }

  if (!fs.existsSync(filePath) || !fs.statSync(filePath).isFile()) {
    res.writeHead(404, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end('<h1>404</h1><p>Not found: ' + urlPath + '</p>');
    console.log(`[serve] 404 ${req.url}`);
    return;
  }

  const ext = path.extname(filePath).toLowerCase();
  res.writeHead(200, {
    'Content-Type': MIME[ext] || 'application/octet-stream',
    'Cache-Control': 'no-store', // always fresh files during development
  });
  fs.createReadStream(filePath).pipe(res);
  console.log(`[serve] 200 ${req.url}`);
});

server.listen(PORT, () => {
  console.log(`[serve] Local site: http://localhost:${PORT}${BASE_PATH}/`);
  console.log(`[serve] Serving:    ${DIST_DIR}`);
  console.log('[serve] Press Ctrl+C to stop');
});