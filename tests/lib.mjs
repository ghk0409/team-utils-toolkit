// 점검에 쓰는 도구: 브라우저 열기, 결과 세기, 바깥 요청·오류 모으기.
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const OUT = path.join(ROOT, 'tests', '.out');
export const BASE = (process.env.BASE || 'http://127.0.0.1:8787/').replace(/\/?$/, '/');
export const sleep = ms => new Promise(r => setTimeout(r, ms));

export function checker(title) {
  let pass = 0, fail = 0;
  console.log(`\n== ${title}`);
  const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); c ? pass++ : fail++; return !!c; };
  const done = () => { console.log(`${title}: ${pass}/${pass + fail} passed`); if (fail) process.exitCode = 1; };
  return { ok, done };
}

export async function browser() {
  const { default: puppeteer } = await import('puppeteer-core');
  const exe = process.env.CHROME_PATH || ['/usr/bin/google-chrome', '/usr/bin/google-chrome-stable', '/usr/bin/chromium', '/usr/bin/chromium-browser', '/tmp/chromium'].find(f => fs.existsSync(f));
  if (!exe) throw new Error('Chrome을 찾지 못했어요. CHROME_PATH에 경로를 넣어 주세요.');
  return puppeteer.launch({ executablePath: exe, headless: true, args: ['--no-sandbox', '--font-render-hinting=none'] });
}

// 페이지마다 오류, 보안 정책 위반, 이 서버 밖으로 나간 요청을 모아요.
export async function page(b, { w = 1280, h = 900, touch = false } = {}) {
  const pg = await b.newPage();
  await pg.setViewport({ width: w, height: h, isMobile: touch, hasTouch: touch });
  const host = new URL(BASE).host;
  pg.log = { errors: [], csp: [], outside: [] };
  pg.on('pageerror', e => pg.log.errors.push(e.message));
  pg.on('console', m => {
    const t = m.text();
    if (/Content Security Policy|Refused to/.test(t)) pg.log.csp.push(t);
    else if (m.type() === 'error' && !/favicon/.test(t)) pg.log.errors.push(t);
  });
  pg.on('request', r => { const u = r.url(); if (/^(data|blob):/.test(u)) return; if (new URL(u).host !== host) pg.log.outside.push(u); });
  return pg;
}

// 화면에서 받은 마지막 파일(만든 파일 목록)을 바이트로 가져와요.
export async function lastFile(pg, re) {
  const x = await pg.evaluate(async src => {
    const r = window.TK.R.find(r => new RegExp(src).test(r.name)); if (!r) return null;   // R은 새 파일이 앞에 와요
    const a = new Uint8Array(await r.blob.arrayBuffer()); let s = '';
    for (let i = 0; i < a.length; i += 32768) s += String.fromCharCode(...a.subarray(i, i + 32768));
    return { name: r.name, b: btoa(s) };
  }, re.source);
  return x && { name: x.name, bytes: new Uint8Array(Buffer.from(x.b, 'base64')) };
}

export async function waitText(pg, sel, re, ms = 60000) {
  const t = Date.now(); let v = '';
  while (Date.now() - t < ms) { v = await pg.$eval(sel, e => e.className + '|' + e.textContent).catch(() => ''); if (re.test(v)) return v; await sleep(250); }
  return v;
}
