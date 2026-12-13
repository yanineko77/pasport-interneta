#!/usr/bin/env node
// netzero.mjs — докажи отсутствие сетевых вызовов через DevTools Protocol.
// Без зависимостей: node >= 22 (global WebSocket) + любой Chrome/Chromium.
//
//   CHROME_WS=ws://127.0.0.1:9333/devtools/browser/<id> node netzero.mjs dist/index.html
//   node netzero.mjs dist/index.html          # сам поднимет headless chrome
//
// Сценарий: открыть страницу -> дать ей загрузиться -> выполнить действие (селектор/ACTS)
// -> ждать -> проверить: 0 запросов после load, 0 непустых хранилищ.
// Exit 1 = утечка или ошибка.
import { spawn } from 'node:child_process';
import { mkdtempSync, readFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const page = resolve(process.argv[2] || 'dist/index.html');
const actionExpr = process.env.ACTION_JS ||
  `(() => { const b = document.querySelector('[data-testid=generate],#go,button'); if (b) b.click(); return 'clicked'; })()`;
const waitMs = Number(process.env.WAIT_MS || 2500);

if (!existsSync(page)) { console.error('нет файла', page); process.exit(2); }

// ---------- транспорт ----------
class CDP {
  constructor(ws) { this.ws = ws; this.id = 0; this.pending = new Map(); this.handlers = []; }
  static async connect(url) {
    const ws = new WebSocket(url);
    await new Promise((res, rej) => { ws.onopen = res; ws.onerror = () => rej(new Error('ws fail: ' + url)); });
    const c = new CDP(ws);
    ws.onmessage = (ev) => {
      const m = JSON.parse(ev.data);
      if (m.id && c.pending.has(m.id)) { const { res, rej } = c.pending.get(m.id); c.pending.delete(m.id); m.error ? rej(new Error(m.error.message)) : res(m.result); }
      else if (m.method) c.handlers.forEach(h => h(m));
    };
    return c;
  }
  send(method, params = {}, sessionId) {
    const id = ++this.id;
    const msg = { id, method, params }; if (sessionId) msg.sessionId = sessionId;
    this.ws.send(JSON.stringify(msg));
    return new Promise((res, rej) => this.pending.set(id, { res, rej }));
  }
  on(fn) { this.handlers.push(fn); }
  close() { try { this.ws.close(); } catch {} }
}

async function endpoint() {
  if (process.env.CHROME_WS) return { ws: process.env.CHROME_WS, proc: null, cleanup() {} };
  const dir = mkdtempSync(join(tmpdir(), 'netzero-'));
  const bin = process.env.CHROME_BIN || ['google-chrome', 'chromium', 'chromium-browser', 'chrome', '/opt/google/chrome/chrome'].find(p => { try { return existsSync(p) || spawnSyncOk(p); } catch { return false; } });
  const proc = spawn(bin, ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${dir}`, '--no-first-run', '--no-default-browser-check', '--allow-file-access-from-files', 'about:blank'], { stdio: 'ignore' });
  const portFile = join(dir, 'DevToolsActivePort');
  let raw = '';
  for (let i = 0; i < 100; i++) { if (existsSync(portFile)) { raw = readFileSync(portFile, 'utf8'); if (raw.includes('\n')) break; } await sleep(100); }
  const [port, path] = raw.trim().split('\n');
  if (!port) { proc.kill(); throw new Error('chrome не отдал DevToolsActivePort'); }
  return { ws: `ws://127.0.0.1:${port}${path}`, proc, cleanup() { proc.kill(); } };
}
function spawnSyncOk(bin) { try { return !!spawn(bin, ['--version'], { stdio: 'ignore' }).pid; } catch { return false; } }
const sleep = (ms) => new Promise(r => setTimeout(r, ms));

// ---------- прогон ----------
const { ws: wsUrl, cleanup } = await endpoint();
const cdp = await CDP.connect(wsUrl);
const { targetId } = await cdp.send('Target.createTarget', { url: 'about:blank' });
const { sessionId } = await cdp.send('Target.attachToTarget', { targetId, flatten: true });

const requests = [];
let loaded = false;
cdp.on((m) => {
  if (m.sessionId !== sessionId) return;
  if (m.method === 'Page.loadEventFired') loaded = true;
  if (m.method === 'Network.loadingFinished') { (globalThis.__finished ||= []).push(m.params.requestId); }
  if (m.method === 'Network.loadingFailed' && m.params.blockedReason) { (globalThis.__blocked ||= []).push(m.params.blockedReason + ' ' + (m.params.errorText || '')); }
  if (m.method === 'Network.requestWillBeSent') {
    const { request, type, initiator } = m.params;
    requests.push({ url: request.url, method: request.method,
      type: type || 'unknown', after: loaded, postData: (request.postData || '').slice(0, 80),
      initiator: initiator?.type });
  }
  if (m.method === 'Runtime.exceptionThrown') { globalThis.__pageErrors ||= []; const d = m.params.exceptionDetails; const msg = d?.exception?.description?.slice(0, 200) || d?.text; globalThis.__pageErrors.push(msg); console.error('PAGE ERROR:', msg); }
});

// Ловим CSP-нарушения: заблокированный запрос НЕ попадает в Network.requestWillBeSent,
// поэтому «ноль запросов» сам по себе ещё не доказывает, что код не пытался утечь.
await cdp.send('Page.addScriptToEvaluateOnNewDocument', { source:
  `window.__cspv = []; document.addEventListener('securitypolicyviolation', e => window.__cspv.push(e.violatedDirective + ' <- ' + e.blockedURI), true);` }, sessionId);
await cdp.send('Network.enable', { maxPostDataSize: 4096 }, sessionId);
await cdp.send('Page.enable', {}, sessionId);
await cdp.send('Runtime.enable', {}, sessionId);
await cdp.send('Emulation.setFocusEmulationEnabled', { enabled: true }, sessionId).catch(() => {});
await cdp.send('Page.navigate', { url: pathToFileURL(page).href }, sessionId);
for (let i = 0; i < 100 && !loaded; i++) await sleep(100);
if (!loaded) { console.error('страница не загрузилась'); cleanup(); process.exit(2); }

const beforeCount = requests.length;
const act = await cdp.send('Runtime.evaluate', { expression: actionExpr, awaitPromise: true, returnByValue: true }, sessionId);
console.log('действие:', JSON.stringify(act.result?.value ?? act.exceptionDetails?.text));
await sleep(waitMs);

const storage = await cdp.send('Runtime.evaluate', { returnByValue: true, expression: `(async () => {
  const s = { localStorage: 0, sessionStorage: 0, cookie: document.cookie.length, idb: [], cspViolations: window.__cspv || [] };
  try { s.localStorage = localStorage.length; } catch {}
  try { s.sessionStorage = sessionStorage.length; } catch {}
  try { s.idb = (await indexedDB.databases()).map(d => d.name); } catch {}
  s.resourceEntries = performance.getEntriesByType('resource').length;
  return s; })()`, awaitPromise: true }, sessionId);

const external = requests.filter(r => !/^(file|data|blob|about):/.test(r.url));
const after = requests.filter(r => r.after && !/^(file|data|blob|about):/.test(r.url));
console.log(`запросов всего: ${requests.length} (после load: ${requests.length - beforeCount}), внешних попыток: ${external.length}, реально завершено: ${(globalThis.__finished||[]).length}, заблокировано CSP: ${(globalThis.__blocked||[]).length}`);
if (external.length) console.error(external.map(r => `  ${r.type} ${r.method} ${r.url}${r.postData ? ' body=' + r.postData : ''}`).join('\n'));
console.log('хранилища:', JSON.stringify(storage.result?.value));

const st = storage.result?.value || {};
const cspv = st.cspViolations || [];
const errs = globalThis.__pageErrors || [];
if (cspv.length) console.error('CSP-нарушения (попытки утечки):\n' + cspv.map(v => '  ' + v).join('\n'));
if (errs.length) console.error('исключения на странице — это не «ноль запросов», а сломанная страница');
const leaks = external.length + cspv.length + errs.length + (st.localStorage || 0) + (st.sessionStorage || 0) + (st.cookie || 0) + ((st.idb || []).length);
cleanup();
if (leaks) { console.error(`FAIL: утечек/записей/ошибок: ${leaks}`); process.exit(1); }
console.log('OK: 0 сетевых вызовов, хранилища пусты, исключений нет');
process.exit(0);
