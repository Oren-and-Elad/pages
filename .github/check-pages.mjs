// .github/check-pages.mjs — the one check every change to this repo passes before it is merged (and the check
// Cleo's reviewer re-runs on a build of this repo: `npm run check`). Plain Node, no dependencies.
//
// It fails when:
//   • an .html file is empty or is not an HTML document (no <!doctype html> and no <html>);
//   • a page links to a file in this repo that does not exist (href/src, relative or /pages/-rooted);
//   • any file (every text file, whatever its extension, dotfiles included) carries something shaped like a secret
//     (an API key, a GitHub token, a private key, a signed token);
//   • a page loads a script from a host that is not on SCRIPT_HOSTS;
//   • a service worker is added outside SW_FILES: one at the root would keep serving every page here after a revert;
//   • any file is larger than 10 MB (GitHub Pages serves this repo as-is; a big file is a mistake).
// Run: `node .github/check-pages.mjs [repoRoot]`. Exit 0 = clean, 1 = findings (each printed on its own line).
import { readdirSync, readFileSync, statSync, existsSync } from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(process.argv[2] || '.');
const SITE_PREFIX = '/pages/'; // GitHub Pages serves this repo at https://oren-and-elad.github.io/pages/
const MAX_BYTES = 10 * 1024 * 1024;
// Files that are not text. Everything else is read, so a .env, .py, .toml or a file with no extension is not missed.
const BINARY_EXT = new Set(['.png', '.jpg', '.jpeg', '.gif', '.webp', '.avif', '.ico', '.woff', '.woff2', '.ttf', '.otf', '.pdf', '.mp3', '.m4a', '.mp4', '.webm', '.zip']);
export const SECRET_RES = [
  /sk-ant-[A-Za-z0-9_-]{20,}/, /\bsk-(?:proj|svcacct|admin)-[A-Za-z0-9_-]{20,}/, /\bsk-[A-Za-z0-9]{40,}/,
  /\bgh[oprsu]_[A-Za-z0-9]{30,}/, /\bgithub_pat_[A-Za-z0-9_]{30,}/, /\bglpat-[A-Za-z0-9_-]{20,}/,
  /\bAKIA[0-9A-Z]{16}\b/, /-----BEGIN [A-Z ]*PRIVATE KEY-----/,
  /\bxox[abeoprs]-[A-Za-z0-9-]{20,}/, /hooks\.slack\.com\/services\/[A-Za-z0-9/]{20,}/,
  /\b[rs]k_live_[A-Za-z0-9]{16,}/, /\bwhsec_[A-Za-z0-9]{24,}/,
  /\bGOCSPX-[A-Za-z0-9_-]{20,}/, /\b1\/\/0[A-Za-z0-9_-]{30,}/, /\bya29\.[A-Za-z0-9_-]{30,}/,
  /\bvc[aprk]_[A-Za-z0-9]{24,}/, /\bre_[A-Za-z0-9]{8,}_[A-Za-z0-9]{16,}/,
  /\beyJ[A-Za-z0-9_-]{15,}\.eyJ[A-Za-z0-9_-]{15,}\.[A-Za-z0-9_-]{20,}/,
];
// A Google web key names a Firebase project to the browser and is public by design, but only in the files that use one.
const GOOGLE_KEY = /\bAIza[A-Za-z0-9_-]{35}/;
const GOOGLE_KEY_FILES = /^(?:gsa-chat\/firebase-config\.mjs|gsa-team\/firebase-config\.mjs|yenta\/app\.js|(?:thread|voice)-sim\/(?:index\.html|dashboard\.js))$/;
const SCRIPT_HOSTS = new Set(['www.gstatic.com', 'www.googletagmanager.com']);
const SCRIPT_REFS = [/<script\b[^>]*?\ssrc\s*=\s*["']?((?:https?:)?\/\/[^"'\s>]+)/gi, /\b(?:from|import)\s*\(?\s*["'`]((?:https?:)?\/\/[^"'`\s]+)/g];
const SCRIPT_EXT = new Set(['.html', '.htm', '.js', '.mjs']);
const SW_FILES = new Set(['yenta/sw.js']);
const SW_REGISTER = /serviceWorker\s*\.\s*register\s*\(/;
const SW_REGISTER_FILES = new Set(['yenta/app.js', 'thread-sim/index.html', 'voice-sim/index.html']); // the simulators' copy has no worker to register
const SW_NAME = /(?:^|\/)(?:sw|service-?worker|firebase-messaging-sw)\.m?js$/i;
const SKIP_DIRS = new Set(['.git', 'node_modules']);

function walk(dir, out = []) {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    if (e.isDirectory()) { if (!SKIP_DIRS.has(e.name)) walk(path.join(dir, e.name), out); }
    else if (e.isFile()) out.push(path.join(dir, e.name));
  }
  return out;
}

