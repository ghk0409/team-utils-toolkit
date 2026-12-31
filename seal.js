/* 도장·서명 만들기: 이름으로 빨간 도장을 만들거나, 이름을 적어 손글씨체로 서명을 만들거나, 직접 그려요.
   - 만든 그림은 투명 바탕 PNG예요. '이 그림 쓰기'로 도장·서명 넣기에 바로 쓰거나, 'PNG로 받기'로 따로 받아요.
   - 도장 모양과 글씨, 서명 손글씨체는 지금 적은 이름으로 그린 작은 그림을 보고 골라요.
   - 글씨는 함께 둔 글꼴로만 그려요(모두 SIL OFL 1.1). 글꼴 파일은 이 창을 열 때 붙이고, 적은 글자가 든 조각만 받아요.
     글꼴을 다 받은 뒤에 그리고, 글꼴에 없는 글자는 네모로 그리지 않고 어떤 글자인지 알려 줘요.
   - 만든 그림과 적은 글자는 이 브라우저 밖으로 나가지 않고, 도장·서명 넣기를 떠나면 지워요.
   - 등록된 인감이나 인증된 전자서명을 대신하지 않아요. */
(function () {
  'use strict';
  const { $, say, saveFile } = window.TK;
  const RED = '#c8102e', SIZE = 600, MAXCH = 12;
  // 도장 글씨
  const SEAL_FONTS = [
    { id: 'myeongjo', name: '명조', family: 'Nanum Myeongjo', w: 800, css: 'vendor/nanum-myeongjo-5.2.8/nanum-myeongjo-800.css' },
    { id: 'gothic', name: '고딕', family: 'Pretendard Variable', w: 800, css: null },
    { id: 'brush', name: '붓글씨', family: 'Song Myung', w: 400, css: 'vendor/song-myung-5.3.2/song-myung-400.css' },
    { id: 'round', name: '손글씨', family: 'Yeon Sung', w: 400, css: 'vendor/yeon-sung-5.3.1/yeon-sung-400.css' }
  ];
  // 서명 손글씨체
  const HANDS = [
    { id: 'pen', name: '펜 글씨', family: 'Nanum Pen Script', w: 400, css: 'vendor/nanum-pen-script-5.3.1/nanum-pen-script-400.css' },
    { id: 'brushpen', name: '붓펜 글씨', family: 'Nanum Brush Script', w: 400, css: 'vendor/nanum-brush-script-5.3.1/nanum-brush-script-400.css' },
    { id: 'dokdo', name: '흘림 글씨', family: 'East Sea Dokdo', w: 400, css: 'vendor/east-sea-dokdo-5.3.1/east-sea-dokdo-400.css' },
    { id: 'gaegu', name: '또박 글씨', family: 'Gaegu', w: 700, css: 'vendor/gaegu-5.3.1/gaegu-700.css' }
  ];
  const SHAPES = [['circle', '동그라미'], ['double', '이중 동그라미'], ['oval', '타원'], ['square', '네모'], ['soft', '둥근 네모']];
  const M = { tab: 'seal', shape: 'circle', font: 'myeongjo', withIn: false, mode: 'type', hand: 'pen', ink: '#111111', pen: 3.5, strokes: [], seal: null, sigOk: false, tok: 0, htok: 0 };
  const pressed = (box, v) => box.querySelectorAll('button[data-v]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.v === v)));
  const fontOf = (F, s) => `${F.w} ${s}px "${F.family}"`;

  /* ---------- 글꼴: 이 창을 열 때 붙이고, 가진 글자 범위로 없는 글자를 찾아요 ---------- */
  let cssP = null;
  function addFonts() {
    if (cssP) return cssP;
    cssP = Promise.all([...SEAL_FONTS, ...HANDS].filter(F => F.css).map(F => new Promise(ok => {
      const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = F.css; l.onload = l.onerror = () => ok(); document.head.appendChild(l);
    })));
    return cssP;
  }
  const ranges = {};
  function rangesOf(family) {
    if (ranges[family]?.length) return ranges[family];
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
  // 글꼴을 받고 쓸 수 있는지 봐요: '' = 됨, 아니면 이유.
  async function ready(F, text) {
    await addFonts();
    try { await document.fonts.load(fontOf(F, 100), text); } catch {}
    const miss = missing(text, F.family);
    if (miss === null || !document.fonts.check(fontOf(F, 100), text)) return { why: '글꼴을 받지 못했어요' };
    if (miss.length) return { why: `"${miss.join(' ')}" 글자가 없어요`, miss };
    return { why: '' };
  }

  /* ---------- 도장 ---------- */
  const isCJK = t => /[\u3131-\u318e\uac00-\ud7a3\u4e00-\u9fff\uf900-\ufaff]/.test(t);
  // 글자 놓기. cells: [글자, 열, 행, 세로 칸 수]. 열 0이 왼쪽이에요.
  // '인'을 붙이면 전통 도장처럼 오른쪽 줄부터 위에서 아래로 두 자씩 놓고, '인'이 혼자 남으면 두 칸을 다 써요.
  function grid(chars, withIn) {
    const n = chars.length;
    if (withIn && n >= 2 && n <= 6) {
      const cols = Math.ceil(n / 2), cells = [];
      chars.forEach((t, i) => cells.push([t, cols - 1 - Math.floor(i / 2), i % 2, 1]));
      if (n % 2) cells[n - 1][3] = 2;   // 마지막 줄에 '인'만 있으면 두 칸 높이로
      return { cols, rows: 2, cells, note: '오른쪽 줄부터 위에서 아래로 읽어요.' };
    }
    if (!chars.some(isCJK)) {   // 영문·숫자만이면 가로로(한 줄에 많아야 6자)
      const rows = Math.ceil(n / 6), cols = Math.ceil(n / rows);
      return { cols, rows, cells: chars.map((t, i) => [t, i % cols + (Math.floor(i / cols) === rows - 1 ? (cols - (n - cols * (rows - 1))) / 2 : 0), Math.floor(i / cols), 1]) };
    }
    if (n <= 3) return { cols: 1, rows: n, cells: chars.map((t, i) => [t, 0, i, 1]) };
    if (n === 4) return { cols: 2, rows: 2, cells: chars.map((t, i) => [t, 1 - Math.floor(i / 2), i % 2, 1]), note: '네 글자는 오른쪽 줄부터 위에서 아래로 읽어요.' };
    const rows = Math.ceil(n / 4), per = [];
    for (let r = 0, left = n; r < rows; r++) { const k = Math.ceil(left / (rows - r)); per.push(k); left -= k; }
    const cols = Math.max(...per), cells = []; let i = 0;
    per.forEach((k, r) => { for (let c = 0; c < k; c++) cells.push([chars[i++], c + (cols - k) / 2, r, 1]); });
    return { cols, rows, cells };
  }
  // 도장 하나를 캔버스에 그려요(글꼴은 미리 받아 둬야 해요).
  function paintSeal(cv, chars, shape, F, withIn) {
    const g = cv.getContext('2d'); cv.width = cv.height = SIZE; g.clearRect(0, 0, SIZE, SIZE);
    const L = grid(chars, withIn), c = SIZE / 2, lw = SIZE * (chars.length > 6 ? 0.035 : 0.045), pad = lw / 2 + 6;
    g.strokeStyle = g.fillStyle = RED; g.lineWidth = lw;
    let hx, hy;
    if (shape === 'square' || shape === 'soft') {
      g.beginPath(); g.roundRect(pad, pad, SIZE - pad * 2, SIZE - pad * 2, SIZE * (shape === 'soft' ? 0.16 : 0.03)); g.stroke();
      hx = hy = c - pad - lw * (shape === 'soft' ? 2.2 : 1.4);
    } else {
      const outer = c - pad, ra = shape === 'oval' ? outer * 0.74 : outer, rb = outer;
      g.beginPath(); g.ellipse(c, c, ra, rb, 0, 0, Math.PI * 2); g.stroke();
      let a = ra - lw * 1.2, b = rb - lw * 1.2;
      if (shape === 'double') { const gap = lw * 1.5; g.lineWidth = lw * 0.5; g.beginPath(); g.ellipse(c, c, ra - gap, rb - gap, 0, 0, Math.PI * 2); g.stroke(); g.lineWidth = lw; a -= gap; b -= gap; }
      const t = 1 / Math.hypot(L.cols / a, L.rows / b);
      hx = t * L.cols * 0.96; hy = t * L.rows * 0.96;
    }
    const cw = hx * 2 / L.cols, ch = hy * 2 / L.rows;
    g.textAlign = 'left'; g.textBaseline = 'alphabetic';
    for (const [t, x, y, span] of L.cells) {
      const s = 100; g.font = fontOf(F, s); const m = g.measureText(t);
      const gw = (m.actualBoundingBoxLeft + m.actualBoundingBoxRight) || s, gh = (m.actualBoundingBoxAscent + m.actualBoundingBoxDescent) || s;
      const h = ch * span;
      let ky = h * 0.92 / gh, kx = cw * 0.92 / gw;
      kx = Math.min(kx, ky * 1.4); ky = Math.min(ky, kx * (span > 1 ? 2.2 : 1.4));   // 두 칸 높이 '인'은 세로로 더 늘려도 돼요
      const cx = c - hx + cw * (x + 0.5), cy = c - hy + ch * y + h / 2;
      g.save(); g.translate(cx, cy); g.scale(kx, ky);
      g.fillText(t, -(m.actualBoundingBoxRight - m.actualBoundingBoxLeft) / 2, (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2);
      g.restore();
    }
    return L;
  }
  const sealChars = () => { const name = $('mkText').value.replace(/\s+/g, ''); return { name, chars: [...name, ...(M.withIn && name ? ['인'] : [])] }; };
  // 미리보기와 고르기 그림(모양 5가지, 글씨 4가지)을 지금 적은 이름으로 그려요.
  async function drawSeal() {
    const { name, chars } = sealChars(), cv = $('mkSealCv'), tok = ++M.tok;
    $('mkInEx').textContent = `(예: ${name || '홍길동'}인)`;
    M.seal = null; if (M.tab === 'seal') $('mkUse').disabled = $('mkPng').disabled = true;
    cv.getContext('2d').clearRect(0, 0, cv.width, cv.height);
    if (!name) { say('mkSealNote', '도장에 넣을 이름을 적어 주세요.'); galleryBlank(); return; }
    if (chars.length > MAXCH) { say('mkSealNote', `도장 글자는 '인'까지 ${MAXCH}자까지 넣을 수 있어요.`, 'err'); galleryBlank(); return; }
    say('mkSealNote', '글꼴을 받는 중이에요…');
    const text = chars.join(''), checks = await Promise.all(SEAL_FONTS.map(F => ready(F, text)));
    if (tok !== M.tok) return;
    SEAL_FONTS.forEach((F, i) => { const b = $('mkFont').querySelector(`[data-v="${F.id}"]`), why = checks[i].why; b.disabled = !!why; b.title = why; if (!why) paintSeal(b.querySelector('canvas'), chars, M.shape, F, M.withIn); else b.querySelector('canvas').getContext('2d').clearRect(0, 0, SIZE, SIZE); });
    const fi = SEAL_FONTS.findIndex(F => F.id === M.font), F = SEAL_FONTS[fi], why = checks[fi].why;
    if (why) {
      const other = SEAL_FONTS.filter((G, i) => !checks[i].why).map(G => G.name);
      say('mkSealNote', checks[fi].miss ? `${F.name} 글씨에는 "${checks[fi].miss.join(' ')}" 글자가 없어서 이 글씨로는 만들 수 없어요.${other.length ? ` ${other.join(', ')} 글씨로는 돼요.` : ' 글자를 바꿔 주세요.'}` : '도장 글꼴을 받지 못했어요. 인터넷 연결을 확인하고 다시 해 주세요.', 'err');
      galleryShapes(chars, null); return;
    }
    galleryShapes(chars, F);
    const L = paintSeal(cv, chars, M.shape, F, M.withIn);
    M.seal = { name, text };
    say('mkSealNote', L.note || '');
    // 글꼴을 받는 사이에 서명 탭으로 옮겼다면, 같이 쓰는 버튼은 서명 쪽에 맡겨요.
    if (M.tab === 'seal') $('mkUse').disabled = $('mkPng').disabled = false;
  }
  function galleryShapes(chars, F) {
    $('mkShape').querySelectorAll('button').forEach(b => { const cv = b.querySelector('canvas'); if (F) paintSeal(cv, chars, b.dataset.v, F, M.withIn); else cv.getContext('2d').clearRect(0, 0, SIZE, SIZE); });
  }
  function galleryBlank() { document.querySelectorAll('#mkShape canvas, #mkFont canvas').forEach(c => c.getContext('2d').clearRect(0, 0, c.width, c.height)); document.querySelectorAll('#mkFont button').forEach(b => { b.disabled = false; b.title = ''; }); }
  const thumb = (v, label) => `<button type="button" data-v="${v}" aria-pressed="false"><canvas width="${SIZE}" height="${SIZE}" aria-hidden="true"></canvas><span>${label}</span></button>`;
  $('mkShape').innerHTML = SHAPES.map(([v, l]) => thumb(v, l)).join('');
  $('mkFont').innerHTML = SEAL_FONTS.map(F => thumb(F.id, F.name)).join('');
  pressed($('mkShape'), M.shape); pressed($('mkFont'), M.font);
  const pickIn = (id, key, cb) => $(id).addEventListener('click', e => { const b = e.target.closest('button[data-v]'); if (!b || b.disabled) return; M[key] = b.dataset.v; pressed($(id), b.dataset.v); cb(); });
  pickIn('mkShape', 'shape', drawSeal); pickIn('mkFont', 'font', drawSeal);
  let sealT;
  // 글자를 바꾸면 바로 버튼을 끄고(앞 이름의 도장을 받지 않게), 잠깐 뒤에 다시 그려요.
  const sealLater = () => { clearTimeout(sealT); M.tok++; M.seal = null; $('mkUse').disabled = $('mkPng').disabled = true; sealT = setTimeout(drawSeal, 200); };
  $('mkText').addEventListener('input', sealLater);
  $('mkIn').addEventListener('change', () => { M.withIn = $('mkIn').checked; sealLater(); });

  /* ---------- 서명: 이름 적기 ---------- */
  const sigText = () => $('mkSigText').value.trim().replace(/\s+/g, ' ');
  // 이름을 손글씨체로 그리고, 글자를 둘러싼 만큼만 잘라요. 높이 h(px) 기준.
  function paintHand(F, text, h, ink) {
    const s = h, m0 = document.createElement('canvas').getContext('2d'); m0.font = fontOf(F, s);
    const m = m0.measureText(text), pad = s * 0.15;
    const w = Math.ceil((m.actualBoundingBoxLeft + m.actualBoundingBoxRight) + pad * 2), hh = Math.ceil((m.actualBoundingBoxAscent + m.actualBoundingBoxDescent) + pad * 2);
    const cv = document.createElement('canvas'); cv.width = Math.max(1, w); cv.height = Math.max(1, hh);
    const g = cv.getContext('2d'); g.font = fontOf(F, s); g.fillStyle = ink; g.textBaseline = 'alphabetic';
    g.fillText(text, pad + m.actualBoundingBoxLeft, pad + m.actualBoundingBoxAscent);
    return cv;
  }
  async function drawHands() {
    const text = sigText(), tok = ++M.htok;
    M.sigOk = false; if (M.mode === 'type' && M.tab === 'sig') $('mkUse').disabled = $('mkPng').disabled = true;
    const btns = [...$('mkHand').querySelectorAll('button')];
    if (!text) { btns.forEach(b => { const c = b.querySelector('canvas'); c.getContext('2d').clearRect(0, 0, c.width, c.height); b.disabled = false; b.querySelector('.why').textContent = ''; }); say('mkMsg', ''); return; }
    const checks = await Promise.all(HANDS.map(F => ready(F, text)));
    if (tok !== M.htok) return;
    HANDS.forEach((F, i) => {
      const b = btns[i], c = b.querySelector('canvas'), g = c.getContext('2d'), why = checks[i].why;
      b.disabled = !!why; b.querySelector('.why').textContent = why;
      c.width = 440; c.height = 124; g.clearRect(0, 0, c.width, c.height);
      if (why) return;
      const src = paintHand(F, text, 90, M.ink), k = Math.min(c.width / src.width, c.height / src.height, 1);
      g.drawImage(src, (c.width - src.width * k) / 2, (c.height - src.height * k) / 2, src.width * k, src.height * k);
    });
    const cur = HANDS.findIndex(F => F.id === M.hand);
    if (checks[cur].why) { const ok = HANDS.findIndex((F, i) => !checks[i].why); if (ok >= 0) { M.hand = HANDS[ok].id; pressed($('mkHand'), M.hand); } }
    M.sigOk = HANDS.some((F, i) => F.id === M.hand && !checks[i].why);
    if (!M.sigOk) say('mkMsg', '이 이름은 손글씨체로 쓸 수 없는 글자가 있어요. 각 글씨 아래의 이유를 확인해 주세요.', 'err'); else say('mkMsg', '');
    if (M.mode === 'type' && M.tab === 'sig') $('mkUse').disabled = $('mkPng').disabled = !M.sigOk;
  }
  $('mkHand').innerHTML = HANDS.map(F => `<button type="button" data-v="${F.id}" aria-pressed="false"><canvas width="440" height="124" aria-hidden="true"></canvas><span>${F.name}</span><span class="why fine"></span></button>`).join('');
  pressed($('mkHand'), M.hand);
  $('mkHand').addEventListener('click', e => { const b = e.target.closest('button[data-v]'); if (!b || b.disabled) return; M.hand = b.dataset.v; pressed($('mkHand'), M.hand); drawHands(); });
  let handT;
  $('mkSigText').addEventListener('input', () => { clearTimeout(handT); M.htok++; M.sigOk = false; $('mkUse').disabled = $('mkPng').disabled = true; handT = setTimeout(drawHands, 200); });

  /* ---------- 서명: 손으로 그리기 ---------- */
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
    if (!target && M.mode === 'draw') $('mkUse').disabled = $('mkPng').disabled = !M.strokes.length;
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
  const pills = (id, key, cb) => $(id).addEventListener('click', e => { const b = e.target.closest('button[data-v]'); if (!b) return; M[key] = key === 'ink' ? b.dataset.v : +b.dataset.v; pressed($(id), b.dataset.v); cb?.(); });
  pills('mkInk', 'ink', () => { if (M.mode === 'type') drawHands(); }); pills('mkPen', 'pen');
  window.addEventListener('resize', () => { if ($('mkDlg').open && M.tab === 'sig' && M.mode === 'draw') sigSize(); });
  // 그린 서명을 둘러싼 만큼만 잘라 투명 PNG로 만들어요(긴 쪽 1200px).
  function sigCanvas() {
    if (!M.strokes.length) return null;
    const sw = sig.width, sh = sig.height; let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9, lw = 0;
    for (const st of M.strokes) { lw = Math.max(lw, st.pen * (sw / 600) * 1.6); for (const [x, y] of st.p) { x0 = Math.min(x0, x * sw); y0 = Math.min(y0, y * sh); x1 = Math.max(x1, x * sw); y1 = Math.max(y1, y * sh); } }
    const pad = lw + 6; x0 -= pad; y0 -= pad; x1 += pad; y1 += pad;
    const k = Math.min(4, 1200 / Math.max(x1 - x0, y1 - y0));
    const cv = document.createElement('canvas'); cv.width = Math.max(1, Math.round((x1 - x0) * k)); cv.height = Math.max(1, Math.round((y1 - y0) * k));
    sigDraw(cv, { x: x0, y: y0, k, sw, sh }); return cv;
  }

  /* ---------- 탭, 방법, 열기, 받기 ---------- */
  function mode(m) {
    M.mode = m; pressed($('mkSig').querySelector('.mkmode'), m);
    $('mkType').hidden = m !== 'type'; $('mkDraw').hidden = m !== 'draw'; $('mkPen').hidden = $('mkDrawBtns').hidden = m !== 'draw';
    if (m === 'draw') { requestAnimationFrame(sigSize); } else drawHands();
  }
  $('mkSig').querySelector('.mkmode').addEventListener('click', e => { const b = e.target.closest('button[data-v]'); if (b) mode(b.dataset.v); });
  function tab(t) {
    M.tab = t;
    $('mkTabSeal').setAttribute('aria-selected', String(t === 'seal')); $('mkTabSig').setAttribute('aria-selected', String(t === 'sig'));
    $('mkTabSeal').tabIndex = t === 'seal' ? 0 : -1; $('mkTabSig').tabIndex = t === 'sig' ? 0 : -1;
    $('mkSeal').hidden = t !== 'seal'; $('mkSig').hidden = t !== 'sig'; say('mkMsg', '');
    if (t === 'sig') mode(M.mode); else drawSeal();
  }
  $('mkTabSeal').addEventListener('click', () => tab('seal')); $('mkTabSig').addEventListener('click', () => tab('sig'));
  $('mkDlg').querySelector('[role=tablist]').addEventListener('keydown', e => { if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') { e.preventDefault(); const t = M.tab === 'seal' ? 'sig' : 'seal'; tab(t); $(t === 'seal' ? 'mkTabSeal' : 'mkTabSig').focus(); } });
  // 컴퓨터에서는 이름 적기가, 터치 화면에서는 손으로 그리기가 먼저 보여요.
  M.mode = matchMedia('(pointer: coarse)').matches ? 'draw' : 'type';
  function open(t) {
    addFonts();
    const d = $('mkDlg'); if (!d.open) d.showModal(); tab(t || M.tab);
    if ((t || M.tab) === 'seal') setTimeout(() => $('mkText').focus(), 50); else if (M.mode === 'type') setTimeout(() => $('mkSigText').focus(), 50);
  }
  $('mkClose').addEventListener('click', () => $('mkDlg').close());
  async function made() {
    let cv, name;
    if (M.tab === 'seal') {
      clearTimeout(sealT);
      const { chars } = sealChars();
      if (!M.seal || M.seal.text !== chars.join('')) await drawSeal();
      cv = M.seal && $('mkSealCv'); name = M.seal && `도장_${M.seal.text}.png`;
      if (!cv) { say('mkMsg', '먼저 도장에 넣을 이름을 적어 주세요.', 'err'); return null; }
    } else if (M.mode === 'type') {
      clearTimeout(handT); await drawHands();
      const F = HANDS.find(H => H.id === M.hand), text = sigText();
      if (!text || !M.sigOk) { say('mkMsg', '먼저 서명할 이름을 적고 손글씨체를 골라 주세요.', 'err'); return null; }
      cv = paintHand(F, text, 260, M.ink); name = '서명.png';
    } else {
      cv = sigCanvas(); name = '서명.png';
      if (!cv) { say('mkMsg', '먼저 서명을 그려 주세요.', 'err'); return null; }
    }
    const blob = await new Promise((ok, no) => cv.toBlob(b => b ? ok(b) : no(new Error('그림을 만들지 못했어요.')), 'image/png'));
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
    clearTimeout(sealT); clearTimeout(handT); M.tok++; M.htok++; M.strokes = []; M.seal = null; M.sigOk = false; active = null;
    $('mkText').value = ''; $('mkSigText').value = ''; $('mkIn').checked = false; M.withIn = false;
    document.querySelectorAll('#mkDlg canvas').forEach(c => c.getContext('2d').clearRect(0, 0, c.width, c.height));
    $('mkHand').querySelectorAll('.why').forEach(e => { e.textContent = ''; });
    $('mkUse').disabled = $('mkPng').disabled = true; say('mkMsg', ''); say('mkSealNote', '');
    if ($('mkDlg').open) $('mkDlg').close();
  }
  window.addEventListener('hashchange', () => { if (!/^#sign\b/.test(location.hash)) { clear(); window.Sign?.forget(); } });
  window.addEventListener('pagehide', () => { clear(); window.Sign?.forget(); });
  window.Seal = { open, clear, _t: { grid, missing, rangesOf, M, drawSeal, drawHands, sigCanvas, SEAL_FONTS, HANDS } };
})();
