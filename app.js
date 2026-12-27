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
  info: sv('<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8h.01"/>')
};
const fillIcons = (root = document) => root.querySelectorAll('[data-i]').forEach(e => { if (!e.firstChild) e.innerHTML = I[e.dataset.i] || ''; });

/* ---------- toast ---------- */
let toastT;
function toast(t) { const el = $('toast'); el.textContent = t; el.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => el.classList.remove('on'), 3200); }
const say = (id, t, kind = '') => { const el = $(id); el.textContent = t || ''; el.className = 'msg grow ' + kind; };

/* ---------- saving files ---------- */
let dlNs;
const dlReady = isArtifact() ? window.claude.use('downloads').then(n => (dlNs = n)).catch(() => (dlNs = null)) : Promise.resolve((dlNs = null));
const MIME = { pdf: 'application/pdf', zip: 'application/zip', mp4: 'video/mp4', mp3: 'audio/mpeg', m4a: 'audio/mp4', wav: 'audio/wav', webm: 'video/webm' };
const R = [];
function addRecent(name, blob) { R.unshift({ name, blob, size: blob.size, at: new Date() }); if (R.length > 12) R.pop(); renderRecent(); bump($('navFiles')); bump($('filesN')); const b = document.activeElement; if (b?.matches?.('.btn.pri')) bump(b, 'done'); }
const bump = (el, cls = 'bump') => { if (!el) return; el.classList.remove(cls); void el.offsetWidth; el.classList.add(cls); setTimeout(() => el.classList.remove(cls), 1000); };
function renderRecent() {
  const n = document.getElementById('filesN'); if (n) n.textContent = R.length || '';
  document.querySelectorAll('[data-recent]').forEach(el => {
    const lim = +el.dataset.recent || 99;
    if (!R.length) { el.innerHTML = '<p class="empty">아직 없어요. 이 창에서 도구로 만든 파일이 여기 쌓여서 다시 받을 수 있어요.</p>'; return; }
    el.innerHTML = R.slice(0, lim).map((r, i) => { const ext = r.name.split('.').pop().toLowerCase(); return `<div class="rec"><span class="ficon">${ext === 'pdf' || ext === 'zip' ? I.doc : I.video}</span><div><b>${esc(r.name)}</b><span>${kb(r.size)}, ${r.at.toLocaleTimeString('ko-KR', { hour: 'numeric', minute: '2-digit' })}</span></div><button class="btn ghost sm" data-rec="${i}">다시 받기</button></div>`; }).join('');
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
const readBytes = f => f.arrayBuffer().then(b => new Uint8Array(b));
const isPdf = f => /pdf$/i.test(f.type) || /\.pdf$/i.test(f.name);
const isImg = f => /^image\/(png|jpe?g)$/i.test(f.type) || /\.(png|jpe?g)$/i.test(f.name);

/* ---------- PDF.js (thumbnails, previews) ---------- */
const loadScript = src => new Promise((ok, no) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = () => no(new Error('라이브러리를 불러오지 못했어요')); document.head.append(s); });
const loadAny = async list => { let err; for (const u of list) { try { await loadScript(u); return u; } catch (e) { err = e; } } throw err; };
const PDFJS = ['https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/', 'https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/build/'];
let pdfjsP;
function pdfjs() {
  if (pdfjsP) return pdfjsP;
  pdfjsP = (async () => {
    const used = await loadAny(PDFJS.map(b => b + 'pdf.min.js'));
    const base = used.replace(/pdf\.min\.js$/, '');
    const lib = window.pdfjsLib;
    if (isArtifact()) {
      // 미리보기 창은 다른 주소의 Worker를 막아서, 같은 스레드에서 돌려요.
      await loadScript(base + 'pdf.worker.min.js');
    }
    lib.GlobalWorkerOptions.workerSrc = base + 'pdf.worker.min.js';
    return lib;
  })();
  pdfjsP.catch(() => { pdfjsP = null; });
  return pdfjsP;
}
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
const { CATS, TOOLS } = window.TOOLKIT;
const VIEWS = ['home', 'cat', 'search', 'files', 'pdf', 'youtube', 'settings'];
const TOOL_VIEWS = ['pdf', 'youtube'];
const ALIAS = { merge: 'pdf-merge', split: 'pdf-split', pages: 'pdf-pages', crop: 'pdf-crop', server: 'settings', ideas: 'home', all: 'home' };
let curTool = 'home', curCat = null, curSub = { pdf: 'merge', youtube: 'video' };
function route() {
  let h = location.hash.slice(1) || 'home';
  if (ALIAS[h]) h = ALIAS[h];
  const [tool, sub] = h.split(/-(.+)/);
  let view = VIEWS.includes(tool) ? tool : 'home';
  if (view === 'cat' && !CATS.some(c => c.id === sub)) view = 'home';
  curTool = view;
  for (const v of VIEWS) $('v-' + v).hidden = v !== view;
  const t = TOOLS.find(x => x.id === view);
  curCat = view === 'cat' ? sub : t ? t.cat : null;
  if (view === 'cat') renderCat(sub);
  if (view === 'search') renderSearch();
  if (view === 'pdf') showSub(sub && ['merge', 'split', 'pages', 'crop'].includes(sub) ? sub : curSub.pdf);
  if (view === 'youtube') { ytTab(sub === 'audio' || sub === 'video' ? sub : curSub.youtube); checkServer(); }
  renderNav();
  closeNav();
  enter($('v-' + view));
  const title = view === 'cat' ? catName(sub) : t ? t.name : { search: '찾기', files: '만든 파일', settings: '서버 연결' }[view];
  document.title = title ? `${title} · 팀 유틸 툴킷` : '팀 유틸 툴킷';
  if (view !== 'search') window.scrollTo({ top: 0 });
}
function showSub(s) {
  curSub.pdf = s;
  for (const x of ['merge', 'split', 'pages', 'crop']) $('t-' + x).hidden = x !== s;
  document.querySelectorAll('#pdfSubs a').forEach(a => a.setAttribute('aria-selected', a.dataset.s === s));
  $('docArea').hidden = s === 'merge';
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
    it.bytes = await readBytes(f);
    if (it.kind === 'pdf') { try { it.pages = await PdfOps.pageCount(it.bytes); } catch (e) { it.bad = e.message; } }
    M.items.push(it);
  }
  if (M.items.length && $('mergeName').value === '합친파일' && M.items[0]) $('mergeName').value = baseName(M.items[0].name) + '_합침';
  renderMerge();
}
function renderMerge() {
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
    const out = await PdfOps.merge(M.items.filter(x => !x.bad), { imageFit: $('mergeFit').value, title: $('mergeName').value });
    const name = baseName($('mergeName').value || '합친파일') + '.pdf';
    say('mergeMsg', `${name} 파일(${kb(out.length)})을 만들었어요.`, 'ok');
    await saveFile(name, out);
  } catch (e) { say('mergeMsg', e.message, 'err'); }
  b.disabled = false;
});

