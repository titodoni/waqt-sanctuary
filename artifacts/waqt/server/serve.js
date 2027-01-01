/**
 * Standalone production server for Expo static builds.
 *
 * Serves the output of build.js (static-build/) with these routes:
 * - GET / or /manifest with expo-platform header → platform manifest JSON (Expo Go / native)
 * - GET / without expo-platform → the browser demo (web-build/index.html) when it exists,
 *   otherwise the Expo Go landing page HTML
 * - GET /expo → the Expo Go landing page HTML
 * - Everything else: static files from ./static-build/, then the browser demo in ./web-build/
 *   (with .html resolution and an index.html fallback for client-side routes).
 *
 * Zero external dependencies — uses only Node.js built-ins (http, fs, path).
 */

const http = require('http');
const fs = require('fs');
const path = require('path');

const STATIC_ROOT = path.resolve(__dirname, '..', 'static-build');
// Browser demo: output of `expo export -p web` (see the "build" script in package.json).
const WEB_ROOT = path.resolve(__dirname, '..', 'web-build');
const HAS_WEB_BUILD = fs.existsSync(path.join(WEB_ROOT, 'index.html'));
const TEMPLATE_PATH = path.resolve(__dirname, 'templates', 'landing-page.html');
const basePath = (process.env.BASE_PATH || '/').replace(/\/+$/, '');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.otf': 'font/otf',
  '.webp': 'image/webp',
  '.wasm': 'application/wasm',
  '.txt': 'text/plain; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.map': 'application/json',
};

function getAppName() {
  try {
    const appJsonPath = path.resolve(__dirname, '..', 'app.json');
    const appJson = JSON.parse(fs.readFileSync(appJsonPath, 'utf-8'));
    return typeof appJson.expo?.name === 'string'
      ? appJson.expo.name
      : 'App Landing Page';
  } catch {
    return 'App Landing Page';
  }
}

