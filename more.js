/* 더 붙은 도구: PDF를 그림으로, 사진 바꾸기, 쪽 번호·워터마크, QR 코드, 개인정보 가리기.
   모두 이 브라우저 안에서만 처리하고 파일이나 넣은 글자를 밖으로 보내지 않아요.
   app.js의 도우미($, toast, say, saveFile, pdfjs, renderPage, dropZone, PdfOps 등)를 그대로 써요. */
(function () {
  'use strict';
  const { $, esc, kb, toast, say, saveFile, readBytes, isPdf, dropZone, baseName, fillIcons, placeAll, loadAny, pdfjs, renderPage } = window.TK;
  const PdfOps = window.PdfOps;
  const MORE_HREF = { '#pdf2img': 'pdf2img', '#imgconv': 'imgconv', '#stamp': 'stamp', '#qr': 'qr', '#redact': 'redact', '#compress': 'compress', '#clip': 'clip', '#ocr': 'ocr', '#convert': 'convert', '#compare': 'compare', '#table': 'table', '#hwpx': 'hwpx', '#lock': 'lock', '#sign': 'sign' };
  const MAX_PX = 16e6;                 // 브라우저가 그릴 수 있는 그림 한 장의 넉넉한 한계(가로×세로)
  const pressed = (box, v) => box.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.v === v)));
  const pick = (id, cb) => { const box = $(id); box.addEventListener('click', e => { const b = e.target.closest('button[data-v]'); if (!b) return; pressed(box, b.dataset.v); cb(b.dataset.v); placeAll?.(); }); return () => box.querySelector('[aria-pressed=true]')?.dataset.v; };
  const toBlob = (cv, type, q) => new Promise((ok, no) => cv.toBlob(b => b ? ok(b) : no(new Error('그림을 만들지 못했어요. 크기를 줄여 다시 해 주세요.')), type, q));
  const free = cv => { cv.width = 0; cv.height = 0; };
  const uniq = (name, used) => { let n = name, i = 2; const m = name.match(/^(.*?)(\.[^.]+)?$/); while (used.has(n)) n = `${m[1]} (${i++})${m[2] || ''}`; used.add(n); return n; };
  const pad3 = (n, total) => String(n).padStart(String(total).length < 3 ? 3 : String(total).length, '0');
  // 오래 걸리는 일: 도는 동안 같은 버튼이 '멈추기'가 되고, 쪽(장)마다 멈췄는지 보고 화면이 숨 쉴 틈을 줘요.
  let busy = null;
  /* 일이 도는 동안에는 다른 파일로 바꾸지 못하게 막아요. 결과가 다른 파일에 섞이지 않게요. */
  let locks = 0;
  const filesLocked = () => locks > 0;
  function lockFiles(on) {
    locks = Math.max(0, locks + (on ? 1 : -1)); const L = locks > 0;
    document.querySelectorAll('input[type=file][id$="Swap"]').forEach(i => { i.disabled = L; i.closest('label')?.classList.toggle('off', L); });
    document.querySelectorAll('.bq button[data-bq="open"], .bq button[data-bq="next"]').forEach(b => { b.disabled = L; });
  }
  const STOP = new Error('멈췄어요. 만들던 파일은 받지 않았어요.'); STOP.stop = true;
  // recheck: 일을 마친 뒤 버튼을 다시 켤지 정하는 그 도구의 점검. 없으면 그냥 켜요.
  // (예: 암호 걸기는 끝나면 칸을 비우니, 켜 두면 빈 칸인데 버튼만 켜져 있게 돼요.)
  async function work(btn, msgId, fn, recheck) {
    if (busy) { if (busy.btn === btn) { busy.stop = true; btn.disabled = true; btn.textContent = '멈추는 중…'; } return; }
    const job = busy = { btn, stop: false }, label = btn.textContent;
    btn.textContent = '멈추기'; btn.classList.add('stopper'); lockFiles(true);
    const tick = async () => { await new Promise(r => setTimeout(r, 0)); if (job.stop) throw STOP; };
    try { await fn(tick); } catch (e) { say(msgId, e.message || String(e), e.stop ? '' : 'err'); }
    finally { busy = null; lockFiles(false); btn.disabled = false; btn.classList.remove('stopper'); if (btn.textContent === '멈추기' || btn.textContent === '멈추는 중…') btn.textContent = label; recheck?.(); }
  }

  /* PDF 한 개를 받는 도구들이 같이 쓰는 모양: 놓는 곳, 파일 막대, 다른 파일 */
  // other: PDF가 아닌 파일을 이 화면이 따로 받을 때(가리기의 한글 문서). 받았으면 true를 돌려줘요.
  // multi: 여러 파일을 한 번에 받는 도구(쪽 번호·워터마크, 용량 줄이기, 가리기). 두 개 넘게 넣으면 줄(st.q)을 만들어요.
  // 일하는 동안 이 버튼은 '멈추기'예요. 칸을 고쳐도 그 점검이 멈추기 버튼을 끄지 않게 해요.
  const working = btn => busy?.btn === btn;
  function pdfSlot(key, onOpen, other, multi) {
    const st = { key, name: '', bytes: null, pages: 0, pdf: null, v: 0, q: null, file: null };
    async function open(f) {
      st.why = '';
      if (!isPdf(f)) {
        if (other) { const r = await other(f); if (r === true) return true; if (r?.why) { st.why = r.why; return false; } toast('PDF, 한글(HWPX), Word(DOCX) 문서만 열 수 있어요'); st.why = '이 도구가 받지 않는 파일이에요'; return false; }
        toast('PDF 파일만 열 수 있어요'); st.why = 'PDF가 아니에요'; return false;
      }
      let bytes, pages;
      try { bytes = await readBytes(f); pages = await PdfOps.pageCount(bytes); } catch (e) { toast(e.message); st.why = e.message; return false; }
      if (st.pdf) { try { st.pdf.destroy(); } catch {} }
      Object.assign(st, { name: f.name, bytes, pages, pdf: null, v: st.v + 1, file: f });
      $(key + 'Name').textContent = f.name; $(key + 'Meta').textContent = `${pages}쪽, ${kb(f.size)}`;
      $(key + 'Bar').hidden = false; $(key + 'Drop').hidden = true; $(key + 'Main').hidden = false;
      await onOpen(st); return true;
    }
    // 여러 파일: 첫 파일을 열어 미리 보고, 나머지는 줄에 둬요. 하나만 넣으면 예전처럼 한 파일만 다뤄요.
    async function many(fs) {
      fs = [...fs].filter(Boolean); if (!fs.length) return false;
      if (filesLocked()) { toast('지금 하는 일이 끝난 뒤에 다른 파일을 넣어 주세요'); return false; }
      if (!multi || fs.length === 1) { st.q = null; batchDraw(st); const ok = await open(fs[0]); batchDraw(st); return ok; }
      if (fs.length > BQ_MAX) { toast(`한 번에 ${BQ_MAX}개까지 넣을 수 있어요. 앞의 ${BQ_MAX}개만 넣었어요.`); fs = fs.slice(0, BQ_MAX); }
      st.q = { files: fs.map(f => ({ f, out: null, outName: '', state: 'wait', note: '' })), i: -1 };
      return st.go(0);
    }
    // 줄의 i번째 파일을 열어요. 열지 못하면 그 파일에 이유를 적고 다음 파일을 열어요.
    st.go = async from => {
      const q = st.q; if (!q) return false;
      for (let i = from; i < q.files.length; i++) {
        const x = q.files[i]; if (x.state === 'bad') continue;
        q.i = i; batchDraw(st);
        if (await open(x.f)) { batchDraw(st); await multi.opened?.(st, x); return true; }
        x.state = 'bad'; x.note = st.why || '열 수 없는 파일이에요';
      }
      batchDraw(st); return false;
    };
    st.open = open; st.many = many; st.multi = multi;
    st.doc = async () => { if (!st.pdf) { const lib = await pdfjs(); st.pdf = await lib.getDocument({ data: st.bytes.slice() }).promise; } return st.pdf; };
    dropZone($(key + 'Drop'), $(key + 'File'), many);
    $(key + 'Swap').addEventListener('change', e => { const fs = [...e.target.files]; e.target.value = ''; many(fs); });
    if (multi) $(key + 'Batch').addEventListener('click', e => batchClick(st, e));
    return st;
  }

  /* ====================== 여러 파일 한 번에 ======================
     쪽 번호·워터마크와 용량 줄이기: 첫 파일로 미리 보고 같은 설정을 모든 파일에 써서 ZIP으로 받아요.
     가리기: 파일마다 열어 확인 표시를 해야 모아 둘 수 있어요. 확인하지 않은 파일은 ZIP에 넣지 않아요. */
  const BQ_MAX = 50;
  const BQ_STATE = { wait: '기다리는 중', now: '보는 중', done: '', bad: '', skip: '', err: '' };
  function batchDraw(st) {
    const el = $(st.key + 'Batch'); if (!el) return;
    const q = st.q;
    if (!q) { el.hidden = true; el.innerHTML = ''; st.multi?.label?.(st); return; }
    const n = q.files.length, done = q.files.filter(x => x.out).length, M = st.multi;
    const left = q.files.findIndex((x, i) => i !== q.i && !x.out && x.state !== 'bad');
    const curDone = !!q.files[q.i]?.out;
    const next = M.review && curDone && left >= 0 ? `<button class="btn pri sm" data-bq="next">다음 파일 열기</button>` : '';
    const zipB = done ? `<button class="btn ${done === n || (M.review && left < 0) ? 'pri' : 'ghost'} sm" data-bq="zip">${done === n ? 'ZIP으로 모두 받기' : `${done}개를 ZIP으로 받기`}</button>` : '';
    el.hidden = false;
    el.innerHTML = `<div class="bqhead"><div class="bqt"><b>파일 ${n}개</b><span>${esc(M.lead(q, done))}</span></div><div class="bqa">${next}${zipB}</div></div>
      <ol class="bqlist">${q.files.map((x, i) => {
        const cur = i === q.i, st2 = x.out ? 'done' : cur && x.state !== 'bad' ? 'now' : x.state;
        const txt = x.note || BQ_STATE[st2] || '';
        const btn = x.state === 'bad' || cur ? '' : `<button class="btn ghost sm" data-bq="open" data-n="${i}">${x.out ? '다시 보기' : '열기'}</button>`;
        return `<li class="bq-${st2}"${cur ? ' aria-current="true"' : ''}><span class="bqn">${i + 1}</span><span class="bqnm"><b>${esc(x.f.name)}</b><span>${esc(txt)}</span></span>${btn}</li>`;
      }).join('')}</ol>`;
    if (filesLocked()) el.querySelectorAll('button[data-bq="open"], button[data-bq="next"]').forEach(b => { b.disabled = true; });
    fillIcons?.(el); M.label?.(st);
  }
  // 설정을 바꾸면 앞서 만든 결과는 예전 설정이라 지워요(쪽 번호·워터마크, 용량 줄이기).
  function batchStale(st, msgId) {
    const q = st.q; if (!q) return; let any = false;
    for (const x of q.files) if (x.state !== 'bad' && (x.out || x.state === 'skip' || x.state === 'err')) { Object.assign(x, { out: null, outName: '', state: 'wait', note: '' }); any = true; }
    if (any) { batchDraw(st); say(msgId, '설정을 바꿔서 앞서 만든 결과는 지웠어요. 다시 받아 주세요.'); }
  }
  async function batchClick(st, e) {
    const b = e.target.closest('button[data-bq]'); if (!b || !st.q) return;
    const q = st.q, act = b.dataset.bq;
    if (act !== 'zip' && filesLocked()) { toast('지금 하는 일이 끝난 뒤에 다른 파일을 열어 주세요'); return; }
    if (act === 'open') await st.go(+b.dataset.n);
    else if (act === 'next') { const i = q.files.findIndex((x, k) => k !== q.i && !x.out && x.state !== 'bad'); if (i >= 0) await st.go(i); }
    else if (act === 'zip') {
      const used = new Set(), files = q.files.filter(x => x.out).map(x => ({ name: uniq(x.outName, used), bytes: x.out }));
      const miss = q.files.length - files.length;
      await saveFile(st.multi.zip(files.length), PdfOps.zip(files));
      if (miss) toast(`${files.length}개를 받았어요. 나머지 ${miss}개는 넣지 않았어요.`);
    }
  }
  // 같은 설정으로 줄의 모든 파일을 차례로 처리해요(쪽 번호·워터마크, 용량 줄이기).
  async function batchRun(st, msgId, tick, fn) {
    const q = st.q; let ok = 0, bad = 0, skip = 0;
    for (let i = 0; i < q.files.length; i++) {
      const x = q.files[i]; if (x.state === 'bad') { bad++; continue; }
      await tick(); say(msgId, `${i + 1} / ${q.files.length}번째 파일을 하는 중이에요…`);
      try {
        const bytes = await readBytes(x.f), r = await fn(bytes, x.f.name, tick);
        if (r.skip) { Object.assign(x, { out: null, state: 'skip', note: r.note }); skip++; }
        else { Object.assign(x, { out: r.bytes, outName: r.name, state: 'done', note: r.note }); ok++; }
      } catch (e) { if (e.stop) throw e; Object.assign(x, { out: null, state: 'err', note: e.message || String(e) }); bad++; }
      batchDraw(st);
    }
    return { ok, bad, skip };
  }
  async function batchDone(st, msgId, r, tail) {
    const q = st.q, files = q.files.filter(x => x.out);
    if (!files.length) { say(msgId, '받을 파일이 없어요. 파일 목록에 적힌 이유를 확인해 주세요.', 'err'); return; }
    const used = new Set();
    await saveFile(st.multi.zip(files.length), PdfOps.zip(files.map(x => ({ name: uniq(x.outName, used), bytes: x.out }))));
    const more = [r.skip ? `${r.skip}개는 바꿀 게 거의 없어서 뺐어요.` : '', r.bad ? `${r.bad}개는 하지 못해서 뺐어요. 이유는 파일 목록에 있어요.` : ''].filter(Boolean).join(' ');
    say(msgId, `${files.length}개 파일을 ZIP으로 받았어요. ${more} ${tail || ''}`.trim(), r.bad ? 'err' : 'ok');
  }

  /* ====================== PDF를 그림으로 ====================== */
  const P2 = pdfSlot('p2', async st => { $('p2Range').value = ''; p2Hint(); });
  const p2Dpi = pick('p2Dpi', p2Hint), p2Fmt = pick('p2Fmt', p2Hint);
  $('p2Range').addEventListener('input', p2Hint);
  function p2Pages() { return $('p2Range').value.trim() ? [...new Set(PdfOps.parseRanges($('p2Range').value, P2.pages).flatMap(g => g.pages))] : Array.from({ length: P2.pages }, (_, i) => i); }
  let p2Tok = 0;
  // 미리보기는 새 그림판에 그린 뒤 마지막 것만 옮겨요(여러 번 바꿔도 그림판이 겹쳐 쓰이지 않게).
  function swapCanvas(dst, src) { dst.width = src.width; dst.height = src.height; dst.style.width = src.style.width; dst.getContext('2d').drawImage(src, 0, 0); free(src); }
  async function p2Hint() {
    if (!P2.bytes) return;
    let list; try { list = p2Pages(); } catch (e) { say('p2Msg', e.message, 'err'); return; }
    const pdf = await P2.doc(), pg = await pdf.getPage(list[0] + 1), vp = pg.getViewport({ scale: +p2Dpi() / 72 });
    let w = Math.round(vp.width), h = Math.round(vp.height); const sh = Math.sqrt(MAX_PX / (w * h)); if (sh < 1) { w = Math.floor(w * sh); h = Math.floor(h * sh); }
    say('p2Msg', `${list.length}쪽을 ${p2Fmt().toUpperCase()}로 내보내요. 한 장이 ${w} × ${h} 픽셀이에요${list.length > 1 ? '. 여러 장은 ZIP 하나로 받아요' : ''}.`);
    $('p2Go').textContent = list.length > 1 ? `${list.length}장 ZIP으로 받기` : '그림으로 받기';
    const tok = ++p2Tok, r = await renderPage(pdf, list[0], Math.min(260, $('p2Pv').clientWidth || 260)); if (tok !== p2Tok) return;
    swapCanvas($('p2Cv'), r.cv); $('p2Pno').textContent = `${list[0] + 1}쪽 미리보기`;
  }
  $('p2Go').addEventListener('click', () => work($('p2Go'), 'p2Msg', async tick => {
    if (!P2.bytes) throw new Error('먼저 PDF를 넣어 주세요.');
    const list = p2Pages(), dpi = +p2Dpi(), fmt = p2Fmt(), type = fmt === 'jpg' ? 'image/jpeg' : 'image/png';
    const pdf = await P2.doc(), out = [], used = new Set(), base = baseName(P2.name);
    let total = 0, shrunk = 0;
    for (const [k, i] of list.entries()) {
      await tick(); say('p2Msg', `${k + 1} / ${list.length}쪽을 그리는 중이에요…`);
      const page = await pdf.getPage(i + 1); let vp = page.getViewport({ scale: dpi / 72 });
      if (vp.width * vp.height > MAX_PX) { vp = page.getViewport({ scale: dpi / 72 * Math.sqrt(MAX_PX / (vp.width * vp.height)) }); shrunk++; }
      const cv = document.createElement('canvas'); cv.width = Math.floor(vp.width); cv.height = Math.floor(vp.height);
      const cx = cv.getContext('2d'); cx.fillStyle = '#fff'; cx.fillRect(0, 0, cv.width, cv.height);
      await page.render({ canvasContext: cx, viewport: vp }).promise; page.cleanup();
      const b = await toBlob(cv, type, .92); free(cv);
      total += b.size; if (total > 900 * 1048576) throw new Error(`그림이 너무 커져서 ${k}쪽에서 멈췄어요. 해상도를 낮추거나 쪽 범위를 나눠 받아 주세요.`);
      out.push({ name: uniq(`${base}_${pad3(i + 1, P2.pages)}.${fmt}`, used), blob: b });
    }
    const note = shrunk ? ` ${shrunk}장은 너무 커서 그릴 수 있는 크기로 줄였어요.` : '';
    if (out.length === 1) await saveFile(out[0].name, out[0].blob);
    else { say('p2Msg', 'ZIP으로 묶는 중이에요…'); const files = await Promise.all(out.map(async f => ({ name: f.name, bytes: new Uint8Array(await f.blob.arrayBuffer()) }))); await saveFile(`${base}_그림.zip`, PdfOps.zip(files)); }
    say('p2Msg', `${out.length}장을 만들었어요 (${kb(total)}).${note}`, 'ok');
  }));

  /* ====================== 사진 크기, 형식 바꾸기 ====================== */
  const IC = { items: [], seq: 0 };
  const okImg = f => /^image\//i.test(f.type) || /\.(png|jpe?g|webp|gif|bmp|avif)$/i.test(f.name);
  async function decode(file) {
    const url = URL.createObjectURL(file), img = new Image(); img.src = url;
    try { await img.decode(); } catch { URL.revokeObjectURL(url); throw new Error('이 브라우저에서 열 수 없는 사진 형식이에요'); }
    return { img, url };  // img는 사진 속 회전 정보(EXIF)대로 바로 세워져요
  }
  async function icAdd(files) {
    const ok = files.filter(okImg); if (ok.length < files.length) toast('사진 파일만 넣을 수 있어요');
    for (const f of ok) {
      const it = { id: ++IC.seq, file: f, name: f.name, size: f.size, w: 0, h: 0, out: null, bad: '' };
      try { const { img, url } = await decode(f); it.w = img.naturalWidth; it.h = img.naturalHeight; it.thumb = url; } catch (e) { it.bad = e.message; }
      IC.items.push(it);
    }
    icRender();
  }
  function icTarget(it) {
    const mode = icSize(), long = mode === 'custom' ? Math.max(16, +$('icPx').value || 0) : +mode;
    let w = it.w, h = it.h;
    if (long && Math.max(w, h) > long) { const s = long / Math.max(w, h); w = Math.round(w * s); h = Math.round(h * s); }
    if (w * h > MAX_PX) { const s = Math.sqrt(MAX_PX / (w * h)); w = Math.floor(w * s); h = Math.floor(h * s); }
    return { w, h };
  }
  const icExt = it => { const f = icFmt(); if (f !== 'same') return f; const m = (it.file.type || '').match(/png|jpeg|webp/); return m ? (m[0] === 'jpeg' ? 'jpg' : m[0]) : 'png'; };
  function icRender() {
    $('icMain').hidden = !IC.items.length; $('icDrop').classList.toggle('slim', !!IC.items.length);
    $('icList').innerHTML = IC.items.map((it, i) => { const t = it.bad ? null : icTarget(it);
      return `<div class="icrow"><span class="icth"${it.thumb ? ` style="background-image:url('${it.thumb}')"` : ''}></span><div class="nm"><b>${esc(it.name)}</b><span>${it.bad ? esc(it.bad) : `${it.w} × ${it.h}, ${kb(it.size)}${t && (t.w !== it.w || t.h !== it.h) ? ` → ${t.w} × ${t.h}` : ''}${it.out ? `, 바꾼 뒤 ${kb(it.out)}` : ''}`}</span></div><button class="circle sm" data-icx="${i}" aria-label="${esc(it.name)} 빼기"><span data-i="x"></span></button></div>`; }).join('');
    fillIcons($('icList'));
    const n = IC.items.filter(it => !it.bad).length;
    if (!working($('icGo'))) { $('icGo').textContent = n > 1 ? `${n}장 바꿔서 ZIP으로 받기` : '바꿔서 받기'; $('icGo').disabled = !n; }
    $('icQ').closest('.fld').hidden = !['jpg', 'webp'].includes(icFmt()) && !(icFmt() === 'same' && IC.items.some(it => /jpe?g|webp/i.test(it.file.type)));
    $('icPxF').hidden = icSize() !== 'custom';
    $('icBgNote').hidden = icFmt() !== 'jpg';
  }
  const icFmt = pick('icFmt', icRender), icSize = pick('icSize', icRender);
  $('icPx').addEventListener('input', icRender); $('icQ').addEventListener('input', () => { $('icQv').textContent = $('icQ').value + '%'; });
  dropZone($('icDrop'), $('icFile'), icAdd);
  $('icList').addEventListener('click', e => { const b = e.target.closest('[data-icx]'); if (!b) return; const [g] = IC.items.splice(+b.dataset.icx, 1); g?.thumb && URL.revokeObjectURL(g.thumb); icRender(); });
  $('icClear').addEventListener('click', () => { IC.items.splice(0).forEach(g => g.thumb && URL.revokeObjectURL(g.thumb)); icRender(); say('icMsg', ''); });
  $('icGo').addEventListener('click', () => work($('icGo'), 'icMsg', async tick => {
    const list = IC.items.filter(it => !it.bad); if (!list.length) throw new Error('먼저 사진을 넣어 주세요.');
    const q = +$('icQ').value / 100, out = [], used = new Set(); let before = 0, after = 0;
    for (const [k, it] of list.entries()) {
      await tick(); say('icMsg', `${k + 1} / ${list.length}장을 바꾸는 중이에요…`);
      const ext = icExt(it), type = ext === 'jpg' ? 'image/jpeg' : 'image/' + ext, { w, h } = icTarget(it);
      const { img, url } = await decode(it.file);
      const cv = document.createElement('canvas'); cv.width = w; cv.height = h; const cx = cv.getContext('2d');
      if (ext === 'jpg') { cx.fillStyle = '#fff'; cx.fillRect(0, 0, w, h); }   // JPG는 투명한 곳이 없어서 흰 바탕으로 채워요
      cx.imageSmoothingQuality = 'high'; cx.drawImage(img, 0, 0, w, h); URL.revokeObjectURL(url);
      const b = await toBlob(cv, type, q); free(cv);
      if (b.type !== type) throw new Error(`이 브라우저는 ${ext.toUpperCase()}로 저장하지 못해요. 다른 형식을 골라 주세요.`);
      it.out = b.size; before += it.size; after += b.size;
      out.push({ name: uniq(`${baseName(it.name)}.${ext}`, used), blob: b });
    }
    if (out.length === 1) await saveFile(out[0].name, out[0].blob);
    else await saveFile('사진_바꿈.zip', PdfOps.zip(await Promise.all(out.map(async f => ({ name: f.name, bytes: new Uint8Array(await f.blob.arrayBuffer()) })))));
    icRender();
    say('icMsg', `${out.length}장을 바꿨어요. ${kb(before)} → ${kb(after)}. 위치 같은 사진 정보는 빠졌어요.`, 'ok');
  }, icRender));

  /* ====================== 쪽 번호, 워터마크 ======================
     한글이 깨지지 않게 글자를 그림으로 그려서 넣어요(글꼴을 파일에 넣지 않아도 돼요).
     누운 쪽(회전된 쪽)도 화면에서 보이는 방향에 맞춰 놓아요. */
  const SM = { sub: 'num', i: 0, tok: 0 };
  const ST = pdfSlot('sm', async st => { SM.i = 0; smPreview(); }, null, {
    lead: (q, done) => done ? `${done}개에 넣었어요.` : '첫 파일을 열어 미리 보여 드려요. 같은 설정을 모든 파일에 넣어 ZIP으로 받아요.',
    zip: n => `${SM.sub === 'num' ? '쪽번호' : '워터마크'}_${n}개.zip`,
    label: smLabel
  });
  function smLabel() { const n = ST.q?.files.filter(x => x.state !== 'bad').length; const w = SM.sub === 'num' ? '쪽 번호' : '워터마크'; $('smGo').textContent = n > 1 ? `${n}개 파일에 ${w} 넣어 받기` : `${w} 넣어 받기`; }
  const FONT = '"Pretendard Variable", Pretendard, "Apple SD Gothic Neo", "Malgun Gothic", "Noto Sans KR", sans-serif';
  const COLORS = { gray: '#6e6e73', red: '#d70015', blue: '#0040dd', black: '#1d1d1f' };
  async function textPng(text, pt, color, weight) {
    try { await document.fonts.load(`${weight} 40px Pretendard`); } catch {}
    const S = 4, px = pt * S, cv = document.createElement('canvas'), cx = cv.getContext('2d');
    cx.font = `${weight} ${px}px ${FONT}`; const m = cx.measureText(text);
    const asc = Math.ceil(m.actualBoundingBoxAscent || px * .8), desc = Math.ceil(m.actualBoundingBoxDescent || px * .2), padd = Math.ceil(px * .08);
    cv.width = Math.max(1, Math.ceil(m.width) + padd * 2); cv.height = asc + desc + padd * 2;
    cx.font = `${weight} ${px}px ${FONT}`; cx.fillStyle = color; cx.textBaseline = 'alphabetic'; cx.fillText(text, padd, padd + asc);
    const b = await toBlob(cv, 'image/png'); const out = { bytes: new Uint8Array(await b.arrayBuffer()), w: cv.width / S, h: cv.height / S }; free(cv); return out;
  }
  /* 쪽 번호는 글자마다(0~9, /, -, 쪽 같은) 그림을 한 번만 만들어 이어 붙여요.
     쪽마다 번호 그림을 새로 만들면 300쪽에 몇십 초가 걸려서예요. 모양은 통째로 그린 것과 같아요. */
  async function glyphSet(doc, pt, color, weight) {
    try { await document.fonts.load(`${weight} 40px Pretendard`); } catch {}
    const S = 4, px = pt * S, cv = document.createElement('canvas'), cx = cv.getContext('2d');
    cx.font = `${weight} ${px}px ${FONT}`;
    const fm = cx.measureText('0123456789쪽-/');
    const asc = Math.ceil(fm.fontBoundingBoxAscent || fm.actualBoundingBoxAscent || px * .9), desc = Math.ceil(fm.fontBoundingBoxDescent || fm.actualBoundingBoxDescent || px * .25), padd = Math.ceil(px * .08);
    const glyphs = new Map();
    async function get(ch) {
      if (glyphs.has(ch)) return glyphs.get(ch);
      cx.font = `${weight} ${px}px ${FONT}`; const adv = cx.measureText(ch).width;
      const c = document.createElement('canvas'); c.width = Math.max(1, Math.ceil(adv) + padd * 2); c.height = asc + desc + padd * 2;
      const g = c.getContext('2d'); g.font = `${weight} ${px}px ${FONT}`; g.fillStyle = color; g.textBaseline = 'alphabetic';
      let img = null; if (ch.trim()) { g.fillText(ch, padd, padd + asc); img = await doc.embedPng(new Uint8Array(await (await toBlob(c, 'image/png')).arrayBuffer())); }
      const out = { img, adv: adv / S, w: c.width / S }; free(c); glyphs.set(ch, out); return out;
    }
    free(cv);
    return { get, h: (asc + desc + padd * 2) / S, padd: padd / S };
  }
  // 화면에서 보이는 자리(왼쪽 아래 기준 u, v)를 PDF 쪽의 자리로 바꿔요.
  function toPage(box, rot, u, v) {
    switch (rot) {
      case 90: return { x: box.x + box.width - v, y: box.y + u };
      case 180: return { x: box.x + box.width - u, y: box.y + box.height - v };
      case 270: return { x: box.x + v, y: box.y + box.height - u };
      default: return { x: box.x + u, y: box.y + v };
    }
  }
  function smOpts() {
    return SM.sub === 'num'
      ? { kind: 'num', pos: $('smPos').value, fmt: $('smFmt').value, start: Math.max(0, +$('smStart').value || 1), skip: $('smSkip').checked, pt: Math.min(40, Math.max(6, +$('smPt').value || 10)), mm: Math.max(0, +$('smMm').value || 0) }
      : { kind: 'mark', text: $('smText').value.trim() || '대외비', pt: Math.min(200, Math.max(10, +$('smMPt').value || 60)), angle: SM.ang, color: smCol(), op: +$('smOp').value / 100 };
  }
  async function smApply(doc, opts, only, tick) {
    const { degrees } = PDFLib, pages = doc.getPages(), cache = new Map(), total = pages.length;
    const targets = only != null ? [only] : smScope(total);
    for (const i of targets) {
      await tick?.(); const p = pages[only != null ? 0 : i], box = p.getCropBox(), rot = ((p.getRotation().angle % 360) + 360) % 360;
      const vw = rot % 180 ? box.height : box.width, vh = rot % 180 ? box.width : box.height;
      let text, pt, color, weight, angle = 0, opacity = 1;
      if (opts.kind === 'num') {
        if (opts.skip && i === 0) continue;
        const n = opts.start + i - (opts.skip ? 1 : 0), last = opts.start + total - 1 - (opts.skip ? 1 : 0);
        text = { n: `${n}`, of: `${n} / ${last}`, dash: `- ${n} -`, jjok: `${n}쪽` }[opts.fmt]; pt = opts.pt; color = COLORS.black; weight = 500;
      } else { text = opts.text; pt = opts.pt; color = COLORS[opts.color] || COLORS.gray; weight = 800; angle = opts.angle; opacity = opts.op; }
      let u, v;
      if (opts.kind === 'num') {
        const key = pt + '|' + color + '|' + weight;
        if (!cache.has(key)) cache.set(key, await glyphSet(doc, pt, color, weight));
        const G = cache.get(key), parts = []; let adv = 0;
        for (const ch of text) { const g = await G.get(ch); parts.push([g, adv]); adv += g.adv; }
        const w = adv + G.padd * 2, h = G.h, m = opts.mm * 72 / 25.4, [vert, hor] = [opts.pos[0], opts.pos[1]];
        u = hor === 'l' ? m : hor === 'r' ? vw - m - w : (vw - w) / 2;
        v = vert === 'b' ? m : vh - m - h;
        for (const [g, dx] of parts) { if (!g.img) continue; const at = toPage(box, rot, u + dx, v); p.drawImage(g.img, { x: at.x, y: at.y, width: g.w, height: h, rotate: degrees(rot) }); }
        continue;
      }
      const key = text + '|' + pt + '|' + color;
      if (!cache.has(key)) { const t = await textPng(text, pt, color, weight); cache.set(key, { ...t, img: await doc.embedPng(t.bytes) }); }
      let { w, h, img } = cache.get(key);
      {
        const a = angle * Math.PI / 180, bw = w * Math.abs(Math.cos(a)) + h * Math.abs(Math.sin(a)), bh = w * Math.abs(Math.sin(a)) + h * Math.abs(Math.cos(a));
        const s = Math.min(1, vw * .9 / bw, vh * .9 / bh); w *= s; h *= s;   // 쪽보다 크면 쪽 안에 들어오게 줄여요
        u = vw / 2 - (w / 2 * Math.cos(a) - h / 2 * Math.sin(a)); v = vh / 2 - (w / 2 * Math.sin(a) + h / 2 * Math.cos(a));
      }
      const at = toPage(box, rot, u, v);
      p.drawImage(img, { x: at.x, y: at.y, width: w, height: h, rotate: degrees(rot + angle), opacity });
    }
    return targets.length;
  }
  function smScope(total) {
    if ($('smScope').value === 'all') return Array.from({ length: total }, (_, i) => i);
    return [...new Set(PdfOps.parseRanges($('smRange').value, total).flatMap(g => g.pages))].sort((a, b) => a - b);
  }
  // 미리보기: 지금 보는 쪽 하나만 진짜로 찍어서 그려요. 받을 파일과 똑같은 결과예요.
  let smT;
  function smPreview() { clearTimeout(smT); smT = setTimeout(smDraw, 220); }
  async function smDraw() {
    if (!ST.bytes) return; const tok = ++SM.tok;
    try {
      const opts = smOpts(); let inScope = true;
      try { inScope = smScope(ST.pages).includes(SM.i); } catch (e) { say('smMsg', e.message, 'err'); inScope = false; }
      const src = await PdfOps.load(ST.bytes), one = await PDFLib.PDFDocument.create(), [cp] = await one.copyPages(src, [SM.i]); one.addPage(cp);
      if (inScope) await smApply(one, opts, SM.i);
      const bytes = await one.save(); if (tok !== SM.tok) return;
      const lib = await pdfjs(), pdf = await lib.getDocument({ data: bytes }).promise;
      const r = await renderPage(pdf, 0, Math.min(440, $('smPv').clientWidth || 440)); pdf.destroy(); if (tok !== SM.tok) return; swapCanvas($('smCv'), r.cv);
      $('smPno').textContent = `${SM.i + 1} / ${ST.pages}쪽`;
      $('smRot').hidden = SM.sub !== 'mark' || !inScope;
      // 미리보기 안내는 빈 칸이거나 앞의 미리보기 안내일 때만 바꿔요(받은 결과와 오류 안내는 그대로 둬요).
      const OUT_NOTE = '이 쪽은 고른 범위 밖이라 그대로예요.', cur = $('smMsg').textContent;
      if (!cur || cur === OUT_NOTE) say('smMsg', inScope ? '' : OUT_NOTE);
    } catch (e) { say('smMsg', e.message, 'err'); }
  }
  const smCol = pick('smCol', () => { batchStale(ST, 'smMsg'); smPreview(); });
  /* 워터마크 방향: 자주 쓰는 방향 버튼, 각도 입력, 미리보기의 손잡이(끌기·화살표 키) 세 가지가 같은 값을 바꿔요.
     각도는 보이는 쪽 기준으로 반시계 방향이 +예요(0 = 가로, 45 = 왼쪽 아래에서 오른쪽 위로). */
  SM.ang = 45;
  function setAng(v, from) {
    v = Math.round(((+v % 360) + 540) % 360 - 180); if (v === -180) v = 180;
    if (!Number.isFinite(v)) return;
    if (SM.ang !== v) batchStale(ST, 'smMsg');
    SM.ang = v;
    if (from !== 'input') $('smDeg').value = v;
    $('smAng').querySelectorAll('button[data-v]').forEach(b => b.setAttribute('aria-pressed', String(+b.dataset.v === v)));
    $('smRot').style.setProperty('--a', v);
    $('smRotV').textContent = `${v}°`;
    const k = $('smKnob'); k.setAttribute('aria-valuenow', v); k.setAttribute('aria-valuetext', `${v}도`);
    smPreview();
  }
  $('smAng').addEventListener('click', e => { const b = e.target.closest('button[data-v]'); if (b) setAng(+b.dataset.v); });
  $('smDeg').addEventListener('input', () => { const v = $('smDeg').value.trim(); if (v !== '' && v !== '-' && Number.isFinite(+v)) setAng(Math.max(-180, Math.min(180, +v)), 'input'); });
  $('smDeg').addEventListener('change', () => setAng($('smDeg').value === '' ? SM.ang : +$('smDeg').value));
  // 손잡이를 끌면 미리보기 가운데를 중심으로 돌아가요. 0, ±45, ±90, 180 가까이에서는 살짝 붙어요(Alt를 누르면 안 붙어요).
  {
    const knob = $('smKnob'); let drag = null;
    const ptAng = e => { const r = $('smCv').getBoundingClientRect(); return Math.atan2(r.top + r.height / 2 - e.clientY, e.clientX - (r.left + r.width / 2)) * 180 / Math.PI; };
    knob.addEventListener('pointerdown', e => { e.preventDefault(); knob.setPointerCapture(e.pointerId); knob.focus(); drag = { p0: ptAng(e), a0: SM.ang }; $('smRot').classList.add('on'); });
    knob.addEventListener('pointermove', e => {
      if (!drag) return;
      let v = drag.a0 + (ptAng(e) - drag.p0); v = ((v % 360) + 540) % 360 - 180;
      if (!e.altKey) { const near = Math.round(v / 45) * 45; if (Math.abs(v - near) < 4) v = near; }
      setAng(v);
    });
    const end = e => { if (!drag) return; drag = null; try { knob.releasePointerCapture(e.pointerId); } catch (_) {} $('smRot').classList.remove('on'); };
    knob.addEventListener('pointerup', end); knob.addEventListener('pointercancel', end);
    knob.addEventListener('keydown', e => {
      const step = e.shiftKey ? 15 : 1, k = e.key;
      const d = k === 'ArrowUp' || k === 'ArrowRight' ? step : k === 'ArrowDown' || k === 'ArrowLeft' ? -step : k === 'PageUp' ? 15 : k === 'PageDown' ? -15 : null;
      if (d != null) { e.preventDefault(); setAng(SM.ang + d); } else if (k === 'Home') { e.preventDefault(); setAng(0); } else if (k === 'End') { e.preventDefault(); setAng(45); }
    });
  }
  ['smPos', 'smFmt', 'smStart', 'smSkip', 'smPt', 'smMm', 'smText', 'smMPt', 'smOp', 'smScope', 'smRange'].forEach(id => $(id).addEventListener('input', () => { if (id === 'smScope') $('smRangeF').hidden = $('smScope').value !== 'range'; if (id === 'smOp') $('smOpv').textContent = $('smOp').value + '%'; say('smMsg', ''); batchStale(ST, 'smMsg'); smPreview(); }));
  $('smPrev').addEventListener('click', () => { if (SM.i > 0) { SM.i--; smPreview(); } });
  $('smNext').addEventListener('click', () => { if (SM.i < ST.pages - 1) { SM.i++; smPreview(); } });
  function smSub(s) { if (SM.sub !== s) batchStale(ST, 'smMsg'); SM.sub = s; document.querySelectorAll('#smSubs a').forEach(a => a.setAttribute('aria-selected', String(a.dataset.s === s))); $('smNum').hidden = s !== 'num'; $('smMark').hidden = s !== 'mark'; $('smRot').hidden = s !== 'mark'; smLabel(); smPreview(); }
  $('smGo').addEventListener('click', () => work($('smGo'), 'smMsg', async tick => {
    if (!ST.bytes) throw new Error('먼저 PDF를 넣어 주세요.');
    const what = SM.sub === 'num' ? '쪽번호' : '워터마크';
    if (ST.q && ST.q.files.length > 1) {
      const opts = smOpts();
      const r = await batchRun(ST, 'smMsg', tick, async (bytes, name, tick) => {
        const doc = await PdfOps.load(bytes), n = await smApply(doc, opts, null, tick);
        return { bytes: await doc.save(), name: `${baseName(name)}_${what}.pdf`, note: `${n}쪽에 넣었어요` };
      });
      return batchDone(ST, 'smMsg', r, '글자는 그림으로 들어가서 검색에는 걸리지 않아요.');
    }
    const doc = await PdfOps.load(ST.bytes); const n = await smApply(doc, smOpts(), null, tick);
    await saveFile(`${baseName(ST.name)}_${what}.pdf`, await doc.save());
    say('smMsg', `${n}쪽에 넣었어요. 글자는 그림으로 들어가서 검색에는 걸리지 않아요.`, 'ok');
  }));

  /* ====================== QR 코드 ======================
     코드는 이 화면에서 만들어요. 넣은 링크나 글자는 어디에도 보내지 않아요. */
  const QRLIB = ['vendor/qrcode-generator-1.4.4/qrcode.js'];
  let qrP, qrNow = null;
  const qrLib = () => (qrP ||= loadAny(QRLIB).then(() => { window.qrcode.stringToBytes = window.qrcode.stringToBytesFuncs['UTF-8']; return window.qrcode; }).catch(e => { qrP = null; throw e; }));
  async function qrMake() {
    const text = $('qrText').value; if (!text.trim()) { qrNow = null; $('qrOut').hidden = true; $('qrCv').hidden = true; $('qrEmpty').hidden = false; ['qrPng', 'qrSvg'].forEach(i => $(i).disabled = true); say('qrMsg', ''); return; }
    const lib = await qrLib(), qr = lib(0, qrEc()); qr.addData(text, 'Byte');
    try { qr.make(); } catch { throw new Error('글자가 너무 길어서 QR 코드에 다 들어가지 않아요. 짧은 주소로 바꿔 주세요.'); }
    const n = qr.getModuleCount(), quiet = 4, cells = n + quiet * 2, size = +$('qrSize').value, cell = Math.max(1, Math.floor(size / cells)), px = cell * cells;
    const cv = $('qrCv'); cv.width = px; cv.height = px; const cx = cv.getContext('2d');
    cx.fillStyle = '#fff'; cx.fillRect(0, 0, px, px); cx.fillStyle = '#000';
    let path = '';
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (qr.isDark(r, c)) { cx.fillRect((c + quiet) * cell, (r + quiet) * cell, cell, cell); path += `M${c + quiet} ${r + quiet}h1v1h-1z`; }
    qrNow = { px, svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${cells} ${cells}" width="${px}" height="${px}" shape-rendering="crispEdges"><rect width="100%" height="100%" fill="#fff"/><path d="${path}" fill="#000"/></svg>` };
    $('qrCv').hidden = false; $('qrEmpty').hidden = true; ['qrPng', 'qrSvg'].forEach(i => $(i).disabled = false);
    say('qrMsg', `${px} × ${px} 픽셀, ${/^https?:\/\//i.test(text.trim()) ? '링크' : '글자'} ${text.length}자예요. 휴대폰 카메라로 한 번 찍어 보고 쓰면 안심이에요.`);
  }
  const qrRun = () => qrMake().catch(e => { say('qrMsg', e.message, 'err'); $('qrCv').hidden = true; $('qrEmpty').hidden = false; ['qrPng', 'qrSvg'].forEach(i => $(i).disabled = true); });
  let qrT; $('qrText').addEventListener('input', () => { clearTimeout(qrT); qrT = setTimeout(qrRun, 180); });
  $('qrSize').addEventListener('input', qrRun);
  const qrEc = pick('qrEc', qrRun);
  const qrName = () => { const t = $('qrText').value.trim(); let n = 'QR코드'; try { n = 'QR_' + new URL(t).hostname.replace(/^www\./, ''); } catch {} return n; };
  $('qrPng').addEventListener('click', async () => { if (!qrNow) return; await saveFile(qrName() + '.png', await toBlob($('qrCv'), 'image/png')); });
  $('qrSvg').addEventListener('click', async () => { if (!qrNow) return; await saveFile(qrName() + '.svg', new Blob([qrNow.svg], { type: 'image/svg+xml' })); });

  /* ====================== 개인정보 가리기 ======================
     가린 쪽은 까맣게 칠한 그림으로 새로 만들어요. 원래 글자, 메모, 입력 칸 값, 첨부, 문서 정보는 새 파일에 남지 않아요.
     찾기는 놓칠 수 있어서, 받기 전에 사람이 쪽마다 확인해야 받을 수 있어요. */
  const RD = { boxes: new Map(), sizes: [], drawn: new Set(), io: null, noText: [] };
  const RP = pdfSlot('rd', async st => { $('rxMain').hidden = true; RD.boxes.clear(); RD.drawn.clear(); RD.noText = []; $('rdCheck').checked = false; rdReady(); await rdLayout(); say('rdMsg', ''); },
    async f => { if (!window.HwpxRedact?.isMine(f)) return false; return await window.HwpxRedact.open(f); }, {
      review: true,
      lead: (q, done) => {
        const n = q.files.filter(x => x.state !== 'bad').length;
        return done >= n ? '모두 확인하고 가렸어요. ZIP으로 받아 주세요.' : `파일마다 열어 확인하고 가려야 모아져요. ${done} / ${n}개 했어요.`;
      },
      zip: n => `가림_${n}개.zip`,
      // 줄에서 PDF를 열면 같은 설정으로 바로 찾아 칠해요. 한글·Word 문서는 열 때 늘 찾아요.
      opened: async (st, x) => { if (!isPdf(x.f)) return; if (busy) say('rdFindMsg', '"찾기"를 눌러 같은 설정으로 찾아 주세요.'); else $('rdFindGo').click(); },
      label: st => { const on = st.q && st.q.files.length > 1; $('rdGo').textContent = on ? '가려서 모아 두기' : '가려서 받기'; $('rxGo').textContent = on ? '가려서 모아 두기' : '가려서 받기'; }
    });
  // 가리기 줄: 한 파일을 가린 결과를 받는 대신 모아 둬요. 줄이 아니면 false를 돌려줘서 바로 받게 해요.
  // 지금 보는 파일의 줄 항목. 일을 시작할 때 잡아 두고, 결과는 그 항목에만 넣어요.
  const rdItem = () => { const q = RP.q; return q && q.files.length > 1 && q.i >= 0 ? q.files[q.i] : null; };
  async function rdKeep(x, name, bytes, note, msgId) {
    const q = RP.q; if (!x || !q || !q.files.includes(x)) return false;
    Object.assign(x, { out: bytes instanceof Uint8Array ? bytes : new Uint8Array(await bytes.arrayBuffer()), outName: name, state: 'done', note });
    batchDraw(RP);
    const left = q.files.filter(y => !y.out && y.state !== 'bad').length;
    say(msgId, left ? `가려서 모아 뒀어요. 남은 파일이 ${left}개예요. 위의 "다음 파일 열기"를 눌러 주세요.` : '가려서 모아 뒀어요. 모든 파일을 했으니 위에서 ZIP으로 받아 주세요.', 'ok');
    return true;
  }
  // 낱말과 찾을 번호 종류는 PDF 칸과 한글·Word 칸이 같은 값을 써요(여러 파일을 섞어 넣어도 같은 설정이에요).
  {
    const sync = (a, b) => { $(a + 'Words').addEventListener('input', () => { $(b + 'Words').value = $(a + 'Words').value; });
      $(a + 'Pat').addEventListener('change', e => { const c = e.target.closest('input[value]'); if (!c) return; const o = $(b + 'Pat').querySelector(`input[value="${c.value}"]`); if (o) o.checked = c.checked; }); };
    sync('rd', 'rx'); sync('rx', 'rd');
  }
  // 찾기 규칙은 pii.js에 있어요(한글·Word 문서 가리기와 같이 써요).
  function rdReady() {
    const n = [...RD.boxes.values()].reduce((s, l) => s + l.length, 0);
    $('rdCount').textContent = n ? `가린 곳 ${n}개, ${RD.boxes.size}쪽` : '아직 가린 곳이 없어요';
    if (!working($('rdGo'))) $('rdGo').disabled = !RP.bytes || !n || !$('rdCheck').checked;
    $('rdGoWhy').textContent = !RP.bytes ? '' : !n ? '가릴 곳을 칠하거나 찾아 주세요.' : !$('rdCheck').checked ? '모든 쪽을 확인했다고 표시하면 받을 수 있어요.' : '';
  }
  async function rdLayout() {
    const pdf = await RP.doc(); RD.sizes = [];
    for (let i = 0; i < RP.pages; i++) { const vp = (await pdf.getPage(i + 1)).getViewport({ scale: 1 }); RD.sizes.push({ w: vp.width, h: vp.height }); }
    const wrap = $('rdPages'); wrap.innerHTML = RD.sizes.map((s, i) => `<figure class="rdpage" data-p="${i}" style="aspect-ratio:${s.w}/${s.h}"><canvas></canvas><div class="rdlay" data-p="${i}" aria-label="${i + 1}쪽, 끌어서 가릴 곳을 칠해요"></div><figcaption>${i + 1}쪽</figcaption></figure>`).join('');
    RD.io?.disconnect(); RD.io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) rdDraw(+e.target.dataset.p); }), { rootMargin: '400px 0px' });
    wrap.querySelectorAll('.rdpage').forEach(f => RD.io.observe(f));
  }
  async function rdDraw(i) {
    if (RD.drawn.has(i)) return; RD.drawn.add(i);
    const f = document.querySelector(`.rdpage[data-p="${i}"]`); if (!f) return;
    try { await renderPage(await RP.doc(), i, f.clientWidth, f.querySelector('canvas')); } catch { RD.drawn.delete(i); }
    rdBoxes(i);
  }
  function rdBoxes(i) {
    const lay = document.querySelector(`.rdlay[data-p="${i}"]`); if (!lay) return;
    lay.innerHTML = (RD.boxes.get(i) || []).map((b, j) => `<button type="button" class="rdbox${b.auto ? ' auto' : ''}" data-j="${j}" style="left:${b.x * 100}%;top:${b.y * 100}%;width:${b.w * 100}%;height:${b.h * 100}%" aria-label="${i + 1}쪽 가린 곳 ${j + 1}${b.why ? ` (${esc(b.why)})` : ''}, 누르면 빼요" title="${b.why ? esc(b.why) + ', ' : ''}누르면 빼요"></button>`).join('');
  }
  function addBox(i, b) { const l = RD.boxes.get(i) || []; l.push(b); RD.boxes.set(i, l); }
  // 끌어서 칠하기. 칠한 곳을 누르면 빼요.
  let drag = null;
  $('rdPages').addEventListener('pointerdown', e => {
    const lay = e.target.closest('.rdlay'); if (!lay || e.button > 0) return;
    if (e.target.closest('.rdbox')) return;
    e.preventDefault(); const r = lay.getBoundingClientRect();
    drag = { lay, i: +lay.dataset.p, r, x0: (e.clientX - r.left) / r.width, y0: (e.clientY - r.top) / r.height, el: document.createElement('i') };
    drag.el.className = 'rdbox drawing'; lay.append(drag.el); lay.setPointerCapture(e.pointerId);
  });
  $('rdPages').addEventListener('pointermove', e => {
    if (!drag) return; const { r, x0, y0, el } = drag, x1 = Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)), y1 = Math.min(1, Math.max(0, (e.clientY - r.top) / r.height));
    Object.assign(drag, { x1, y1 }); Object.assign(el.style, { left: Math.min(x0, x1) * 100 + '%', top: Math.min(y0, y1) * 100 + '%', width: Math.abs(x1 - x0) * 100 + '%', height: Math.abs(y1 - y0) * 100 + '%' });
  });
  const endDrag = () => {
    if (!drag) return; const d = drag; drag = null; d.el.remove();
    if (d.x1 == null) return; const w = Math.abs(d.x1 - d.x0), h = Math.abs(d.y1 - d.y0);
    if (w * d.r.width < 4 || h * d.r.height < 4) return;
    addBox(d.i, { x: Math.min(d.x0, d.x1), y: Math.min(d.y0, d.y1), w, h }); rdBoxes(d.i); rdReady();
  };
  $('rdPages').addEventListener('pointerup', endDrag); $('rdPages').addEventListener('pointercancel', endDrag);
  $('rdPages').addEventListener('click', e => { const b = e.target.closest('.rdbox[data-j]'); if (!b) return; const i = +b.closest('.rdlay').dataset.p, l = RD.boxes.get(i); l.splice(+b.dataset.j, 1); if (!l.length) RD.boxes.delete(i); rdBoxes(i); rdReady(); });
  $('rdCheck').addEventListener('change', rdReady);
  $('rdFlat').addEventListener('change', () => { $('rdDpiF').hidden = !$('rdFlat').checked; });
  $('rdUndoAuto').addEventListener('click', () => { for (const [i, l] of RD.boxes) { const k = l.filter(b => !b.auto); k.length ? RD.boxes.set(i, k) : RD.boxes.delete(i); rdBoxes(i); } rdReady(); say('rdFindMsg', '찾아서 칠한 곳을 모두 뺐어요.'); });
  // 찾기: 쪽의 글자를 이어 붙여 찾고, 찾은 글자 조각마다 상자를 만들어요.
  $('rdFindGo').addEventListener('click', () => work($('rdFindGo'), 'rdFindMsg', async tick => {
    if (!RP.bytes) throw new Error('먼저 PDF를 넣어 주세요.');
    const words = $('rdWords').value.split(/[,\n]/).map(w => w.trim()).filter(Boolean);
    const res = window.PII.rules([...document.querySelectorAll('#rdPat input:checked')].map(c => c.value), words);
    if (!res.length) throw new Error('찾을 낱말을 적거나 찾을 종류를 골라 주세요.');
    const pdf = await RP.doc(), lib = await pdfjs(); let found = 0; const noText = [], badFont = [];
    for (let i = 0; i < RP.pages; i++) {
      await tick(); say('rdFindMsg', `${i + 1} / ${RP.pages}쪽에서 찾는 중이에요…`);
      const page = await pdf.getPage(i + 1), vp = page.getViewport({ scale: 1 }), tc = await page.getTextContent();
      const items = tc.items.filter(t => t.str != null); let full = '', map = [];
      items.forEach((t, k) => { for (let c = 0; c < t.str.length; c++) map.push([k, c]); full += t.str; if (t.hasEOL) { full += '\n'; map.push(null); } });
      if (!full.trim()) noText.push(i + 1);
      if (await window.TK.fontTrouble(page)) badFont.push(i + 1);
      for (const h of full.trim() ? window.PII.scan(full, res) : []) {
        {
          const p = h.rule, m = { index: h.s, 0: h.text };
          const seg = new Map();
          for (let c = m.index; c < m.index + m[0].length; c++) { const at = map[c]; if (!at) continue; const s = seg.get(at[0]) || [at[1], at[1]]; s[1] = at[1]; seg.set(at[0], s); }
          for (const [k, [a, b]] of seg) { const box = itemBox(lib, vp, items[k], a, b + 1, tc.styles?.[items[k].fontName]?.fontFamily); if (box) { addBox(i, { ...box, auto: true, why: p.name }); found++; } }
        }
      }
      // 메모와 입력 칸 값은 쪽 글자에 없어서 따로 찾아요. 맞으면 그 칸 전체를 칠해요.
      for (const an of await page.getAnnotations()) {
        const txt = [an.fieldValue, an.contentsObj?.str, an.textContent?.join?.(' '), an.alternativeText].filter(v => typeof v === 'string').join(' ');
        if (!txt.trim() || !an.rect) continue;
        if (!window.PII.scan(txt, res).length) continue;
        const [x1, y1, x2, y2] = vp.convertToViewportRectangle(an.rect), x = Math.min(x1, x2), y = Math.min(y1, y2);
        addBox(i, { x: Math.max(0, x - 1) / vp.width, y: Math.max(0, y - 1) / vp.height, w: (Math.abs(x2 - x1) + 2) / vp.width, h: (Math.abs(y2 - y1) + 2) / vp.height, auto: true, why: an.fieldType ? '입력 칸' : '메모' }); found++;
      }
      rdBoxes(i);
    }
    RD.noText = noText; $('rdCheck').checked = false; rdReady();
    const scan = noText.length ? ` 글자가 없는 쪽(스캔본 등)은 찾지 못해요: ${noText.slice(0, 12).join(', ')}${noText.length > 12 ? ' …' : ''}쪽.` : '';
    const font = badFont.length ? ` ${badFont.slice(0, 12).join(', ')}${badFont.length > 12 ? ' …' : ''}쪽에는 글꼴을 읽지 못한 글자가 있어서, 그 글자는 찾지 못했을 수 있어요. 그 쪽은 꼭 직접 보고 칠해 주세요.` : '';
    say('rdFindMsg', (found ? `${found}곳을 찾아 칠했어요. 찾기는 놓칠 수 있으니 쪽마다 직접 확인해 주세요.` : badFont.length ? '찾은 곳은 없지만, 다 찾았다고 할 수는 없어요.' : '찾은 곳이 없어요.') + scan + font, found ? 'ok' : badFont.length ? 'err' : '');
  }));
  // 글자 조각(item)의 a~b번째 글자가 차지하는 자리를 쪽 크기에 대한 비율로 구해요.
  const MC = document.createElement('canvas').getContext('2d');
  function itemBox(lib, vp, it, a, b, fam, padK = 1) {
    const tx = lib.Util.transform(vp.transform, it.transform), fh = Math.hypot(tx[2], tx[3]) || Math.hypot(tx[0], tx[1]);
    const ang = Math.atan2(tx[1], tx[0]), wv = (it.width || 0) * vp.scale;
    // 글자마다 폭이 달라서(한글은 넓고 숫자·기호는 좁아요) 글꼴로 재어 자리를 나눠요. 놓치지 않게 양옆을 반 글자쯤 넉넉히 잡아요.
    const meas = t => { MC.font = `100px ${fam || 'sans-serif'}`; return MC.measureText(t).width; }, all = meas(it.str) || 1, cw = Math.max(wv / Math.max(1, it.str.length) * .5, fh * .4) * padK;
    const s0 = Math.max(0, wv * meas(it.str.slice(0, a)) / all - cw), s1 = Math.min(wv, wv * meas(it.str.slice(0, b)) / all + cw), dx = Math.cos(ang), dy = Math.sin(ang), ux = Math.sin(ang), uy = -Math.cos(ang);
    const pts = [[s0, -.28], [s1, -.28], [s0, 1.05], [s1, 1.05]].map(([s, k]) => [tx[4] + dx * s + ux * fh * k, tx[5] + dy * s + uy * fh * k]);
    const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]), padd = 1.5 * padK;
    const x = Math.max(0, Math.min(...xs) - padd), y = Math.max(0, Math.min(...ys) - padd), x2 = Math.min(vp.width, Math.max(...xs) + padd), y2 = Math.min(vp.height, Math.max(...ys) + padd);
    if (x2 - x < 1 || y2 - y < 1) return null;
    return { x: x / vp.width, y: y / vp.height, w: (x2 - x) / vp.width, h: (y2 - y) / vp.height };
  }
  /* PDF 엔진(MuPDF)을 Worker에서 돌려요. Worker가 안 되는 곳(일부 미리보기 창)에서는 이 화면에서 바로 돌려요.
     멈추기를 누르면 Worker를 끝내서 하던 일을 바로 버려요. */
  let MW = null, mwSeq = 0; const mwWait = new Map();
  function worker() {
    if (MW) return MW;
    try { MW = new Worker(new URL('pdfwork.js', location.href), { type: 'module' }); } catch { MW = null; return null; }
    MW.onmessage = e => { const w = mwWait.get(e.data.id); if (!w) return; if (e.data.progress) { w.msg?.(e.data.progress); return; } mwWait.delete(e.data.id); e.data.ok ? w.ok(e.data) : w.no(new Error(e.data.error)); };
    MW.onerror = e => { e.preventDefault?.(); const err = new Error('PDF 엔진을 Worker로 띄우지 못했어요'); err.noWorker = true; mwWait.forEach(w => w.no(err)); mwWait.clear(); MW?.terminate(); MW = null; };
    return MW;
  }
  let muMain = null;
  async function muDirect(op, bytes, arg, msg) {
    msg?.('PDF 엔진을 준비하는 중이에요. 처음 한 번만 조금 걸려요…');
    muMain ||= Promise.all([import(new URL('vendor/mupdf-1.28.6/mupdf.js', location.href).href), import(new URL('pdfmu.js', location.href).href)]);
    const [mu, ops] = await muMain; await new Promise(r => setTimeout(r, 30));
    return ops[op](mu, bytes, arg, msg);
  }
  async function muRun(op, bytes, arg, { msg, tick } = {}) {
    const w = worker(); let r;
    if (w) {
      const id = ++mwSeq, copy = bytes.slice();
      const p = new Promise((ok, no) => mwWait.set(id, { ok, no, msg }));
      w.postMessage({ id, op, bytes: copy, arg }, [copy.buffer]);
      let done = false; p.finally(() => { done = true; }).catch(() => {});
      try { while (!done) { if (tick) await tick(); await new Promise(r => setTimeout(r, 120)); } r = await p; }
      catch (e) { if (e.stop) { MW?.terminate(); MW = null; mwWait.clear(); throw e; } if (!e.noWorker) throw e; r = await muDirect(op, bytes, arg, msg); }
    } else r = await muDirect(op, bytes, arg, msg);
    if (r.files) return { files: r.files.map(f => new Uint8Array(f)) };
    return { bytes: new Uint8Array(r.bytes), fallback: r.fallback || [] };
  }
  // 받기 전에 마지막으로: PDF.js로 결과 파일을 따로 열어, 칠한 곳 안에 글자가 하나라도 있는지 봐요(MuPDF와 다른 도구로 한 번 더).
  async function verifyClean(bytes, boxes) {
    const lib = await pdfjs(), pdf = await lib.getDocument({ data: bytes.slice() }).promise, bad = [];
    try {
      for (const [i, list] of boxes) {
        if (i >= pdf.numPages) continue;
        const page = await pdf.getPage(i + 1), vp = page.getViewport({ scale: 1 }), tc = await page.getTextContent();
        const shr = list.map(b => [b.x * vp.width + 1, b.y * vp.height + 1, (b.x + b.w) * vp.width - 1, (b.y + b.h) * vp.height - 1]);
        for (const it of tc.items) {
          if (!it.str || !it.str.trim()) continue;
          for (let c = 0; c < it.str.length; c++) {
            if (!it.str[c].trim()) continue;
            const q = itemBox(lib, vp, it, c, c + 1, null, 0); if (!q) continue;
            const cx = (q.x + q.w / 2) * vp.width, cy = (q.y + q.h / 2) * vp.height;
            if (shr.some(r => cx > r[0] && cx < r[2] && cy > r[1] && cy < r[3])) { bad.push(i + 1); break; }
          }
          if (bad[bad.length - 1] === i + 1) break;
        }
      }
    } finally { pdf.destroy(); }
    return [...new Set(bad)];
  }
  /* 쪽을 그림으로 굳혀 새 PDF를 만들어요(가리기와 '잘라 낸 부분 완전히 지우기'가 같이 써요).
     raster: 그림으로 굳힐 쪽(0부터). boxes: 쪽마다 까맣게 칠할 곳(쪽 크기에 대한 비율). keep: 굳히지 않는 쪽은 글자 그대로 둘지.
     새 문서로 만들어서 원래 문서 정보, 첨부, 책갈피, 입력 칸, 동작은 따라오지 않아요. 그대로 둔 쪽도 메모와 입력 칸은 빼요.
     다 만든 뒤 새 파일을 다시 열어, 굳힌 쪽에 글자가 하나도 없는지 확인해요. */
  async function flatten({ bytes, raster, boxes = new Map(), dpi = 200, keep = false, msg, tick }) {
    const lib = await pdfjs(), pdf = await lib.getDocument({ data: bytes.slice() }).promise, total = pdf.numPages;
    const out = await PDFLib.PDFDocument.create(); out.setProducer('팀 유틸 툴킷'); out.setCreator('팀 유틸 툴킷');
    const src = keep ? await PdfOps.load(bytes) : null, flat = [];
    try {
      for (let i = 0; i < total; i++) {
        if (keep && !raster.has(i)) {
          const [cp] = await out.copyPages(src, [i]); ['Annots', 'AA', 'Metadata', 'PieceInfo', 'Thumb', 'StructParents'].forEach(k => cp.node.delete(PDFLib.PDFName.of(k))); out.addPage(cp); continue;
        }
        await tick?.(); msg?.(`${i + 1} / ${total}쪽을 그림으로 굳히는 중이에요…`);
        const page = await pdf.getPage(i + 1), vp1 = page.getViewport({ scale: 1 }); let sc = dpi / 72;
        if (vp1.width * vp1.height * sc * sc > MAX_PX) sc = Math.sqrt(MAX_PX / (vp1.width * vp1.height));
        const vp = page.getViewport({ scale: sc }), cv = document.createElement('canvas'); cv.width = Math.floor(vp.width); cv.height = Math.floor(vp.height);
        const cx = cv.getContext('2d'); cx.fillStyle = '#fff'; cx.fillRect(0, 0, cv.width, cv.height);
        await page.render({ canvasContext: cx, viewport: vp }).promise; page.cleanup();
        cx.fillStyle = '#000'; (boxes.get(i) || []).forEach(b => cx.fillRect(Math.floor(b.x * cv.width), Math.floor(b.y * cv.height), Math.ceil(b.w * cv.width) + 1, Math.ceil(b.h * cv.height) + 1));
        const jpg = new Uint8Array(await (await toBlob(cv, 'image/jpeg', .9)).arrayBuffer()); free(cv);
        const img = await out.embedJpg(jpg), pg = out.addPage([vp1.width, vp1.height]); pg.drawImage(img, { x: 0, y: 0, width: vp1.width, height: vp1.height });
        flat.push(out.getPageCount() - 1);
      }
    } finally { pdf.destroy(); }
    const res = await out.save({ useObjectStreams: true });
    msg?.('새 파일에 글자가 남았는지 확인하는 중이에요…');
    const chk = await lib.getDocument({ data: res.slice() }).promise;
    try {
      for (const k of flat) { const tc = await (await chk.getPage(k + 1)).getTextContent(); if (tc.items.some(t => t.str && t.str.trim())) throw new Error(`${k + 1}쪽에 글자가 남아 있어서 받지 않았어요. 관리자에게 알려 주세요.`); }
    } finally { chk.destroy(); }
    return { bytes: res, flat };
  }
  $('rdGo').addEventListener('click', () => work($('rdGo'), 'rdMsg', async tick => {
    if (!RP.bytes) throw new Error('먼저 PDF를 넣어 주세요.');
    // 시작할 때의 파일, 칠한 곳, 줄 항목을 잡아 두고 끝까지 이것만 써요.
    const S = { name: RP.name, bytes: RP.bytes, pages: RP.pages, item: rdItem(), flat: $('rdFlat').checked, dpi: +$('rdDpi').value,
      boxes: new Map([...RD.boxes].map(([i, l]) => [i, l.map(b => ({ ...b }))])) };
    const n = [...S.boxes.values()].reduce((s, l) => s + l.length, 0), msg = t => say('rdMsg', t);
    let bytes, note;
    if (S.flat) {   // 가장 확실한 방법: 모든 쪽을 그림으로 굳혀요(글자 검색은 안 돼요)
      ({ bytes } = await flatten({ bytes: S.bytes, raster: new Set(Array.from({ length: S.pages }, (_, i) => i)), boxes: S.boxes, dpi: S.dpi, keep: false, msg, tick }));
      note = '모든 쪽을 그림으로 굳혀서 글자, 메모, 입력 칸 값, 첨부, 문서 정보가 하나도 남지 않아요.';
    } else {
      const arg = Object.fromEntries([...S.boxes].map(([i, l]) => [i, l.map(({ x, y, w, h }) => ({ x, y, w, h }))]));
      let r;
      try { r = await muRun('redact', S.bytes, arg, { msg, tick }); }
      catch (e) { if (e.stop) throw e; console.warn(e); r = { bytes: S.bytes, fallback: [...S.boxes.keys()], noEngine: true }; }
      bytes = r.bytes;
      // 엔진이 다 못 지운 쪽이 있으면 그 쪽만 그림으로 굳혀요. 엔진을 못 띄운 창이면 가린 쪽을 모두 그림으로 굳혀요.
      let fb = r.fallback;
      const left = await verifyClean(bytes, S.boxes); fb = [...new Set([...fb, ...left.map(p => p - 1)])];
      if (fb.length) {
        ({ bytes } = await flatten({ bytes, raster: new Set(fb), boxes: new Map([...S.boxes].filter(([i]) => fb.includes(i))), dpi: S.dpi, keep: true, msg, tick }));
        if ((await verifyClean(bytes, S.boxes)).length) throw new Error('가린 곳에 글자가 남아 있어서 받지 않았어요. "모든 쪽을 그림으로 굳히기"를 켜고 다시 해 주세요.');
      }
      note = r.noEngine ? `이 창에서는 PDF 엔진을 띄울 수 없어서, 가린 ${fb.length}쪽을 그림으로 굳혔어요. 그 쪽의 글자는 검색할 수 없어요.` : `가린 곳의 글자, 그림, 도형은 파일에서 지웠고, 겹치는 메모와 입력 칸, 첨부, 문서 정보, 책갈피도 뺐어요. 나머지 글자는 그대로라 검색돼요.${fb.length ? ` ${fb.map(i => i + 1).join(', ')}쪽은 다 지우지 못해서 그림으로 굳혔어요.` : ''}`;
    }
    if (await rdKeep(S.item, `${baseName(S.name)}_가림.pdf`, bytes, `${n}곳을 가렸어요`, 'rdMsg')) return;
    await saveFile(`${baseName(S.name)}_가림.pdf`, bytes);
    say('rdMsg', `${n}곳을 가렸어요. ${note}`, 'ok');
  }, rdReady));

  /* ====================== PDF 용량 줄이기 ====================== */
  const CP_LV = { light: { maxPx: 2400, quality: 85, t: '사진을 인쇄해도 괜찮을 만큼 남겨요. 줄어드는 폭은 작아요.' },
                  mid: { maxPx: 1600, quality: 75, t: '화면으로 볼 때는 차이를 느끼기 어려워요. 메일로 보낼 때 알맞아요.' },
                  strong: { maxPx: 1100, quality: 60, t: '사진이 조금 흐려질 수 있어요. 가장 작게 만들어요.' } };
  const CP = pdfSlot('cp', async () => { $('cpRes').hidden = true; say('cpMsg', ''); cpHint(); }, null, {
    lead: (q, done) => done ? `${done}개를 줄였어요.` : '같은 정도로 모든 파일을 줄여 ZIP으로 받아요.',
    zip: n => `줄인PDF_${n}개.zip`,
    label: st => { const n = st.q?.files.filter(x => x.state !== 'bad').length; $('cpGo').textContent = n > 1 ? `${n}개 파일 줄여서 받기` : '줄여서 받기'; }
  });
  const cpLv = pick('cpLv', () => { batchStale(CP, 'cpMsg'); cpHint(); });
  function cpHint() { $('cpHint').textContent = CP_LV[cpLv() || 'mid'].t + ' 글자, 책갈피, 입력 칸은 그대로예요.'; }
  const cpRow = (label, n, max) => `<div class="row"><span>${label}</span><span class="bar"><i style="width:${Math.max(2, n / max * 100).toFixed(1)}%"></i></span><b>${kb(n)}</b></div>`;
  $('cpGo').addEventListener('click', () => work($('cpGo'), 'cpMsg', async tick => {
    if (!CP.bytes) throw new Error('먼저 PDF를 넣어 주세요.');
    const lv = CP_LV[cpLv() || 'mid'];
    if (CP.q && CP.q.files.length > 1) {
      let before = 0, after = 0;
      const r = await batchRun(CP, 'cpMsg', tick, async (bytes, name, tick) => {
        let m;
        try { m = await muRun('compress', bytes, { maxPx: lv.maxPx, quality: lv.quality }, { tick }); }
        catch (e) { if (e.stop) throw e; throw new Error('PDF 엔진을 띄울 수 없어서 줄이지 못했어요'); }
        if (m.bytes.length >= bytes.length * 0.97) return { skip: true, note: '줄일 사진이 거의 없어서 뺐어요' };
        before += bytes.length; after += m.bytes.length;
        return { bytes: m.bytes, name: `${baseName(name)}_줄임.pdf`, note: `${kb(bytes.length)} → ${kb(m.bytes.length)}` };
      });
      if (before) { $('cpRes').innerHTML = cpRow(`원래 (${r.ok}개)`, before, before) + cpRow('줄인 뒤', after, before); $('cpRes').hidden = false; }
      return batchDone(CP, 'cpMsg', r, before ? `모두 합쳐 ${kb(before)}에서 ${kb(after)}로 ${Math.round((1 - after / before) * 100)}% 줄였어요.` : '');
    }
    let r;
    try { r = await muRun('compress', CP.bytes, { maxPx: lv.maxPx, quality: lv.quality }, { msg: t => say('cpMsg', t), tick }); }
    catch (e) { if (e.stop) throw e; throw new Error('이 창에서는 PDF 엔진을 띄울 수 없어서 줄일 수 없어요. 툴킷 주소에서 다시 열어 주세요.'); }
    const before = CP.bytes.length, after = r.bytes.length;
    $('cpRes').innerHTML = cpRow('원래', before, before) + cpRow('줄인 뒤', Math.min(after, before), before); $('cpRes').hidden = false;
    if (after >= before * 0.97) { say('cpMsg', '더 줄일 사진이 거의 없는 파일이에요. 원래 파일을 그대로 쓰셔도 돼요.', 'ok'); return; }
    await saveFile(`${baseName(CP.name)}_줄임.pdf`, r.bytes);
    say('cpMsg', `${kb(before)}에서 ${kb(after)}로 ${Math.round((1 - after / before) * 100)}% 줄였어요.`, 'ok');
  }));
  cpHint();

  /* ====================== PDF 암호 걸기 ======================
     열기 암호를 AES-256으로 걸어요(pdfmu.js의 lock). 암호는 이 화면의 입력 칸과 PDF 엔진(Worker)에서만 쓰고,
     저장하거나 서버로 보내지 않아요. 받은 뒤와 다른 화면으로 가면 입력 칸을 비워요.
     다 만든 파일은 PDF 엔진과 PDF 보기 도구(pdf.js) 둘로 다시 열어 봐요: 암호 없이는 안 열리고, 넣은 암호로는 열려야 해요. */
  const LK = pdfSlot('lk', async () => { say('lkMsg', ''); lkCheck(); }, null, {
    lead: (q, done) => done ? `${done}개에 암호를 걸었어요.` : '모든 파일에 같은 암호를 걸어 ZIP으로 받아요.',
    zip: n => `암호PDF_${n}개.zip`,
    label: st => { const n = st.q?.files.filter(x => x.state !== 'bad').length; $('lkGo').textContent = n > 1 ? `${n}개 파일에 암호 걸어 받기` : '암호 걸어 받기'; }
  });
  const lkPw = () => $('lkPw').value.normalize('NFKC'), lkPw2 = () => $('lkPw2').value.normalize('NFKC');
  // 쓸 수 없는 암호면 이유를, 쓸 수 있으면 ''를 돌려줘요.
  function lkProblem(pw) {
    if (!pw) return '암호를 넣어 주세요.';
    if ([...pw].length < 4) return '암호는 4자 이상으로 정해 주세요.';
    if (pw !== pw.trim()) return '암호 앞뒤의 빈칸은 빼 주세요. 열 때 헷갈리기 쉬워요.';
    if (pw.includes(',')) return '쉼표(,)는 암호에 넣을 수 없어요. 다른 기호를 써 주세요.';
    if (/[\u0000-\u001f\u007f]/.test(pw)) return '보이지 않는 글자가 섞여 있어요. 다시 적어 주세요.';
    if (/[\u{10000}-\u{10FFFF}]/u.test(pw)) return '이모지 같은 특수 문자는 PDF 보기 프로그램마다 다르게 읽어서 쓸 수 없어요.';
    if (new TextEncoder().encode(pw).length > 127) return '암호가 너무 길어요. 영문은 127자, 한글은 42자까지 쓸 수 있어요.';
    return '';
  }
  function lkCheck() {
    const pw = lkPw(), pw2 = lkPw2(), bad = pw ? lkProblem(pw) : '';
    const same = pw && pw2 && pw === pw2;
    $('lkPwNote').textContent = bad || (pw && /[^\x20-\x7e]/.test(pw) ? '한글도 쓸 수 있지만, 휴대폰이나 다른 컴퓨터에서 열 때 한/영을 바꿔 적어야 해요. 영문, 숫자, 기호가 가장 확실해요.' : '');
    $('lkPwNote').classList.toggle('err', !!bad);
    $('lkPw2Note').textContent = pw2 && !same ? '두 암호가 달라요.' : same ? '두 암호가 같아요.' : '';
    $('lkPw2Note').classList.toggle('err', !!(pw2 && !same)); $('lkPw2Note').classList.toggle('ok', !!same);
    if (!working($('lkGo'))) $('lkGo').disabled = !(LK.bytes && pw && !bad && same && $('lkOk').checked);
  }
  ['lkPw', 'lkPw2'].forEach(id => $(id).addEventListener('input', lkCheck));
  $('lkForm').addEventListener('submit', e => { e.preventDefault(); if (!$('lkGo').disabled) $('lkGo').click(); });
  $('lkOk').addEventListener('change', lkCheck);
  $('lkShow').addEventListener('change', e => { $('lkPw').type = $('lkPw2').type = e.target.checked ? 'text' : 'password'; });
  function lkClear() { $('lkPw').value = $('lkPw2').value = ''; $('lkShow').checked = false; $('lkPw').type = $('lkPw2').type = 'password'; lkCheck(); }
  window.addEventListener('hashchange', () => { if (!/^#lock\b/.test(location.hash)) lkClear(); });
  window.addEventListener('pagehide', lkClear);
  // 만든 파일을 PDF 보기 도구(pdf.js)로도 열어 봐요. 암호 없이는 막히고, 암호로는 열려야 해요.
  async function lkVerify(bytes, pw, pages) {
    const lib = await pdfjs();
    try { const d = await lib.getDocument({ data: bytes.slice() }).promise; d.destroy(); return false; }
    catch (e) { if (e?.name !== 'PasswordException') return false; }
    try { const d = await lib.getDocument({ data: bytes.slice(), password: pw }).promise; const ok = !pages || d.numPages === pages; d.destroy(); return ok; }
    catch { return false; }
  }
  const lkName = name => `${baseName(name)}_암호.pdf`;
  async function lkOne(bytes, pw, tick, msg) {
    let r;
    try { r = await muRun('lock', bytes, { password: pw }, { tick, msg }); }
    catch (e) {
      if (e.stop) throw e;
      if (/LOCK:bad/.test(e.message)) throw new Error('이 암호는 쓸 수 없어요. 다른 암호로 해 주세요.');
      if (/LOCK:check/.test(e.message)) throw new Error('암호를 건 파일을 다시 열어 보니 제대로 잠기지 않았어요. 받지 않았어요.');
      throw new Error('이 창에서는 PDF 엔진을 띄울 수 없어서 암호를 걸 수 없어요. 툴킷 주소에서 다시 열어 주세요.');
    }
    if (!(await lkVerify(r.bytes, pw, await PdfOps.pageCount(bytes).catch(() => 0)))) throw new Error('암호를 건 파일을 다시 열어 보니 제대로 잠기지 않았어요. 받지 않았어요.');
    return r.bytes;
  }
  $('lkGo').addEventListener('click', () => work($('lkGo'), 'lkMsg', async tick => {
    if (!LK.bytes) throw new Error('먼저 PDF를 넣어 주세요.');
    const pw = lkPw(), bad = lkProblem(pw);
    if (bad) throw new Error(bad);
    if (pw !== lkPw2()) throw new Error('두 암호가 달라요. 같은 암호를 두 번 적어 주세요.');
    if (!$('lkOk').checked) throw new Error('암호를 잊으면 열 수 없다는 안내를 확인해 주세요.');
    if (LK.q && LK.q.files.length > 1) {
      const r = await batchRun(LK, 'lkMsg', tick, async (bytes, name, tick) => ({ bytes: await lkOne(bytes, pw, tick), name: lkName(name), note: '암호를 걸었어요' }));
      await batchDone(LK, 'lkMsg', r, '모두 같은 암호예요. 암호는 파일과 다른 길(메신저, 전화)로 알려 주세요.');
      lkClear(); return;
    }
    const name = LK.name, out = await lkOne(LK.bytes, pw, tick, t => say('lkMsg', t));
    await saveFile(lkName(name), out);
    say('lkMsg', `${lkName(name)}로 받았어요. 다시 열어 보니 암호 없이는 열리지 않고, 넣은 암호로는 열려요. 암호는 파일과 다른 길(메신저, 전화)로 알려 주세요.`, 'ok');
    lkClear();
  }, lkCheck));
  lkCheck();

  /* ---------- app.js와 잇기 ---------- */
  window.More = {
    flatten, work, working, muRun, rdKeep, rdItem, lockFiles, pdfSlot, busy: () => !!busy,
    handles: href => href.split('-')[0] in MORE_HREF,
    async load(href, files) {
      const id = MORE_HREF[href.split('-')[0]], f = files[files.length - 1];
      if (id === 'pdf2img') await P2.open(f);
      else if (id === 'stamp') await ST.many(files.length > 1 ? files : [f]);
      else if (id === 'redact') await RP.many(files.length > 1 ? files : [f]);
      else if (id === 'compress') await CP.many(files.length > 1 ? files : [f]);
      else if (id === 'lock') await LK.many(files.length > 1 ? files : [f]);
      else if (id === 'sign') { for (const x of files) await window.Sign?.open(x); }
      else if (id === 'clip') await window.Clip?.open(f);
      else if (id === 'ocr') await window.Ocr?.open(f);
      else if (id === 'convert') await window.Conv?.open(files);
      else if (id === 'compare') window.Cmp?.open(files);
      else if (id === 'table') await window.Tbl?.open(f);
      else if (id === 'hwpx') await window.Hwpx?.open(f);
      else if (id === 'imgconv') { IC.items.splice(0).forEach(g => g.thumb && URL.revokeObjectURL(g.thumb)); await icAdd(files); }
    },
    show(view, sub) {
      if (view === 'stamp') smSub(sub === 'mark' ? 'mark' : sub === 'num' ? 'num' : SM.sub);
      if (view === 'pdf2img' && P2.bytes) p2Hint();
      if (view === 'qr') { setTimeout(() => $('qrText').focus(), 60); qrLib().catch(() => say('qrMsg', 'QR 코드 도구를 불러오지 못했어요. 인터넷 연결을 확인하고 새로 고쳐 주세요.', 'err')); }
      if (view === 'imgconv') icRender();
      if (view === 'redact') { rdReady(); window.HwpxRedact?.show(); }
      if (view === 'clip') window.Clip?.show(sub);
      if (view === 'ocr') window.Ocr?.show();
      if (view === 'convert') window.Conv?.show();
      if (view === 'compare') window.Cmp?.show();
      if (view === 'table') window.Tbl?.show();
      if (view === 'lock') lkCheck();
      if (view === 'sign') window.Sign?.show();
      requestAnimationFrame(() => placeAll?.());
    }
  };
  icRender();
  // 처음 연 주소가 이 도구들이면 한 번 보여 줘요(app.js가 먼저 주소를 읽었을 때 아직 이 파일이 없었어요).
  const [v0, s0] = (location.hash.slice(1) || '').split(/-(.+)/);
  if (Object.values(MORE_HREF).includes(v0)) window.More.show(v0, s0);
})();