/* ====================== SHARED DOC ====================== */
const D = { name: '', bytes: null, pages: 0, pdf: null, v: 0 };
async function openDoc(f) {
  if (!isPdf(f)) { toast('PDF 파일만 열 수 있어요'); return; }
  const bytes = await readBytes(f);
  let pages;
  try { pages = await PdfOps.pageCount(bytes); } catch (e) { toast(e.message); return; }
  if (D.pdf) { try { D.pdf.destroy(); } catch {} }
  Object.assign(D, { name: f.name, bytes, pages, pdf: null, v: D.v + 1 });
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
  if (!ST.thumbs.has(i)) ST.thumbs.set(i, docPdf().then(pdf => renderPage(pdf, i, 46)).then(r => r.cv));
  return ST.thumbs.get(i);
}
function renderStrip(clusters) {
  const el = $('splitStrip');
  if (!clusters) { el.innerHTML = ''; return; }
  const th = i => `<span class="tn" data-pi="${i}"><i>${i + 1}</i></span>`;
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
    let files;
    if (splitMode === 'ranges' && $('splitJoin').checked) {
      const g = splitGroups(); const order = g.flatMap(x => x.pages).map(i => ({ i }));
      files = [{ name: `${base}_추출.pdf`, pages: order.map(o => o.i), bytes: await PdfOps.build(D.bytes, order) }];
    } else files = await PdfOps.split(D.bytes, splitMode, splitMode === 'every' ? $('splitEvery').value : $('splitRange').value, base);
    S.files = files;
    $('splitOut').innerHTML = `<div class="card list"><div class="rhead"><b>나눈 파일 ${files.length}개</b>${files.length > 1 ? '<button class="btn pri sm" id="splitZip">ZIP으로 모두 받기</button>' : ''}</div>
      ${files.map((f, i) => `<div class="rec"><span class="ficon">${I.doc}</span><div><b>${esc(f.name)}</b><span>${f.pages.length}쪽, ${kb(f.bytes.length)}</span></div><button class="btn ghost sm" data-dl="${i}">받기</button></div>`).join('')}</div>`;
    say('splitMsg', `파일 ${files.length}개를 만들었어요.`, 'ok');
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
    <div class="acts"><button data-pa="rotl" aria-label="왼쪽으로 돌리기">${I.rotl}</button><button data-pa="rotr" aria-label="오른쪽으로 돌리기">${I.rotr}</button><button class="del" data-pa="del" aria-label="삭제">${I.trash}</button></div>`;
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
    const r = await renderPage(pdf, it.i, 150);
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
$('pGrid').addEventListener('click', e => {
  const el = e.target.closest('.pg'); if (!el) return;
  const k = +el.dataset.k, it = P.items.find(x => x.k === k);
  const act = e.target.closest('[data-pa]');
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
    const out = await PdfOps.build(D.bytes, list.map(x => ({ i: x.i, rot: x.rot })));
    const name = baseName($('pName').value || baseName(D.name) + '_편집') + (onlySel ? '_선택' : '') + '.pdf';
    say('pMsg', `${list.length}쪽짜리 파일(${kb(out.length)})을 만들었어요.`, 'ok');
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
$('cropGo').addEventListener('click', async () => {
  if (!needDoc('cropMsg')) return;
  const sc = $('cropScope').value;
  let pages = [];
  try {
    if (sc === 'this') pages = [C.i];
    if (sc === 'range') pages = PdfOps.parseRanges($('cropRange').value, D.pages).flatMap(g => g.pages);
    const b = $('cropGo'); b.disabled = true; say('cropMsg', '자르는 중이에요…');
    const out = await PdfOps.crop(D.bytes, cm(), C.unit, pages);
    const name = baseName(D.name) + '_자름.pdf';
    say('cropMsg', `${sc === 'all' ? D.pages : pages.length}쪽을 잘랐어요 (${kb(out.length)}).`, 'ok');
    await saveFile(name, out);
    b.disabled = false;
  } catch (e) { say('cropMsg', e.message, 'err'); $('cropGo').disabled = false; }
});

/* ====================== 사이드바, 홈, 분류, 찾기 ======================
   사이드바가 도구 수에 버티는 방법
   1) 쓸 수 있는 도구만 나와요. 준비 중인 도구는 분류 화면에만 있어요.
   2) 분류는 접고 펼 수 있어요. 지금 보는 분류는 늘 펼치고, 나머지는 사용자가 정한 대로 기억해요.
      처음 열 때는 도구가 NAV_OPEN_ALL개 이하면 모두 펼치고, 넘으면 모두 접어요.
   3) 펼친 분류도 NAV_MAX개까지만 보이고, 나머지는 '모두 보기'로 분류 화면에 가요.
   4) 자주 쓰는 도구는 즐겨찾기로 맨 위에 올려요.
   5) 찾기는 도구뿐 아니라 '합치기', 'mp3' 같은 세부 기능까지 찾아요. */
const NAV_MAX = 5, NAV_OPEN_ALL = 8;
const catName = id => CATS.find(c => c.id === id)?.name || '';
const catOf = id => CATS.find(c => c.id === id) || CATS[0];
const readyOf = cat => TOOLS.filter(t => t.cat === cat && t.status === 'ready');
const soonOf = cat => TOOLS.filter(t => t.cat === cat && t.status !== 'ready');
const cico = (cat, icon) => `<span class="cico cat-${esc(cat)}">${I[icon || catOf(cat).icon] || I.doc}</span>`;
const subHref = (t, sid) => `#${t.id}-${sid}`;
const ACTIONS = () => TOOLS.filter(t => t.status === 'ready').flatMap(t => (t.subs || [[null, t.name, t.desc, t.name]]).map(([sid, tab, d, act]) => ({ tool: t, sid, title: act || tab, desc: d || '', href: sid ? subHref(t, sid) : '#' + t.id })));
const jget = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
const jset = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };
let favs = jget('utk.fav', []).filter(id => TOOLS.some(t => t.id === id && t.status === 'ready'));
let openCats = jget('utk.open', null);
if (!Array.isArray(openCats)) openCats = TOOLS.filter(t => t.status === 'ready').length <= NAV_OPEN_ALL ? CATS.map(c => c.id) : [];
function renderNav() {
  const here = location.hash.slice(1) || 'home';
  const cur = (href) => { const h = href.slice(1); return h === here || (curTool !== 'cat' && TOOL_VIEWS.includes(curTool) && h === curTool) ? ' aria-current="page"' : ''; };
  $('navFav').innerHTML = favs.length ? `<p class="sh">즐겨찾기</p>` + favs.map(id => { const t = TOOLS.find(x => x.id === id); return `<a class="sl" href="#${t.id}"${cur('#' + t.id)}>${cico(t.cat, t.icon)}${esc(t.name)}</a>`; }).join('') : '';
  $('navTree').innerHTML = CATS.map(c => {
    const r = readyOf(c.id), open = c.id === curCat || openCats.includes(c.id);
    const tree = `<div class="treew" data-open="${open}"${open ? '' : ' inert'}><div><div class="tree" id="tree-${c.id}">${r.length ? r.slice(0, NAV_MAX).map(t => `<a class="sl" href="#${t.id}"${cur('#' + t.id)}>${esc(t.name)}</a>`).join('') + (r.length > NAV_MAX ? `<a class="sl more" href="#cat-${c.id}">${r.length - NAV_MAX}개 더 보기</a>` : '') : `<a class="sl more" href="#cat-${c.id}">준비 중인 도구 ${soonOf(c.id).length}개</a>`}</div></div></div>`;
    return `<div class="crow"><button class="tw" data-tw="${c.id}" aria-expanded="${open}" aria-controls="tree-${c.id}" aria-label="${esc(c.name)} ${open ? '접기' : '펼치기'}">${I.chev}</button><a class="sl" href="#cat-${c.id}"${cur('#cat-' + c.id)}>${cico(c.id)}${esc(c.name)}<span class="n">${r.length || ''}</span></a></div>${tree}`;
  }).join('');
  document.querySelectorAll('.nav [data-nav]').forEach(a => a.dataset.nav === here ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'));
  document.querySelectorAll('[data-star]').forEach(b => { const on = favs.includes(b.dataset.star); b.setAttribute('aria-pressed', on); b.lastChild.textContent = on ? '즐겨찾기 됨' : '즐겨찾기'; });
}
$('navTree').addEventListener('click', e => {
  const b = e.target.closest('[data-tw]'); if (!b) return;
  const id = b.dataset.tw, open = b.getAttribute('aria-expanded') === 'true';
  openCats = open ? openCats.filter(x => x !== id) : [...new Set([...openCats, id])];
  if (open && id === curCat) curCat = null; // 지금 분류도 접을 수 있게
  jset('utk.open', openCats);
  // 다시 그리지 않고 그 자리에서 접고 펴서, 부드럽게 열리고 닫혀요.
  const w = b.closest('.crow').nextElementSibling;
  b.setAttribute('aria-expanded', !open); b.setAttribute('aria-label', `${catName(id)} ${open ? '펼치기' : '접기'}`);
  w.dataset.open = !open; w.toggleAttribute('inert', open);
});
document.addEventListener('click', e => {
  const b = e.target.closest('[data-star]'); if (!b) return;
  const id = b.dataset.star;
  favs = favs.includes(id) ? favs.filter(x => x !== id) : [...favs, id];
  jset('utk.fav', favs); renderNav(); renderHome();
  toast(favs.includes(id) ? '왼쪽 목록 맨 위에 올렸어요' : '즐겨찾기에서 뺐어요');
});
// 좁은 화면: 사이드바를 서랍처럼 열고 닫아요.
function openNav(focusSearch) { $('nav').classList.add('open'); $('scrim').classList.add('on'); $('navOpen').setAttribute('aria-expanded', 'true'); (focusSearch ? $('q') : $('nav').querySelector('a,button'))?.focus(); }
function closeNav() { if (!$('nav').classList.contains('open')) return; $('nav').classList.remove('open'); $('scrim').classList.remove('on'); $('navOpen').setAttribute('aria-expanded', 'false'); }
$('navOpen').addEventListener('click', () => openNav());
$('navFind').addEventListener('click', () => openNav(true));
$('scrim').addEventListener('click', closeNav);
addEventListener('keydown', e => { if (e.key === 'Escape') closeNav(); });

function renderHome() {
  const acts = ACTIONS();
  const pinned = acts.filter(a => favs.includes(a.tool.id));
  const list = [...pinned, ...acts.filter(a => !pinned.includes(a))].slice(0, 6);
  $('homeQa').innerHTML = list.map(a => `<a class="cat-${esc(a.tool.cat)}" href="${a.href}">${cico(a.tool.cat, a.tool.icon)}<span><b>${esc(a.title)}</b><small>${esc(a.desc)}</small></span></a>`).join('');
  $('homeCats').innerHTML = CATS.map(c => { const r = readyOf(c.id).length, n = soonOf(c.id).length; return `<a class="cat-${c.id}" href="#cat-${c.id}">${cico(c.id)}<span><b>${esc(c.name)}</b><small>${r ? `쓸 수 있는 도구 ${r}개` : '곧 추가돼요'}${n ? `, 준비 중 ${n}개` : ''}</small></span></a>`; }).join('');
}
function renderCat(id) {
  const c = catOf(id), r = readyOf(c.id), n = soonOf(c.id);
  // 분류 화면의 '바로 하기'는 세부 기능이 여러 개인 도구의 기능만, 6개까지 보여요. 나머지는 아래 도구 카드로 가요.
  const acts = ACTIONS().filter(a => a.tool.cat === c.id && a.tool.subs?.length > 1).slice(0, 6);
  $('catPage').innerHTML = `<div class="cat-${esc(c.id)}">
    <div class="page"><nav class="crumb" aria-label="위치"><a href="#home">홈</a>${I.chev}<b>${esc(c.name)}</b></nav></div>
    <div class="cover" aria-hidden="true"></div>
    <div class="page"><div class="ph"><span class="pico">${I[c.icon] || I.doc}</span><h1>${esc(c.name)}</h1><p class="lead">${esc(c.lead || '')}</p>
    ${c.note ? `<div class="callout">${c.id === 'media' ? I.server : I.lock}<span>${esc(c.note)}</span></div>` : ''}</div>
    ${acts.length > 1 ? `<section class="block"><div class="bh"><h2>바로 하기</h2></div><div class="qa">${acts.map(a => `<a class="cat-${esc(c.id)}" href="${a.href}">${cico(c.id, a.tool.icon)}<span><b>${esc(a.title)}</b><small>${esc(a.desc)}</small></span></a>`).join('')}</div></section>` : ''}
    <section class="block"><div class="bh"><h2>쓸 수 있는 도구</h2><span class="count">${r.length}개</span></div>
    ${r.length ? `<div class="gal">${r.map(t => `<a class="gcard" href="#${t.id}"><div class="cv">${I[t.icon] || I.doc}</div><div class="cb"><b>${esc(t.name)}</b><p>${esc(t.desc)}</p><div class="props"><span class="pill ${t.where === 'browser' ? 'ok' : 'srv'}">${t.where === 'browser' ? '브라우저에서 처리' : '사내 서버에서 처리'}</span>${(t.subs || []).map(x => `<span class="pill">${esc(x[1])}</span>`).join('')}</div></div></a>`).join('')}</div>` : '<p class="empty">아직 쓸 수 있는 도구가 없어요. 아래 도구가 준비되고 있어요.</p>'}</section>
    ${n.length ? `<section class="block"><div class="bh"><h2>준비 중</h2><span class="count">${n.length}개</span></div><div class="soonl">${n.map(t => `<div><span>${esc(t.name)}<small>${esc(t.desc)}</small></span></div>`).join('')}</div></section>` : ''}
  </div></div>`;
}
let searchSel = 0;
function searchHits(q) {
  q = q.trim().toLowerCase(); if (!q) return { acts: [], tools: [] };
  const words = q.split(/\s+/);
  const has = txt => { txt = txt.toLowerCase(); return words.every(w => txt.includes(w)); };
  // 할 일 이름·설명에 바로 맞는 것을 먼저, 도구의 다른 이름(keys)으로만 맞는 것을 뒤에 둬요.
  const acts = ACTIONS().map(a => ({ a, s: has(a.title + ' ' + a.desc) ? 2 : has([a.title, a.desc, a.tool.name, a.tool.keys, catName(a.tool.cat)].join(' ')) ? 1 : 0 }))
    .filter(x => x.s).sort((x, y) => y.s - x.s).map(x => x.a);
  const tools = TOOLS.filter(t => has([t.name, t.desc, t.keys, catName(t.cat), ...(t.subs || []).map(x => x[1] + ' ' + (x[3] || ''))].join(' ')))
    .sort((a, b) => (a.status === 'ready' ? 0 : 1) - (b.status === 'ready' ? 0 : 1));
  return { acts, tools };
}
function renderSearch() {
  const raw = $('q').value.trim(), { acts, tools } = searchHits(raw);
  $('searchTitle').textContent = raw ? `"${raw}" 찾기` : '찾기';
  $('searchLead').textContent = !raw ? '왼쪽 위 찾기 칸에 할 일이나 도구 이름을 적어 보세요. 예: 합치기, mp3, 워터마크' : acts.length + tools.length ? `할 일 ${acts.length}개, 도구 ${tools.length}개를 찾았어요. Enter를 누르면 첫 번째로 가요.` : '찾는 도구가 없어요. 다른 말로 찾아보세요.';
  const row = (href, cat, icon, title, sub, go, soon) => soon ? `<div class="res soon">${cico(cat, icon)}<span><b>${esc(title)}</b><small>${esc(sub)}</small></span><span class="go">준비 중</span></div>` : `<a class="res" href="${href}">${cico(cat, icon)}<span><b>${esc(title)}</b><small>${esc(sub)}</small></span><span class="go">${esc(go)}</span></a>`;
  $('searchOut').innerHTML = (acts.length ? `<div class="bh"><h2>할 일</h2></div>` + acts.map(a => row(a.href, a.tool.cat, a.tool.icon, a.title, a.desc, a.tool.name)).join('') : '') +
    (tools.length ? `<div class="bh" style="margin-top:28px"><h2>도구</h2></div>` + tools.map(t => row('#' + t.id, t.cat, t.icon, t.name, t.desc, catName(t.cat), t.status !== 'ready')).join('') : '');
  searchSel = 0; markSel();
}
const markSel = () => { const L = [...$('searchOut').querySelectorAll('a.res')]; L.forEach((a, i) => a.classList.toggle('on', i === searchSel)); return L; };
$('q').addEventListener('input', () => {
  if ($('q').value.trim()) { if (curTool !== 'search') location.hash = 'search'; else renderSearch(); }
  else if (curTool === 'search') renderSearch();
});
$('q').addEventListener('keydown', e => {
  const L = markSel();
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); searchSel = Math.max(0, Math.min(L.length - 1, searchSel + (e.key === 'ArrowDown' ? 1 : -1))); markSel(); }
  if (e.key === 'Enter') { const a = L[searchSel]; if (a) { location.hash = a.getAttribute('href').slice(1); $('q').blur(); } }
});
addEventListener('keydown', e => { if (e.key === '/' && !/input|select|textarea/i.test(document.activeElement?.tagName)) { e.preventDefault(); if (matchMedia('(max-width:860px)').matches) openNav(true); else $('q').focus(); } });
document.addEventListener('click', e => { const b = e.target.closest('[data-rec]'); if (b) { const r = R[+b.dataset.rec]; r && saveFile(r.name, r.blob, true); } });

