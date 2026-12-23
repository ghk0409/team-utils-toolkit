/* 팀 유틸 툴킷 화면 코드 (재단 매트 작업대). PDF 처리는 pdfops.js(pdf-lib), 미리보기는 PDF.js(필요할 때만 CDN에서 불러와요). */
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
  play: sv('<path d="m9 7 8 5-8 5z" fill="currentColor"/>')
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
function addRecent(name, blob) { R.unshift({ name, blob, size: blob.size, at: new Date() }); if (R.length > 12) R.pop(); renderRecent(); }
function renderRecent() {
  const el = $('recent');
  if (!R.length) { el.innerHTML = '<p class="empty">아직 없어요. 합치거나 나눈 파일이 여기 쌓여서 다시 받을 수 있어요.</p>'; return; }
  el.innerHTML = R.map((r, i) => { const ext = r.name.split('.').pop().toLowerCase(); const cls = ext === 'pdf' || ext === 'zip' ? 'pdf' : 'yt'; return `<div class="rec"><span class="fi ${cls}">${ext === 'pdf' || ext === 'zip' ? I.doc : I.video}</span><div><b>${esc(r.name)}</b><span>${kb(r.size)}, ${r.at.toLocaleTimeString('ko-KR', { hour: 'numeric', minute: '2-digit' })}</span></div><button class="btn" data-rec="${i}">다시 받기</button></div>`; }).join('');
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

/* ---------- router ---------- */
const VIEWS = ['home', 'merge', 'split', 'pages', 'crop', 'youtube', 'server', 'ideas'];
const DOC_TOOLS = ['split', 'pages', 'crop'];
let curTool = 'home';
function route() {
  const h = location.hash.slice(1);
  const view = VIEWS.includes(h) ? h : 'home';
  curTool = view;
  for (const v of VIEWS) $('v-' + v).hidden = v !== view;
  document.querySelectorAll('#nav a[data-v]').forEach(a => a.dataset.v === view ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'));
  const da = $('docArea');
  if (DOC_TOOLS.includes(view)) { $('v-' + view).querySelector('[data-slot=doc]').append(da); da.hidden = false; }
  else da.hidden = true;
  if (view === 'pages') renderPages();
  if (view === 'crop') cropRender();
  if (view === 'split') splitPlan();
  if (view === 'youtube') checkServer();
  window.scrollTo({ top: 0 });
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
  L.innerHTML = M.items.map((it, i) => `
    <div class="mrow" draggable="true" data-id="${it.id}">
      <span class="grip" title="끌어서 순서 바꾸기">${I.grip}${i + 1}</span>
      <span class="nm"><span class="fi ${it.kind === 'pdf' ? 'pdf' : 'img'}">${it.kind === 'pdf' ? I.doc : I.img}</span><div><b>${esc(it.name)}</b><span>${it.bad ? `<span style="color:var(--err)">${esc(it.bad)}</span>` : it.kind === 'pdf' ? `${it.pages}쪽, ${kb(it.size)}` : `이미지 1쪽, ${kb(it.size)}`}</span></div></span>
      <span class="rng">${it.kind === 'pdf' && !it.bad ? `<label class="sr" for="rg${it.id}">${esc(it.name)} 넣을 쪽</label><input class="in" id="rg${it.id}" data-rg="${it.id}" placeholder="전체" value="${esc(it.range)}" autocomplete="off">` : ''}</span>
      <span class="btns">
        <button class="ib" data-mv="-1" data-id="${it.id}" aria-label="위로" ${i ? '' : 'disabled'}>${I.up}</button>
        <button class="ib" data-mv="1" data-id="${it.id}" aria-label="아래로" ${i < M.items.length - 1 ? '' : 'disabled'}>${I.down}</button>
        <button class="ib del" data-rm="${it.id}" aria-label="빼기">${I.x}</button>
      </span>
    </div>`).join('');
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
  const th = i => `<span class="th" data-pi="${i}"><i>${i + 1}</i></span>`;
  const pages = ps => ps.length <= 8 ? ps.map(th).join('') : ps.slice(0, 3).map(th).join('') + `<span class="th">+${ps.length - 5}</span>` + ps.slice(-2).map(th).join('');
  const shown = clusters.slice(0, 16);
  el.innerHTML = shown.map((c, k) => `${k && !c.off ? `<span class="cutmark" aria-hidden="true">${I.scissors}</span>` : ''}<div class="sg${c.off ? ' off' : ''}"><span class="lab">${esc(c.label)}</span><div class="pp">${pages(c.pages)}</div></div>`).join('') + (clusters.length > 16 ? `<div class="sg"><span class="lab">외 ${clusters.length - 16}개</span></div>` : '');
  const tok = ++ST.tok;
  (async () => {
    for (const t of el.querySelectorAll('.th[data-pi]')) {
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
    $('splitOut').innerHTML = `<div class="paper flush results"><div class="rhead"><b>나눈 파일 ${files.length}개</b>${files.length > 1 ? '<button class="btn pri" id="splitZip">ZIP으로 모두 받기</button>' : ''}</div>
      ${files.map((f, i) => `<div class="rec"><span class="fi pdf">${I.doc}</span><div><b>${esc(f.name)}</b><span>${f.pages.length}쪽, ${kb(f.bytes.length)}</span></div><button class="btn" data-dl="${i}">받기</button></div>`).join('')}</div>`;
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
  updPCount();
}
function updPCount() {
  const n = P.items.length, s = P.sel.size, d = P.items.filter(x => x.del).length;
  $('pCount').textContent = D.bytes ? `${n}쪽${s ? `, ${s}쪽 선택` : ''}${d ? `, ${d}쪽 뺌` : ''}` : '';
  document.querySelectorAll('#pTools [data-need]').forEach(b => b.disabled = !s);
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
let rsz; addEventListener('resize', () => { clearTimeout(rsz); rsz = setTimeout(() => { if (curTool === 'pages') P.items.forEach(it => { const el = P.nodes.get(it.k); el && fitThumb(el, it); }); if (curTool === 'crop') cropRender(); }, 150); });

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
    const cssW = Math.min(maxW, 520 * vp1.width / vp1.height);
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

/* ====================== HOME ====================== */
const TILES = [
  { h: 'merge', f: 'pdf', i: 'merge', t: '합치기', d: '여러 PDF와 이미지를 순서대로 한 파일로. 파일마다 필요한 쪽만 골라 넣어요.', w: '브라우저' },
  { h: 'split', f: 'pdf', i: 'split', t: '나누기', d: '범위로, 몇 쪽씩, 한 쪽씩. 원하는 쪽만 뽑아 한 파일로 모을 수도 있어요.', w: '브라우저' },
  { h: 'pages', f: 'pdf', i: 'pages', t: '페이지 편집', d: '미리보기를 보며 순서 바꾸기, 돌리기, 빼기. 되돌리기도 돼요.', w: '브라우저' },
  { h: 'crop', f: 'pdf', i: 'crop', t: '자르기', d: '여백이나 머리말을 잘라 내요. 미리보기 모서리를 끌어 맞춰요.', w: '브라우저' },
  { h: 'youtube', f: 'yt', i: 'video', t: '유튜브 영상 추출', d: '연구용 영상을 MP4로. 화질과 필요한 구간만 골라 받아요.', w: '사내 서버' },
  { h: 'youtube', f: 'yt', i: 'audio', t: '유튜브 오디오 추출', d: '강연과 인터뷰를 MP3, M4A, WAV로. 받아쓰기 전에 쓰기 좋아요.', w: '사내 서버', k: 'mp3' }
];
$('tiles').innerHTML = TILES.map(x => `<a class="trow" href="#${x.h}" ${x.k ? `data-k="${x.k}"` : ''}><span class="fi ${x.f}">${I[x.i]}</span><span><b>${x.t}</b><p>${x.d}</p></span><em>${x.w}</em></a>`).join('');
$('tiles').addEventListener('click', e => { const t = e.target.closest('.trow'); if (t && t.getAttribute('href') === '#youtube') setKind(t.dataset.k || 'video'); });
document.addEventListener('click', e => { const b = e.target.closest('[data-rec]'); if (b) { const r = R[+b.dataset.rec]; r && saveFile(r.name, r.blob, true); } });

let homeFile = null;
dropZone($('homeDrop'), $('homeFile'), async files => {
  const ok = files.filter(f => isPdf(f) || isImg(f));
  if (!ok.length) { toast('PDF, JPG, PNG만 넣을 수 있어요'); return; }
  if (ok.length > 1 || isImg(ok[0])) { await addToMerge(ok); location.hash = 'merge'; toast(`${ok.length}개 파일을 합치기에 넣었어요`); return; }
  homeFile = ok[0];
  $('homeChoose').hidden = false;
  $('homeChooseTxt').textContent = `${homeFile.name}로 무엇을 할까요?`;
  $('homeChips').innerHTML = [['pages', '페이지 편집'], ['split', '나누기'], ['crop', '자르기'], ['merge', '합치기에 넣기']].map(([h, t]) => `<button class="btn" data-go="${h}">${t}</button>`).join('');
});
$('homeChips').addEventListener('click', async e => {
  const b = e.target.closest('[data-go]'); if (!b || !homeFile) return;
  if (b.dataset.go === 'merge') await addToMerge([homeFile]); else await openDoc(homeFile);
  $('homeChoose').hidden = true; location.hash = b.dataset.go;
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
function setSt(cls, label, txt) { const s = $('ytSt'); s.className = 'st ' + cls; s.querySelector('span').textContent = label; $('ytStTxt').textContent = txt; }
async function fetchT(url, opt = {}, ms = 5000) {
  const ac = new AbortController(); const t = setTimeout(() => ac.abort(), ms);
  try { return await fetch(url, { ...opt, signal: ac.signal }); } finally { clearTimeout(t); }
}
async function checkServer(quiet) {
  const base = srvBase();
  if (!base) {
    ytOk = false;
    if (isArtifact()) setSt('na', '이 미리보기에서는 연결할 수 없어요', 'Claude 미리보기 창은 외부 서버와 통신을 막아요. 사내 서버에 툴킷을 같이 띄우면 그 주소에서 바로 동작해요. 지금은 예시 화면으로 흐름만 볼 수 있어요.');
    else setSt('bad', '서버 주소가 없어요', '서버 연결 화면에서 사내 서버 주소를 넣어 주세요.');
    return { ok: false, why: isArtifact() ? 'artifact' : 'nourl' };
  }
  setSt('', '서버 확인 중', base);
  try {
    const r = await fetchT(base + '/api/health', { headers: srvHeaders() }, 4000);
    if (!r.ok) throw new Error('HTTP ' + r.status);
    const j = await r.json();
    ytOk = true;
    setSt('on', '사내 서버에 연결됐어요', `yt-dlp ${j.yt_dlp || '?'}, ffmpeg ${j.ffmpeg ? '있음' : '없음 (설치가 필요해요)'}${j.token ? ', 토큰 사용 중' : ''}`);
    return { ok: true, j };
  } catch (e) {
    ytOk = false;
    if (isArtifact()) setSt('na', '이 미리보기에서는 연결할 수 없어요', 'Claude 미리보기 창은 외부 서버와 통신을 막아요. 같은 설정으로 사내 서버에 띄운 페이지에서는 동작해요.');
    else if (location.protocol === 'https:' && base.startsWith('http:')) setSt('bad', 'https 페이지에서 http 서버는 못 불러요', '서버에 https를 붙이거나, 페이지를 서버에서 같이 띄워 주세요.');
    else setSt('bad', '서버에 연결하지 못했어요', `${base} 주소가 맞는지, 서버가 켜져 있는지, 사내망(VPN)에 붙어 있는지 확인해 주세요.`);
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
$('ytDemo').addEventListener('click', () => {
  if (!$('ytUrl').value) $('ytUrl').value = 'https://www.youtube.com/watch?v=예시';
  showInfo({ title: 'UX 리서치 세미나: 인터뷰 결과를 정리하는 법 (예시)', channel: '예시 채널', duration: 3725, heights: [1080, 720, 480, 360] }, true);
  say('ytMsg', '예시 화면이에요. 사내 서버를 연결하면 실제 영상 정보가 이 자리에 나와요.');
});
$('ytGo').addEventListener('click', async () => {
  const b = $('ytGo'), bar = $('ytBar');
  try {
    const url = checkUrl();
    const start = parseTime($('ytStart').value), end = parseTime($('ytEnd').value);
    if (start != null && end != null && end <= start) throw new Error('끝 시간이 시작 시간보다 뒤여야 해요.');
    const st = await checkServer(true);
    if (!st.ok) { say('ytMsg', st.why === 'artifact' ? '이 미리보기에서는 서버로 보낼 수 없어요. 사내 서버에 띄운 툴킷에서 받아 주세요.' : '서버에 연결되지 않았어요. 서버 연결 화면을 확인해 주세요.', 'err'); return; }
    const body = { url, kind: ytKind === 'video' ? 'video' : 'audio', height: +$('ytHeight').value, audio_format: ytKind === 'video' ? 'mp3' : ytKind, bitrate: +$('ytBitrate').value, start, end };
    b.disabled = true; bar.hidden = false; bar.classList.add('ind'); bar.firstElementChild.style.width = '';
    say('ytMsg', '서버가 받아서 변환하는 중이에요. 영상 길이에 따라 몇 분 걸릴 수 있어요.');
    const r = await fetch(srvBase() + '/api/extract', { method: 'POST', headers: srvHeaders(true), body: JSON.stringify(body) });
    if (!r.ok) { const j = await r.json().catch(() => ({})); throw new Error(typeof j.detail === 'string' ? j.detail : '받지 못했어요.'); }
    const total = +r.headers.get('Content-Length') || 0;
    let name = r.headers.get('X-File-Name'); name = name ? decodeURIComponent(name) : `youtube.${ytKind === 'video' ? 'mp4' : ytKind}`;
    const reader = r.body.getReader(), chunks = []; let got = 0;
    bar.classList.remove('ind');
    for (;;) {
      const { done, value } = await reader.read(); if (done) break;
      chunks.push(value); got += value.length;
      bar.firstElementChild.style.width = total ? (got / total * 100).toFixed(1) + '%' : '100%';
      say('ytMsg', `내려받는 중 ${kb(got)}${total ? ` / ${kb(total)}` : ''}`);
    }
    say('ytMsg', `${name} 파일(${kb(got)})이 준비됐어요.`, 'ok');
    await saveFile(name, new Blob(chunks));
  } catch (e) { say('ytMsg', e.message, 'err'); }
  b.disabled = false; bar.hidden = true;
});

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

/* ====================== IDEAS ====================== */
const IDEAS = [
  { t: 'PDF를 이미지로', w: 'b', d: '쪽마다 PNG·JPG로 내보내기. 발표 자료나 메신저에 붙일 때 많이 찾아요.', h: '지금 쓰는 PDF.js로 바로 붙일 수 있어요.' },
  { t: '쪽 번호·워터마크', w: 'b', d: '"대외비", "초안" 같은 워터마크와 쪽 번호를 한 번에 넣어요.', h: 'pdf-lib에 글자 그리기만 더하면 돼요.' },
  { t: '개인정보 가리기', w: 'b', d: '주민번호·연락처 같은 부분을 검게 가리고, 가린 쪽을 이미지로 굳혀 원문이 남지 않게 해요.', h: '가리기만 하면 글자가 남아서, 굳히는 단계가 꼭 필요해요.' },
  { t: '이미지 크기·형식 바꾸기', w: 'b', d: '여러 장을 한 번에 줄이고 WebP·JPG로 바꿔요. 블로그·문서용 용량 줄이기.', h: '브라우저 캔버스로 충분해요.' },
  { t: 'QR 코드 만들기', w: 'b', d: '설문·행사 링크를 QR로. 로고를 가운데 넣는 옵션까지.', h: '작은 라이브러리 하나면 돼요.' },
  { t: '받아쓰기 (자막 만들기)', w: 's', d: '유튜브 오디오나 회의 녹음을 SRT 자막·텍스트로. 추출한 영상 분석과 바로 이어져요.', h: '같은 서버에 Whisper를 붙이는 방식. GPU가 있으면 빨라요.' },
  { t: 'PDF 용량 줄이기', w: 's', d: '스캔본처럼 무거운 PDF를 메일로 보낼 만한 크기로 줄여요.', h: 'Ghostscript를 서버에 더하면 돼요.' },
  { t: '글자 인식 (OCR)', w: 's', d: '스캔 PDF에 글자 층을 넣어 검색·복사가 되게 해요. 한국어도 돼요.', h: 'OCRmyPDF와 한국어 Tesseract를 서버에.' },
  { t: '문서를 PDF로', w: 's', d: 'Word·PowerPoint·Excel을 PDF로 바꿔요. HWP는 따로 확인이 필요해요.', h: 'LibreOffice를 서버에 두는 방식이에요.' },
  { t: '영상 자르기·GIF', w: 's', d: '받은 영상에서 장면만 잘라 MP4나 GIF로. 리포트에 넣을 짧은 클립용.', h: '서버의 ffmpeg를 그대로 써요.' }
];
$('ideas').innerHTML = IDEAS.map(x => `<div class="idea"><b>${x.t}</b><span class="k ${x.w}">${x.w === 'b' ? '브라우저' : '사내 서버'}</span><p>${x.d}</p><small>${x.h}</small></div>`).join('');

/* ---------- start ---------- */
fillIcons();
renderRecent();
setKind('video');
renderMerge();
route();
}
