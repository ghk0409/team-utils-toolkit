/* 팀 유틸 툴킷 화면 코드. 도구 목록은 tools.js, PDF 처리는 pdfops.js(pdf-lib), 미리보기는 PDF.js(필요할 때만 CDN에서 불러와요). */
{
'use strict';
const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const sleep = ms => new Promise(r => setTimeout(r, ms));
const kb = n => n < 1024 * 1024 ? `${Math.max(1, Math.round(n / 1024))} KB` : `${(n / 1048576).toFixed(n < 10485760 ? 1 : 0)} MB`;
const baseName = n => String(n || '파일').replace(/\.[^.]+$/, '').replace(/[\\/:*?"<>|]+/g, ' ').trim() || '파일';
const isArtifact = () => typeof window.claude?.use === 'function';

/* ---------- icons ---------- */
const sv = (d, extra = '') => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" ${extra}>${d}</svg>`;
const I = {
  upload: sv('<path d="M12 15V4m0 0-4 4m4-4 4 4"/><path d="M4 15v3a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3"/>'),
  merge: sv('<rect x="3" y="3" width="8" height="11" rx="1.5"/><rect x="13" y="3" width="8" height="11" rx="1.5"/><path d="M7 14v3h10v-3M12 17v4"/>'),
  split: sv('<circle cx="6" cy="6" r="2.5"/><circle cx="6" cy="18" r="2.5"/><path d="M8 7.5 20 17M8 16.5 20 7"/>'),
  pages: sv('<rect x="3" y="3" width="7" height="8" rx="1.3"/><rect x="14" y="3" width="7" height="8" rx="1.3"/><rect x="3" y="14" width="7" height="7" rx="1.3"/><rect x="14" y="14" width="7" height="7" rx="1.3"/>'),
  crop: sv('<path d="M6 2v14a2 2 0 0 0 2 2h14"/><path d="M18 22V8a2 2 0 0 0-2-2H2"/>'),
  video: sv('<rect x="2.5" y="5" width="19" height="14" rx="3.5"/><path d="m10 9 5 3-5 3z" fill="currentColor"/>'),
  audio: sv('<path d="M9 18V6l11-2v12"/><circle cx="6.5" cy="18" r="2.5"/><circle cx="17.5" cy="16" r="2.5"/>'),
  server: sv('<rect x="3" y="4" width="18" height="7" rx="2"/><rect x="3" y="13" width="18" height="7" rx="2"/><path d="M7 7.5h.01M7 16.5h.01"/>'),
  lock: sv('<rect x="4.5" y="10.5" width="15" height="10" rx="2.5"/><path d="M8 10.5V7.5a4 4 0 0 1 8 0v3"/>'),
  doc: sv('<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5M9 13h6M9 17h4"/>'),
  img: sv('<rect x="3" y="4" width="18" height="16" rx="2.5"/><circle cx="9" cy="10" r="1.8"/><path d="m21 16-5-5-9 9"/>'),
  rotl: sv('<path d="M3 4v6h6"/><path d="M3.5 10a8.5 8.5 0 1 1 2.3 6.3"/>'),
  rotr: sv('<path d="M21 4v6h-6"/><path d="M20.5 10a8.5 8.5 0 1 0-2.3 6.3"/>'),
  trash: sv('<path d="M4 7h16M10 11v6M14 11v6M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12M9 7V4h6v3"/>'),
  undo: sv('<path d="M9 14 4 9l5-5"/><path d="M4 9h11a5 5 0 0 1 0 10h-3"/>'),
  up: sv('<path d="m6 15 6-6 6 6"/>'),
  down: sv('<path d="m6 9 6 6 6-6"/>'),
  left: sv('<path d="m15 18-6-6 6-6"/>'),
  right: sv('<path d="m9 18 6-6-6-6"/>'),
  x: sv('<path d="M18 6 6 18M6 6l12 12"/>'),
  grip: sv('<circle cx="9" cy="6" r="1" fill="currentColor"/><circle cx="15" cy="6" r="1" fill="currentColor"/><circle cx="9" cy="12" r="1" fill="currentColor"/><circle cx="15" cy="12" r="1" fill="currentColor"/><circle cx="9" cy="18" r="1" fill="currentColor"/><circle cx="15" cy="18" r="1" fill="currentColor"/>'),
  warn: sv('<path d="M12 3 2 20h20z"/><path d="M12 10v4M12 17h.01"/>'),
  bench: sv('<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 10h18M8 5v14"/>'),
  spark: sv('<path d="M12 3v4M12 17v4M3 12h4M17 12h4M6 6l2.5 2.5M15.5 15.5 18 18M6 18l2.5-2.5M15.5 8.5 18 6"/>'),
  scissors: sv('<circle cx="6" cy="6" r="2.5"/><circle cx="6" cy="18" r="2.5"/><path d="M8 7.5 20 17M8 16.5 20 7"/>'),
  search: sv('<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>'),
  gear: sv('<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>'),
  shield: sv('<path d="M12 3 4 6v6c0 5 3.5 8 8 9 4.5-1 8-4 8-9V6z"/><path d="M9 12h6"/>'),
  text: sv('<path d="M4 6h16M4 12h16M4 18h10"/>'),
  qr: sv('<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><path d="M14 14h3v3h-3zM20 14v.01M14 20h.01M17 20h4v-3"/>'),
  play: sv('<path d="m9 7 8 5-8 5z" fill="currentColor"/>'),
  menu: sv('<path d="M4 7h16M4 12h16M4 17h16"/>'),
  home: sv('<path d="M3 11 12 4l9 7"/><path d="M5 10v10h14V10"/>'),
  clock: sv('<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>'),
  chev: sv('<path d="m9 6 6 6-6 6"/>'),
  star: sv('<path d="m12 3.5 2.6 5.3 5.9.9-4.3 4.1 1 5.8-5.2-2.7-5.2 2.7 1-5.8-4.3-4.1 5.9-.9z"/>'),
  back: sv('<path d="M19 12H5"/><path d="m11 6-6 6 6 6"/>'),
  next: sv('<path d="M5 12h14"/><path d="m13 6 6 6-6 6"/>'),
  grid: sv('<rect x="4" y="4" width="6.5" height="6.5" rx="1.5"/><rect x="13.5" y="4" width="6.5" height="6.5" rx="1.5"/><rect x="4" y="13.5" width="6.5" height="6.5" rx="1.5"/><rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.5"/>'),
  plus: sv('<path d="M12 5v14M5 12h14"/>'),
  stamp: sv('<path d="M9 3h6v4a3 3 0 0 1-1 2.2L13 11h5a2 2 0 0 1 2 2v3H4v-3a2 2 0 0 1 2-2h5l-1-1.8A3 3 0 0 1 9 7z"/><path d="M5 20h14"/>'),
  dl: sv('<path d="M12 4v11m0 0-4-4m4 4 4-4"/><path d="M5 19h14"/>'),
  eye: sv('<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>'),
  info: sv('<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8h.01"/>'),
  chat: sv('<path d="M4 5h16v11H9l-5 4z"/><path d="M8 9.5h8M8 12.5h5"/>')
};
const fillIcons = (root = document) => root.querySelectorAll('[data-i]').forEach(e => { if (!e.firstChild) e.innerHTML = I[e.dataset.i] || ''; });

/* ---------- toast ---------- */
let toastT;
function toast(t) { const el = $('toast'); el.textContent = t; el.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => el.classList.remove('on'), 3200); }
// 안내 글을 문장마다 .sen으로 감싸요. 한 줄에 다 안 들어가면 문장 단위로 다음 줄로 내려가요(styles.css "안내 글 줄바꿈").
// 뒤쪽 찾기((?<=…))는 Safari 16.4 전에서 파일 전체를 못 읽게 하므로, 문장 끝 부호를 잡아 두고 다시 붙여요.
const SEN = /([.?!…][)"'”’]?)\s+(?=\S)/;
function sentences(el, t) {
  const raw = String(t || '').trim().split(SEN), parts = [];
  for (let i = 0; i < raw.length; i += 2) parts.push(raw[i] + (raw[i + 1] || ''));
  if (parts.length < 2) { el.textContent = t || ''; return; }
  el.replaceChildren(...parts.flatMap((p, i) => { const s = document.createElement('span'); s.className = 'sen'; s.textContent = p; return i ? [document.createTextNode(' '), s] : [s]; }));
}
const say = (id, t, kind = '') => { const el = $(id); sentences(el, t); el.className = 'msg grow ' + kind; };

/* ---------- saving files ---------- */
let dlNs;
const dlReady = isArtifact() ? window.claude.use('downloads').then(n => (dlNs = n)).catch(() => (dlNs = null)) : Promise.resolve((dlNs = null));
const MIME = { pdf: 'application/pdf', zip: 'application/zip', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp', svg: 'image/svg+xml', mp4: 'video/mp4', mp3: 'audio/mpeg', m4a: 'audio/mp4', wav: 'audio/wav', webm: 'video/webm', hwpx: 'application/hwp+zip' };
const R = [];
function addRecent(name, blob) { R.unshift({ name, blob, size: blob.size, at: new Date() }); if (R.length > 12) R.pop(); renderRecent(); bump($('navFiles')); bump($('filesN')); const b = document.activeElement; if (b?.matches?.('.btn.pri')) bump(b, 'done'); }
const bump = (el, cls = 'bump') => { if (!el) return; el.classList.remove(cls); void el.offsetWidth; el.classList.add(cls); setTimeout(() => el.classList.remove(cls), 1000); };
function renderRecent() {
  const n = document.getElementById('filesN'); if (n) n.textContent = R.length || '';
  document.querySelectorAll('[data-recent]').forEach(el => {
    const lim = +el.dataset.recent || 99;
    if (!R.length) { el.innerHTML = '<p class="empty">아직 없어요. 이 창에서 도구로 만든 파일이 여기 쌓여서 다시 받을 수 있어요.</p>'; return; }
    el.innerHTML = R.slice(0, lim).map((r, i) => { const ext = r.name.split('.').pop().toLowerCase(); return `<div class="rec"><span class="ficon">${ext === 'pdf' || ext === 'zip' ? I.doc : /^(png|jpe?g|webp|svg)$/.test(ext) ? I.img : I.video}</span><div><b>${esc(r.name)}</b><span>${kb(r.size)}, ${r.at.toLocaleTimeString('ko-KR', { hour: 'numeric', minute: '2-digit' })}</span></div><span class="ra">${ext === 'pdf' ? `<button class="btn ghost sm" data-cont="${i}">이어서 작업하기</button>` : ''}<button class="btn ghost sm" data-rec="${i}">다시 받기</button></span></div>`; }).join('');
  });
}
async function saveFile(name, data, again) {
  const ext = (name.split('.').pop() || '').toLowerCase();
  const blob = data instanceof Blob ? data : new Blob([data], { type: MIME[ext] || 'application/octet-stream' });
  if (!again) addRecent(name, blob);
  if (isArtifact()) {
    const ns = dlNs !== undefined ? dlNs : await Promise.race([dlReady, sleep(2500).then(() => null)]);
    if (ns) {
      try { await ns.save({ filename: name, data: blob }); toast(`${name} 파일을 받았어요`); return true; }
      catch (e) {
        if (e?.code === 'declined') { toast('받기를 취소했어요'); return false; }
        if (e?.code === 'rate_limited') { toast('저장 창이 이미 열려 있어요. 잠시 뒤 다시 눌러 주세요'); return false; }
        if (e?.code === 'host_unavailable') { toast('이 앱에서는 파일을 저장할 수 없어요. 브라우저나 컴퓨터에서 열어 주세요'); return false; }
      }
    }
  }
  const url = URL.createObjectURL(blob);
  const a = Object.assign(document.createElement('a'), { href: url, download: name });
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
  if (isArtifact() && !dlNs) toast('이 미리보기에서는 파일 받기가 막혀 있을 수 있어요');
  else toast(`${name} 파일을 받았어요`);
  return true;
}
const rawBytes = f => f.arrayBuffer().then(b => new Uint8Array(b));
/* 암호 PDF: 모든 도구가 readBytes로 파일을 읽어요. PDF에 암호가 걸려 있으면 여기서 한 번만 암호를 물어
   암호를 푼 사본을 만들고, 같은 파일은 그 사본을 계속 써요. 암호는 이 브라우저 안에서만 쓰고 저장하거나 보내지 않아요.
   만든 결과 파일에는 암호가 없어요. */
const OPENED = new WeakMap();      // File -> Promise<Uint8Array>
const UNLOCKED = new WeakSet();    // 암호를 풀어 연 파일
const readBytes = f => {
  if (!isPdf(f)) return rawBytes(f);
  if (!OPENED.has(f)) OPENED.set(f, pdfBytes(f).catch(e => { OPENED.delete(f); throw e; }));
  return OPENED.get(f).then(b => b.slice());
};
const wasUnlocked = f => UNLOCKED.has(f);
function hasEncrypt(b) {
  const k = [47, 69, 110, 99, 114, 121, 112, 116]; // "/Encrypt"
  outer: for (let i = b.indexOf(47); i !== -1 && i <= b.length - 8; i = b.indexOf(47, i + 1)) {
    for (let j = 1; j < 8; j++) if (b[i + j] !== k[j]) continue outer;
    return true;
  }
  return false;
}
const pwErr = (msg, code = 'encrypted') => Object.assign(new Error(msg), { code });
async function pdfBytes(f) {
  const b = await rawBytes(f);
  if (!hasEncrypt(b) || !window.More?.muRun) return b;
  const unlock = async pw => (await window.More.muRun('unlock', b, { password: pw })).bytes;
  let mode;
  try { return await unlock(''); }   // 암호 없이 열리고 막힌 것도 없으면 묻지 않아요
  catch (e) {
    if (!/^PW:/.test(e.message)) throw pwErr('이 화면에서는 암호가 걸린 PDF를 열 수 없어요. 팀에서 쓰는 툴킷 주소에서 열어 주세요.');
    mode = e.message === 'PW:wrong' ? 'open' : 'owner';
  }
  let note = '';
  for (;;) {
    const pw = await askPassword(f.name, mode, note);
    if (pw == null) throw pwErr(mode === 'open' ? '암호를 넣지 않아서 열지 않았어요.' : '편집 암호를 넣지 않아서 열지 않았어요.');
    try { const out = await unlock(pw); UNLOCKED.add(f); toast(/^#lock\b/.test(location.hash) ? '원래 암호로 열었어요. 새 암호를 정해 주세요' : '암호를 풀어 열었어요. 이 파일로 만든 결과에는 암호가 없어요'); return out; }
    catch (e) {
      if (e.message === 'PW:wrong') note = '암호가 맞지 않아요. 대소문자와 한/영 전환을 확인하고 다시 넣어 주세요.';
      else if (e.message === 'PW:need-owner') { mode = 'owner'; note = '열기 암호는 맞아요. 이제 편집 암호를 넣어 주세요.'; }
      else throw pwErr('암호를 푸는 중에 문제가 생겼어요. 다시 해 보고, 계속되면 관리자에게 알려 주세요.');
    }
  }
}
document.addEventListener('change', e => { if (e.target.id === 'pwShow') $('pwPassword').type = e.target.checked ? 'text' : 'password'; });
// 암호 묻기: 여러 파일이 한꺼번에 와도 한 번에 하나씩 물어요.
let pwQueue = Promise.resolve();
function askPassword(name, mode, note) {
  const ask = () => new Promise(done => {
    const d = $('pwDlg'), inp = $('pwPassword');
    $('pwName').textContent = name;
    $('pwLead').textContent = mode === 'open' ? '이 PDF는 열기 암호가 걸려 있어요. 암호를 알면 넣어 주세요.' : '이 PDF는 만든 사람이 편집을 막아 두었어요. 편집 암호(소유자 암호)를 알면 넣어 주세요.';
    $('pwLabel').textContent = mode === 'open' ? '열기 암호' : '편집 암호';
    $('pwMsg').textContent = note || '';
    inp.value = ''; inp.type = 'password'; $('pwShow').checked = false;
    const finish = v => { inp.value = ''; d.removeEventListener('close', onClose); $('pwForm').removeEventListener('submit', onSubmit); $('pwCancel').removeEventListener('click', onCancel); if (d.open) d.close(); done(v); };
    const onSubmit = e => { e.preventDefault(); const v = inp.value; if (!v) { $('pwMsg').textContent = '암호를 넣어 주세요.'; inp.focus(); return; } finish(v); };
    const onCancel = () => finish(null);
    const onClose = () => finish(null);
    $('pwForm').addEventListener('submit', onSubmit); $('pwCancel').addEventListener('click', onCancel); d.addEventListener('close', onClose);
    d.showModal(); setTimeout(() => inp.focus(), 30);
  });
  const p = pwQueue.then(ask); pwQueue = p.catch(() => {}); return p;
}
const isPdf = f => /pdf$/i.test(f.type) || /\.pdf$/i.test(f.name);
const isImg = f => /^image\/(png|jpe?g)$/i.test(f.type) || /\.(png|jpe?g)$/i.test(f.name);
const isMedia = f => /^(video|audio)\//.test(f.type) || /\.(mp4|m4v|mov|webm|mkv|mp3|m4a|aac|wav|ogg|oga|opus|flac)$/i.test(f.name);

/* ---------- PDF.js (thumbnails, previews) ---------- */
const loadScript = src => new Promise((ok, no) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = () => no(new Error('라이브러리를 불러오지 못했어요')); document.head.append(s); });
const loadAny = async list => { let err; for (const u of list) { try { await loadScript(u); return u; } catch (e) { err = e; } } throw err; };
// PDF.js는 툴킷 안에 함께 둬요. 바깥 사이트가 막혀도 PDF 도구가 멈추지 않아요.
const PDFJS = ['vendor/pdfjs-3.11.174/'];
let pdfjsP;
function pdfjs() {
  if (pdfjsP) return pdfjsP;
  pdfjsP = (async () => {
    const used = await loadAny(PDFJS.map(b => b + 'pdf.min.js'));
    const base = used.replace(/pdf\.min\.js$/, '');
    const lib = window.pdfjsLib;
    if (isArtifact()) {
      // 미리보기 창은 Worker를 막을 수 있어서, 같은 스레드에서 돌려요.
      await loadScript(base + 'pdf.worker.min.js');
    }
    lib.GlobalWorkerOptions.workerSrc = base + 'pdf.worker.min.js';
    // 한글처럼 글꼴이 박히지 않은 PDF는 글자 지도(CMap)가 있어야 글자가 보이고 읽혀요. 툴킷에 함께 둔 파일을 모든 도구가 같이 써요.
    const at = p => new URL(p, location.href).href;
    const extra = { cMapUrl: at('vendor/pdfjs-cmaps-3.11.174/'), cMapPacked: true, standardFontDataUrl: at('vendor/pdfjs-fonts-3.11.174/'), useWorkerFetch: false, isEvalSupported: false };
    // pdfjsLib의 속성은 바꿀 수 없어서, 같은 것을 물려받은 객체에 getDocument만 새로 얹어요.
    const open = lib.getDocument.bind(lib), wrapped = Object.create(lib);
    Object.defineProperty(wrapped, 'getDocument', { value: src => open(src && (src instanceof Uint8Array || src instanceof ArrayBuffer) ? { ...extra, data: src } : { ...extra, ...src }) });
    return wrapped;
  })();
  pdfjsP.catch(() => { pdfjsP = null; });
  return pdfjsP;
}
// 이 쪽에서 글꼴을 읽지 못해 그리지도 읽지도 못한 글자가 있는지 봐요. 실패한 글꼴은 글꼴 정보 대신 오류로 남아요.
async function fontTrouble(page) {
  const L = await pdfjs(), ol = await page.getOperatorList(), ids = new Set();
  ol.fnArray.forEach((f, i) => { if (f === L.OPS.setFont) ids.add(ol.argsArray[i][0]); });
  let bad = 0;
  for (const id of ids) { let o = null; try { o = page.commonObjs.get(id); } catch (e) { o = null; } if (!o || typeof o !== 'object' || !('loadedName' in o)) bad++; }
  return bad;
}
/* 쪽 크게 보기: 미리보기가 작아서 내용으로 고르기 어려울 때 눌러서 크게 봐요. ←, →로 옆 쪽으로 넘겨요. */
const ZM = { get: null, i: 0, n: 0, rot: 0, tok: 0, from: null };
async function zoomDraw() {
  const tok = ++ZM.tok, d = $('zoomDlg'), wrap = $('zoomBox');
  $('zoomNo').textContent = `${ZM.i + 1}쪽 / ${ZM.n}쪽`;
  $('zoomPrev').disabled = ZM.i <= 0; $('zoomNext').disabled = ZM.i >= ZM.n - 1;
  try {
    const pdf = await ZM.get(); if (!pdf || tok !== ZM.tok) return;
    const page = await pdf.getPage(ZM.i + 1), v1 = page.getViewport({ scale: 1 });
    const side = ZM.rot % 180 !== 0, pw = side ? v1.height : v1.width, ph = side ? v1.width : v1.height;
    const maxW = Math.min((wrap.clientWidth || innerWidth) - 16, 1000), maxH = Math.max(280, innerHeight - 140);
    const css = Math.min(maxW / pw, maxH / ph);
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const vp = page.getViewport({ scale: css * dpr, rotation: (v1.rotation + ZM.rot) % 360 });
    const cv = document.createElement('canvas'); cv.width = Math.ceil(vp.width); cv.height = Math.ceil(vp.height);
    cv.style.width = Math.round(vp.width / dpr) + 'px'; cv.style.height = Math.round(vp.height / dpr) + 'px';
    await page.render({ canvasContext: cv.getContext('2d'), viewport: vp }).promise;
    if (tok === ZM.tok) wrap.replaceChildren(cv);
  } catch { if (tok === ZM.tok) wrap.textContent = '이 쪽을 그리지 못했어요.'; }
}
function zoomPage(get, i, n, from, rot = 0) {
  Object.assign(ZM, { get, i, n, rot, from });
  const d = $('zoomDlg'); $('zoomBox').replaceChildren();
  if (!d.open) d.showModal();
  zoomDraw();
}
function zoomGo(k) { const j = ZM.i + k; if (j < 0 || j >= ZM.n) return; ZM.i = j; ZM.rot = 0; zoomDraw(); }

async function renderPage(pdf, n, cssW, cv) {
  const page = await pdf.getPage(n + 1);
  const vp1 = page.getViewport({ scale: 1 });
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const scale = (cssW / vp1.width) * dpr;
  const vp = page.getViewport({ scale });
  cv = cv || document.createElement('canvas');
  cv.width = Math.ceil(vp.width); cv.height = Math.ceil(vp.height);
  await page.render({ canvasContext: cv.getContext('2d'), viewport: vp }).promise;
  return { cv, w: vp1.width, h: vp1.height };
}

/* ---------- router ----------
   주소: #home, #cat-분류id, #search, #files, #도구id, #도구id-세부id (예: #pdf-merge), #settings */
const { INPUTS, TOOLS } = window.TOOLKIT;
// 더 붙은 도구(more.js): PDF를 그림으로, 사진 바꾸기, 쪽 번호·워터마크, QR 코드, 개인정보 가리기
const MORE = ['pdf2img', 'imgconv', 'stamp', 'qr', 'redact', 'compress', 'clip', 'ocr', 'convert', 'compare', 'table', 'hwpx', 'lock', 'sign'];
const VIEWS = ['home', 'files', 'pdf', 'youtube', 'settings', ...MORE];
const TOOL_VIEWS = ['pdf', 'youtube', ...MORE];
const ALIAS = { merge: 'pdf-merge', split: 'pdf-split', pages: 'pdf-pages', crop: 'pdf-crop', server: 'settings', ideas: 'home', all: 'home' };
let homeY = null, curTool = 'home', curSub = { pdf: 'merge', youtube: 'video' };
function route() {
  let h = location.hash.slice(1) || 'home';
  if (ALIAS[h]) h = ALIAS[h];
  const [tool, sub] = h.split(/-(.+)/);
  let view = VIEWS.includes(tool) ? tool : 'home';
  if (curTool === 'home' && view !== 'home' && !$('flood').classList.contains('on')) homeY = scrollY;
  curTool = view;
  document.body.dataset.view = view;
  if (TOOL_VIEWS.includes(view)) document.body.dataset.tool = view; else delete document.body.dataset.tool;
  for (const v of VIEWS) $('v-' + v).hidden = v !== view;
  if (view === 'home') requestAnimationFrame(() => allThumbs());
  const t = TOOLS.find(x => x.id === view);
  if (view === 'pdf') showSub(sub && ['merge', 'split', 'pages', 'crop'].includes(sub) ? sub : curSub.pdf);
  if (view === 'youtube') { ytTab(['audio', 'video', 'subs'].includes(sub) ? sub : curSub.youtube); checkServer(); }
  if (MORE.includes(view)) window.More?.show(view, sub);
  markTop(view);
  $('rail').hidden = view !== 'home';
  if (view === 'home') { paint(null); renderHome(); }
  else toolColor(view, view === 'pdf' ? curSub.pdf : view === 'youtube' ? curSub.youtube : '');
  enter($('v-' + view));
  const title = t ? t.name : { files: '만든 파일', settings: '서버 연결' }[view];
  document.title = title ? `${title} · 팀 유틸 툴킷` : '팀 유틸 툴킷';
  // 도구에서 첫 화면으로 돌아오면 떠났던 장면 자리로 돌아가요.
  window.scrollTo({ top: view === 'home' && homeY != null && !pendingHold ? homeY : 0 });
  requestAnimationFrame(unflood);
}
function showSub(s) {
  curSub.pdf = s;
  if (curTool === 'pdf') toolColor('pdf', s);
  for (const x of ['merge', 'split', 'pages', 'crop']) $('t-' + x).hidden = x !== s;
  document.querySelectorAll('#pdfSubs a').forEach(a => a.setAttribute('aria-selected', a.dataset.s === s));
  $('docArea').hidden = s === 'merge';
  const fw = (s === 'split' || s === 'pages') && D.feat;
  $('docWarn').hidden = !fw;
  if (fw) $('docWarnT').textContent = 'PDF에 있는 ' + featText(D.feat, s === 'split' ? '나누면' : '쪽을 정리해 받으면');
  if (s === 'pages') renderPages();
  if (s === 'crop') cropRender();
  if (s === 'split') splitPlan();
}
const showTool = () => route();
addEventListener('hashchange', route);

/* ---------- drop zones ---------- */
function dropZone(el, input, onFiles) {
  ['dragenter', 'dragover'].forEach(t => el.addEventListener(t, e => { e.preventDefault(); el.classList.add('over'); }));
  ['dragleave', 'drop'].forEach(t => el.addEventListener(t, e => { e.preventDefault(); el.classList.remove('over'); }));
  el.addEventListener('drop', e => onFiles([...e.dataTransfer.files]));
  input.addEventListener('change', () => { onFiles([...input.files]); input.value = ''; });
}

/* ====================== MERGE ====================== */
const M = { items: [], seq: 0 };
async function addToMerge(files) {
  const ok = files.filter(f => isPdf(f) || isImg(f));
  if (ok.length < files.length) toast('PDF, JPG, PNG만 넣을 수 있어요');
  for (const f of ok) {
    const it = { id: ++M.seq, name: f.name, size: f.size, kind: isPdf(f) ? 'pdf' : 'img', mime: f.type || (/png$/i.test(f.name) ? 'image/png' : 'image/jpeg'), range: '', pages: 1, bad: '' };
    try { it.bytes = await readBytes(f); } catch (e) { toast(e.message); continue; }
    if (it.kind === 'pdf') { try { const inf = await PdfOps.info(it.bytes); it.pages = inf.pages; it.feat = inf.outline || inf.form ? inf : null; } catch (e) { it.bad = e.message; } }
    M.items.push(it);
  }
  if (M.items.length && $('mergeName').value === '합친파일' && M.items[0]) $('mergeName').value = baseName(M.items[0].name) + '_합침';
  renderMerge();
}
// 책갈피(목차)나 입력 칸이 있는 PDF를 합치거나 나누면 그 둘은 결과 파일에 남지 않아요. 미리 알려 줘요.
const featText = (f, verb) => f && (f.outline || f.form) ? `${[f.outline && '책갈피(목차)', f.form && `입력 칸 ${f.form}개`].filter(Boolean).join('와 ')}${f.form && !f.outline ? '은' : '는'} ${verb} 새 쪽 번호에 맞춰 그대로 옮겨요. 결과에 없는 쪽을 가리키는 책갈피는 빠져요.` : '';
// 책갈피나 입력 칸이 있으면 PDF 엔진(MuPDF)으로 옮겨요. 엔진을 못 띄우는 창에서는 예전 방식으로 만들고 그렇다고 알려 줘요.
async function keepRun(arg, msgId) {
  try { return { files: (await window.More.muRun('assemble', new Uint8Array(0), arg, { msg: t => say(msgId, t) })).files, kept: true }; }
  catch (e) { if (e.stop) throw e; if (!/엔진|Worker|import|fetch|module|wasm/i.test(e.message)) throw e; console.warn(e); return { files: null, kept: false }; }
}
const lostNote = ' 이 창에서는 PDF 엔진을 띄울 수 없어서 책갈피와 입력 칸은 빠졌어요.';
function renderMerge() {
  const fw = M.items.filter(it => it.feat);
  $('mergeWarn').hidden = !fw.length;
  if (fw.length) $('mergeWarnT').textContent = `${fw.map(it => it.name).join(', ')}에 있는 ` + featText({ outline: fw.some(it => it.feat.outline), form: fw.reduce((n, it) => n + (it.feat.form || 0), 0) }, '합치면');
  const L = $('mergeList');
  $('mergeWrap').hidden = !M.items.length;
  if (!M.items.length) { L.innerHTML = ''; $('mergeGo').disabled = true; say('mergeMsg', ''); return; }
  const before = flipFirst(L, '.mrow', 'id');
  L.innerHTML = M.items.map((it, i) => `
    <div class="mrow" draggable="true" data-id="${it.id}">
      <span class="grip" title="끌어서 순서 바꾸기">${I.grip}${i + 1}</span>
      <span class="nm"><span class="ficon">${it.kind === 'pdf' ? I.doc : I.img}</span><div><b>${esc(it.name)}</b><span>${it.bad ? `<span style="color:var(--err)">${esc(it.bad)}</span>` : it.kind === 'pdf' ? `${it.pages}쪽, ${kb(it.size)}` : `이미지 1쪽, ${kb(it.size)}`}</span></div></span>
      <span class="rng">${it.kind === 'pdf' && !it.bad ? `<label class="sr" for="rg${it.id}">${esc(it.name)} 넣을 쪽</label><input class="in" id="rg${it.id}" data-rg="${it.id}" placeholder="전체" value="${esc(it.range)}" autocomplete="off">` : ''}</span>
      <span class="btns">
        <button class="circle" data-mv="-1" data-id="${it.id}" aria-label="위로" ${i ? '' : 'disabled'}>${I.up}</button>
        <button class="circle" data-mv="1" data-id="${it.id}" aria-label="아래로" ${i < M.items.length - 1 ? '' : 'disabled'}>${I.down}</button>
        <button class="circle del" data-rm="${it.id}" aria-label="빼기">${I.x}</button>
      </span>
    </div>`).join('');
  flipPlay(L, '.mrow', 'id', before);
  const pages = M.items.filter(x => !x.bad).reduce((s, x) => s + (x.kind === 'pdf' ? x.pages : 1), 0);
  const bad = M.items.some(x => x.bad);
  say('mergeMsg', `파일 ${M.items.length}개, 최대 ${pages}쪽` + (bad ? '. 읽지 못한 파일은 빼고 합쳐요' : ''));
  $('mergeGo').disabled = M.items.filter(x => !x.bad).length < 1;
}
$('mergeList').addEventListener('click', e => {
  const mv = e.target.closest('[data-mv]'), rm = e.target.closest('[data-rm]');
  if (mv) { const i = M.items.findIndex(x => x.id == mv.dataset.id), j = i + +mv.dataset.mv; [M.items[i], M.items[j]] = [M.items[j], M.items[i]]; renderMerge(); }
  if (rm) { M.items = M.items.filter(x => x.id != rm.dataset.rm); renderMerge(); }
});
$('mergeList').addEventListener('input', e => { const r = e.target.dataset.rg; if (r) M.items.find(x => x.id == r).range = e.target.value; });
{ // drag reorder for merge rows
  let dragId = null;
  const L = $('mergeList');
  L.addEventListener('dragstart', e => { const r = e.target.closest('.mrow'); if (!r || e.target.closest('input')) return; dragId = r.dataset.id; r.classList.add('drag'); e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', dragId); });
  L.addEventListener('dragend', () => { dragId = null; L.querySelectorAll('.drag,.over').forEach(x => x.classList.remove('drag', 'over')); });
  L.addEventListener('dragover', e => { if (!dragId) return; const r = e.target.closest('.mrow'); if (!r) return; e.preventDefault(); e.stopPropagation(); L.querySelectorAll('.over').forEach(x => x.classList.remove('over')); r.classList.add('over'); });
  L.addEventListener('drop', e => {
    if (!dragId) return; e.preventDefault(); e.stopPropagation();
    const r = e.target.closest('.mrow'); if (!r || r.dataset.id === dragId) return;
    const from = M.items.findIndex(x => x.id == dragId); const [it] = M.items.splice(from, 1);
    M.items.splice(M.items.findIndex(x => x.id == r.dataset.id), 0, it); renderMerge();
  });
}
dropZone($('mergeDrop'), $('mergeFile'), addToMerge);
$('mergeGo').addEventListener('click', async () => {
  const b = $('mergeGo'); b.disabled = true; say('mergeMsg', '합치는 중이에요…');
  try {
    const items = M.items.filter(x => !x.bad); let out = null, note = '';
    if (items.some(x => x.feat)) {
      const docs = [], names = [], plan = [];
      for (const it of items) {
        const d = docs.length;
        if (it.kind === 'img') { docs.push(await PdfOps.imagePdf(it.bytes, it.mime, $('mergeFit').value)); names.push(it.name); plan.push({ d, p: 0 }); continue; }
        docs.push(it.bytes); names.push(it.name);
        const idx = it.range && it.range.trim() ? PdfOps.parseRanges(it.range, it.pages).flatMap(g => g.pages) : Array.from({ length: it.pages }, (_, i) => i);
        idx.forEach(p => plan.push({ d, p }));
      }
      const r = await keepRun({ docs, names, groups: [plan], fileHeads: true, title: $('mergeName').value }, 'mergeMsg');
      if (r.kept) { out = r.files[0]; note = ' 책갈피와 입력 칸도 옮겼어요.'; } else note = lostNote;
    }
    out ||= await PdfOps.merge(items, { imageFit: $('mergeFit').value, title: $('mergeName').value });
    const name = baseName($('mergeName').value || '합친파일') + '.pdf';
    say('mergeMsg', `${name} 파일(${kb(out.length)})을 만들었어요.${note}`, 'ok');
    await saveFile(name, out);
  } catch (e) { say('mergeMsg', e.message, 'err'); }
  b.disabled = false;
});

/* ====================== SHARED DOC ====================== */
const D = { name: '', bytes: null, pages: 0, pdf: null, v: 0 };
async function openDoc(f) {
  if (!isPdf(f)) { toast('PDF 파일만 열 수 있어요'); return; }
  let bytes, pages, feat;
  try { bytes = await readBytes(f); const inf = await PdfOps.info(bytes); pages = inf.pages; feat = inf.outline || inf.form ? inf : null; } catch (e) { toast(e.message); return; }
  if (D.pdf) { try { D.pdf.destroy(); } catch {} }
  Object.assign(D, { name: f.name, bytes, pages, feat, pdf: null, v: D.v + 1 });
  $('docName').textContent = f.name;
  $('docMeta').textContent = `${pages}쪽, ${kb(f.size)}`;
  $('docBar').hidden = false; $('docDrop').hidden = true;
  $('pName').value = baseName(f.name) + '_편집';
  resetPages(); C.i = 0; $('splitOut').innerHTML = '';
  ['splitGo', 'cropGo'].forEach(id => $(id).disabled = false);
  route();
requestAnimationFrame(placeAll);
}
async function docPdf() {
  if (!D.bytes) return null;
  if (!D.pdf) { const lib = await pdfjs(); D.pdf = await lib.getDocument({ data: D.bytes.slice() }).promise; }
  return D.pdf;
}
dropZone($('docDrop'), $('docFile'), fs => fs[0] && openDoc(fs[0]));
$('docSwap').addEventListener('change', e => { const f = e.target.files[0]; e.target.value = ''; f && openDoc(f); });
const needDoc = id => { if (!D.bytes) { say(id, '먼저 PDF를 넣어 주세요.', 'err'); return false; } return true; };

/* ====================== SPLIT ====================== */
let splitMode = 'ranges';
$('splitMode').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return; splitMode = b.dataset.m;
  $('splitMode').querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', x === b));
  $('splitRangeF').hidden = splitMode !== 'ranges'; $('splitJoinF').hidden = splitMode !== 'ranges'; $('splitEveryF').hidden = splitMode !== 'every';
  splitPlan();
});
function splitGroups() {
  const n = D.pages;
  if (splitMode === 'each') return Array.from({ length: n }, (_, i) => ({ label: String(i + 1), pages: [i] }));
  if (splitMode === 'every') { const k = Math.max(1, +$('splitEvery').value || 1), g = []; for (let i = 0; i < n; i += k) { const p = []; for (let j = i; j < Math.min(n, i + k); j++) p.push(j); g.push({ label: p.length > 1 ? `${i + 1}-${i + p.length}` : `${i + 1}`, pages: p }); } return g; }
  return PdfOps.parseRanges($('splitRange').value, n);
}
/* 나눌 위치를 쪽 미리보기 사이의 자르는 선으로 보여 줘요. */
const ST = { thumbs: new Map(), v: -1, tok: 0 };
function stripThumb(i) {
  if (ST.v !== D.v) { ST.thumbs.clear(); ST.v = D.v; }
  if (!ST.thumbs.has(i)) ST.thumbs.set(i, docPdf().then(pdf => renderPage(pdf, i, 92)).then(r => r.cv));
  return ST.thumbs.get(i);
}
function renderStrip(clusters) {
  const el = $('splitStrip');
  if (!clusters) { el.innerHTML = ''; return; }
  const th = i => `<button type="button" class="tn" data-pi="${i}" aria-label="${i + 1}쪽 크게 보기" title="눌러서 크게 보기"><i>${i + 1}</i></button>`;
  const pages = ps => ps.length <= 8 ? ps.map(th).join('') : ps.slice(0, 3).map(th).join('') + `<span class="tn">+${ps.length - 5}</span>` + ps.slice(-2).map(th).join('');
  const shown = clusters.slice(0, 16);
  el.innerHTML = shown.map((c, k) => `${k && !c.off ? `<span class="cutmark" aria-hidden="true">${I.scissors}</span>` : ''}<div class="sg${c.off ? ' off' : ''}"><span class="lab">${esc(c.label)}</span><div class="pp">${pages(c.pages)}</div></div>`).join('') + (clusters.length > 16 ? `<div class="sg"><span class="lab">외 ${clusters.length - 16}개</span></div>` : '');
  const tok = ++ST.tok;
  (async () => {
    for (const t of el.querySelectorAll('.tn[data-pi]')) {
      if (tok !== ST.tok) return;
      try { const src = await stripThumb(+t.dataset.pi); const c = document.createElement('canvas'); c.width = src.width; c.height = src.height; c.getContext('2d').drawImage(src, 0, 0); t.prepend(c); } catch { return; }
    }
  })();
}
$('splitStrip').addEventListener('click', e => { const t = e.target.closest('.tn[data-pi]'); if (t) zoomPage(docPdf, +t.dataset.pi, D.pages, t); });
function splitPlan() {
  if (!D.bytes) { renderStrip(null); say('splitMsg', 'PDF를 올려놓으면 어디서 잘리는지 미리 보여 드려요.'); return; }
  if (splitMode === 'ranges' && !$('splitRange').value.trim()) { renderStrip(null); say('splitMsg', `전체 ${D.pages}쪽이에요. 범위를 적어 주세요.`); return; }
  try {
    const g = splitGroups();
    const join = splitMode === 'ranges' && $('splitJoin').checked;
    const used = new Set(g.flatMap(x => x.pages));
    const left = Array.from({ length: D.pages }, (_, i) => i).filter(i => !used.has(i));
    const extra = left.length && splitMode === 'ranges' ? [{ label: `빠지는 쪽 ${left.length}개`, pages: left, off: true }] : [];
    if (join) {
      const all = g.flatMap(x => x.pages);
      renderStrip([{ label: `파일 1, ${all.length}쪽`, pages: all }, ...extra]);
      say('splitMsg', `고른 ${all.length}쪽을 한 파일로 모아요.`); return;
    }
    renderStrip([...g.map((x, i) => ({ label: `파일 ${i + 1}, ${x.pages.length}쪽`, pages: x.pages })), ...extra]);
    say('splitMsg', `파일 ${g.length}개로 나눠요.`);
  } catch (e) { renderStrip(null); say('splitMsg', e.message, 'err'); }
}
['splitRange', 'splitEvery', 'splitJoin'].forEach(id => $(id).addEventListener('input', splitPlan));
$('splitGo').addEventListener('click', async () => {
  if (!needDoc('splitMsg')) return;
  const b = $('splitGo'); b.disabled = true; say('splitMsg', '나누는 중이에요…');
  const base = baseName(D.name);
  try {
    let files = null, note = '';
    const value = splitMode === 'every' ? $('splitEvery').value : $('splitRange').value;
    if (D.feat) {
      const join = splitMode === 'ranges' && $('splitJoin').checked;
      const gs = join ? [{ label: '', pages: splitGroups().flatMap(x => x.pages) }] : PdfOps.splitGroups(D.pages, splitMode, value);
      const r = await keepRun({ docs: [D.bytes], groups: gs.map(g => g.pages.map(p => ({ d: 0, p }))) }, 'splitMsg');
      if (r.kept) { files = gs.map((g, i) => ({ name: join ? `${base}_추출.pdf` : PdfOps.splitName(base, D.pages, g), pages: g.pages, bytes: r.files[i] })); note = ' 책갈피와 입력 칸도 쪽 번호에 맞춰 옮겼어요.'; }
      else note = lostNote;
    }
    if (!files && splitMode === 'ranges' && $('splitJoin').checked) {
      const g = splitGroups(); const order = g.flatMap(x => x.pages).map(i => ({ i }));
      files = [{ name: `${base}_추출.pdf`, pages: order.map(o => o.i), bytes: await PdfOps.build(D.bytes, order) }];
    } else if (!files) files = await PdfOps.split(D.bytes, splitMode, value, base);
    S.files = files;
    $('splitOut').innerHTML = `<div class="card list"><div class="rhead"><b>나눈 파일 ${files.length}개</b>${files.length > 1 ? '<button class="btn pri sm" id="splitZip">ZIP으로 모두 받기</button>' : ''}</div>
      ${files.map((f, i) => `<div class="rec"><span class="ficon">${I.doc}</span><div><b>${esc(f.name)}</b><span>${f.pages.length}쪽, ${kb(f.bytes.length)}</span></div><button class="btn ghost sm" data-dl="${i}">받기</button></div>`).join('')}</div>`;
    say('splitMsg', `파일 ${files.length}개를 만들었어요.${note}`, 'ok');
    if (files.length === 1) await saveFile(files[0].name, files[0].bytes);
  } catch (e) { say('splitMsg', e.message, 'err'); }
  b.disabled = false;
});
const S = { files: [] };
$('splitOut').addEventListener('click', async e => {
  const d = e.target.closest('[data-dl]');
  if (d) { const f = S.files[+d.dataset.dl]; await saveFile(f.name, f.bytes); }
  if (e.target.id === 'splitZip') await saveFile(baseName(D.name) + '_나눔.zip', PdfOps.zip(S.files));
});

/* ====================== PAGES ====================== */
const P = { items: [], sel: new Set(), hist: [], last: null, nodes: new Map(), thumbs: new Map(), v: 0, io: null };
function resetPages() {
  P.items = Array.from({ length: D.pages }, (_, i) => ({ k: i, i, rot: 0, del: false }));
  P.sel.clear(); P.hist = []; P.last = null; P.nodes.clear(); P.thumbs.clear(); P.v = D.v;
  $('pGrid').innerHTML = '';
}
const snap = () => JSON.stringify({ items: P.items, sel: [...P.sel] });
function pushHist() { P.hist.push(snap()); if (P.hist.length > 60) P.hist.shift(); }
function makeNode(it) {
  const el = document.createElement('div');
  el.className = 'pg'; el.draggable = true; el.tabIndex = 0; el.dataset.k = it.k;
  el.innerHTML = `<div class="tbox"><canvas width="10" height="13" style="transform:translate(-50%,-50%)"></canvas></div>
    <div class="no"><span class="n"></span><em class="o"></em></div>
    <div class="acts"><button data-pa="zoom" aria-label="크게 보기" title="크게 보기">${I.search}</button><button data-pa="rotl" aria-label="왼쪽으로 돌리기">${I.rotl}</button><button data-pa="rotr" aria-label="오른쪽으로 돌리기">${I.rotr}</button><button class="del" data-pa="del" aria-label="삭제">${I.trash}</button></div>`;
  P.io.observe(el);
  return el;
}
function fitThumb(el, it) {
  const cv = el.querySelector('canvas'), th = el.querySelector('.tbox');
  const t = P.thumbs.get(it.i); if (!t) return;
  const bw = th.clientWidth - 8, bh = th.clientHeight - 8;
  const side = (it.rot % 180) !== 0;
  const s = Math.min(bw / (side ? t.h : t.w), bh / (side ? t.w : t.h));
  cv.style.width = t.w * s + 'px'; cv.style.height = t.h * s + 'px';
  cv.style.transform = `translate(-50%,-50%) rotate(${it.rot}deg)`;
}
let thumbQ = Promise.resolve();
function queueThumb(el) {
  const k = +el.dataset.k, it = P.items.find(x => x.k === k); if (!it || P.thumbs.has(it.i) || el._q) return;
  el._q = true; const v = D.v;
  thumbQ = thumbQ.then(async () => {
    if (v !== D.v) return;
    const pdf = await docPdf();
    const r = await renderPage(pdf, it.i, 200);
    if (v !== D.v) return;
    const cv = el.querySelector('canvas'); cv.width = r.cv.width; cv.height = r.cv.height; cv.getContext('2d').drawImage(r.cv, 0, 0);
    P.thumbs.set(it.i, { w: r.w, h: r.h }); fitThumb(el, it);
  }).catch(e => { console.warn(e); });
}
function renderPages() {
  if (!D.bytes) { $('pGrid').innerHTML = '<p class="empty">PDF를 올려놓으면 쪽마다 미리보기가 나와요.</p>'; updPCount(); return; }
  if (P.v !== D.v) resetPages();
  if (!P.io) P.io = new IntersectionObserver(es => es.forEach(e => e.isIntersecting && queueThumb(e.target)), { rootMargin: '400px' });
  const G = $('pGrid'); G.querySelector('.empty')?.remove();
  const before = flipFirst(G, '.pg', 'k');
  const keys = new Set(P.items.map(x => x.k));
  for (const [k, n] of P.nodes) if (!keys.has(k)) { n.remove(); P.nodes.delete(k); }
  let pos = 0;
  P.items.forEach(it => {
    let el = P.nodes.get(it.k); if (!el) { el = makeNode(it); P.nodes.set(it.k, el); }
    G.append(el);
    if (!it.del) pos++;
    el.querySelector('.n').textContent = it.del ? '뺌' : `${pos}쪽`;
    el.querySelector('.o').textContent = (it.del || pos !== it.i + 1) ? `원래 ${it.i + 1}쪽` : '';
    el.classList.toggle('sel', P.sel.has(it.k)); el.classList.toggle('gone', it.del);
    el.setAttribute('aria-label', `원래 ${it.i + 1}쪽${it.rot ? `, ${it.rot}도 회전` : ''}${it.del ? ', 삭제 예정' : ''}${P.sel.has(it.k) ? ', 선택됨' : ''}`);
    fitThumb(el, it);
  });
  flipPlay(G, '.pg', 'k', before);
  updPCount();
}
function updPCount() {
  const n = P.items.length, s = P.sel.size, d = P.items.filter(x => x.del).length;
  $('pCount').textContent = D.bytes ? `${n}쪽${s ? `, ${s}쪽 선택` : ''}${d ? `, ${d}쪽 뺌` : ''}` : '';
  document.querySelectorAll('#pTools [data-need]').forEach(b => b.hidden = !s); // 선택한 쪽이 있을 때만 보여요
  $('pUndo').disabled = !P.hist.length;
  $('pGo').disabled = !D.bytes || n === d;
  $('pSelGo').disabled = !P.items.some(x => P.sel.has(x.k) && !x.del);
}
function pageAct(a, targets) {
  const T = targets || P.items.filter(x => P.sel.has(x.k));
  if (a === 'all') { P.items.forEach(x => P.sel.add(x.k)); return renderPages(); }
  if (a === 'none') { P.sel.clear(); return renderPages(); }
  if (a === 'odd' || a === 'even') { P.sel.clear(); P.items.forEach((x, idx) => { if ((idx % 2 === 0) === (a === 'odd')) P.sel.add(x.k); }); return renderPages(); }
  if (a === 'undo') { const h = P.hist.pop(); if (h) { const o = JSON.parse(h); P.items = o.items; P.sel = new Set(o.sel); } return renderPages(); }
  pushHist();
  if (a === 'rotl' || a === 'rotr') T.forEach(x => x.rot = (x.rot + (a === 'rotr' ? 90 : 270)) % 360);
  if (a === 'del') { const allGone = T.every(x => x.del); T.forEach(x => x.del = !allGone); }
  if (a === 'keep') P.items.forEach(x => x.del = !P.sel.has(x.k));
  if (a === 'rev') P.items.reverse();
  if (a === 'reset') { P.items = Array.from({ length: D.pages }, (_, i) => ({ k: i, i, rot: 0, del: false })); P.sel.clear(); }
  renderPages();
}
$('pTools').addEventListener('click', e => { const b = e.target.closest('[data-a]'); if (b && D.bytes) pageAct(b.dataset.a); });
$('pGrid').addEventListener('dblclick', e => { const el = e.target.closest('.pg'); if (!el || e.target.closest('[data-pa]')) return; const it = P.items.find(x => x.k === +el.dataset.k); it && zoomPage(docPdf, it.i, D.pages, el, it.rot); });
$('pGrid').addEventListener('click', e => {
  const el = e.target.closest('.pg'); if (!el) return;
  const k = +el.dataset.k, it = P.items.find(x => x.k === k);
  const act = e.target.closest('[data-pa]');
  if (act?.dataset.pa === 'zoom') { zoomPage(docPdf, it.i, D.pages, act, it.rot); return; }
  if (act) { pageAct(act.dataset.pa, [it]); return; }
  if (e.shiftKey && P.last != null) {
    const a = P.items.findIndex(x => x.k === P.last), b = P.items.findIndex(x => x.k === k);
    P.items.slice(Math.min(a, b), Math.max(a, b) + 1).forEach(x => P.sel.add(x.k));
  } else P.sel.has(k) ? P.sel.delete(k) : P.sel.add(k);
  P.last = k; renderPages();
});
$('pGrid').addEventListener('keydown', e => {
  const el = e.target.closest('.pg'); if (!el || e.target !== el) return;
  if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); el.click(); }
  if ((e.key === 'Delete' || e.key === 'Backspace') && P.sel.size) { e.preventDefault(); pageAct('del'); }
});
{ // drag reorder pages
  let drag = null; const G = $('pGrid');
  G.addEventListener('dragstart', e => { const el = e.target.closest('.pg'); if (!el) return; drag = +el.dataset.k; e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', String(drag)); requestAnimationFrame(() => el.classList.add('drag')); });
  G.addEventListener('dragend', () => { drag = null; G.querySelectorAll('.drag,.over').forEach(x => x.classList.remove('drag', 'over')); });
  G.addEventListener('dragover', e => { if (drag == null) return; const el = e.target.closest('.pg'); e.preventDefault(); G.querySelectorAll('.over').forEach(x => x.classList.remove('over')); el && el.classList.add('over'); });
  G.addEventListener('drop', e => {
    if (drag == null) return; e.preventDefault();
    const el = e.target.closest('.pg'); if (!el || +el.dataset.k === drag) return;
    const r = el.getBoundingClientRect(), after = e.clientX > r.left + r.width / 2;
    pushHist();
    const moving = P.sel.has(drag) ? P.items.filter(x => P.sel.has(x.k)) : P.items.filter(x => x.k === drag);
    const mk = new Set(moving.map(x => x.k));
    if (mk.has(+el.dataset.k)) return;
    const rest = P.items.filter(x => !mk.has(x.k));
    let at = rest.findIndex(x => x.k === +el.dataset.k) + (after ? 1 : 0);
    rest.splice(at, 0, ...moving); P.items = rest; renderPages();
  });
}
async function pagesSave(onlySel) {
  const list = P.items.filter(x => !x.del && (!onlySel || P.sel.has(x.k)));
  if (!list.length) { say('pMsg', '남은 쪽이 없어요.', 'err'); return; }
  say('pMsg', '만드는 중이에요…');
  try {
    let out = null, note = '';
    if (D.feat) {
      const r = await keepRun({ docs: [D.bytes], groups: [list.map(x => ({ d: 0, p: x.i, rot: x.rot }))] }, 'pMsg');
      if (r.kept) { out = r.files[0]; note = ' 책갈피와 입력 칸도 옮겼어요.'; } else note = lostNote;
    }
    out ||= await PdfOps.build(D.bytes, list.map(x => ({ i: x.i, rot: x.rot })));
    const name = baseName($('pName').value || baseName(D.name) + '_편집') + (onlySel ? '_선택' : '') + '.pdf';
    say('pMsg', `${list.length}쪽짜리 파일(${kb(out.length)})을 만들었어요.${note}`, 'ok');
    await saveFile(name, out);
  } catch (e) { say('pMsg', e.message, 'err'); }
}
$('pGo').addEventListener('click', () => pagesSave(false));
$('pSelGo').addEventListener('click', () => pagesSave(true));
let rsz; addEventListener('resize', () => { clearTimeout(rsz); rsz = setTimeout(() => { if (curTool === 'pdf' && curSub.pdf === 'pages') P.items.forEach(it => { const el = P.nodes.get(it.k); el && fitThumb(el, it); }); if (curTool === 'pdf' && curSub.pdf === 'crop') cropRender(); }, 150); });

/* ====================== CROP ====================== */
const C = { i: 0, unit: 'mm', w: 0, h: 0, cssW: 0, cssH: 0, drawing: null, rendering: 0 };
const MMPT = 72 / 25.4;
const cm = () => ({ top: +$('cmT').value || 0, bottom: +$('cmB').value || 0, left: +$('cmL').value || 0, right: +$('cmR').value || 0 });
const toPx = (v, along, cssAlong) => C.unit === 'pct' ? v / 100 * cssAlong : v * MMPT * (cssAlong / along);
function cropOverlay() {
  if (!C.cssW) return;
  const m = cm(), W = C.cssW, H = C.cssH;
  const t = Math.min(H, toPx(m.top, C.h, H)), b = Math.min(H, toPx(m.bottom, C.h, H)), l = Math.min(W, toPx(m.left, C.w, W)), r = Math.min(W, toPx(m.right, C.w, W));
  const set = (id, x, y, w, h) => Object.assign($(id).style, { left: x + 'px', top: y + 'px', width: Math.max(0, w) + 'px', height: Math.max(0, h) + 'px' });
  set('sh1', 0, 0, W, t); set('sh2', 0, H - b, W, b); set('sh3', 0, t, l, H - t - b); set('sh4', W - r, t, r, H - t - b);
  set('cropBox', l, t, W - l - r, H - t - b);
  const bad = W - l - r < 4 || H - t - b < 4;
  if (bad) say('cropMsg', '여백이 너무 커서 남는 영역이 없어요.', 'err');
  else if (D.bytes) say('cropMsg', describeCrop());
  $('cropGo').disabled = !D.bytes || bad;
}
function describeCrop() {
  const m = cm(), u = C.unit === 'pct' ? '%' : 'mm';
  const any = m.top || m.bottom || m.left || m.right;
  if (!any) return '여백을 정하면 어두운 부분이 잘려요.';
  const keepW = C.unit === 'pct' ? C.w * (1 - (m.left + m.right) / 100) : C.w - (m.left + m.right) * MMPT;
  const keepH = C.unit === 'pct' ? C.h * (1 - (m.top + m.bottom) / 100) : C.h - (m.top + m.bottom) * MMPT;
  return `이 쪽은 ${Math.round(keepW / MMPT)} × ${Math.round(keepH / MMPT)} mm가 남아요 (단위 ${u}).`;
}
async function cropRender() {
  if (!D.bytes) { $('cropPno').textContent = 'PDF를 넣어 주세요'; say('cropMsg', ''); return; }
  C.i = Math.min(Math.max(0, C.i), D.pages - 1);
  $('cropPno').textContent = `${C.i + 1} / ${D.pages}쪽`;
  $('cropPrev').disabled = C.i === 0; $('cropNext').disabled = C.i >= D.pages - 1;
  const token = ++C.rendering;
  const stage = $('cropPv').parentElement;
  const maxW = Math.min(stage.closest('.stage').clientWidth - 60, 560);
  try {
    const pdf = await docPdf();
    const page = await pdf.getPage(C.i + 1), vp1 = page.getViewport({ scale: 1 });
    const maxH = Math.max(260, Math.min(620, innerHeight - 250)); // 미리보기가 화면보다 길어지지 않게
    const cssW = Math.min(maxW, maxH * vp1.width / vp1.height);
    const r = await renderPage(pdf, C.i, cssW, $('cropCv'));
    if (token !== C.rendering) return;
    C.w = r.w; C.h = r.h; C.cssW = cssW; C.cssH = cssW * r.h / r.w;
    Object.assign($('cropCv').style, { width: C.cssW + 'px', height: C.cssH + 'px' });
    document.querySelector('.pvwrap').style.setProperty('--u', (C.cssW / (C.w / MMPT)).toFixed(3) + 'px');
    cropOverlay();
  } catch (e) { say('cropMsg', '미리보기를 그리지 못했어요: ' + e.message, 'err'); }
}
$('cropPrev').addEventListener('click', () => { C.i--; cropRender(); });
$('cropNext').addEventListener('click', () => { C.i++; cropRender(); });
['cmT', 'cmB', 'cmL', 'cmR'].forEach(id => $(id).addEventListener('input', cropOverlay));
$('cropUnit').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b || b.dataset.u === C.unit) return;
  const m = cm(), to = b.dataset.u;
  const conv = (v, along) => to === 'pct' ? +(v * MMPT / along * 100).toFixed(1) : +(v / 100 * along / MMPT).toFixed(1);
  if (C.w) { $('cmT').value = conv(m.top, C.h); $('cmB').value = conv(m.bottom, C.h); $('cmL').value = conv(m.left, C.w); $('cmR').value = conv(m.right, C.w); }
  C.unit = to; $('cropUnit').querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', x === b));
  ['cmT', 'cmB', 'cmL', 'cmR'].forEach(id => $(id).step = to === 'pct' ? '0.1' : '0.5');
  cropOverlay();
});
document.querySelector('.presets').addEventListener('click', e => {
  const b = e.target.closest('[data-p]'); if (!b) return;
  const p = b.dataset.p, pct = C.unit === 'pct';
  const setAll = (t, bt, l, r) => { $('cmT').value = t; $('cmB').value = bt; $('cmL').value = l; $('cmR').value = r; };
  if (p === 'hf') setAll(pct ? 7 : 20, pct ? 6 : 18, 0, 0);
  else { const v = +p; const vv = pct && C.w ? +(v * MMPT / Math.min(C.w, C.h) * 100).toFixed(1) : v; setAll(vv, vv, vv, vv); }
  cropOverlay();
});
$('cropScope').addEventListener('change', () => { $('cropRangeF').hidden = $('cropScope').value !== 'range'; });
{ // draw the keep area on the preview
  const pv = $('cropPv');
  const pt = e => { const r = $('cropCv').getBoundingClientRect(); return { x: Math.min(Math.max(0, e.clientX - r.left), r.width), y: Math.min(Math.max(0, e.clientY - r.top), r.height) }; };
  const f = (px, cssAlong, along) => C.unit === 'pct' ? +(Math.max(0, px) / cssAlong * 100).toFixed(1) : Math.round(Math.max(0, px) * along / cssAlong / MMPT * 2) / 2;
  pv.addEventListener('pointerdown', e => {
    if (!C.cssW) return;
    C.edge = e.target.dataset?.e || null;
    if (!C.edge) C.drawing = pt(e);
    pv.setPointerCapture(e.pointerId); e.preventDefault();
  });
  pv.addEventListener('pointermove', e => {
    if (C.edge) {
      const p = pt(e), m = cm(), W = C.cssW, H = C.cssH, min = 12;
      const px = { top: toPx(m.top, C.h, H), bottom: toPx(m.bottom, C.h, H), left: toPx(m.left, C.w, W), right: toPx(m.right, C.w, W) };
      if (C.edge === 'top') $('cmT').value = f(Math.min(p.y, H - px.bottom - min), H, C.h);
      if (C.edge === 'bottom') $('cmB').value = f(Math.min(H - p.y, H - px.top - min), H, C.h);
      if (C.edge === 'left') $('cmL').value = f(Math.min(p.x, W - px.right - min), W, C.w);
      if (C.edge === 'right') $('cmR').value = f(Math.min(W - p.x, W - px.left - min), W, C.w);
      cropOverlay(); return;
    }
    if (!C.drawing) return; const p = pt(e), a = C.drawing;
    const l = Math.min(a.x, p.x), t = Math.min(a.y, p.y), r = C.cssW - Math.max(a.x, p.x), b = C.cssH - Math.max(a.y, p.y);
    if (Math.abs(p.x - a.x) < 8 || Math.abs(p.y - a.y) < 8) return;
    $('cmL').value = f(l, C.cssW, C.w); $('cmR').value = f(r, C.cssW, C.w); $('cmT').value = f(t, C.cssH, C.h); $('cmB').value = f(b, C.cssH, C.h);
    cropOverlay();
  });
  const end = () => { C.drawing = null; C.edge = null; };
  pv.addEventListener('pointerup', end); pv.addEventListener('pointercancel', end);
}
$('cropWipe').addEventListener('change', () => { const on = $('cropWipe').checked; $('cropWipeOn').hidden = !on; $('cropWipeOff').hidden = on; });
$('cropGo').addEventListener('click', () => {
  if (!needDoc('cropMsg')) return;
  window.More.work($('cropGo'), 'cropMsg', async tick => {
    const sc = $('cropScope').value;
    let pages = [];
    if (sc === 'this') pages = [C.i];
    if (sc === 'range') pages = PdfOps.parseRanges($('cropRange').value, D.pages).flatMap(g => g.pages);
    say('cropMsg', '자르는 중이에요…');
    let out = await PdfOps.crop(D.bytes, cm(), C.unit, pages);
    const name = baseName(D.name) + '_자름.pdf', n = sc === 'all' ? D.pages : pages.length;
    // 잘라 낸 부분 완전히 지우기: 자른 쪽을 남은 부분만 그림으로 다시 만들어, 잘린 내용이 파일에 남지 않게 해요.
    if ($('cropWipe').checked) {
      const list = sc === 'all' ? Array.from({ length: D.pages }, (_, i) => i) : [...new Set(pages)];
      let r;
      try { r = await window.More.muRun('cropWipe', out, list, { msg: t => say('cropMsg', t), tick }); }
      catch (e) { if (e.stop) throw e; console.warn(e); r = { bytes: out, fallback: list }; }   // 엔진을 못 띄운 창이면 자른 쪽을 그림으로 굳혀요
      out = r.bytes;
      // 엔진이 다 못 지운 쪽만 그림으로 굳혀요(드문 경우예요).
      if (r.fallback.length) out = (await window.More.flatten({ bytes: out, raster: new Set(r.fallback), dpi: 200, keep: true, msg: t => say('cropMsg', t), tick })).bytes;
      say('cropMsg', `${n}쪽을 잘랐어요 (${kb(out.length)}). 잘라 낸 부분은 파일에서 지웠어요.${r.fallback.length ? ` ${r.fallback.map(i => i + 1).join(', ')}쪽은 그림으로 굳혔어요.` : ' 남은 글자는 그대로 검색돼요.'}`, 'ok');
    } else say('cropMsg', `${n}쪽을 잘랐어요 (${kb(out.length)}). 잘라 낸 부분은 보이지 않을 뿐 파일 안에 남아 있어요.`, 'ok');
    await saveFile(name, out);
  });
});

/* ====================== 장면 ======================
   첫 화면은 할 일의 묶음마다 장면 한 장이에요(tools.js의 SCENES). 내리면 바탕이 그 일의 색으로 바뀌고,
   오른쪽 그림이 스크롤하는 만큼 그 일을 보여 줘요. 올린 파일은 위쪽 막대에 따라다니고,
   맞는 장면의 버튼을 누르면 그 파일이 들어간 채로 도구가 열려요. 도구 화면도 그 장면의 색을 이어 써요.
   올린 파일과 만든 파일 목록은 이 브라우저 창 안에만 있어요. */
// '곧 생길 일' 장면은 준비 중(status: 'soon')인 도구가 있을 때만 보여요.
const SCENES = window.TOOLKIT.SCENES.filter(sc => sc.stage !== 'soon' || window.TOOLKIT.TOOLS.some(t => t.status === 'soon'));
const DESK = []; let deskSeq = 0;
const isOffice = f => /\.(docx?|odt|rtf|xlsx?|ods|csv|pptx?|odp)$/i.test(f.name);
const isHwp = f => /\.hwpx?$/i.test(f.name);
const kindOf = f => isPdf(f) ? 'pdf' : isImg(f) ? 'img' : isMedia(f) ? 'media' : isOffice(f) ? 'office' : isHwp(f) ? 'hwpx' : null;
const ACTS = () => TOOLS.flatMap(t => t.subs ? t.subs.map(([sid, tab, d, act, takes]) => ({ tool: t, sid, title: act || tab, desc: d || '', takes: takes || t.takes, href: `#${t.id}-${sid}`, ready: t.status === 'ready' }))
  : [t.takes, ...(t.also || [])].map(k => ({ tool: t, sid: null, title: t.name, desc: t.desc, takes: k, href: '#' + t.id, ready: t.status === 'ready' })));
function markTop(view) { document.querySelectorAll('.top a[href^="#"]').forEach(a => a.getAttribute('href').slice(1) === view ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current')); }
function josa(w, a, b) {
  const s = String(w).trim(), d = s.slice(-1), c = s.charCodeAt(s.length - 1);
  if (/[0-9]/.test(d)) { const has = '013678'.includes(d); return a === '으로' ? (has && !'178'.includes(d) ? a : b) : has ? a : b; }
  if (/[a-z]/i.test(d)) return /[lmn]/i.test(d) && a !== '으로' ? a : b;
  if (c < 0xac00 || c > 0xd7a3) return b;
  const j = (c - 0xac00) % 28; return a === '으로' ? (j === 0 || j === 8 ? b : a) : j ? a : b;
}

/* ---------- 색: 장면과 도구 화면이 같은 색을 이어 써요 ---------- */
const sceneOf = key => SCENES.find(s => s.id === key || s.views.includes(key));
function paint(sc) {
  const r = document.documentElement.style;
  if (sc && sc.color) { r.setProperty('--scbg', sc.color); r.setProperty('--scfg', sc.ink); r.setProperty('--sc', sc.color); document.body.dataset.scene = sc.id; }
  else { r.removeProperty('--scbg'); r.removeProperty('--scfg'); document.body.dataset.scene = ''; }
  document.querySelectorAll('#rail button').forEach(b => b.setAttribute('aria-current', String(!!sc && b.dataset.to === sc.id)));
}
// 도구 화면: 세부 기능의 장면 색을 강조색으로 써요(합치기 파랑, 나누기 분홍처럼).
function toolColor(view, sub) {
  const sc = sceneOf(`${view}-${sub}`) || sceneOf(view);
  const r = document.documentElement.style;
  if (sc) { r.setProperty('--sc', sc.color); r.setProperty('--scink', sc.ink); } else { r.removeProperty('--sc'); r.removeProperty('--scink'); }
  r.removeProperty('--scbg'); r.removeProperty('--scfg'); document.body.dataset.scene = '';
}

/* ---------- 장면 그리기 ---------- */
const sheetSvg = (k, n = '') => `<span class="s-pp" style="--k:${k}"><i class="t"></i><i></i><i></i><i class="f"></i><i></i><i></i>${n ? `<em>${n}</em>` : ''}</span>`;
function stageHtml(sc) {
  switch (sc.stage) {
    case 'merge': return `${sheetSvg('#007aff', '12쪽')}${sheetSvg('#ff375f', '5쪽')}`;
    case 'split': return `<span class="s-pp half l" style="--k:#ff375f"><i class="t"></i><i></i><i></i><i class="f"></i><i></i><i></i></span><span class="s-pp half r" style="--k:#ff375f"><i class="t"></i><i></i><i></i><i class="f"></i><i></i><i></i></span><span class="cut"></span>`;
    case 'pages': return [0, 1, 2].map(i => `<span class="s-pp s-sm p${i}" style="--k:#5e5ce6"><i class="t"></i><i></i><i></i><i class="f"></i><i></i><em>${i + 1}쪽</em></span>`).join('')
      + `<span class="s-pp crop" style="--k:#5e5ce6"><i class="t"></i><i></i><i></i><i class="f"></i><i></i><i></i><span class="frame"></span></span>`;
    case 'convert': return `${['DOCX', 'PPTX', 'XLSX'].map((t, i) => `<span class="s-pp s-sm cv-in c${i}" style="--k:${['#2b579a', '#c43e1c', '#217346'][i]}"><i class="t"></i><i></i><i></i><i></i><em>${t}</em></span>`).join('')}<span class="s-pp cv-out" style="--k:#af52de"><i class="t"></i><i></i><i></i><i class="f"></i><i></i><i></i><em>PDF</em></span>`;
    case 'review': return `<span class="s-pp cm-a" style="--k:#2f9e44"><i class="t"></i><i></i><i class="x"></i><i></i><i class="f"></i><i></i><em>옛 판</em></span><span class="s-pp cm-b" style="--k:#2f9e44"><i class="t"></i><i></i><i class="y"></i><i></i><i class="f"></i><i class="y"></i><em>새 판</em></span>`
      + `<span class="tb-pdf"><span class="s-pp tb-p" style="--k:#2f9e44"><i class="t"></i><i></i><span class="tb-grid">${'<b></b>'.repeat(12)}</span><i></i></span></span><span class="tb-xl"><span class="tb-sheet"><span class="tb-h">${['A', 'B', 'C'].map(x => `<b>${x}</b>`).join('')}</span>${[1, 2, 3, 4].map(r => `<span class="tb-r"><em>${r}</em>${'<b></b>'.repeat(3)}</span>`).join('')}</span><span class="tb-badge">XLSX</span></span>`;
    case 'tidy': return `<span class="s-pp td" style="--k:#0f9bb8"><i class="t"></i><i></i><i></i><i class="f"></i><i></i><i></i><i></i><span class="scan"></span><b class="wt"><s>15MB</s>288KB</b></span>`;
    case 'image': return `<span class="im-sheet">${sheetSvg('#ffcc00')}</span><span class="im-photo"><i class="sun"></i><i class="hill"></i></span><span class="im-qr">${Array.from({ length: 25 }, (_, i) => `<i${[0, 1, 2, 4, 5, 6, 10, 12, 14, 18, 20, 22, 23, 24, 8, 16].includes(i) ? ' class="on"' : ''}></i>`).join('')}</span>`;
    case 'mark': return `<span class="s-pp mk" style="--k:#8a6a43"><i class="t"></i><i></i><i class="bar"></i><i></i><i class="f"></i><i class="bar s"></i><i></i><b class="seal">대외비</b><span class="hxw" aria-hidden="true"><s>이사</s><ins>대표</ins></span><b class="hxb">HWPX</b><em>- 3 -</em></span>`;
    case 'yt': return `<span class="vframe"><span class="vplay">${I.play}</span><span class="vbar"><i class="vsel"></i><i class="vhead"></i></span><span class="vq"><b>1080p</b><b>720p</b><b>480p</b></span><span class="vcap"><i></i><i></i></span></span><span class="vlines"><i></i><i></i><i></i></span><span class="wave">${Array.from({ length: 22 }, (_, i) => `<i style="--h:${[30, 55, 80, 45, 95, 60, 35, 70, 100, 50, 25, 65, 90, 40, 75, 55, 85, 30, 60, 45, 70, 35][i]}"></i>`).join('')}</span>`;
    default: return TOOLS.filter(t => t.status === 'soon').slice(0, 4).map((t, i) => `<span class="s-pp s-sm s-soon s${i}" style="--k:#34c759"><i class="t"></i><i></i><i></i><em>${esc(t.name.split(/[ ,]/)[0])}</em></span>`).join('');
  }
}
const needEl = (sc, j) => `<p class="s-need" data-need="${sc.id}-${j}"></p>`;
function stepScene(sc, i) {
  return `<section class="scn pin" id="sc-${sc.id}" data-s="${sc.id}" data-step="0" style="--c:${sc.color};--fg:${sc.ink};--n:${sc.steps.length}" aria-labelledby="h-${sc.id}-0">
   <div class="pinbox"><div class="sin"><div class="s-stx s-steps">
    <p class="s-no"><b>${i + 1}</b>${esc(sc.name)}</p>
    <div class="s-switch" role="group" aria-label="${esc(sc.name)}: 고르기">${sc.steps.map((st, k) => `<button type="button" data-step-to="${sc.id}" data-k="${k}" aria-pressed="${!k}">${esc(st.name)}</button>`).join('')}<i class="s-thumb" aria-hidden="true"></i></div>
    <div class="s-stepwrap">${sc.steps.map((st, k) => `<div class="s-step${k ? ' next' : ' on'}" data-k="${k}"${k ? ' inert' : ''}>
      <h2 id="h-${sc.id}-${k}">${st.lines.map(esc).join('<br>')}</h2>
      <p class="slead">${esc(st.lead)}</p>
      <p class="s-tags">${st.tags.map(t => `<span>${esc(t)}</span>`).join('')}</p>
      <div class="s-acts"><button type="button" class="s-go" data-go="${sc.id}" data-a="${st.act}"></button></div>${needEl(sc, st.act)}
     </div>`).join('')}</div>
    ${sc.note ? `<p class="s-note">${esc(sc.note)}</p>` : ''}
   </div><div class="s-stage st-${sc.stage}" aria-hidden="true">${stageHtml(sc)}</div></div></div>
  </section>`;
}
function buildScenes() {
  $('scenes').innerHTML = SCENES.map((sc, i) => sc.steps ? stepScene(sc, i) : `<section class="scn" id="sc-${sc.id}" data-s="${sc.id}" style="--c:${sc.color};--fg:${sc.ink}" aria-labelledby="h-${sc.id}">
   <div class="sin"><div class="s-stx">
    <p class="s-no"><b>${i + 1}</b>${esc(sc.name)}</p>
    <h2 id="h-${sc.id}">${sc.lines.map(esc).join('<br>')}</h2>
    <p class="slead">${esc(sc.lead)}</p>
    <p class="s-tags">${sc.tags.map(t => `<span>${esc(t)}</span>`).join('')}</p>
    ${sc.acts.length ? `<div class="s-acts">${sc.acts.map((a, j) => `<button type="button" class="s-go${j ? ' sub' : ''}" data-go="${sc.id}" data-a="${j}"></button>`).join('')}</div>${needEl(sc, 0)}`
      : `<ul class="soonl2">${TOOLS.filter(t => t.status === 'soon').map(t => `<li><b>${esc(t.name)}</b><span>${esc(t.desc)}</span></li>`).join('')}</ul>`}
   </div><div class="s-stage st-${sc.stage}" aria-hidden="true">${stageHtml(sc)}</div></div>
  </section>`).join('');
  const spots = [{ id: 'intro', name: '처음' }, ...SCENES.flatMap(sc => sc.steps ? sc.steps.map((st, k) => ({ id: sc.id, k, name: st.name, sc })) : [{ id: sc.id, name: sc.name, sc }]), { id: 'end', name: '만든 파일' }];
  requestAnimationFrame(() => document.querySelectorAll('.scn.pin').forEach(stepThumb));
  $('rail').innerHTML = spots.map(s => `<button type="button" data-to="${s.id}"${s.k != null ? ` data-k="${s.k}"` : ''} aria-label="${esc(s.name)} 장면으로"><span>${esc(s.name)}</span></button>`).join('');
  $('jump').innerHTML = spots.filter(s => s.sc).map(s => `<a href="#home" data-jump="${s.id}"${s.k != null ? ` data-k="${s.k}"` : ''} style="--c:${s.sc.color};--fg:${s.sc.ink}">${esc(s.name)}</a>`).join('');
}

/* ---------- 올린 파일 ---------- */
// only: 같은 종류 안에서도 받는 파일만(가리기는 Word만 받고 PowerPoint·Excel은 받지 않아요).
const fits = a => DESK.filter(o => !o.bad && a.takes.includes(o.kind) && (!a.only || o.kind === 'yt' || a.only.test(o.name || '')));
const canDo = a => fits(a).length >= (a.min || 1);
// 방금 올린 것에 맞는 장면을 먼저 골라요. 유튜브 주소를 넣었으면 PDF가 있어도 소리·영상 장면으로 가요.
function sceneFor(kinds = []) {
  for (const sc of SCENES) for (const a of sc.acts) if (canDo(a) && a.takes.some(k => kinds.includes(k))) return sc;
  for (const sc of SCENES) for (const a of sc.acts) if (canDo(a)) return sc;
  return null;
}
// 버튼 아래 안내: 그 장면이 받는 것에 맞춰 말해요(유튜브 장면은 주소, 합치기는 두 개 이상).
function needText(a) {
  if (canDo(a)) return '';
  const f = fits(a), any = DESK.length > 0;
  if (a.takes.includes('yt')) return any ? '올린 것 중에 유튜브 주소가 없어요. 맨 위에 주소를 붙여 넣으면 그 영상으로 바로 받아요.' : '맨 위에 유튜브 주소를 붙여 넣으면 그 영상으로 바로 받아요.';
  if (a.min) {
    const what = a.href === '#compare' ? '비교할' : '합칠', which = a.href === '#compare' ? '옛 판과 새 판 두 파일을' : 'PDF나 사진을 두 개 이상';
    return f.length ? `파일을 ${a.min - f.length}개 더 올리면 바로 ${what} 수 있어요. 지금은 ${f.length}개예요.` : `맨 위에서 ${which} 올리면 그 파일들로 바로 ${what} 수 있어요.`;
  }
  if (a.takes.includes('link')) return '열고 링크나 글자를 넣으면 바로 만들어져요.';
  // [올린 파일에 없을 때, 아무것도 안 올렸을 때]
  const t = a.takes.includes('hwpx') && a.takes.includes('pdf') ? ['올린 파일 중에 PDF, 한글, Word 문서가 없어요. PDF, HWPX, DOCX 파일을 올리면 그 파일로 바로 열려요.', '맨 위에서 PDF, 한글(HWPX), Word(DOCX) 문서를 올리면 그 파일로 바로 열려요.']
    : a.takes.includes('hwpx') ? ['올린 파일 중에 한글 문서가 없어요. HWPX 파일을 올리면 그 파일로 바로 열려요.', '맨 위에서 한글 문서(HWPX)를 올리면 그 파일로 바로 열려요.']
    : a.takes.includes('office') ? ['올린 파일 중에 Word, PowerPoint, Excel 문서가 없어요. 그런 문서를 올리면 그 파일로 바로 열려요.', '맨 위에서 Word, PowerPoint, Excel 문서를 올리면 그 파일로 바로 열려요.']
    : a.takes.includes('media') ? ['올린 파일 중에 영상이나 녹음이 없어요. MP4나 MP3 파일을 올리면 그 파일로 바로 열려요.', '맨 위에서 영상이나 녹음 파일을 올리면 그 파일로 바로 열려요.']
    : a.takes.includes('img') && !a.takes.includes('pdf') ? ['올린 파일 중에 사진이 없어요. JPG나 PNG 사진을 올리면 그 사진으로 바로 열려요.', '맨 위에서 사진(JPG, PNG)을 올리면 그 사진으로 바로 열려요.']
    : ['올린 파일 중에 PDF가 없어요. PDF를 올리면 그 파일로 바로 열려요.', '맨 위에서 PDF를 올리면 그 파일로 바로 열려요.'];
  return t[any ? 0 : 1];
}
function renderHeld(added = 0) {
  const has = DESK.length > 0;
  $('held').hidden = !has;
  $('objs').innerHTML = DESK.map((o, i) => `<div class="obj${i >= DESK.length - added ? ' enter' : ''}">${objThumb(o)}<span class="ot"><span class="nm">${esc(o.name)}</span><span class="meta">${esc(o.meta)}</span></span><button type="button" class="x" data-ox="${i}" aria-label="${esc(o.name)} 빼기">${I.x}</button></div>`).join('');
  DESK.forEach(o => o.kind !== 'yt' && deskThumb(o));
  // 버튼 글자와 필요한 것 안내
  SCENES.forEach(sc => sc.acts.forEach((a, j) => {
    const b = document.querySelector(`[data-go="${sc.id}"][data-a="${j}"]`); if (!b) return;
    const f = fits(a), ok = canDo(a);
    b.classList.toggle('ready', ok);
    b.innerHTML = ok ? `${esc(a.label)}<small>${f.length > 1 ? f.length + '개' : esc(f[f.length - 1].name)}</small>` : esc(a.idle || a.label);
    const n = document.querySelector(`[data-need="${sc.id}-${j}"]`); if (n) n.textContent = needText(a);
  }));
  // 장면 바로 가기 알약: 올린 파일로 할 수 있으면 색을 채우고, 못 쓰면 흐리게 하고 누를 수 없게 해요.
  // 합치기·문서 비교처럼 맞는 파일이 하나 더 있으면 되는 일, 파일이 필요 없는 일(QR 코드)은 그대로 둬요.
  const usable = a => canDo(a) || a.takes.includes('link') || (a.min && fits(a).length > 0);
  document.querySelectorAll('#jump a').forEach(l => {
    const sc = SCENES.find(s => s.id === l.dataset.jump), acts = l.dataset.k != null ? [sc.acts[sc.steps[+l.dataset.k].act]] : sc.acts;
    const off = !!DESK.length && !acts.some(usable), why = off ? needText(acts[0]) : '';
    l.classList.toggle('fit', !!DESK.length && acts.some(canDo)); l.classList.toggle('dim', off);
    if (off) { l.setAttribute('aria-disabled', 'true'); l.setAttribute('tabindex', '-1'); l.title = why; l.setAttribute('aria-label', `${l.textContent}: ${why}`); }
    else { l.removeAttribute('aria-disabled'); l.removeAttribute('tabindex'); l.removeAttribute('title'); l.removeAttribute('aria-label'); }
  });
  // 위쪽 막대의 올린 파일
  const c = $('carry'); c.hidden = !has;
  if (has) { const o = DESK[DESK.length - 1]; $('carryMini').className = 'mini ' + o.kind; $('carryTxt').textContent = DESK.length > 1 ? `올린 파일 ${DESK.length}개` : `${o.name}`; c.setAttribute('aria-label', `올린 파일: ${DESK.map(x => x.name).join(', ')}. 누르면 맨 위로 가요`); }
}
const objThumb = o => o.kind === 'pdf' ? `<span class="s-th pdf" data-th="${o.id}"><i class="t"></i><i></i><i></i><i class="f"></i><i></i></span>`
  : o.kind === 'img' ? `<span class="s-th photo" data-th="${o.id}"></span>`
  : o.kind === 'office' || o.kind === 'hwpx' ? `<span class="s-th office"><i class="t"></i><i></i><i></i><i></i><em>${esc((o.name.split('.').pop() || '').toUpperCase().slice(0, 4))}</em></span>` : `<span class="s-th vid">${I.play}</span>`;
async function deskThumb(o) {
  const el = document.querySelector(`[data-th="${o.id}"]`); if (!el) return;
  try {
    if (o.kind === 'img') { o.src ||= URL.createObjectURL(o.file); el.style.backgroundImage = `url("${o.src}")`; el.classList.add('real'); return; }
    if (o.bad) return;
    if (!o.cv) { const lib = await pdfjs(); const pdf = await lib.getDocument({ data: await readBytes(o.file) }).promise; o.cv = (await renderPage(pdf, 0, 72)).cv; pdf.destroy(); }
    const c = o.cv.cloneNode(); c.getContext('2d').drawImage(o.cv, 0, 0); el.replaceChildren(c); el.classList.add('real');
  } catch { /* 미리보기가 안 돼도 종이 모양으로 둬요 */ }
}
// 들자마자: 파일이 위쪽 막대로 날아가 자리 잡고, 맞는 장면으로 내려가요.
function flyToCarry(from) {
  if (reduce || !from) return;
  const c = $('carry'), a = from.getBoundingClientRect(), b = c.getBoundingClientRect(); if (!b.width) return;
  const g = document.createElement('span'); g.className = 's-ghost'; document.body.append(g);
  g.animate([{ transform: `translate(${a.left + a.width / 2 - 20}px,${a.top + a.height / 2 - 26}px) rotate(-8deg) scale(1.2)`, opacity: 1 },
    { transform: `translate(${(a.left + b.left) / 2}px,${Math.min(a.top, b.top) - 60}px) rotate(6deg) scale(1)`, opacity: 1, offset: .55 },
    { transform: `translate(${b.left + 4}px,${b.top + 2}px) rotate(0) scale(.6)`, opacity: .2 }], { duration: 700, easing: 'cubic-bezier(.5,0,.3,1)' }).onfinish = () => { g.remove(); c.animate([{ transform: 'scale(1.12)' }, { transform: 'none' }], { duration: 380, easing: 'cubic-bezier(.32,.72,0,1)' }); };
}
let lastFrom = null;
function afterHold(n) {
  renderHeld(n); flyToCarry(lastFrom); lastFrom = null;
  // 방금 올린 것이 모두 열 수 없는 파일이면 장면으로 내려가지 않고 이유만 알려요.
  const fresh = DESK.slice(-n);
  if (fresh.length && fresh.every(o => o.bad)) { toast(fresh[fresh.length - 1].bad); return; }
  const kinds = fresh.filter(o => !o.bad).map(o => o.kind), sc = sceneFor(kinds);
  toast(sc ? `${sc.name} 장면으로 갈게요. 다른 일은 내려서 골라요` : '내려서 할 일을 골라 보세요');
  const k = sc?.steps ? Math.max(0, sc.steps.findIndex(st => { const a = sc.acts[st.act]; return canDo(a) && a.takes.some(t => kinds.includes(t)); })) : null;
  if (sc) setTimeout(() => jumpTo(sc.id, k), reduce ? 0 : 750);
}
async function deskAdd(files) {
  const ok = files.filter(kindOf);
  if (ok.length < files.length) toast('PDF, 사진(JPG, PNG), 한글·Word·PowerPoint·Excel, 영상, 녹음 파일만 올릴 수 있어요');
  for (const f of ok) {
    const o = { id: ++deskSeq, kind: kindOf(f), file: f, name: f.name, meta: kb(f.size) };
    if (o.kind === 'pdf') { try { const n = await PdfOps.pageCount(await readBytes(f)); o.pages = n; o.meta = `${n}쪽, ${kb(f.size)}`; } catch (e) { o.bad = e.message; o.meta = e.code === 'encrypted' ? e.message : '깨졌거나 PDF가 아니라 열 수 없어요'; } if (!o.bad && wasUnlocked(f)) o.meta += ', 암호 풀어 엶'; }
    DESK.push(o);
  }
  if (!ok.length) return;
  if (curTool !== 'home') { pendingHold = ok.length; location.hash = 'home'; } else afterHold(ok.length);
}
let pendingHold = 0;
function deskUrl(v) {
  let u; try { u = new URL(v.trim()); } catch {}
  if (!u || !YT_HOSTS.test(u.hostname)) { toast('유튜브 영상 주소를 넣어 주세요'); return false; }
  const id = u.searchParams.get('v') || u.pathname.split('/').filter(Boolean).pop() || '';
  DESK.push({ id: ++deskSeq, kind: 'yt', url: u.href, name: '유튜브 영상', meta: id ? `youtube ${id.slice(0, 11)}` : u.hostname });
  if (curTool !== 'home') { pendingHold = 1; location.hash = 'home'; } else afterHold(1);
  return true;
}
function renderHome() {
  renderHeld();
  if (pendingHold) { const n = pendingHold; pendingHold = 0; requestAnimationFrame(() => afterHold(n)); }
  requestAnimationFrame(() => { onScroll(); watchScenes(); });
}

/* ---------- 장면 넘기기 ---------- */
// 머리 막대 높이. 걸음 있는 장면은 막대 바로 아래에 붙어요.
const HDR = () => { const h = document.querySelector('.top').offsetHeight || 64; document.documentElement.style.setProperty('--hdrh', h + 'px'); return h; };
function pinRange(el) { return Math.max(1, el.offsetHeight - (innerHeight - HDR())); }
function jumpTo(id, k) {
  const el = id === 'end' ? document.querySelector('.scn.end') : $('sc-' + id); if (!el) return;
  let top = el.getBoundingClientRect().top + scrollY - (id === 'intro' ? 0 : HDR() - 6);
  if (el.classList.contains('pin')) { const n = +el.style.getPropertyValue('--n') || 2; top = el.getBoundingClientRect().top + scrollY - HDR() + pinRange(el) * ((k ?? 0) + .5) / n; }
  scrollTo({ top: Math.round(top), behavior: reduce ? 'auto' : 'smooth' });
}
// 걸음 있는 장면: 화면에 붙은 채 스크롤한 만큼 걸음이 바뀌어요. 지나간 걸음은 위로, 올 걸음은 아래에서 들어와요.
function setStep(el, k) {
  if (el.dataset.step === String(k)) return;
  el.dataset.step = k;
  el.querySelectorAll('.s-step').forEach(s => { const i = +s.dataset.k; s.classList.toggle('on', i === k); s.classList.toggle('past', i < k); s.classList.toggle('next', i > k); s.inert = i !== k; });
  el.querySelectorAll('[data-step-to]').forEach(b => b.setAttribute('aria-pressed', String(+b.dataset.k === k)));
  stepThumb(el);
  railMark();
}
// 걸음 고르기 단추의 검은 바탕을 눌린 단추 크기에 맞춰요. 처음 그릴 때, 글꼴이 다 온 뒤, 창 크기가 바뀔 때도 다시 재요.
const allThumbs = () => document.querySelectorAll('.scn').forEach(stepThumb);
document.fonts?.ready.then(allThumbs);
addEventListener('resize', () => requestAnimationFrame(allThumbs));
function stepThumb(el) {
  const b = el.querySelector('[data-step-to][aria-pressed="true"]'), t = el.querySelector('.s-thumb'); if (!b || !t || !b.offsetWidth) return;
  t.style.width = b.offsetWidth + 'px'; t.style.transform = `translateX(${b.offsetLeft - 4}px)`;
}
function railMark() {
  const pin = document.querySelector(`.scn.pin[data-s="${document.body.dataset.scene}"]`);
  document.querySelectorAll('#rail button[data-k]').forEach(b => b.setAttribute('aria-current', String(!!pin && b.dataset.to === pin.dataset.s && b.dataset.k === pin.dataset.step)));
}
let io = null;
function watchScenes() {
  io?.disconnect();
  io = new IntersectionObserver(es => es.forEach(e => {
    if (!e.isIntersecting || curTool !== 'home') return;
    const id = e.target.dataset.s; paint(sceneOf(id)); railMark();
    if (id === 'intro' || id === 'end') document.querySelectorAll('#rail button').forEach(b => b.setAttribute('aria-current', String(b.dataset.to === id)));
  }), { rootMargin: '-62px 0px -88% 0px' });  // 머리 막대 바로 아래 띠에 걸린 장면의 색을 따라가요
  document.querySelectorAll('.scn').forEach(s => io.observe(s));
}
// 스크롤하는 만큼 그림이 움직여요: 장면이 아래에서 들어와 가운데에 닿을 때까지 --p가 0에서 1로 가요.
function onScroll() {
  if (curTool !== 'home') return;
  const vh = innerHeight;
  document.querySelectorAll('.scn .s-stage').forEach(st => {
    const r = st.closest('.scn').getBoundingClientRect();
    if (r.bottom < -vh || r.top > vh * 2) return;
    const p = reduce ? 1 : Math.min(1, Math.max(0, (vh * .95 - r.top) / (vh * .75)));
    st.style.setProperty('--p', p.toFixed(3));
  });
  document.querySelectorAll('.scn.pin').forEach(el => {
    const r = el.getBoundingClientRect(), n = +el.style.getPropertyValue('--n') || 2;
    const prog = Math.min(1, Math.max(0, (HDR() - r.top) / pinRange(el)));
    el.style.setProperty('--q', prog.toFixed(3));
    setStep(el, Math.min(n - 1, Math.floor(prog * n)));
  });
  document.querySelectorAll('.scn .s-stx').forEach(t => { if (t.getBoundingClientRect().top < vh * .82) t.classList.add('s-on'); });
  $('rail').classList.toggle('show', scrollY > vh * .4);
}
addEventListener('scroll', () => requestAnimationFrame(onScroll), { passive: true });
addEventListener('resize', () => requestAnimationFrame(() => { onScroll(); document.querySelectorAll('.scn.pin').forEach(stepThumb); }));

/* ---------- 장면에서 도구로: 그 색이 화면을 덮었다가 도구가 열려요 ---------- */
async function goScene(b) {
  const sc = SCENES.find(s => s.id === b.dataset.go), a = sc.acts[+b.dataset.a], f = fits(a), ok = canDo(a);
  b.disabled = true; homeY = scrollY;
  try {
    // 색이 화면을 다 덮은 다음에 파일을 넣고 도구로 넘어가요. 그래서 넘어가는 동안 화면이 튀지 않아요.
    await flood(b, sc.color);
    if (ok) {
      if (a.takes.includes('yt')) { $('ytUrl').value = f[f.length - 1].url; $('ytInfo').innerHTML = ''; }
      else if (a.href === '#pdf-merge') { M.items = []; await addToMerge(f.map(x => x.file)); }
      else if (window.More?.handles(a.href)) await More.load(a.href, f.map(x => x.file));
      else await openDoc(f[f.length - 1].file);
    }
    location.hash = a.href.slice(1);
    if (location.hash === a.href) requestAnimationFrame(unflood);
    if (ok && a.takes.includes('yt')) setTimeout(() => $('ytInfoGo').click(), 50);
  } finally { b.disabled = false; }
}
function flood(from, color) {
  if (reduce) return Promise.resolve();
  const fl = $('flood'), r = from.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2;
  const R = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
  fl.style.background = color; fl.classList.add('on');
  return new Promise(res => fl.animate([{ clipPath: `circle(0px at ${x}px ${y}px)` }, { clipPath: `circle(${R}px at ${x}px ${y}px)` }], { duration: 480, easing: 'cubic-bezier(.65,0,.35,1)', fill: 'forwards' }).onfinish = res);
}
// 도구가 열리면 덮었던 색이 위쪽 막대로 걷혀 올라가요.
function unflood() {
  const fl = $('flood'); if (!fl.classList.contains('on') || curTool === 'home') return;
  const an = fl.animate([{ clipPath: 'inset(0 0 0 0)' }, { clipPath: 'inset(0 0 100% 0)' }], { duration: 520, easing: 'cubic-bezier(.65,0,.35,1)', fill: 'forwards' });
  an.onfinish = () => { fl.classList.remove('on'); fl.getAnimations().forEach(x => x.cancel()); };
}

/* ---------- 이벤트 ---------- */
$('main').addEventListener('click', e => {
  const g = e.target.closest('[data-go]'); if (g && !g.disabled) { goScene(g); return; }
  const j = e.target.closest('[data-jump]'); if (j) { e.preventDefault(); if (j.getAttribute('aria-disabled') === 'true') return; jumpTo(j.dataset.jump, j.dataset.k != null ? +j.dataset.k : null); return; }
  const st = e.target.closest('[data-step-to]'); if (st) { jumpTo(st.dataset.stepTo, +st.dataset.k); return; }
  const x = e.target.closest('[data-ox]');
  if (x) { const i = +x.dataset.ox, [gone] = DESK.splice(i, 1); gone?.src && URL.revokeObjectURL(gone.src); renderHeld(); toast(`${gone.name}${josa(gone.name, '을', '를')} 뺐어요`); }
});
$('rail').addEventListener('click', e => { const b = e.target.closest('[data-to]'); if (b) jumpTo(b.dataset.to, b.dataset.k != null ? +b.dataset.k : null); });
$('carry').addEventListener('click', () => { if (curTool !== 'home') location.hash = 'home'; else jumpTo('intro'); });
$('clearDesk').addEventListener('click', () => { const was = DESK.splice(0); renderHeld(); toast('올린 파일을 모두 지웠어요'); was.forEach(o => o.src && URL.revokeObjectURL(o.src)); });
dropZone($('tray'), $('homeFile'), files => { lastFrom = $('tray'); deskAdd(files); });
$('homeFile').addEventListener('click', () => lastFrom = $('tray'));
$('moreFile').addEventListener('change', e => { lastFrom = e.target.closest('label'); deskAdd([...e.target.files]); e.target.value = ''; });
$('urlForm').addEventListener('submit', e => { e.preventDefault(); lastFrom = $('homeUrl'); if (deskUrl($('homeUrl').value)) $('homeUrl').value = ''; });
// 첫 화면에서 유튜브 주소나 파일을 붙여 넣으면 입력 칸이 아니어도 올려요.
addEventListener('paste', e => {
  if (curTool !== 'home' || /input|textarea/i.test(document.activeElement?.tagName)) return;
  const t = e.clipboardData?.getData('text') || ''; if (/youtu\.?be/.test(t)) { e.preventDefault(); deskUrl(t); }
  else if (e.clipboardData?.files?.length) { e.preventDefault(); deskAdd([...e.clipboardData.files]); }
});
// 만든 파일: 다시 받기와 이어서 작업하기
document.addEventListener('click', e => {
  const b = e.target.closest('[data-rec]'); if (b) { const r = R[+b.dataset.rec]; r && saveFile(r.name, r.blob, true); }
  const c = e.target.closest('[data-cont]'); if (c) { const r = R[+c.dataset.cont]; if (r) { lastFrom = c; deskAdd([new File([r.blob], r.name, { type: r.blob.type || MIME.pdf })]); } }
});
buildScenes();

/* ====================== 모든 도구 ======================
   올리는 것의 종류로 묶어요. 찾기는 할 일 이름뿐 아니라 '합치기', 'mp3' 같은 다른 이름까지 찾아요. */
function renderAll() {
  const q = $('q').value.trim().toLowerCase(), words = q.split(/\s+/).filter(Boolean);
  // 할 일 이름과 설명에 바로 맞는 것을 먼저, 도구의 다른 이름(keys)으로만 맞는 것을 뒤에 둬요.
  const has = (t, w) => t.toLowerCase().includes(w);
  const score = a => !words.length ? 1 : words.every(w => has(a.title + ' ' + a.desc, w)) ? 2 : words.every(w => has([a.title, a.desc, a.tool.name, a.tool.keys].join(' '), w)) ? 1 : 0;
  const seen = new Set(), acts = ACTS().map(a => ({ ...a, s: score(a) })).filter(a => { const k = a.href + a.takes; if (seen.has(k) || !a.s) return false; seen.add(k); return true; });
  const best = l => Math.max(...l.map(a => a.s + a.ready));
  const groups = INPUTS.map(g => [g, acts.filter(a => a.takes === g.id).sort((a, b) => (b.s + b.ready) - (a.s + a.ready))]).filter(([, l]) => l.length).sort((x, y) => best(y[1]) - best(x[1]));
  $('allBody').innerHTML = groups.length ? groups.map(([g, l]) => `<section><h3>${esc(g.name)}</h3><ul>${l.map(a => a.ready ? `<li><a href="${a.href}" data-all>${esc(a.title)}<small>${esc(a.desc)}</small></a></li>` : `<li class="soon"><span>${esc(a.title)}<small>${esc(a.desc)}</small></span><em>준비 중</em></li>`).join('')}</ul></section>`).join('')
    : '<p class="empty">맞는 일이 없어요. 다른 말로 찾아보세요.</p>';
}
function openAll() { renderAll(); if (!$('all').open) $('all').showModal(); $('q').focus(); $('q').select(); }
$('allOpen').addEventListener('click', openAll);
$('allClose').addEventListener('click', () => $('all').close());
$('all').addEventListener('click', e => { if (e.target === $('all')) $('all').close(); if (e.target.closest('[data-all]')) $('all').close(); });
$('q').addEventListener('input', renderAll);
$('q').addEventListener('keydown', e => { if (e.key === 'Enter') { const a = $('allBody').querySelector('a[data-all]'); if (a) { location.hash = a.getAttribute('href').slice(1); $('all').close(); } } });
addEventListener('keydown', e => { if (e.key === '/' && !/input|select|textarea/i.test(document.activeElement?.tagName)) { e.preventDefault(); openAll(); } });

/* ====================== YOUTUBE ====================== */
const YT_HOSTS = /^(www\.|m\.|music\.)?(youtube\.com|youtu\.be)$/i;
const store = { get: k => { try { return localStorage.getItem(k) || ''; } catch { return ''; } }, set: (k, v) => { try { v ? localStorage.setItem(k, v) : localStorage.removeItem(k); } catch {} } };
const srvBase = () => (store.get('utk.srv') || '').replace(/\/+$/, '') || (/^https?:$/.test(location.protocol) && !isArtifact() ? location.origin : '');
const srvHeaders = (json) => { const h = {}; const t = store.get('utk.tok'); if (t) h['X-Toolkit-Token'] = t; if (json) h['Content-Type'] = 'application/json'; return h; };
let ytKind = 'video', ytOk = false;
function setKind(k) {
  ytKind = k;
  document.querySelectorAll('#ytKind button').forEach(b => b.setAttribute('aria-pressed', b.dataset.k === k));
  $('ytHF').hidden = k !== 'video'; $('ytBF').hidden = k !== 'mp3';
}
$('ytKind').addEventListener('click', e => { const b = e.target.closest('button'); b && setKind(b.dataset.k); });
function ytTab(t) {
  curSub.youtube = t;
  document.querySelectorAll('#ytSubs a').forEach(a => a.setAttribute('aria-selected', a.dataset.s === t));
  const subsOn = t === 'subs';
  $('ytSubBox').hidden = !subsOn; $('ytSubOut').hidden = !subsOn || !SUB.cues;
  $('v-youtube').classList.toggle('subs-on', subsOn);
  $('ytKindF').hidden = t === 'video' || subsOn;
  if (subsOn) return;
  if (t === 'video') setKind('video'); else if (ytKind === 'video') setKind('mp3');
}
function setSt(cls, label, txt) { const s = $('ytSt'); s.className = 'st ' + cls; s.querySelector('span').textContent = label; $('ytStTxt').textContent = txt; }
async function fetchT(url, opt = {}, ms = 5000) {
  const ac = new AbortController(); const t = setTimeout(() => ac.abort(), ms);
  try { return loginCheck(await fetch(url, { redirect: 'manual', ...opt, signal: ac.signal })); } finally { clearTimeout(t); }
}
/* Cloudflare Access 로그인이 끝나면 요청이 로그인 페이지로 돌려보내져요(리디렉트). 따라가면 연결 끊김처럼 보이니,
   돌려보내진 응답이나 서버의 403(로그인 필요)은 '다시 로그인' 안내로 바꿔요. */
function loginCheck(r) {
  if (r.type === 'opaqueredirect' || r.status === 403) {
    const e = new Error('로그인이 끝났어요. 페이지를 새로 고쳐 다시 로그인해 주세요.'); e.login = true; throw e;
  }
  return r;
}
let signedIn = false;
function markSignedIn(v) { signedIn = !!v; document.body.classList.toggle('signed-in', signedIn); }
async function checkServer(quiet) {
  const base = srvBase();
  if (!base) {
    ytOk = false;
    if (isArtifact()) setSt('na', '이 미리보기에서는 서버에 연결할 수 없어요', '미리보기 창은 바깥과 통신을 막아요. 팀에서 쓰는 툴킷 주소에서 열면 바로 받을 수 있어요. 여기서는 예시 화면으로 흐름만 볼 수 있어요.');
    else setSt('bad', '연결할 서버를 찾지 못했어요', '팀에서 쓰는 툴킷 주소에서 이 페이지를 열어 주세요. 주소를 모르면 관리자에게 물어봐 주세요.');
    return { ok: false, why: isArtifact() ? 'artifact' : 'nourl' };
  }
  setSt('', '서버를 확인하고 있어요', base);
  try {
    const r = await fetchT(base + '/api/health', { headers: srvHeaders() }, 4000);
    if (r.status === 401) { ytOk = false; setSt('bad', '접속 코드가 필요해요', '관리자에게 접속 코드를 받아 서버 연결 화면에 넣어 주세요.'); return { ok: false, why: 'token' }; }
    if (!r.ok) { ytOk = false; setSt('bad', '서버가 아직 준비되지 않았어요', '잠시 뒤 다시 확인해 주세요. 계속되면 관리자에게 알려 주세요.'); return { ok: false, why: 'http' }; }
    const j = await r.json();
    markSignedIn(j.signed_in);
    if (j.code_ok === false) {
      ytOk = false;
      const had = !!store.get('utk.tok');
      setSt('bad', had ? '접속 코드가 맞지 않아요' : '접속 코드가 필요해요', '관리자에게 받은 접속 코드를 서버 연결 화면의 "관리자가 알려 줬다면" 칸에 넣어 주세요.');
      return { ok: false, why: 'token' };
    }
    ytOk = true;
    const miss = [!j.ffmpeg && 'ffmpeg', j.deno === false && 'deno'].filter(Boolean);
    if (miss.length) setSt('na', '서버는 켜졌지만 준비가 덜 됐어요', '일부 영상이나 MP3 받기가 안 될 수 있어요. 관리자에게 "서버 연결 화면에서 준비가 덜 됐다고 나온다"고 알려 주세요.');
    else setSt('on', '팀 서버에 연결됐어요', j.signed_in ? '로그인돼 있어서 바로 받을 수 있어요.' : '유튜브 주소를 넣고 받으면 돼요.');
    return { ok: true, j };
  } catch (e) {
    ytOk = false;
    if (e.login) { markSignedIn(false); setSt('bad', '로그인이 끝났어요', '페이지를 새로 고쳐 다시 로그인해 주세요. 계속되면 관리자에게 알려 주세요.'); return { ok: false, why: 'login', e }; }
    if (isArtifact()) setSt('na', '이 미리보기에서는 서버에 연결할 수 없어요', '미리보기 창은 바깥과 통신을 막아요. 팀에서 쓰는 툴킷 주소에서 열면 바로 받을 수 있어요.');
    else if (location.protocol === 'https:' && base.startsWith('http:')) setSt('bad', '이 주소에서는 서버에 연결할 수 없어요', '팀에서 쓰는 툴킷 주소에서 이 페이지를 열어 주세요. 계속되면 관리자에게 알려 주세요.');
    else setSt('bad', '서버에 연결하지 못했어요', '인터넷이나 사내망에 붙어 있는지 확인하고 잠시 뒤 다시 해 주세요. 계속되면 관리자에게 알려 주세요.');
    return { ok: false, why: 'net', e };
  }
}
function parseTime(s) {
  s = String(s || '').trim(); if (!s) return null;
  if (!/^\d+(:\d{1,2}){0,2}(\.\d+)?$/.test(s)) throw new Error(`"${s}"는 시간으로 읽을 수 없어요. 1:30이나 90처럼 적어 주세요.`);
  return s.split(':').reduce((a, v) => a * 60 + parseFloat(v), 0);
}
const fmtDur = s => { s = Math.round(s || 0); const h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), x = s % 60; return (h ? `${h}:${String(m).padStart(2, '0')}` : m) + ':' + String(x).padStart(2, '0'); };
function checkUrl() {
  const v = $('ytUrl').value.trim();
  try { const u = new URL(v); if (!YT_HOSTS.test(u.hostname)) throw 0; return v; } catch { throw new Error('유튜브 영상 주소를 넣어 주세요. 예: https://www.youtube.com/watch?v=…'); }
}
function showInfo(j, demo) {
  const thumb = j.thumbnail && /^https:\/\//.test(j.thumbnail) && !isArtifact() ? `<img src="${esc(j.thumbnail)}" alt="" onerror="this.remove()">` : '';
  $('ytInfo').innerHTML = `<div class="vinfo"><div class="vthumb">${thumb || I.play}${j.duration ? `<span class="dur">${fmtDur(j.duration)}</span>` : ''}</div>
    <div><b>${esc(j.title || '제목 없음')}</b><span>${esc(j.channel || '')}</span>${demo ? '<br><span class="tag">예시 화면</span>' : j.heights?.length ? `<br><span class="tag">최대 ${j.heights[0]}p</span>` : ''}</div></div>`;
  if (j.heights?.length) {
    const max = j.heights[0];
    [...$('ytHeight').options].forEach(o => o.disabled = +o.value > max && +o.value !== 360);
    if (+$('ytHeight').value > max) $('ytHeight').value = [...$('ytHeight').options].find(o => !o.disabled)?.value || '720';
  }
}
$('ytInfoGo').addEventListener('click', async () => {
  try {
    const url = checkUrl();
    const st = await checkServer(true);
    if (!st.ok) { say('ytMsg', st.why === 'artifact' ? '미리보기에서는 서버에 연결할 수 없어서, 예시 화면 보기로 흐름을 확인해 주세요.' : '서버에 연결되지 않았어요.', 'err'); return; }
    say('ytMsg', '정보를 불러오는 중이에요…');
    const r = await fetchT(srvBase() + '/api/info?url=' + encodeURIComponent(url), { headers: srvHeaders() }, 30000);
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.detail || '정보를 불러오지 못했어요.');
    showInfo(j); subList(j.subs || [], url); say('ytMsg', j.live ? '생방송은 받을 수 없어요.' : curSub.youtube === 'subs' ? '' : '형식을 고르고 받아 주세요.', j.live ? 'err' : '');
  } catch (e) { say('ytMsg', netMsg(e, '서버 응답이 너무 늦어요.'), 'err'); }
});
$('ytRe').addEventListener('click', () => checkServer());
$('ytDemo').addEventListener('click', () => {
  if (!$('ytUrl').value) $('ytUrl').value = 'https://www.youtube.com/watch?v=예시';
  showInfo({ title: 'UX 리서치 세미나: 인터뷰 결과를 정리하는 법 (예시)', channel: '예시 채널', duration: 3725, heights: [1080, 720, 480, 360] }, true);
  subList([{ id: 'm:ko', lang: 'ko', name: '한국어', kind: 'manual' }, { id: 'a:en-orig', lang: 'en', name: '영어', kind: 'auto' }], '', true);
  say('ytMsg', '예시 화면이에요. 사내 서버를 연결하면 실제 영상 정보가 이 자리에 나와요.');
});
/* ---------- 자막 받기: 서버가 자막 주소에서 글만 가져와요. 영상은 받지 않아요. ---------- */
const SUB_KIND = { manual: ['올린 사람이 단 자막', ''], auto: ['자동 자막', '말소리로 만든 것'], translated: ['자동 번역', '자동 자막을 옮긴 것'] };
const SUB = { list: [], pick: '', url: '', demo: false, cues: null, track: null, title: '' };
function subList(list, url, demo = false) {
  Object.assign(SUB, { list, url, demo, pick: '' });
  const rank = t => (t.kind === 'manual' ? 0 : t.kind === 'auto' ? 2 : 4) + (t.lang === 'ko' ? 0 : 1);
  const sorted = [...list].sort((a, b) => rank(a) - rank(b));
  SUB.pick = sorted[0]?.id || '';
  $('ytSubList').innerHTML = sorted.map(t => `<button type="button" role="radio" class="subpick k-${t.kind}" data-id="${esc(t.id)}" aria-checked="${t.id === SUB.pick}"><b>${esc(t.name)}</b><span>${SUB_KIND[t.kind][0]}${SUB_KIND[t.kind][1] ? ` · ${SUB_KIND[t.kind][1]}` : ''}</span></button>`).join('');
  $('ytSubNone').innerHTML = list.length ? '' : '이 영상에는 자막이 없어요. 올린 사람이 단 자막도, 유튜브가 만든 자동 자막도 없어요.';
  $('ytSubNone').hidden = !!list.length;
  $('ytSubGo').disabled = !list.length;
  say('ytSubMsg', list.length ? `자막 ${list.length}개가 있어요. 하나를 고르고 불러와 주세요.` : '');
}
$('ytSubList').addEventListener('click', e => {
  const b = e.target.closest('.subpick'); if (!b) return;
  SUB.pick = b.dataset.id;
  document.querySelectorAll('#ytSubList .subpick').forEach(x => x.setAttribute('aria-checked', x === b));
});
$('ytSubList').addEventListener('keydown', e => {
  if (!['ArrowDown', 'ArrowRight', 'ArrowUp', 'ArrowLeft'].includes(e.key)) return;
  const bs = [...document.querySelectorAll('#ytSubList .subpick')], i = bs.indexOf(document.activeElement); if (i < 0) return;
  e.preventDefault(); const n = bs[(i + (e.key === 'ArrowDown' || e.key === 'ArrowRight' ? 1 : bs.length - 1)) % bs.length]; n.focus(); n.click();
});
const DEMO_CUES = [[0, 4.2, '안녕하세요, 오늘은 사용자 인터뷰를 정리하는 법을 이야기해 볼게요.'], [4.2, 9, '인터뷰가 끝나면 녹음을 바로 글로 옮겨 두는 게 첫 번째예요.'], [9, 13.5, '기억은 하루만 지나도 흐려지거든요.'], [15, 20, '두 번째는 말한 그대로와 내 해석을 나눠 적는 거예요.'], [20, 25.5, '해석은 나중에 바뀔 수 있지만, 말한 그대로는 바뀌지 않아요.'], [27, 32, '마지막으로 비슷한 말끼리 묶어서 주제를 찾아요.']];
const clock = (t, srt) => { const h = Math.floor(t / 3600), m = Math.floor(t % 3600 / 60), s = Math.floor(t % 60), ms = Math.round((t % 1) * 1000);
  return srt ? `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')},${String(ms).padStart(3, '0')}` : (h ? `${h}:${String(m).padStart(2, '0')}` : m) + ':' + String(s).padStart(2, '0'); };
/* 읽기 좋게: 2초 넘게 쉬거나 문장이 끝나고 글이 길어지면 문단을 나눠요. 자동 자막의 짧은 줄도 한 문단으로 이어져요. */
function subParas(cues) {
  const out = []; let cur = null;
  for (const [a, b, t] of cues) {
    const line = t.replace(/\s*\n\s*/g, ' ').trim(); if (!line) continue;
    const brk = !cur || a - cur.end > 2 || (cur.text.length > 160 && /[.?!。？！]$|[요다죠]\.?$/.test(cur.text));
    if (brk) { cur = { start: a, end: b, text: line }; out.push(cur); } else { cur.text += ' ' + line; cur.end = b; }
  }
  return out;
}
const subTxt = (cues, withTime) => subParas(cues).map(p => (withTime ? `[${clock(p.start)}] ` : '') + p.text).join('\n\n') + '\n';
const subSrt = cues => cues.map(([a, b, t], i) => `${i + 1}\n${clock(a, true)} --> ${clock(b, true)}\n${t}\n`).join('\n');
function subRender() {
  const withTime = $('ytSubTime').checked, ps = subParas(SUB.cues || []);
  $('ytSubView').innerHTML = ps.map(p => `<p>${withTime ? `<time>${clock(p.start)}</time>` : ''}<span>${esc(p.text)}</span></p>`).join('');
}
function subShow(j, demo) {
  SUB.cues = j.cues; SUB.track = j.track; SUB.title = j.title || '';
  const k = SUB_KIND[j.track.kind] || SUB_KIND.auto, last = j.cues[j.cues.length - 1];
  $('ytSubTitle').textContent = `${j.track.name} ${k[0]}${demo ? ' (예시)' : ''}`;
  $('ytSubMeta').textContent = `${j.title ? j.title + ' · ' : ''}${j.cues.length}줄 · ${fmtDur(last ? last[1] : 0)}`;
  $('ytSubWarn').hidden = j.track.kind === 'manual';
  $('ytSubOut').hidden = false; subRender();
}
const subName = ext => `${safeTitle(SUB.title || 'youtube')}.${SUB.track?.lang || 'sub'}${SUB.track?.kind === 'manual' ? '' : '.auto'}.${ext}`;
function safeTitle(t) { return t.normalize('NFC').replace(/[\\/:*?"<>|\u0000-\u001f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80) || 'youtube'; }
$('ytSubTime').addEventListener('change', subRender);
$('ytSubTxt').addEventListener('click', () => SUB.cues && saveFile(subName('txt'), new Blob(['\ufeff' + subTxt(SUB.cues, $('ytSubTime').checked)], { type: 'text/plain;charset=utf-8' })));
$('ytSubSrt').addEventListener('click', () => SUB.cues && saveFile(subName('srt'), new Blob(['\ufeff' + subSrt(SUB.cues)], { type: 'application/x-subrip;charset=utf-8' })));
$('ytSubCopy').addEventListener('click', async () => {
  if (!SUB.cues) return;
  try { await navigator.clipboard.writeText(subTxt(SUB.cues, $('ytSubTime').checked)); toast('자막 글을 복사했어요'); }
  catch { const r = document.createRange(); r.selectNodeContents($('ytSubView')); getSelection().removeAllRanges(); getSelection().addRange(r); toast('글을 골라 뒀어요. 복사해 주세요'); }
});
$('ytSubGo').addEventListener('click', async () => {
  const t = SUB.list.find(x => x.id === SUB.pick); if (!t) return;
  if (SUB.demo) { subShow({ title: 'UX 리서치 세미나: 인터뷰 결과를 정리하는 법 (예시)', track: t, cues: t.kind === 'manual' ? DEMO_CUES : DEMO_CUES.map(([a, b, x]) => [a, b, x.replace(/[,.]/g, '')]) }, true); say('ytSubMsg', '예시 자막이에요. 사내 서버를 연결하면 실제 자막이 이 자리에 나와요.'); return; }
  $('ytSubGo').disabled = true; say('ytSubMsg', '자막을 가져오는 중이에요…');
  try {
    const r = await fetchT(srvBase() + '/api/subs', { method: 'POST', headers: { ...srvHeaders(), 'Content-Type': 'application/json' }, body: JSON.stringify({ url: SUB.url, track: t.id }) }, 45000);
    if (!r.ok) throw await apiErr(r);
    const j = await r.json(); subShow(j);
    say('ytSubMsg', `${j.track.name} ${(SUB_KIND[j.track.kind] || SUB_KIND.auto)[0]}을 불러왔어요. 아래에서 읽고 받을 수 있어요.`, 'ok');
    $('ytSubOut').scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'nearest' });
  } catch (e) { say('ytSubMsg', netMsg(e, '서버 응답이 너무 늦어요.'), 'err'); }
  $('ytSubGo').disabled = false;
});
$('ytUrl').addEventListener('input', () => { if (SUB.list.length || SUB.cues) { subList([], ''); $('ytSubNone').hidden = false; $('ytSubNone').innerHTML = '주소가 바뀌었어요. <b>정보 불러오기</b>를 다시 눌러 주세요.'; SUB.cues = null; $('ytSubOut').hidden = true; } });
/* 받기는 작업으로 나눠서 해요: 시작 → 진행 상황 묻기 → 다 되면 파일 받기.
   Cloudflare를 거치면 응답 없이 125초가 지날 때 연결이 끊겨서, 긴 영상도 끊기지 않게 하려는 거예요.
   작업 번호는 이 탭에만 기억해서, 새로 고쳐도 이어서 볼 수 있어요. */
const YT_STAGE = { queued: '차례를 기다리고 있어요', probing: '영상 정보를 확인하고 있어요', downloading: '서버가 받는 중이에요', retrying: '유튜브가 잠깐 거절해서 새 주소로 다시 받을게요', converting: '파일로 바꾸는 중이에요', done: '준비됐어요' };
const ses = { get: () => { try { return sessionStorage.getItem('utk.job') || ''; } catch { return ''; } }, set: v => { try { v ? sessionStorage.setItem('utk.job', v) : sessionStorage.removeItem('utk.job'); } catch {} } };
let ytJob = null;
const apiErr = async r => { const j = await r.json().catch(() => ({})); return new Error(typeof j.detail === 'string' ? j.detail : '서버에서 문제가 생겼어요. 잠시 뒤 다시 해 보고, 계속되면 관리자에게 알려 주세요.'); };
function ytBusy(on) { $('ytGo').disabled = on; $('ytCancel').hidden = !on; $('ytBar').hidden = !on; }
function ytShow(j) {
  const bar = $('ytBar'), p = j.progress;
  bar.classList.toggle('ind', p == null);
  bar.firstElementChild.style.width = p == null ? '' : (p * 100).toFixed(1) + '%';
  let t = YT_STAGE[j.state] || '처리 중이에요';
  if (j.state === 'queued' && j.ahead) t += ` (앞에 ${j.ahead}개)`;
  if (j.state === 'downloading') {
    if (ytKind === 'video') t = j.part > 1 ? '서버가 소리를 받는 중이에요' : '서버가 영상을 받는 중이에요';
    if (j.retried) t = t.replace('받는 중', '다시 받는 중');
    if (p != null) t += ` (${Math.round(p * 100)}%)`;
  }
  say('ytMsg', (j.title ? `${j.title}: ` : '') + t + '. 이 화면을 떠나도 서버는 계속 받아요.');
}
// 네트워크 오류를 사람이 읽을 말로 바꿔요. 브라우저는 서버가 꺼지면 'Failed to fetch'처럼 영어로만 알려 줘요.
function netMsg(e, slow = '서버 응답이 너무 늦어요. 잠시 뒤 다시 확인해 주세요.') {
  if (e && e.login) return e.message;
  if (e?.name === 'AbortError') return slow;
  if (e instanceof TypeError && /fetch|network|load failed/i.test(e.message)) return '서버와 연결이 끊겼어요. 인터넷이나 사내망에 붙어 있는지 확인하고 다시 받아 주세요. 계속되면 관리자에게 알려 주세요.';
  return e?.message || '알 수 없는 문제로 멈췄어요.';
}
async function ytFollow(id) {
  ytJob = id; ses.set(id); ytBusy(true);
  try {
    for (;;) {
      if (ytJob !== id) return;
      // 서버가 잠깐 끊겨도 바로 포기하지 않고 세 번까지 다시 물어봐요.
      let r;
      for (let tries = 0; ; tries++) {
        try { r = await fetchT(`${srvBase()}/api/jobs/${encodeURIComponent(id)}`, { headers: srvHeaders() }, 15000); break; }
        catch (e) { if (tries >= 3 || ytJob !== id) throw e; say('ytMsg', '서버와 연결이 잠깐 끊겨서 다시 확인하고 있어요.'); await sleep(2000); }
      }
      if (!r.ok) throw await apiErr(r);
      const j = await r.json();
      if (j.state === 'error') throw new Error(j.error || '받지 못했어요.');
      if (j.state === 'cancelled') { say('ytMsg', '취소했어요.'); break; }
      ytShow(j);
      if (j.state === 'done') {
        const f = loginCheck(await fetch(`${srvBase()}/api/jobs/${encodeURIComponent(id)}/file`, { headers: srvHeaders(), redirect: 'manual' }));
        if (!f.ok) throw await apiErr(f);
        const total = +f.headers.get('Content-Length') || j.size || 0;
        let name = f.headers.get('X-File-Name'); name = name ? decodeURIComponent(name) : (j.name || `youtube.${ytKind === 'video' ? 'mp4' : ytKind}`);
        const reader = f.body.getReader(), chunks = []; let got = 0;
        $('ytBar').classList.remove('ind');
        for (;;) {
          const { done, value } = await reader.read(); if (done) break;
          chunks.push(value); got += value.length;
          $('ytBar').firstElementChild.style.width = total ? (got / total * 100).toFixed(1) + '%' : '100%';
          say('ytMsg', `내 컴퓨터로 받는 중 ${kb(got)}${total ? ` / ${kb(total)}` : ''}`);
        }
        say('ytMsg', `${name} 파일(${kb(got)})이 준비됐어요.`, 'ok');
        await saveFile(name, new Blob(chunks));
        break;
      }
      await sleep(1500);
    }
  } catch (e) { if (ytJob === id) say('ytMsg', netMsg(e), 'err'); }
  if (ytJob === id) { ytJob = null; ses.set(''); ytBusy(false); }
}
$('ytGo').addEventListener('click', async () => {
  try {
    const url = checkUrl();
    const start = parseTime($('ytStart').value), end = parseTime($('ytEnd').value);
    if (start != null && end != null && end <= start) throw new Error('끝 시간이 시작 시간보다 뒤여야 해요.');
    const st = await checkServer(true);
    if (!st.ok) { say('ytMsg', st.why === 'artifact' ? '이 미리보기에서는 서버로 보낼 수 없어요. 팀에서 쓰는 툴킷 주소에서 받아 주세요.' : '서버에 연결되지 않았어요. 서버 연결 화면을 확인해 주세요.', 'err'); return; }
    const body = { url, kind: ytKind === 'video' ? 'video' : 'audio', height: +$('ytHeight').value, audio_format: ytKind === 'video' ? 'mp3' : ytKind, bitrate: +$('ytBitrate').value, start, end };
    ytBusy(true); $('ytBar').classList.add('ind'); say('ytMsg', '서버에 작업을 맡기고 있어요…');
    const r = await fetchT(srvBase() + '/api/jobs', { method: 'POST', headers: srvHeaders(true), body: JSON.stringify(body) }, 15000);
    if (!r.ok) throw await apiErr(r);
    const j = await r.json();
    ytFollow(j.id);
  } catch (e) { say('ytMsg', netMsg(e), 'err'); ytBusy(false); }
});
$('ytCancel').addEventListener('click', async () => {
  const id = ytJob; if (!id) return;
  ytJob = null; ses.set(''); ytBusy(false);
  try { await fetchT(`${srvBase()}/api/jobs/${encodeURIComponent(id)}`, { method: 'DELETE', headers: srvHeaders() }, 8000); } catch {}
  say('ytMsg', '취소했어요. 서버에 남은 파일도 지웠어요.');
});
// 새로 고쳤을 때 하던 작업이 있으면 이어서 봐요.
if (ses.get() && srvBase()) ytFollow(ses.get());

/* ====================== SERVER ====================== */
$('srvUrl').value = store.get('utk.srv'); $('srvToken').value = store.get('utk.tok');
function saveSrv(quiet) {
  const u = $('srvUrl').value.trim();
  if (u && !/^https?:\/\/[^\s]+$/i.test(u)) { say('srvMsg', '서버 주소는 http:// 또는 https://로 시작해야 해요. 관리자가 알려 준 주소를 그대로 넣어 주세요.', 'err'); return false; }
  store.set('utk.srv', u); store.set('utk.tok', $('srvToken').value.trim());
  if (!quiet) say('srvMsg', '이 브라우저에 저장했어요.', 'ok');
  return true;
}
$('srvSave').addEventListener('click', () => saveSrv());
if ($('srvUrl').value || $('srvToken').value) $('srvMore').open = true;
if (srvBase() && !isArtifact()) checkServer(true);
$('srvTest').addEventListener('click', async () => {
  if (!saveSrv(true)) return;
  if (!srvBase() && isArtifact()) { say('srvMsg', '미리보기 창은 바깥과 통신을 막아요. 팀에서 쓰는 툴킷 주소에서 확인해 주세요.', 'err'); return; }
  say('srvMsg', '확인하는 중이에요…');
  const st = await checkServer();
  say('srvMsg', st.ok ? '연결됐어요. 유튜브 받기를 쓸 수 있어요.' : $('ytSt').textContent + '. ' + $('ytStTxt').textContent, st.ok ? 'ok' : 'err');
});

/* ====================== 움직임과 반응 ======================
   팀 AI 툴킷처럼 화면이 살아 있게, 하지만 일을 방해하지 않게.
   움직임 줄이기 설정이면 모두 바로 바뀌어요. */
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
// 화면에 들어올 때 머리와 카드가 차례로 떠올라요.
function enter(v) {
  if (!v || reduce) return;
  const els = v.querySelectorAll('.intro .sin > *:not([hidden]), .ph, .callout, .bh, .utabs, .sub:not([hidden]) > .card, .sub:not([hidden]) > .drop, .ytgrid > *, .notice, .pipe > div, .res, .recent');
  els.forEach((e, i) => { e.classList.add('rv'); e.style.setProperty('--i', i); });
  v.classList.remove('enter'); void v.offsetWidth; v.classList.add('enter');
  clearTimeout(v._t); v._t = setTimeout(() => v.classList.remove('enter'), 1200);
}
// 카드와 분류 표지 위에서 커서를 따라 빛이 번져요.
document.addEventListener('pointermove', e => {
  const c = e.target.closest?.('.s-go, .obj, .jump a'); if (!c) return;
  const r = c.getBoundingClientRect();
  c.style.setProperty('--mx', (e.clientX - r.left) + 'px'); c.style.setProperty('--my', (e.clientY - r.top) + 'px');
}, { passive: true });
// 밑줄 탭과 버튼 묶음: 고른 자리로 표시가 미끄러져 가요.
function placeInk(tabs) {
  const a = tabs.querySelector('[aria-selected="true"]'); let ink = tabs.querySelector('.ink');
  if (!a || !a.offsetWidth) return;
  if (!ink) { ink = document.createElement('i'); ink.className = 'ink'; ink.setAttribute('aria-hidden', 'true'); tabs.append(ink); tabs.classList.add('has-ink'); ink.style.transition = 'none'; requestAnimationFrame(() => ink.style.transition = ''); }
  ink.style.width = a.offsetWidth + 'px'; ink.style.transform = `translateX(${a.offsetLeft}px)`;
}
function placeThumb(g) {
  const b = g.querySelector('[aria-pressed="true"]'); let th = g.querySelector('.thumb');
  // 아무것도 고르지 않았으면(예: 각도를 직접 적었을 때) 바탕을 숨겨요.
  if (!b) { if (th) th.style.opacity = '0'; return; }
  if (!b.offsetWidth) return;
  if (th) th.style.opacity = '';
  if (!th) { th = document.createElement('i'); th.className = 'thumb'; th.setAttribute('aria-hidden', 'true'); g.prepend(th); g.classList.add('has-thumb'); th.style.transition = 'none'; requestAnimationFrame(() => th.style.transition = ''); }
  th.style.width = b.offsetWidth + 'px'; th.style.height = b.offsetHeight + 'px'; th.style.top = b.offsetTop + 'px'; th.style.transform = `translateX(${b.offsetLeft}px)`;
}
const placeAll = () => { document.querySelectorAll('.utabs').forEach(placeInk); document.querySelectorAll('.pills').forEach(placeThumb); };
new MutationObserver(ms => { const seen = new Set(); for (const m of ms) { const g = m.target.closest('.utabs, .pills'); if (g && !seen.has(g)) { seen.add(g); requestAnimationFrame(() => g.matches('.utabs') ? placeInk(g) : placeThumb(g)); } } })
  .observe(document.body, { subtree: true, attributes: true, attributeFilter: ['aria-selected', 'aria-pressed', 'hidden'] });
addEventListener('resize', () => requestAnimationFrame(placeAll));
addEventListener('hashchange', () => requestAnimationFrame(placeAll));
document.fonts?.ready.then(placeAll);
// 순서를 바꾸면 줄과 쪽이 새 자리로 미끄러져 가요 (FLIP).
function flipFirst(box, sel, key) { if (reduce) return null; const m = new Map(); box.querySelectorAll(sel).forEach(e => m.set(e.dataset[key], e.getBoundingClientRect())); return m; }
function flipPlay(box, sel, key, before) {
  if (!before || !before.size) return;
  box.querySelectorAll(sel).forEach(e => {
    const was = before.get(e.dataset[key]); if (!was) { e.animate?.([{ opacity: 0, transform: 'scale(.96)' }, { opacity: 1, transform: 'none' }], { duration: 220, easing: 'ease-out' }); return; }
    const now = e.getBoundingClientRect(), dx = was.left - now.left, dy = was.top - now.top;
    if (dx || dy) e.animate?.([{ transform: `translate(${dx}px,${dy}px)` }, { transform: 'none' }], { duration: 300, easing: 'cubic-bezier(.32,.72,0,1)' });
  });
}
// 파일을 끌어오면 어느 화면에서든 놓을 곳이 크게 떠요. 도구 화면에서는 그 도구의 놓는 곳이 받아요.
{
  const ov = $('dropov'); let depth = 0;
  const hasFiles = e => [...(e.dataTransfer?.types || [])].includes('Files');
  const mine = () => !TOOL_VIEWS.includes(curTool);
  addEventListener('dragenter', e => { if (!hasFiles(e) || !mine()) return; depth++; ov.classList.add('on'); });
  addEventListener('dragleave', e => { if (!hasFiles(e) || !mine()) return; if (--depth <= 0) { depth = 0; ov.classList.remove('on'); } });
  addEventListener('dragover', e => { if (hasFiles(e) && mine()) e.preventDefault(); });
  addEventListener('drop', e => {
    if (!hasFiles(e) || !mine()) return; e.preventDefault(); depth = 0; ov.classList.remove('on');
    const files = [...e.dataTransfer.files]; if (!files.length) return;
    deskAdd(files);
  });
}
// ⌘K / Ctrl+K로도 찾기 칸에 가요.
addEventListener('keydown', e => { if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); openAll(); } });

/* ---------- start ---------- */
fillIcons();
renderRecent();
setKind('video');
renderMerge();
// more.js(더 붙은 도구)가 같이 쓰는 도우미
$('zoomPrev').addEventListener('click', () => zoomGo(-1));
$('zoomNext').addEventListener('click', () => zoomGo(1));
$('zoomClose').addEventListener('click', () => $('zoomDlg').close());
$('zoomDlg').addEventListener('keydown', e => { if (e.key === 'ArrowLeft') { e.preventDefault(); zoomGo(-1); } if (e.key === 'ArrowRight') { e.preventDefault(); zoomGo(1); } });
$('zoomDlg').addEventListener('click', e => { if (e.target === $('zoomDlg')) $('zoomDlg').close(); });
$('zoomDlg').addEventListener('close', () => { ZM.tok++; $('zoomBox').replaceChildren(); ZM.from?.focus?.(); });
/* ====================== 의견 보내기 ======================
   팀 서버(맥미니)에만 쌓여요. 보내는 것은 적은 글과 지금 화면 이름(#pdf-merge 같은 것)뿐이에요.
   올린 파일, 파일 이름, 만든 파일은 보내지 않아요. 서버는 누가 보냈는지 남기지 않아요. */
{
  const dlg = $('fbDlg'), txt = $('fbText'), MAX = 1000;
  const count = () => { const n = txt.value.trim().length; $('fbCount').textContent = `${n} / ${MAX}자`; $('fbSend').disabled = n < 2 || n > MAX; };
  const open = () => { say('fbMsg', ''); count(); if (!dlg.open) dlg.showModal(); setTimeout(() => txt.focus(), 30); };
  $('fbOpen').addEventListener('click', open); $('fbFoot').addEventListener('click', open);
  $('fbCancel').addEventListener('click', () => dlg.close());
  txt.addEventListener('input', count);
  $('fbForm').addEventListener('submit', async e => {
    e.preventDefault();
    const text = txt.value.trim(); if (text.length < 2) return;
    const base = srvBase();
    if (!base) { say('fbMsg', isArtifact() ? '미리보기 창에서는 의견을 보낼 수 없어요. 팀에서 쓰는 툴킷 주소에서 보내 주세요.' : '연결된 팀 서버가 없어서 보낼 수 없어요. 서버 연결 화면을 확인해 주세요.', 'err'); return; }
    const btn = $('fbSend'); btn.disabled = true; say('fbMsg', '보내는 중이에요…');
    try {
      const r = await fetchT(base + '/api/feedback', { method: 'POST', headers: srvHeaders(true), body: JSON.stringify({ text, page: (location.hash || '#home').split('?')[0].slice(0, 40) }) }, 10000);
      if (!r.ok) throw await apiErr(r);
      txt.value = ''; count(); say('fbMsg', '');
      dlg.close(); toast('의견을 보냈어요. 고마워요');
    } catch (err) {
      say('fbMsg', err.login || err.status ? err.message : err.name === 'AbortError' || err instanceof TypeError ? '팀 서버에 닿지 않아 보내지 못했어요. 적은 글은 그대로 있으니 잠시 뒤 다시 보내 주세요.' : err.message, 'err');
    } finally { count(); }
  });
}

// 처음부터 화면에 적힌 안내 글도 같은 규칙으로 문장마다 감싸요(글만 있는 칸만).
document.querySelectorAll('.fine, .lead, .lkwarn p, .callout > span, .s-note, .foot p').forEach(el => { if (el.childNodes.length && [...el.childNodes].every(n => n.nodeType === 3)) sentences(el, el.textContent.replace(/\s+/g, ' ').trim()); });
window.TK = { sentences, fontTrouble, zoomPage, $, esc, kb, sleep, toast, say, saveFile, readBytes, wasUnlocked, isPdf, isImg, pdfjs, renderPage, dropZone, baseName, fillIcons, placeAll, loadAny, I, R, MIME, route, srvBase, srvHeaders, fetchT, isArtifact };
route();
requestAnimationFrame(placeAll);
}