let homeFile = null;
dropZone($('homeDrop'), $('homeFile'), files => homeFiles(files));
async function homeFiles(files) {
  const ok = files.filter(f => isPdf(f) || isImg(f));
  if (!ok.length) { toast('PDF, JPG, PNG만 넣을 수 있어요'); return; }
  if (ok.length > 1 || isImg(ok[0])) { await addToMerge(ok); location.hash = 'pdf-merge'; toast(`${ok.length}개 파일을 합치기에 넣었어요`); return; }
  homeFile = ok[0];
  $('homeChoose').hidden = false;
  $('homeChooseTxt').textContent = `${homeFile.name}로 무엇을 할까요?`;
  $('homeChips').innerHTML = [['pages', '페이지 편집'], ['split', '나누기'], ['crop', '자르기'], ['merge', '합치기에 넣기']].map(([h, t]) => `<button class="btn ghost sm" data-go="${h}">${t}</button>`).join('');

  $('homeChoose').scrollIntoView({ block: 'nearest', behavior: reduce ? 'auto' : 'smooth' });
}
$('homeChips').addEventListener('click', async e => {
  const b = e.target.closest('[data-go]'); if (!b || !homeFile) return;
  if (b.dataset.go === 'merge') await addToMerge([homeFile]); else await openDoc(homeFile);
  $('homeChoose').hidden = true; location.hash = 'pdf-' + b.dataset.go;
});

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
  $('ytKindF').hidden = t === 'video';
  if (t === 'video') setKind('video'); else if (ytKind === 'video') setKind('mp3');
}
function setSt(cls, label, txt) { const s = $('ytSt'); s.className = 'st ' + cls; s.querySelector('span').textContent = label; $('ytStTxt').textContent = txt; }
async function fetchT(url, opt = {}, ms = 5000) {
  const ac = new AbortController(); const t = setTimeout(() => ac.abort(), ms);
  try { return await fetch(url, { ...opt, signal: ac.signal }); } finally { clearTimeout(t); }
}
async function checkServer(quiet) {
  const base = srvBase();
  if (!base) {
    ytOk = false;
    if (isArtifact()) setSt('na', '이 미리보기에서는 서버에 연결할 수 없어요', 'Claude 미리보기 창은 외부 서버와 통신을 막아요. 사내 서버를 띄운 주소(예: http://서버주소:8787)에서 이 페이지를 열면 바로 돼요. 여기서는 예시 화면으로 흐름만 볼 수 있어요.');
    else setSt('bad', '연결할 서버가 아직 없어요', '사내 서버를 띄운 주소에서 이 페이지를 열거나, 서버 연결 화면에 서버 주소를 넣어 주세요. 띄우는 방법도 서버 연결 화면에 있어요.');
    return { ok: false, why: isArtifact() ? 'artifact' : 'nourl' };
  }
  setSt('', '서버를 확인하고 있어요', base);
  try {
    const r = await fetchT(base + '/api/health', { headers: srvHeaders() }, 4000);
    if (r.status === 401) { ytOk = false; setSt('bad', '토큰이 맞지 않아요', '서버 연결 화면에서 서버에 정한 토큰(TOOLKIT_TOKEN)을 넣어 주세요.'); return { ok: false, why: 'token' }; }
    if (!r.ok) throw new Error('HTTP ' + r.status);
    const j = await r.json();
    ytOk = true;
    const miss = [!j.ffmpeg && 'ffmpeg', j.deno === false && 'deno'].filter(Boolean);
    if (miss.length) setSt('na', `서버는 켜졌지만 ${miss.join('와 ')}가 없어요`, `${miss.includes('deno') ? 'deno가 없으면 유튜브 받기가 일부 막혀요. ' : ''}${miss.includes('ffmpeg') ? 'ffmpeg가 없으면 MP3 변환을 못 해요. ' : ''}Docker로 띄우면 둘 다 들어 있어요. yt-dlp ${j.yt_dlp || '?'}`);
    else setSt('on', '사내 서버에 연결됐어요', `yt-dlp ${j.yt_dlp || '?'}, ffmpeg와 deno 준비됨${j.token ? ', 토큰 사용 중' : ''}. 받기가 자꾸 실패하면 yt-dlp를 올려 주세요.`);
    return { ok: true, j };
  } catch (e) {
    ytOk = false;
    if (isArtifact()) setSt('na', '이 미리보기에서는 서버에 연결할 수 없어요', 'Claude 미리보기 창은 외부 서버와 통신을 막아요. 같은 설정으로 사내 서버에 띄운 페이지에서는 돼요.');
    else if (location.protocol === 'https:' && base.startsWith('http:')) setSt('bad', 'https 페이지에서는 http 서버를 부를 수 없어요', '서버를 띄운 주소(http://서버주소:8787)에서 이 페이지를 열거나, 서버에 https를 붙여 주세요.');
    else setSt('bad', '서버에 연결하지 못했어요', `${base}에서 응답이 없어요. 서버가 켜져 있는지(docker compose ps), 주소와 포트가 맞는지, 사내망(VPN)에 붙어 있는지 확인해 주세요.`);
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
    showInfo(j); say('ytMsg', j.live ? '생방송은 받을 수 없어요.' : '형식을 고르고 받아 주세요.', j.live ? 'err' : '');
  } catch (e) { say('ytMsg', e.name === 'AbortError' ? '서버 응답이 너무 늦어요.' : e.message, 'err'); }
});
$('ytRe').addEventListener('click', () => checkServer());
$('ytDemo').addEventListener('click', () => {
  if (!$('ytUrl').value) $('ytUrl').value = 'https://www.youtube.com/watch?v=예시';
  showInfo({ title: 'UX 리서치 세미나: 인터뷰 결과를 정리하는 법 (예시)', channel: '예시 채널', duration: 3725, heights: [1080, 720, 480, 360] }, true);
  say('ytMsg', '예시 화면이에요. 사내 서버를 연결하면 실제 영상 정보가 이 자리에 나와요.');
});
/* 받기는 작업으로 나눠서 해요: 시작 → 진행 상황 묻기 → 다 되면 파일 받기.
   Cloudflare를 거치면 응답 없이 125초가 지날 때 연결이 끊겨서, 긴 영상도 끊기지 않게 하려는 거예요.
   작업 번호는 이 탭에만 기억해서, 새로 고쳐도 이어서 볼 수 있어요. */
