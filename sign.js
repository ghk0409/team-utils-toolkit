/* 도장·서명 넣기: 가진 도장이나 서명 그림(PNG, JPG)을 PDF 쪽 위에 끌어다 놓아요.
   - 미리보기의 그림을 끌어 옮기고, 오른쪽 아래 손잡이로 크기를 바꿔요. 키보드는 화살표로 옮기고 +, -로 크기를 바꿔요.
   - 자리는 보이는 쪽 기준(가운데의 가로·세로 비율)으로, 크기는 mm로 기억해요. 누운 쪽도 보이는 그대로 들어가요.
   - 흰 바탕 지우기: 흰 종이에 찍어 스캔한 도장처럼 바탕이 흰 그림은 흰 곳을 투명하게 바꿔요.
   - 그림을 얹을 뿐이라 인증된 전자서명(공동인증서 등)은 아니에요. 파일과 그림은 이 브라우저 밖으로 나가지 않아요.
   app.js의 도우미(window.TK)와 more.js의 pdfSlot, work를 써요. */
(function () {
  'use strict';
  const { $, toast, say, saveFile, baseName, pdfjs, renderPage } = window.TK;
  const { pdfSlot, work } = window.More;
  const MM = 72 / 25.4, MAXPX = 1600;
  const S = { i: 0, cx: 0.75, cy: 0.85, wmm: 30, img: null, white: true, tok: 0, page: null };
  const round = n => Math.round(n * 10) / 10;

  // 화면에서 보이는 자리(왼쪽 아래 기준 u, v)를 PDF 쪽의 자리로 바꿔요(쪽 번호·워터마크와 같은 셈이에요).
  function toPage(box, rot, u, v) {
    switch (rot) {
      case 90: return { x: box.x + box.width - v, y: box.y + u };
      case 180: return { x: box.x + box.width - u, y: box.y + box.height - v };
      case 270: return { x: box.x + v, y: box.y + box.height - u };
      default: return { x: box.x + u, y: box.y + v };
    }
  }
  // 보이는 쪽의 크기(vw, vh, pt)에서 그림이 놓일 자리: 왼쪽 위(x, y)와 크기(w, h), 모두 pt.
  function place(vw, vh, img, pos) {
    let w = pos.wmm * MM, h = w * img.h / img.w;
    const s = Math.min(1, vw * 0.95 / w, vh * 0.95 / h); w *= s; h *= s;   // 쪽보다 크면 쪽 안에 들어오게 줄여요
    const x = Math.min(Math.max(pos.cx * vw - w / 2, 0), vw - w), y = Math.min(Math.max(pos.cy * vh - h / 2, 0), vh - h);
    return { x, y, w, h };
  }

  /* ---------- 그림 준비 ---------- */
  // 사진 방향 정보(EXIF)를 따르고, 너무 크면 줄이고, 흰 바탕 지우기를 하면 흰 곳을 투명하게 바꿔 PNG로 만들어요.
  async function prepare(file, white) {
    let bmp;
    try { bmp = await createImageBitmap(file, { imageOrientation: 'from-image' }); }
    catch { throw new Error('그림을 열 수 없어요. PNG나 JPG 파일인지 확인해 주세요.'); }
    const k = Math.min(1, MAXPX / Math.max(bmp.width, bmp.height));
    const cv = document.createElement('canvas'); cv.width = Math.max(1, Math.round(bmp.width * k)); cv.height = Math.max(1, Math.round(bmp.height * k));
    const g = cv.getContext('2d', { willReadFrequently: true }); g.drawImage(bmp, 0, 0, cv.width, cv.height); bmp.close?.();
    const d = g.getImageData(0, 0, cv.width, cv.height), p = d.data;
    let clear = 0;
    for (let i = 3; i < p.length; i += 4) if (p[i] < 250) clear++;
    const hasAlpha = clear > p.length / 4 * 0.001;
    if (white) {
      for (let i = 0; i < p.length; i += 4) {
        const m = Math.min(p[i], p[i + 1], p[i + 2]);
        if (m >= 240) p[i + 3] = 0;
        else if (m > 200) p[i + 3] = Math.round(p[i + 3] * (240 - m) / 40);
      }
      g.putImageData(d, 0, 0);
    }
    const blob = await new Promise((ok, no) => cv.toBlob(b => b ? ok(b) : no(new Error('그림을 만들지 못했어요.')), 'image/png'));
    return { bytes: new Uint8Array(await blob.arrayBuffer()), url: URL.createObjectURL(blob), w: cv.width, h: cv.height, hasAlpha, name: file.name, file };
  }
  async function setImage(file, white) {
    const was = S.img;
    const img = await prepare(file, white);
    if (was) URL.revokeObjectURL(was.url);
    S.img = img; S.white = white; $('sgWhite').checked = white;
    $('sgImgName').textContent = file.name; $('sgImgMeta').textContent = `${img.w} × ${img.h}px${img.hasAlpha && !white ? ', 투명 바탕' : ''}`;
    $('sgBoxImg').src = img.url; $('sgImgBar').hidden = false; $('sgImgDrop').hidden = true;
    layout(); ready();
  }
  async function takeImage(file) {
    if (!file) return;
    if (!/^image\/(png|jpeg)$/.test(file.type) && !/\.(png|jpe?g)$/i.test(file.name)) { toast('도장·서명 그림은 PNG나 JPG 파일만 넣을 수 있어요'); return; }
    if (window.More.busy?.()) { toast('지금 하는 일이 끝난 뒤에 바꿔 주세요'); return; }
    try {
      // 투명한 PNG는 그대로, 바탕이 있는 그림(JPG 포함)은 흰 바탕을 지우는 것으로 시작해요.
      const probe = await prepare(file, false); URL.revokeObjectURL(probe.url);
      await setImage(file, !probe.hasAlpha);
      say('sgMsg', probe.hasAlpha ? '투명 바탕 PNG라 그대로 넣어요.' : '흰 바탕을 지웠어요. 그림이 흐려 보이면 흰 바탕 지우기를 꺼 보세요.');
    } catch (e) { say('sgMsg', e.message, 'err'); }
  }

  /* ---------- PDF ---------- */
  const SG = pdfSlot('sg', async st => { S.i = 0; S.page = null; say('sgMsg', ''); await draw(); ready(); });
  async function draw() {
    if (!SG.bytes) return; const tok = ++S.tok;
    try {
      const pdf = await SG.doc(), pv = $('sgPv');
      const cssW = Math.min(480, (pv.parentElement.clientWidth || 480) - 4);
      const r = await renderPage(pdf, S.i, cssW); if (tok !== S.tok) return;
      const cv = $('sgCv'); cv.width = r.cv.width; cv.height = r.cv.height; cv.getContext('2d').drawImage(r.cv, 0, 0);
      cv.style.width = cssW + 'px'; cv.style.height = Math.round(cssW * r.h / r.w) + 'px';
      S.page = { vw: r.w, vh: r.h, cssW };
      $('sgPno').textContent = `${S.i + 1} / ${SG.pages}쪽`;
      layout();
    } catch (e) { say('sgMsg', e.message, 'err'); }
  }
  // 화면에 실제로 보이는 미리보기 폭(px). 좁은 화면에서는 CSS가 줄일 수 있어서 늘 실제 폭으로 셈해요.
  const shownW = () => $('sgCv').getBoundingClientRect().width || S.page.cssW;
  // 미리보기 위의 그림 자리를 S(가운데 비율, mm)에서 다시 그려요.
  function layout() {
    const box = $('sgBox');
    if (!S.page || !S.img) { box.hidden = true; return; }
    const { vw, vh } = S.page, k = shownW() / vw, r = place(vw, vh, S.img, S);
    Object.assign(box.style, { left: r.x * k + 'px', top: r.y * k + 'px', width: r.w * k + 'px', height: r.h * k + 'px' });
    box.hidden = false;
    const wmm = round(r.w / MM);
    $('sgW').value = Math.round(S.wmm); $('sgWv').textContent = `${Math.round(wmm)}mm`;
    box.setAttribute('aria-valuetext', `가로 ${Math.round(wmm)}mm, 왼쪽에서 ${Math.round(r.x / MM)}mm, 위에서 ${Math.round(r.y / MM)}mm`);
    $('sgPos').textContent = `가로 ${Math.round(wmm)}mm · 왼쪽에서 ${Math.round(r.x / MM)}mm · 위에서 ${Math.round(r.y / MM)}mm`;
  }
  function ready() {
    const okScope = (() => { try { return targets().length > 0; } catch { return false; } })();
    if (!window.More.working($('sgGo'))) $('sgGo').disabled = !(SG.bytes && S.img && okScope);
    $('sgMain').hidden = !SG.bytes;
    $('sgMakeCard').hidden = !!SG.bytes;
    $('sgHeld').hidden = !(S.img && !SG.bytes);
    if (S.img && !SG.bytes) $('sgHeld').textContent = `${S.img.name}을(를) 준비해 뒀어요. PDF를 넣으면 바로 놓을 수 있어요.`;
  }
  function targets() {
    const v = $('sgScope').value, n = SG.pages;
    if (v === 'all') return Array.from({ length: n }, (_, i) => i);
    if (v === 'last') return [n - 1];
    if (v === 'pick') return [...new Set(window.PdfOps.parseRanges($('sgRange').value, n).flatMap(g => g.pages))].sort((a, b) => a - b);
    return [S.i];
  }

  /* ---------- 끌기, 크기, 키보드 ---------- */
  function moveTo(cx, cy) {
    const { vw, vh } = S.page, r = place(vw, vh, S.img, S);
    const hw = r.w / 2 / vw, hh = r.h / 2 / vh;
    S.cx = Math.min(Math.max(cx, hw), 1 - hw); S.cy = Math.min(Math.max(cy, hh), 1 - hh); layout();
  }
  // 크기 바꾸기. 슬라이더와 +, - 키는 가운데를 두고, 손잡이 끌기(at = 왼쪽 위 pt)는 왼쪽 위를 두고 키워요.
  function setW(mm, at) {
    if (!S.page || !S.img) return;
    const { vw, vh } = S.page, ar = S.img.w / S.img.h;
    let max = Math.min(vw * 0.95, vh * 0.95 * ar) / MM;
    if (at) max = Math.min(max, (vw - at.x) / MM, (vh - at.y) * ar / MM);   // 손잡이 쪽이 쪽 가장자리를 넘지 않게
    S.wmm = Math.min(Math.max(mm, 5), Math.max(5, max));
    if (!at) { moveTo(S.cx, S.cy); return; }
    const w = S.wmm * MM, h = w / ar;
    S.cx = (at.x + w / 2) / vw; S.cy = (at.y + h / 2) / vh; moveTo(S.cx, S.cy);
  }
  const box = $('sgBox');
  box.addEventListener('pointerdown', e => {
    if (!S.page) return; e.preventDefault(); box.focus({ preventScroll: true });
    const resize = !!e.target.closest('.sg-handle'), k = shownW() / S.page.vw, rect = $('sgCv').getBoundingClientRect();
    const r0 = place(S.page.vw, S.page.vh, S.img, S);
    const start = { x: e.clientX, y: e.clientY, cx: S.cx, cy: S.cy, w: r0.w / MM, at: { x: r0.x, y: r0.y } };
    box.setPointerCapture(e.pointerId); box.classList.add('drag');
    const mv = ev => {
      if (resize) setW(start.w + (Math.abs(ev.clientX - start.x) >= Math.abs((ev.clientY - start.y) * S.img.w / S.img.h) ? ev.clientX - start.x : (ev.clientY - start.y) * S.img.w / S.img.h) / k / MM, start.at);
      else moveTo(start.cx + (ev.clientX - start.x) / rect.width, start.cy + (ev.clientY - start.y) / rect.height);
    };
    const up = () => { box.removeEventListener('pointermove', mv); box.removeEventListener('pointerup', up); box.removeEventListener('pointercancel', up); box.classList.remove('drag'); };
    box.addEventListener('pointermove', mv); box.addEventListener('pointerup', up); box.addEventListener('pointercancel', up);
  });
  box.addEventListener('keydown', e => {
    if (!S.page) return;
    const st = (e.shiftKey ? 10 : 1) * MM, dx = st / S.page.vw, dy = st / S.page.vh;
    const k = { ArrowLeft: [-dx, 0], ArrowRight: [dx, 0], ArrowUp: [0, -dy], ArrowDown: [0, dy] }[e.key];
    if (k) { e.preventDefault(); moveTo(S.cx + k[0], S.cy + k[1]); return; }
    if (e.key === '+' || e.key === '=') { e.preventDefault(); setW(S.wmm + (e.shiftKey ? 5 : 1)); }
    if (e.key === '-' || e.key === '_') { e.preventDefault(); setW(S.wmm - (e.shiftKey ? 5 : 1)); }
  });
  $('sgW').addEventListener('input', e => setW(+e.target.value));
  $('sgWhite').addEventListener('change', async e => { if (S.img) { try { await setImage(S.img.file, e.target.checked); } catch (er) { say('sgMsg', er.message, 'err'); } } });
  $('sgPrev').addEventListener('click', () => { if (SG.bytes && S.i > 0) { S.i--; draw(); ready(); } });
  $('sgNext').addEventListener('click', () => { if (SG.bytes && S.i < SG.pages - 1) { S.i++; draw(); ready(); } });
  $('sgScope').addEventListener('change', () => { $('sgRangeF').hidden = $('sgScope').value !== 'pick'; ready(); });
  $('sgRange').addEventListener('input', ready);
  window.TK.dropZone($('sgImgDrop'), $('sgImgFile'), fs => takeImage(fs[0]));
  $('sgImgSwap').addEventListener('change', e => { const f = e.target.files[0]; e.target.value = ''; takeImage(f); });
  window.addEventListener('resize', () => { if (!$('v-sign').hidden) draw(); });

  /* ---------- 넣어서 받기 ---------- */
  $('sgGo').addEventListener('click', () => work($('sgGo'), 'sgMsg', async tick => {
    if (!SG.bytes) throw new Error('먼저 PDF를 넣어 주세요.');
    if (!S.img) throw new Error('도장이나 서명 그림을 넣어 주세요.');
    // 시작할 때의 파일, 그림, 자리를 그대로 써요. 도는 동안 바뀌어도 결과가 섞이지 않아요.
    const snap = { bytes: SG.bytes, name: SG.name, img: S.img, pos: { cx: S.cx, cy: S.cy, wmm: S.wmm }, list: targets() };
    if (!snap.list.length) throw new Error('넣을 쪽을 골라 주세요.');
    const doc = await window.PdfOps.load(snap.bytes), png = await doc.embedPng(snap.img.bytes), pages = doc.getPages(), { degrees } = window.PDFLib;
    for (const i of snap.list) {
      await tick();
      const p = pages[i], b = p.getCropBox(), rot = ((p.getRotation().angle % 360) + 360) % 360;
      const vw = rot % 180 ? b.height : b.width, vh = rot % 180 ? b.width : b.height, r = place(vw, vh, snap.img, snap.pos);
      const at = toPage(b, rot, r.x, vh - r.y - r.h);
      p.drawImage(png, { x: at.x, y: at.y, width: r.w, height: r.h, rotate: degrees(rot) });
    }
    const out = await doc.save(), name = `${baseName(snap.name)}_도장.pdf`;
    await saveFile(name, out);
    say('sgMsg', `${name}로 받았어요. ${snap.list.length === 1 ? `${snap.list[0] + 1}쪽에` : `${snap.list.length}쪽에`} 넣었어요.`, 'ok');
  }, ready));

  // 도장·서명 만들기(seal.js)에서 만든 투명 PNG를 써요. PDF가 아직 없어도 기억해 뒀다가 PDF를 넣으면 놓아요.
  async function useMade(file) {
    if (window.More.busy?.()) { toast('지금 하는 일이 끝난 뒤에 바꿔 주세요'); return; }
    S.wmm = /^도장_/.test(file.name) ? 20 : 45;
    await setImage(file, false);
    say('sgMsg', SG.bytes ? '만든 그림을 넣었어요. 미리보기에서 끌어 자리를 잡아 주세요.' : '');
    ready();
  }
  // 준비해 둔 도장·서명 그림을 잊어요(도장·서명 넣기를 떠날 때). 넣은 PDF와 받은 파일은 그대로예요.
  function forget() {
    if (S.img) URL.revokeObjectURL(S.img.url);
    S.img = null; $('sgBoxImg').removeAttribute('src'); $('sgBox').hidden = true;
    $('sgImgBar').hidden = true; $('sgImgDrop').hidden = false; $('sgImgName').textContent = $('sgImgMeta').textContent = '';
    say('sgMsg', ''); ready();
  }
  window.Sign = {
    useMade, forget,
    open: f => (/\.(png|jpe?g)$/i.test(f.name) || /^image\//.test(f.type)) ? takeImage(f) : SG.many([f]),
    show: () => { ready(); if (SG.bytes) draw(); },
    _t: { place, toPage, S }
  };
})();
