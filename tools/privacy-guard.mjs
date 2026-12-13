#!/usr/bin/env node
// guard.mjs — статический гард: в поставляемых файлах не должно быть сетевых API и хранилищ.
// Usage: node guard.mjs dist/ [src/]
// Exit 1 при любом совпадении. Никаких зависимостей.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, extname } from 'node:path';

const EXT = new Set(['.js', '.mjs', '.html', '.htm', '.css', '.json', '.svg', '.webmanifest']);
const RULES = [
  // сеть
  [/\bfetch\s*\(/, 'fetch()'],
  [/\bnew\s+XMLHttpRequest\b|\bXMLHttpRequest\s*\(/, 'XMLHttpRequest'],
  [/\.sendBeacon\s*\(/, 'navigator.sendBeacon'],
  [/\bnew\s+WebSocket\b/, 'WebSocket'],
  [/\bnew\s+EventSource\b/, 'EventSource'],
  [/\bimportScripts\b/, 'importScripts (worker)'],
  [/\bnavigator\.serviceWorker\b|serviceWorker\.register/, 'serviceWorker'],
  [/\bnavigator\.connection\b.*\.(downlink|rtt)/, 'NetworkInformation-фингерпринт'],
  // хранилища
  [/\blocalStorage\b/, 'localStorage'],
  [/\bsessionStorage\b/, 'sessionStorage'],
  [/\bindexedDB\b/, 'indexedDB'],
  [/\bdocument\.cookie\b/, 'document.cookie'],
  [/\bcaches\.(open|match)\b/, 'CacheStorage'],
  [/\.showSaveFilePicker\b.*/, 'File System Access (не утечка, но аудируй)'],
  // формы/фреймы/навигация наружу
  [/<form[^>]+action\s*=\s*["']?(?!javascript:)[^"'\s>]+/i, 'form action=…'],
  [/<iframe[^>]+src\s*=\s*["']https?:/i, 'iframe на внешний URL'],
  [/\bwindow\.open\s*\(/, 'window.open'],
  [/\blocation\.(href|assign|replace)\s*[=(]/, 'навигация через location'],
  // абсолютные URL в бандле (кроме xmlns, комментариев, license-заголовков)
  [/(?:src|href|action)\s*=\s*["']https?:\/\//i, 'абсолютный URL в атрибуте'],
  [/url\(\s*["']?https?:\/\//i, 'CSS url(http…)'],
  [/@import\s+(?:url\()?["']?https?:\/\//i, 'CSS @import http'],
];

let bad = 0, files = 0;
const walk = (dir) => {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, e.name);
    if (e.isDirectory()) { if (!/^(node_modules|\.git)$/.test(e.name)) walk(p); continue; }
    if (!EXT.has(extname(e.name))) continue;
    files++;
    const lines = readFileSync(p, 'utf8').split('\n');
    lines.forEach((line, i) => {
      if (/^\s*\/\//.test(line)) return;              // JS-комментарий
      if (/\bguard:allow\b/.test(line)) return;        // явное исключение с обоснованием
      for (const [re, name] of RULES) {
        if (re.test(line)) { console.error(`${p}:${i + 1}: ${name} — ${line.trim().slice(0, 120)}`); bad++; }
      }
    });
  }
};

for (const d of process.argv.slice(2)) {
  if (!statSync(d).isDirectory()) { console.error(`${d}: не каталог`); process.exit(2); }
  walk(d);
}
console.error(bad ? `FAIL: ${bad} совпадений в ${files} файлах` : `OK: чисто (${files} файлов)`);
process.exit(bad ? 1 : 0);
