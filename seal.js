/* 도장·서명 만들기: 이름을 적어 빨간 도장을 만들거나, 마우스나 손가락으로 서명을 그려요.
   - 만든 그림은 투명 바탕 PNG예요. '이 그림 쓰기'로 도장·서명 넣기에 바로 쓰거나, 'PNG로 받기'로 따로 받아요.
   - 도장 글씨는 함께 둔 글꼴(나눔명조 ExtraBold, Pretendard)로만 그려요. 글꼴을 다 받은 뒤에 그리고,
     글꼴에 없는 글자는 네모로 그리지 않고 어떤 글자인지 알려 줘요.
   - 만든 그림과 적은 글자는 이 브라우저 밖으로 나가지 않고 어디에도 남지 않아요.
   - 등록된 인감이나 인증된 전자서명을 대신하지 않아요. */
(function () {
  'use strict';
  const { $, toast, say, saveFile } = window.TK;
  const RED = '#c8102e', SIZE = 600, MAXCH = 12;
  const FONTS = { myeongjo: { family: 'Nanum Myeongjo', css: '800' }, gothic: { family: 'Pretendard Variable', css: '800' } };
  const M = { tab: 'seal', shape: 'circle', font: 'myeongjo', ink: '#111111', pen: 3.5, strokes: [], seal: null, tok: 0 };
  const pressed = (box, v) => box.querySelectorAll('button[data-v]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.v === v)));
  const pills = (id, key, cb) => $(id).addEventListener('click', e => { const b = e.target.closest('button[data-v]'); if (!b) return; M[key] = isNaN(+b.dataset.v) || key === 'ink' ? b.dataset.v : +b.dataset.v; pressed($(id), b.dataset.v); cb?.(); });

  /* ---------- 글꼴: 가진 글자 범위 ---------- */
  // document.fonts의 @font-face마다 unicode-range가 있어요. 그 범위 밖의 글자는 이 글꼴에 없는 글자예요.
  const ranges = {};
  function rangesOf(family) {
    if (ranges[family]) return ranges[family];
    const out = [];
    document.fonts.forEach(f => {
      if (f.family.replace(/['"]/g, '') !== family) return;
      for (const part of (f.unicodeRange || 'U+0-10FFFF').split(',')) {
        const m = part.trim().match(/^U\+([0-9a-f?]+)(?:-([0-9a-f]+))?$/i); if (!m) continue;
        if (m[1].includes('?')) out.push([parseInt(m[1].replace(/\?/g, '0'), 16), parseInt(m[1].replace(/\?/g, 'f'), 16)]);
        else out.push([parseInt(m[1], 16), parseInt(m[2] || m[1], 16)]);
      }
    });
    return (ranges[family] = out);
  }
  function missing(text, family) {
    const rs = rangesOf(family);
    if (!rs.length) return null;   // 글꼴 목록을 읽지 못했어요
    return [...new Set([...text].filter(ch => ch.trim() && !rs.some(([a, b]) => { const c = ch.codePointAt(0); return c >= a && c <= b; })))];
  }

  /* ---------- 도장 ---------- */
  // 글자 놓기: 1~3자는 한 줄로 세로로, 4자는 두 줄(오른쪽 줄부터 위에서 아래로, 전통 도장 읽는 순서),
  // 5자부터는 가로 줄로(한 줄에 많아야 4자, 줄마다 비슷하게 나눠요). cells: [글자, 열, 행]
  function grid(chars) {
    const n = chars.length;
    // 영문과 숫자만이면 가로로 읽어요(한 줄에 많아야 6자).
    if (!chars.some(t => /[\u3131-\u318e\uac00-\ud7a3\u4e00-\u9fff\uf900-\ufaff]/.test(t))) {
      const rows = Math.ceil(n / 6), cols = Math.ceil(n / rows);
      return { cols, rows, cells: chars.map((t, i) => [t, i % cols + (Math.floor(i / cols) === rows - 1 ? (cols - (n - cols * (rows - 1))) / 2 : 0), Math.floor(i / cols)]) };
    }
    if (n <= 3) return { cols: 1, rows: n, cells: chars.map((t, i) => [t, 0, i]) };
    if (n === 4) return { cols: 2, rows: 2, cells: chars.map((t, i) => [t, 1 - Math.floor(i / 2), i % 2]), note: '네 글자는 오른쪽 줄부터 위에서 아래로 읽어요.' };
    const rows = Math.ceil(n / 4), per = [];
    for (let r = 0, left = n; r < rows; r++) { const k = Math.ceil(left / (rows - r)); per.push(k); left -= k; }
    const cols = Math.max(...per), cells = []; let i = 0;
    per.forEach((k, r) => { for (let c = 0; c < k; c++) cells.push([chars[i++], c + (cols - k) / 2, r]); });
    return { cols, rows, cells };
  }
  async function drawSeal() {
    const text = $('mkText').value.replace(/\s+/g, ''), cv = $('mkSealCv'), tok = ++M.tok;
    const g = cv.getContext('2d'); cv.width = cv.height = SIZE; g.clearRect(0, 0, SIZE, SIZE);
    M.seal = null; $('mkUse').disabled = $('mkPng').disabled = true;
    if (!text) { say('mkSealNote', '도장에 넣을 이름이나 글자를 적어 주세요.'); return; }
    const chars = [...text];
    if (chars.length > MAXCH) { say('mkSealNote', `도장 글자는 ${MAXCH}자까지 넣을 수 있어요.`, 'err'); return; }
    const F = FONTS[M.font], font = s => `${F.css} ${s}px "${F.family}"`;
    say('mkSealNote', '글꼴을 받는 중이에요…');
    try { await document.fonts.load(font(100), text); } catch {}
    if (tok !== M.tok) return;
    const miss = missing(text, F.family);
    if (miss === null || !document.fonts.check(font(100), text)) { say('mkSealNote', '도장 글꼴을 받지 못했어요. 인터넷 연결을 확인하고 다시 해 주세요.', 'err'); return; }
    if (miss.length) { say('mkSealNote', `이 글씨에는 "${miss.join(' ')}" 글자가 없어서 도장을 만들 수 없어요. 다른 글씨를 고르거나 글자를 바꿔 주세요.`, 'err'); return; }
    const L = grid(chars);
    // 테두리와 글자 칸: 동그라미·타원은 안쪽에 꼭 맞는 네모(열:행 비율)에, 네모는 안쪽 여백만 두고 글자를 넣어요.
    const c = SIZE / 2, lw = SIZE * (chars.length > 6 ? 0.035 : 0.045), pad = lw / 2 + 6;
    g.strokeStyle = g.fillStyle = RED; g.lineWidth = lw;
    let hx, hy;   // 글자가 들어갈 네모의 가로, 세로 반
    if (M.shape === 'square') {
      g.beginPath(); g.roundRect(pad, pad, SIZE - pad * 2, SIZE - pad * 2, SIZE * 0.06); g.stroke();
      hx = hy = c - pad - lw * 1.4;
    } else {
      const ra = M.shape === 'oval' ? (c - pad) * 0.74 : c - pad, rb = c - pad;
      g.beginPath(); g.ellipse(c, c, ra, rb, 0, 0, Math.PI * 2); g.stroke();
      const a = ra - lw * 1.2, b = rb - lw * 1.2, t = 1 / Math.hypot(L.cols / a, L.rows / b);
      hx = t * L.cols * 0.96; hy = t * L.rows * 0.96;
    }
    const cw = hx * 2 / L.cols, ch = hy * 2 / L.rows;
    g.textAlign = 'left'; g.textBaseline = 'alphabetic';
    // 글자마다 칸을 채워요. 가로로 넓힐 때는 세로의 1.4배까지만(글자가 너무 퍼지지 않게).
    for (const [t, x, y] of L.cells) {
      const s = 100; g.font = font(s); const m = g.measureText(t);
      const gw = (m.actualBoundingBoxLeft + m.actualBoundingBoxRight) || s, gh = (m.actualBoundingBoxAscent + m.actualBoundingBoxDescent) || s;
      let ky = ch * 0.92 / gh, kx = cw * 0.92 / gw;
      kx = Math.min(kx, ky * 1.4); ky = Math.min(ky, kx * 1.4);
      const cx = c - hx + cw * (x + 0.5), cy = c - hy + ch * (y + 0.5);
      g.save(); g.translate(cx, cy); g.scale(kx, ky);
      g.fillText(t, -(m.actualBoundingBoxRight - m.actualBoundingBoxLeft) / 2, (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2);
      g.restore();
    }
    M.seal = { name: text };
    say('mkSealNote', L.note || '');
    $('mkUse').disabled = $('mkPng').disabled = false;
  }
  let sealT;
  // 글자를 바꾸면 바로 버튼을 끄고(앞 이름의 도장을 받지 않게), 잠깐 뒤에 다시 그려요.
  const sealLater = () => { clearTimeout(sealT); M.tok++; M.seal = null; $('mkUse').disabled = $('mkPng').disabled = true; sealT = setTimeout(drawSeal, 180); };
  $('mkText').addEventListener('input', sealLater);
  pills('mkShape', 'shape', drawSeal); pills('mkFont', 'font', drawSeal);

  /* ---------- 서명 ---------- */
  const sig = $('mkSigCv');
  function sigSize() {
    const r = sig.getBoundingClientRect(), dpr = Math.min(window.devicePixelRatio || 1, 2);
    if (!r.width) return;
    const w = Math.round(r.width * dpr), h = Math.round(r.height * dpr);
    if (sig.width !== w || sig.height !== h) { sig.width = w; sig.height = h; }
    sigDraw();
  }
  // 선은 화면 크기와 상관없게 0~1 비율로 기억해요(창 크기가 바뀌어도 그대로 다시 그려요).
  function sigDraw(target, box) {
    const cv = target || sig, g = cv.getContext('2d'), W = cv.width, H = cv.height;
    const sw = box ? box.sw : sig.width, sh = box ? box.sh : sig.height, ox = box ? box.x : 0, oy = box ? box.y : 0, k = box ? box.k : 1;
    g.clearRect(0, 0, W, H); g.lineCap = g.lineJoin = 'round';
    for (const st of M.strokes) {
      g.strokeStyle = st.ink; g.lineWidth = st.pen * (sw / 600) * 1.6 * k;
      const P = st.p.map(([x, y]) => [(x * sw - ox) * k, (y * sh - oy) * k]);
      g.beginPath();
      if (P.length === 1) { g.arc(P[0][0], P[0][1], g.lineWidth / 2, 0, Math.PI * 2); g.fillStyle = st.ink; g.fill(); continue; }
      g.moveTo(P[0][0], P[0][1]);
      for (let i = 1; i < P.length - 1; i++) { const mx = (P[i][0] + P[i + 1][0]) / 2, my = (P[i][1] + P[i + 1][1]) / 2; g.quadraticCurveTo(P[i][0], P[i][1], mx, my); }
      g.lineTo(P[P.length - 1][0], P[P.length - 1][1]); g.stroke();
    }
    if (!target) $('mkUse').disabled = $('mkPng').disabled = !M.strokes.length;
  }
  // 한 번에 한 손가락(포인터)만 따라가요. 서명하는 동안 손바닥이나 다른 손가락이 닿아도 무시해요.
  let active = null;
  sig.addEventListener('pointerdown', e => {
    e.preventDefault(); if (active !== null) return;
    active = e.pointerId; sig.setPointerCapture(e.pointerId);
    const r = sig.getBoundingClientRect(), pt = ev => [(ev.clientX - r.left) / r.width, (ev.clientY - r.top) / r.height];
    const st = { ink: M.ink, pen: M.pen, p: [pt(e)] }; M.strokes.push(st); sigDraw();
    const mv = ev => { if (ev.pointerId !== active) return; for (const c of ev.getCoalescedEvents?.() || [ev]) st.p.push(pt(c)); sigDraw(); };
    const up = ev => { if (ev.pointerId !== active) return; active = null; sig.removeEventListener('pointermove', mv); sig.removeEventListener('pointerup', up); sig.removeEventListener('pointercancel', up); };
    sig.addEventListener('pointermove', mv); sig.addEventListener('pointerup', up); sig.addEventListener('pointercancel', up);
  });
  ['touchstart', 'touchmove'].forEach(t => sig.addEventListener(t, e => e.preventDefault(), { passive: false }));   // 서명하는 동안 화면이 움직이지 않게
  $('mkUndo').addEventListener('click', () => { M.strokes.pop(); sigDraw(); });
  $('mkClear').addEventListener('click', () => { M.strokes = []; sigDraw(); });
  pills('mkInk', 'ink'); pills('mkPen', 'pen');
  window.addEventListener('resize', () => { if ($('mkDlg').open && M.tab === 'sig') sigSize(); });
  // 서명을 둘러싼 만큼만 잘라 투명 PNG로 만들어요(긴 쪽 1200px).
  function sigCanvas() {
    if (!M.strokes.length) return null;
    const sw = sig.width, sh = sig.height; let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9, lw = 0;
    for (const st of M.strokes) { lw = Math.max(lw, st.pen * (sw / 600) * 1.6); for (const [x, y] of st.p) { x0 = Math.min(x0, x * sw); y0 = Math.min(y0, y * sh); x1 = Math.max(x1, x * sw); y1 = Math.max(y1, y * sh); } }
    const pad = lw + 6; x0 -= pad; y0 -= pad; x1 += pad; y1 += pad;
    const k = Math.min(4, 1200 / Math.max(x1 - x0, y1 - y0));
    const cv = document.createElement('canvas'); cv.width = Math.max(1, Math.round((x1 - x0) * k)); cv.height = Math.max(1, Math.round((y1 - y0) * k));
    sigDraw(cv, { x: x0, y: y0, k, sw, sh }); return cv;
  }

  /* ---------- 탭, 열기, 받기 ---------- */
  function tab(t) {
    M.tab = t;
    $('mkTabSeal').setAttribute('aria-selected', String(t === 'seal')); $('mkTabSig').setAttribute('aria-selected', String(t === 'sig'));
    $('mkTabSeal').tabIndex = t === 'seal' ? 0 : -1; $('mkTabSig').tabIndex = t === 'sig' ? 0 : -1;
    $('mkSeal').hidden = t !== 'seal'; $('mkSig').hidden = t !== 'sig'; say('mkMsg', '');
    if (t === 'sig') requestAnimationFrame(sigSize); else drawSeal();
  }
  $('mkTabSeal').addEventListener('click', () => tab('seal')); $('mkTabSig').addEventListener('click', () => tab('sig'));
  $('mkDlg').querySelector('[role=tablist]').addEventListener('keydown', e => { if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') { e.preventDefault(); const t = M.tab === 'seal' ? 'sig' : 'seal'; tab(t); $(t === 'seal' ? 'mkTabSeal' : 'mkTabSig').focus(); } });
  function open(t) { const d = $('mkDlg'); if (!d.open) d.showModal(); tab(t || M.tab); if ((t || M.tab) === 'seal') setTimeout(() => $('mkText').focus(), 50); }
  $('mkClose').addEventListener('click', () => $('mkDlg').close());
  async function made() {
    if (M.tab === 'seal') { clearTimeout(sealT); if (!M.seal || M.seal.name !== $('mkText').value.replace(/\s+/g, '')) await drawSeal(); }
    const cv = M.tab === 'seal' ? (M.seal && $('mkSealCv')) : sigCanvas();
    if (!cv) { say('mkMsg', M.tab === 'seal' ? '먼저 도장에 넣을 글자를 적어 주세요.' : '먼저 서명을 그려 주세요.', 'err'); return null; }
    const blob = await new Promise((ok, no) => cv.toBlob(b => b ? ok(b) : no(new Error('그림을 만들지 못했어요.')), 'image/png'));
    const name = M.tab === 'seal' ? `도장_${M.seal.name}.png` : '서명.png';
    return new File([blob], name, { type: 'image/png' });
  }
  $('mkPng').addEventListener('click', async () => { try { const f = await made(); if (f) { await saveFile(f.name, f); say('mkMsg', `${f.name}로 받았어요. 다음에는 '다른 그림'으로 이 파일을 바로 넣을 수 있어요.`, 'ok'); } } catch (e) { say('mkMsg', e.message, 'err'); } });
  $('mkUse').addEventListener('click', async () => {
    try { const f = await made(); if (!f) return; await window.Sign.useMade(f); $('mkDlg').close(); }
    catch (e) { say('mkMsg', e.message, 'err'); }
  });
  ['sgMake', 'sgMake2'].forEach(id => $(id).addEventListener('click', () => open()));
  // 도장·서명 넣기를 떠나면 적은 글자, 그린 서명, 만든 도장을 지워요. 함께 쓰는 컴퓨터에서 다음 사람이 보지 않게요.
  function clear() {
    clearTimeout(sealT); M.tok++; M.strokes = []; M.seal = null; active = null;
    $('mkText').value = ''; const g = $('mkSealCv').getContext('2d'); g.clearRect(0, 0, $('mkSealCv').width, $('mkSealCv').height);
    sig.getContext('2d').clearRect(0, 0, sig.width, sig.height);
    $('mkUse').disabled = $('mkPng').disabled = true; say('mkMsg', ''); say('mkSealNote', '');
    if ($('mkDlg').open) $('mkDlg').close();
  }
  window.addEventListener('hashchange', () => { if (!/^#sign\b/.test(location.hash)) { clear(); window.Sign?.forget(); } });
  window.addEventListener('pagehide', () => { clear(); window.Sign?.forget(); });
  window.Seal = { open, clear, _t: { grid, missing, rangesOf, M, drawSeal, sigCanvas } };
})();