function escapeHtml(value) {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function toScriptString(value) {
  return JSON.stringify(value)
    .replaceAll('<', '\\u003c')
    .replaceAll('>', '\\u003e')
    .replaceAll('&', '\\u0026');
}

function serveManifest(platform, res) {
  const manifestPath = path.join(STATIC_ROOT, platform, 'manifest.json');

  if (!fs.existsSync(manifestPath)) {
    res.writeHead(404, { 'content-type': 'application/json' });
    res.end(
      JSON.stringify({ error: `Manifest not found for platform: ${platform}` }),
    );
    return;
  }

  const manifest = fs.readFileSync(manifestPath, 'utf-8');
  res.writeHead(200, {
    'content-type': 'application/json',
    'expo-protocol-version': '1',
    'expo-sfv-version': '0',
  });
  res.end(manifest);
}

const SECURITY_HEADERS = {
  'x-content-type-options': 'nosniff',
  'referrer-policy': 'strict-origin-when-cross-origin',
  'x-frame-options': 'DENY',
};

function sanitizeHost(rawHost) {
  const host = String(rawHost || 'localhost').trim();
  return /^[a-zA-Z0-9._:-]+$/.test(host) ? host : 'localhost';
}

function serveLandingPage(req, res, landingPageTemplate, appName) {
  const rawProto = String(req.headers['x-forwarded-proto'] || 'https').split(',')[0].trim().toLowerCase();
  const protocol = rawProto === 'http' ? 'http' : 'https';
  const host = sanitizeHost(req.headers['x-forwarded-host'] || req.headers['host']);
  const baseUrl = `${protocol}://${host}`;
  const expsUrl = `exps://${host}${basePath}`;

  const html = landingPageTemplate
    .replace(/BASE_URL_PLACEHOLDER/g, escapeHtml(baseUrl))
    .replace(/EXPS_URL_ATTRIBUTE_PLACEHOLDER/g, escapeHtml(expsUrl))
    .replace(/EXPS_URL_JSON_PLACEHOLDER/g, toScriptString(expsUrl))
    .replace(/APP_NAME_PLACEHOLDER/g, escapeHtml(appName));

  res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', ...SECURITY_HEADERS });
  res.end(html);
}

function sendFile(filePath, res, cacheControl) {
  const ext = path.extname(filePath).toLowerCase();
  const headers = { 'content-type': MIME_TYPES[ext] || 'application/octet-stream', ...SECURITY_HEADERS };
  if (cacheControl) headers['cache-control'] = cacheControl;
  res.writeHead(200, headers);
  fs.createReadStream(filePath).pipe(res);
}

function isFile(filePath) {
  return fs.existsSync(filePath) && fs.statSync(filePath).isFile();
}

function resolveInside(root, urlPath) {
  const filePath = path.resolve(root, '.' + path.posix.normalize('/' + urlPath));
  return filePath === root || filePath.startsWith(root + path.sep) ? filePath : null;
}

function serveStaticFile(urlPath, res) {
  const filePath = resolveInside(STATIC_ROOT, urlPath);
  if (!filePath) {
    res.writeHead(403);
    res.end('Forbidden');
    return true;
  }
  if (!isFile(filePath)) return false;
  sendFile(filePath, res);
  return true;
}

function serveWebBuild(urlPath, res) {
  if (!HAS_WEB_BUILD) return false;
  const base = resolveInside(WEB_ROOT, urlPath);
  if (!base) {
    res.writeHead(403);
    res.end('Forbidden');
    return true;
  }
  const candidates = [base, base + '.html', path.join(base, 'index.html')];
  const found = candidates.find(isFile);
  if (found) {
    // Hashed bundles and assets never change; HTML must always revalidate.
    const immutable = found.startsWith(path.join(WEB_ROOT, '_expo') + path.sep) || found.startsWith(path.join(WEB_ROOT, 'assets') + path.sep);
    sendFile(found, res, immutable ? 'public, max-age=31536000, immutable' : 'no-cache');
    return true;
  }
  // Client-side route fallback (extensionless routes or .html deep links). Missing assets stay 404.
  const ext = path.extname(urlPath).toLowerCase();
  if (!ext || ext === '.html') {
    sendFile(path.join(WEB_ROOT, 'index.html'), res, 'no-cache');
    return true;
  }
  return false;
}

const PRIVACY_PATH = path.resolve(__dirname, 'templates', 'privacy.html');
const TERMS_PATH = path.resolve(__dirname, 'templates', 'terms.html');
const privacyHtml = fs.existsSync(PRIVACY_PATH) ? fs.readFileSync(PRIVACY_PATH) : null;
const termsHtml = fs.existsSync(TERMS_PATH) ? fs.readFileSync(TERMS_PATH) : null;
const landingPageTemplate = fs.readFileSync(TEMPLATE_PATH, 'utf-8');
const appName = getAppName();

const server = http.createServer((req, res) => {
  let url;
  try {
    url = new URL(req.url || '/', `http://${sanitizeHost(req.headers.host)}`);
  } catch {
    res.writeHead(400, SECURITY_HEADERS);
    return res.end('Bad Request');
  }
  let pathname = url.pathname;

  if (basePath && pathname.startsWith(basePath)) {
    pathname = pathname.slice(basePath.length) || '/';
  }

  if (pathname === '/' || pathname === '/manifest') {
    const platform = req.headers['expo-platform'];
    if (platform === 'ios' || platform === 'android') {
      return serveManifest(platform, res);
    }

    if (pathname === '/') {
      return HAS_WEB_BUILD
        ? serveWebBuild('/', res)
        : serveLandingPage(req, res, landingPageTemplate, appName);
    }
  }

  if (pathname === '/expo' || pathname === '/expo-go') {
    return serveLandingPage(req, res, landingPageTemplate, appName);
  }

  // Public privacy policy (Play Store requires a stable URL). Matches case-insensitively.
  if (privacyHtml && ['/privacy', '/privacy/', '/privacy.html', '/privacy.md'].includes(pathname.toLowerCase())) {
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'public, max-age=3600', ...SECURITY_HEADERS });
    return res.end(privacyHtml);
  }

  if (termsHtml && ['/terms', '/terms/', '/terms.html'].includes(pathname.toLowerCase())) {
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'public, max-age=3600', ...SECURITY_HEADERS });
    return res.end(termsHtml);
  }

  if (serveStaticFile(pathname, res)) return;
  if (serveWebBuild(pathname, res)) return;

  res.writeHead(404);
  res.end('Not Found');
});

const port = parseInt(process.env.PORT || '3000', 10);
server.listen(port, '0.0.0.0', () => {
  console.log(`Serving static Expo build on port ${port} (browser demo: ${HAS_WEB_BUILD ? 'on' : 'off, run the build first'})`);
});