const YT_STAGE = { queued: '차례를 기다리고 있어요', probing: '영상 정보를 확인하고 있어요', downloading: '서버가 받는 중이에요', retrying: '유튜브가 잠깐 거절해서 새 주소로 다시 받을게요', converting: '파일로 바꾸는 중이에요', done: '준비됐어요' };
const ses = { get: () => { try { return sessionStorage.getItem('utk.job') || ''; } catch { return ''; } }, set: v => { try { v ? sessionStorage.setItem('utk.job', v) : sessionStorage.removeItem('utk.job'); } catch {} } };
let ytJob = null;
const apiErr = async r => { const j = await r.json().catch(() => ({})); return new Error(typeof j.detail === 'string' ? j.detail : `서버가 ${r.status} 오류를 돌려줬어요.`); };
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
async function ytFollow(id) {
  ytJob = id; ses.set(id); ytBusy(true);
  try {
    for (;;) {
      if (ytJob !== id) return;
      const r = await fetchT(`${srvBase()}/api/jobs/${encodeURIComponent(id)}`, { headers: srvHeaders() }, 15000);
      if (!r.ok) throw await apiErr(r);
      const j = await r.json();
      if (j.state === 'error') throw new Error(j.error || '받지 못했어요.');
      if (j.state === 'cancelled') { say('ytMsg', '취소했어요.'); break; }
      ytShow(j);
      if (j.state === 'done') {
        const f = await fetch(`${srvBase()}/api/jobs/${encodeURIComponent(id)}/file`, { headers: srvHeaders() });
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
  } catch (e) { if (ytJob === id) say('ytMsg', e.name === 'AbortError' ? '서버 응답이 너무 늦어요. 잠시 뒤 다시 확인해 주세요.' : e.message, 'err'); }
  if (ytJob === id) { ytJob = null; ses.set(''); ytBusy(false); }
}
$('ytGo').addEventListener('click', async () => {
  try {
    const url = checkUrl();
    const start = parseTime($('ytStart').value), end = parseTime($('ytEnd').value);
    if (start != null && end != null && end <= start) throw new Error('끝 시간이 시작 시간보다 뒤여야 해요.');
    const st = await checkServer(true);
    if (!st.ok) { say('ytMsg', st.why === 'artifact' ? '이 미리보기에서는 서버로 보낼 수 없어요. 사내 서버에 띄운 툴킷에서 받아 주세요.' : '서버에 연결되지 않았어요. 서버 연결 화면을 확인해 주세요.', 'err'); return; }
    const body = { url, kind: ytKind === 'video' ? 'video' : 'audio', height: +$('ytHeight').value, audio_format: ytKind === 'video' ? 'mp3' : ytKind, bitrate: +$('ytBitrate').value, start, end };
    ytBusy(true); $('ytBar').classList.add('ind'); say('ytMsg', '서버에 작업을 맡기고 있어요…');
    const r = await fetchT(srvBase() + '/api/jobs', { method: 'POST', headers: srvHeaders(true), body: JSON.stringify(body) }, 15000);
    if (!r.ok) throw await apiErr(r);
    const j = await r.json();
    ytFollow(j.id);
  } catch (e) { say('ytMsg', e.message, 'err'); ytBusy(false); }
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
$('srvSave').addEventListener('click', () => {
  const u = $('srvUrl').value.trim();
  if (u && !/^https?:\/\/[^\s]+$/i.test(u)) { say('srvMsg', 'http:// 또는 https://로 시작하는 주소를 넣어 주세요.', 'err'); return; }
  store.set('utk.srv', u); store.set('utk.tok', $('srvToken').value.trim());
  say('srvMsg', '이 브라우저에 저장했어요.', 'ok');
});
$('srvTest').addEventListener('click', async () => {
  $('srvSave').click();
  if (!srvBase() && isArtifact()) { say('srvMsg', '미리보기 창은 외부 서버와 통신을 막아요. 사내 서버에 띄운 페이지에서 확인해 주세요.', 'err'); return; }
  say('srvMsg', '확인하는 중이에요…');
  const st = await checkServer();
  say('srvMsg', st.ok ? `연결됐어요. yt-dlp ${st.j.yt_dlp}` : $('ytSt').textContent + '. ' + $('ytStTxt').textContent, st.ok ? 'ok' : 'err');
});
document.addEventListener('click', async e => {
  const b = e.target.closest('.cpy'); if (!b) return;
  const txt = $(b.dataset.c).textContent;
  try { await navigator.clipboard.writeText(txt); b.textContent = '복사됨'; b.classList.add('done'); }
  catch { const r = document.createRange(); r.selectNodeContents($(b.dataset.c)); const s = getSelection(); s.removeAllRanges(); s.addRange(r); b.textContent = '선택됨'; }
  setTimeout(() => { b.textContent = '복사'; b.classList.remove('done'); }, 1600);
});

/* ====================== 움직임과 반응 ======================
   팀 AI 툴킷처럼 화면이 살아 있게, 하지만 일을 방해하지 않게.
   움직임 줄이기 설정이면 모두 바로 바뀌어요. */
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
// 화면에 들어올 때 머리와 카드가 차례로 떠올라요.
function enter(v) {
  if (!v || reduce) return;
  const els = v.querySelectorAll('.ph, .callout, .hdrop, .bh, .qa > a, .gal > a, .soonl > div, .utabs, .sub:not([hidden]) > .card, .sub:not([hidden]) > .drop, .ytgrid > *, .notice, .pipe > div, .res, .recent');
  els.forEach((e, i) => { e.classList.add('rv'); e.style.setProperty('--i', i); });
  v.classList.remove('enter'); void v.offsetWidth; v.classList.add('enter');
  clearTimeout(v._t); v._t = setTimeout(() => v.classList.remove('enter'), 1200);
}
// 카드와 분류 표지 위에서 커서를 따라 빛이 번져요.
document.addEventListener('pointermove', e => {
  const c = e.target.closest?.('.qa a, .gcard, .cover'); if (!c) return;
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
  if (!b || !b.offsetWidth) return;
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
    if (curTool !== 'home') location.hash = 'home';
    homeFiles(files);
  });
}
// ⌘K / Ctrl+K로도 찾기 칸에 가요.
addEventListener('keydown', e => { if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); if (matchMedia('(max-width:860px)').matches) openNav(true); else { $('q').focus(); $('q').select(); } } });

/* ---------- start ---------- */
fillIcons();
renderHome();
renderRecent();
setKind('video');
renderMerge();
route();
requestAnimationFrame(placeAll);
}
