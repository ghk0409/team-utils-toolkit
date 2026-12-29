/* 글자 인식(OCR): 스캔 PDF나 사진에서 글자를 읽어, 원래 쪽 위에 보이지 않는 글자 층을 얹어요.
   그러면 겉모습은 그대로이고 검색, 복사, 화면 읽기가 돼요. 글자만 TXT로 받을 수도 있어요.
   Tesseract.js(Apache-2.0)와 한국어·영어 모델(tessdata_best, Apache-2.0)을 이 도구를 쓸 때만 받아요(처음 한 번 약 8MB).
   모든 처리는 이 브라우저 안에서 해요. */
(() => {
  const { $, esc, kb, say, toast, saveFile, baseName, dropZone, pdfjs, isPdf, isImg, readBytes, placeAll } = window.TK;
  const V = { js: 'vendor/tesseract.js-7.0.0/tesseract.min.js', worker: 'vendor/tesseract.js-7.0.0/worker.min.js', core: 'vendor/tesseract.js-core-7.0.0/', lang: 'vendor/tessdata-4.0.0_best_int/' };
  const abs = p => new URL(p, location.href).href;
  const O = { name: '', bytes: null, img: null, pages: 0, kind: '', busy: null };
  let libP = null, worker = null, workerP = null;
  const lib = () => (libP ||= new Promise((ok, no) => { if (window.Tesseract) return ok(window.Tesseract); const s = document.createElement('script'); s.src = abs(V.js); s.onload = () => ok(window.Tesseract); s.onerror = () => no(new Error('글자 인식 도구를 불러오지 못했어요. 새로 고쳐 다시 해 주세요.')); document.head.append(s); }));
  async function getWorker(msg) {
    if (worker) return worker;
    return (workerP ||= (async () => {
      const T = await lib();
      msg('글자 인식 모델을 받는 중이에요. 처음 한 번만 조금 걸려요…');
      const w = await T.createWorker(['kor', 'eng'], 1, { workerPath: abs(V.worker), corePath: abs(V.core), langPath: abs(V.lang), gzip: true,
        logger: m => { if (m.status && /loading|initializ/i.test(m.status) && m.progress != null) msg(`글자 인식 모델을 준비하는 중이에요… ${Math.round(m.progress * 100)}%`); } });
      worker = w; return w;
    })().catch(e => { workerP = null; throw e; }));
  }

  async function open(f) {
    if (!isPdf(f) && !isImg(f)) { toast('스캔한 PDF나 사진(JPG, PNG)을 넣어 주세요'); return; }
    let bytes; try { bytes = await readBytes(f); } catch (e) { toast(e.message); return; }
    O.name = f.name; O.kind = isPdf(f) ? 'pdf' : 'img'; O.bytes = bytes; O.img = O.kind === 'img' ? f : null;
    if (O.kind === 'pdf') {
      try { O.pages = await PdfOps.pageCount(O.bytes); } catch (e) { toast(e.message); return; }
      try { const t = await textAlready(); if (t) say('ocMsg', `이 PDF에는 이미 글자가 ${t}쪽에 들어 있어요. 그 쪽도 다시 읽어 글자 층을 더해요.`); else say('ocMsg', ''); } catch { say('ocMsg', ''); }
    } else { O.pages = 1; say('ocMsg', ''); }
    $('ocName').textContent = f.name; $('ocMeta').textContent = O.kind === 'pdf' ? `${O.pages}쪽, ${kb(f.size)}` : `사진, ${kb(f.size)}`;
    $('ocBar').hidden = false; $('ocDrop').hidden = true; $('ocMain').hidden = false; $('ocOut').hidden = true;
    $('ocRangeF').hidden = O.kind !== 'pdf'; $('ocRange').value = '';
    placeAll?.();
  }
  // 이미 글자가 있는 쪽 수(스캔이 아닌 PDF인지 알려 주려고요)
  async function textAlready() {
    const L = await pdfjs(), pdf = await L.getDocument({ data: O.bytes.slice() }).promise; let n = 0;
    try { for (let i = 1; i <= Math.min(pdf.numPages, 20); i++) { const tc = await (await pdf.getPage(i)).getTextContent(); if (tc.items.some(it => it.str && it.str.trim().length > 1)) n++; } } finally { pdf.destroy(); }
    return n;
  }

  // 그림을 고르게: 조명을 펴고(배경으로 나누기), 자잘한 점을 지우고, 거의 흰 곳은 흰색으로
  function clean(cv) {
    const w = cv.width, h = cv.height, ctx = cv.getContext('2d'), d = ctx.getImageData(0, 0, w, h), p = d.data, g = new Float32Array(w * h);
    for (let i = 0; i < w * h; i++) g[i] = p[i * 4] * .299 + p[i * 4 + 1] * .587 + p[i * 4 + 2] * .114;
    const sm = document.createElement('canvas'), s = 1 / 16; sm.width = Math.max(1, Math.round(w * s)); sm.height = Math.max(1, Math.round(h * s));
    const sc = sm.getContext('2d'); sc.filter = 'blur(2px)'; sc.drawImage(cv, 0, 0, sm.width, sm.height);
    const bg = document.createElement('canvas'); bg.width = w; bg.height = h; const bc = bg.getContext('2d'); bc.imageSmoothingQuality = 'high'; bc.drawImage(sm, 0, 0, w, h);
    const b = bc.getImageData(0, 0, w, h).data;
    const n = new Uint8ClampedArray(w * h);
    for (let i = 0; i < w * h; i++) { const bb = Math.max(1, b[i * 4] * .299 + b[i * 4 + 1] * .587 + b[i * 4 + 2] * .114); n[i] = Math.min(255, g[i] / bb * 255); }
    for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {   // 3×3 가운데 값
      const i = y * w + x, a = [n[i - w - 1], n[i - w], n[i - w + 1], n[i - 1], n[i], n[i + 1], n[i + w - 1], n[i + w], n[i + w + 1]].sort((q, r) => q - r);
      const v = a[4] > 200 ? 255 : a[4]; p[i * 4] = p[i * 4 + 1] = p[i * 4 + 2] = v; p[i * 4 + 3] = 255;
    }
    ctx.putImageData(d, 0, 0); return cv;
  }

  const MAX_PX = 12e6;
  async function pageCanvas(pdf, i, dpi) {
    const pg = await pdf.getPage(i + 1); let vp = pg.getViewport({ scale: dpi / 72 });
    const k = Math.sqrt(MAX_PX / (vp.width * vp.height)); if (k < 1) vp = pg.getViewport({ scale: dpi / 72 * k });
    const cv = document.createElement('canvas'); cv.width = Math.round(vp.width); cv.height = Math.round(vp.height);
    const ctx = cv.getContext('2d'); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, cv.width, cv.height);
    await pg.render({ canvasContext: ctx, viewport: vp }).promise; pg.cleanup();
    return cv;
  }
  async function imgCanvas(f) {
    const bmp = await createImageBitmap(f, { imageOrientation: 'from-image' });
    let w = bmp.width, h = bmp.height; const k = Math.sqrt(MAX_PX / (w * h)); if (k < 1) { w = Math.round(w * k); h = Math.round(h * k); }
    const cv = document.createElement('canvas'); cv.width = w; cv.height = h; const ctx = cv.getContext('2d'); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, w, h); ctx.drawImage(bmp, 0, 0, w, h); bmp.close?.();
    return cv;
  }
  // 한 쪽 읽기: 먼저 그대로 읽고, 확신이 낮으면 고른 그림으로 한 번 더 읽어 나은 쪽을 써요.
  async function readPage(w, cv, wantPdf) {
    let r = (await w.recognize(cv, { pdfTextOnly: true }, { text: true, pdf: wantPdf })).data;
    if (r.confidence < 80) {
      const r2 = (await w.recognize(clean(cv), { pdfTextOnly: true }, { text: true, pdf: wantPdf })).data;
      if (r2.confidence > r.confidence) r = r2;
    }
    return r;
  }

  // 글자 층(보이지 않는 글자만 있는 PDF 한 쪽)을 원래 쪽 위에 얹어요. 누운 쪽도 보이는 방향에 맞춰요.
  function overlay(L, page, emb) {
    const rot = ((page.getRotation().angle % 360) + 360) % 360, cb = page.getCropBox(), w0 = cb.width, h0 = cb.height, x0 = cb.x, y0 = cb.y;
    const vw = rot % 180 ? h0 : w0, vh = rot % 180 ? w0 : h0;
    const at = { 0: [x0, y0], 90: [x0 + w0, y0], 180: [x0 + w0, y0 + h0], 270: [x0, y0 + h0] }[rot];
    page.drawPage(emb, { x: at[0], y: at[1], width: vw, height: vh, rotate: L.degrees(rot) });
  }

  function pagesWanted() {
    if (O.kind !== 'pdf' || !$('ocRange').value.trim()) return Array.from({ length: O.pages }, (_, i) => i);
    return [...new Set(PdfOps.parseRanges($('ocRange').value, O.pages).flatMap(g => g.pages))].sort((a, b) => a - b);
  }

  async function go() {
    const btn = $('ocGo');
    if (O.busy) { O.busy.stop = true; btn.disabled = true; btn.textContent = '멈추는 중…'; return; }
    if (!O.bytes) { say('ocMsg', '먼저 스캔한 PDF나 사진을 넣어 주세요.', 'err'); return; }
    const label = btn.textContent; O.busy = { stop: false }; btn.textContent = '멈추기'; btn.classList.add('stopper');
    const msg = t => say('ocMsg', t);
    try {
      const list = pagesWanted(); if (!list.length) throw new Error('읽을 쪽이 없어요.');
      const wantPdf = $('ocAs').value === 'pdf', dpi = +$('ocDpi').value;
      const w = await getWorker(msg);
      const L = window.PDFLib, texts = [], conf = [];
      const outDoc = wantPdf ? (O.kind === 'pdf' ? await L.PDFDocument.load(O.bytes, { ignoreEncryption: false }) : await L.PDFDocument.load(await PdfOps.imagePdf(O.bytes, O.img.type || 'image/jpeg', 'image'))) : null;
      const pdf = O.kind === 'pdf' ? await (await pdfjs()).getDocument({ data: O.bytes.slice() }).promise : null;
      try {
        for (let k = 0; k < list.length; k++) {
          if (O.busy.stop) throw Object.assign(new Error('stop'), { stop: true });
          const i = list[k]; msg(`${k + 1} / ${list.length}쪽을 읽는 중이에요…`);
          const cv = pdf ? await pageCanvas(pdf, i, dpi) : await imgCanvas(O.img);
          const r = await readPage(w, cv, wantPdf);
          texts.push(list.length > 1 || O.kind === 'pdf' ? `[${i + 1}쪽]\n${r.text.trim()}` : r.text.trim()); conf.push(r.confidence);
          if (wantPdf && r.pdf) {
            const tdoc = await L.PDFDocument.load(new Uint8Array(r.pdf)); const [emb] = await outDoc.embedPdf(tdoc, [0]);
            overlay(L, outDoc.getPage(O.kind === 'pdf' ? i : 0), emb);
          }
          cv.width = cv.height = 0;
        }
      } finally { pdf?.destroy(); }
      const avg = conf.reduce((a, b) => a + b, 0) / conf.length, low = list.filter((_, k) => conf[k] < 60).map(i => i + 1);
      const txt = texts.join('\n\n');
      $('ocText').value = txt; $('ocOut').hidden = false;
      if (wantPdf) { outDoc.setProducer('팀 유틸 툴킷'); const bytes = await outDoc.save(); await saveFile(`${baseName(O.name)}_검색.pdf`, bytes); }
      else await saveFile(`${baseName(O.name)}_글자.txt`, new TextEncoder().encode(txt));
      say('ocMsg', `${list.length}쪽을 읽었어요. ${wantPdf ? '겉모습은 그대로이고, 이제 글자를 검색하고 복사할 수 있어요.' : '읽은 글자를 TXT로 받았어요.'}${low.length ? ` ${low.join(', ')}쪽은 글자가 흐려서 틀린 곳이 많을 수 있어요.` : avg < 85 ? ' 틀린 글자가 있을 수 있으니 중요한 숫자는 원본과 맞춰 봐 주세요.' : ''}`, 'ok');
    } catch (e) { say('ocMsg', e.stop ? '멈췄어요. 만들던 파일은 받지 않았어요.' : e.message, e.stop ? '' : 'err'); console.warn(e); }
    finally { O.busy = null; btn.disabled = false; btn.textContent = label; btn.classList.remove('stopper'); }
  }

  dropZone($('ocDrop'), $('ocFile'), fs => fs[0] && open(fs[0]));
  $('ocSwap').addEventListener('change', e => { const f = e.target.files[0]; e.target.value = ''; f && open(f); });
  $('ocGo').addEventListener('click', go);
  $('ocAs').addEventListener('change', () => { $('ocGo').textContent = $('ocAs').value === 'pdf' ? '검색되는 PDF로 받기' : '글자만 TXT로 받기'; });
  $('ocCopy').addEventListener('click', async () => { try { await navigator.clipboard.writeText($('ocText').value); toast('읽은 글자를 복사했어요'); } catch { $('ocText').select(); toast('글자를 골라 두었어요. 복사해 주세요'); } });

  window.Ocr = { open, show() { lib().catch(() => {}); } };
})();