// localTarget — the repo file a link points at, or null when it is not a link into this repo.
export function localTarget(ref, fromFile, root = ROOT) {
  const r = String(ref || '').trim();
  if (!r || /^(?:[a-z][a-z0-9+.-]*:|\/\/|#|\{|\$)/i.test(r)) return null; // http:, mailto:, data:, //host, #anchor, templates
  const clean = decodeURIComponent(r.split('#')[0].split('?')[0]);
  if (!clean) return null;
  let abs;
  if (clean.startsWith(SITE_PREFIX)) abs = path.join(root, clean.slice(SITE_PREFIX.length));
  else if (clean.startsWith('/')) abs = path.join(root, clean.slice(1));
  else abs = path.join(path.dirname(fromFile), clean);
  return abs;
}
function resolves(abs) {
  if (existsSync(abs) && statSync(abs).isFile()) return true;
  if (existsSync(path.join(abs, 'index.html'))) return true;
  return existsSync(`${abs}.html`);
}

export function checkRepo(root = ROOT) {
  const findings = [];
  for (const file of walk(root)) {
    const rel = path.relative(root, file);
    const size = statSync(file).size;
    if (size > MAX_BYTES) findings.push(`${rel}: ${(size / 1048576).toFixed(1)} MB is over the 10 MB limit`);
    const ext = path.extname(file).toLowerCase();
    const posix = rel.split(path.sep).join('/');
    if (SW_NAME.test(posix) && !SW_FILES.has(posix)) findings.push(`${rel}: a service worker is allowed only at ${[...SW_FILES].join(', ')}`);
    if (BINARY_EXT.has(ext)) continue;
    const text = readFileSync(file, 'utf8');
    for (const re of SECRET_RES) if (re.test(text)) findings.push(`${rel}: carries something shaped like a secret (${re.source.slice(0, 24)}…)`);
    if (GOOGLE_KEY.test(text) && !GOOGLE_KEY_FILES.test(posix)) findings.push(`${rel}: carries a Google API key outside the files that use the public web key`);
    if (SCRIPT_EXT.has(ext) && !posix.startsWith('tests/') && SW_REGISTER.test(text) && !SW_REGISTER_FILES.has(posix)) findings.push(`${rel}: registers a service worker; only yenta/app.js may`);
    if (SCRIPT_EXT.has(ext) && !posix.startsWith('tests/')) for (const re of SCRIPT_REFS) for (const m of text.matchAll(re)) {
      let host = ''; try { host = new URL(m[1], 'https://x.invalid').host; } catch { /* reported as unknown */ }
      if (!SCRIPT_HOSTS.has(host)) findings.push(`${rel}: loads a script from ${host || m[1]}, which is not on the allowed list`);
    }
    if (ext !== '.html' && ext !== '.htm') continue;
    if (!text.trim()) { findings.push(`${rel}: the page is empty`); continue; }
    if (!/<!doctype html|<html[\s>]/i.test(text)) findings.push(`${rel}: not an HTML document (no <!doctype html> or <html>)`);
    const refRe = /\s(?:href|src)\s*=\s*(["'])(.*?)\1/gi;
    for (const m of text.matchAll(refRe)) {
      const abs = localTarget(m[2], file, root);
      if (abs && !resolves(abs)) findings.push(`${rel}: links to ${m[2]}, which is not in this repo`);
    }
  }
  return findings;
}

if (import.meta.url === `file://${process.argv[1]}` || process.argv[1]?.endsWith('check-pages.mjs')) {
  const findings = checkRepo(ROOT);
  for (const f of findings) console.log(f);
  console.log(findings.length ? `pages check: ${findings.length} finding(s)` : 'pages check: clean');
  process.exit(findings.length ? 1 : 0);
}
