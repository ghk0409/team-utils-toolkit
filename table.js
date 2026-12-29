/* PDF 표를 엑셀로: PDF 안의 표를 찾아 칸마다 글을 꺼내고, 확인·고친 뒤 엑셀(.xlsx)이나 CSV로 받아요.
   PDF.js로 글 조각과 선(테두리)을 읽어 이 브라우저 안에서 처리해요. 파일은 밖으로 나가지 않아요.
   선이 있는 표는 선으로 칸을 나누고(합친 칸도 알아봐요), 선이 없는 표는 글 사이의 빈 세로 띠로 칸을 나눠요.
   스캔한 PDF는 글자가 없어서 글자 인식을 먼저 해야 해요. */
(() => {
  const TK = window.TK || {};
  const { $, esc, kb, say, toast, saveFile, baseName, dropZone, placeAll, pdfjs, readBytes, isPdf, fillIcons } = TK;

  /* ---------- 쪽 읽기: 글 조각과 선 ---------- */
  const mul = (a, b) => [a[0] * b[0] + a[2] * b[1], a[1] * b[0] + a[3] * b[1], a[0] * b[2] + a[2] * b[3], a[1] * b[2] + a[3] * b[3], a[0] * b[4] + a[2] * b[5] + a[4], a[1] * b[4] + a[3] * b[5] + a[5]];
  const ap = (m, x, y) => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];
  async function readPage(L, page) {
    const tc = await page.getTextContent();
    // 띄어쓰기 글 조각은 빼되, 앞 조각에 '뒤에 띄어쓰기 있음'으로 기억해 둬요. 글꼴이 바뀌는 곳의 좁은 틈은 띄어쓰기가 아니에요.
    const items = [];
    for (const it of tc.items) {
      if (!it.str) continue;
      const h = Math.hypot(it.transform[2], it.transform[3]) || it.height || 8;
      if (!it.str.trim()) { const p = items[items.length - 1]; if (p && it.width >= h * .22) p.spAfter = true; continue; }
      items.push({ s: it.str, x: it.transform[4], y: it.transform[5], w: it.width, h });
    }
    const segs = [];
    try {
      const ol = await page.getOperatorList(), O = L.OPS;
      let ctm = [1, 0, 0, 1, 0, 0]; const stack = []; let pend = [];
      const flush = keep => { if (keep) segs.push(...pend); pend = []; };
      for (let i = 0; i < ol.fnArray.length; i++) {
        const fn = ol.fnArray[i], a = ol.argsArray[i];
        if (fn === O.save) stack.push(ctm);
        else if (fn === O.restore) ctm = stack.pop() || ctm;
        else if (fn === O.transform) ctm = mul(ctm, a);
        else if (fn === O.constructPath) {
          const ops = a[0], c = a[1]; let k = 0, cx = 0, cy = 0, sx = 0, sy = 0;
          for (const op of ops) {
            if (op === O.rectangle) {
              const [x, y, w, h] = c.slice(k, k + 4); k += 4;
              const p = [ap(ctm, x, y), ap(ctm, x + w, y), ap(ctm, x + w, y + h), ap(ctm, x, y + h)];
              pend.push({ rect: true, p });
            } else if (op === O.moveTo) { cx = sx = c[k]; cy = sy = c[k + 1]; k += 2; }
            else if (op === O.lineTo) { const nx = c[k], ny = c[k + 1]; k += 2; pend.push({ a: ap(ctm, cx, cy), b: ap(ctm, nx, ny) }); cx = nx; cy = ny; }
            else if (op === O.curveTo) { k += 6; } else if (op === O.curveTo2 || op === O.curveTo3) { k += 4; }
            else if (op === O.closePath) { pend.push({ a: ap(ctm, cx, cy), b: ap(ctm, sx, sy) }); cx = sx; cy = sy; }
          }
        }
        else if (fn === O.stroke || fn === O.closeStroke || fn === O.fillStroke || fn === O.eoFillStroke || fn === O.closeFillStroke || fn === O.closeEOFillStroke) { pend.forEach(q => q.stroke = true); flush(true); }
        else if (fn === O.fill || fn === O.eoFill) flush(true);
        else if (fn === O.endPath) flush(false);
      }
    } catch { /* 선을 못 읽으면 선 없는 표로만 찾아요 */ }
    // 선 조각을 가로·세로 선으로 바꿔요. 얇은 네모(채운 선)와 테두리를 그린 네모를 모두 봐요.
    const H = [], V = [];
    for (const s of segs) {
      if (s.rect) {
        const xs = s.p.map(q => q[0]), ys = s.p.map(q => q[1]);
        const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
        if (y1 - y0 < 3 && x1 - x0 > 3) H.push({ y: (y0 + y1) / 2, x0, x1 });
        else if (x1 - x0 < 3 && y1 - y0 > 3) V.push({ x: (x0 + x1) / 2, y0, y1 });
        // 테두리를 그린 네모만 선으로 봐요. 색을 채운 큰 네모는 줄무늬 같은 배경이라 선이 아니에요.
        else if (s.stroke && x1 - x0 >= 3 && y1 - y0 >= 3) { H.push({ y: y0, x0, x1 }, { y: y1, x0, x1 }); V.push({ x: x0, y0, y1 }, { x: x1, y0, y1 }); }
      } else {
        const [ax, ay] = s.a, [bx, by] = s.b;
        if (Math.abs(ay - by) < 1 && Math.abs(ax - bx) > 3) H.push({ y: ay, x0: Math.min(ax, bx), x1: Math.max(ax, bx) });
        else if (Math.abs(ax - bx) < 1 && Math.abs(ay - by) > 3) V.push({ x: ax, y0: Math.min(ay, by), y1: Math.max(ay, by) });
      }
    }
    const [vx0, vy0, vx1, vy1] = page.view;
    return { items, H, V, W: vx1 - vx0, Ht: vy1 - vy0, top: vy1, bottom: vy0 };
  }

  /* ---------- 칸 글 모으기 ---------- */
  // 칸 안에서 줄이 바뀐 글을 이어요. 앞 줄이 칸 오른쪽 끝까지 찼고 낱말 가운데서 끊긴 모양이면(메일 주소, 긴 번호, 긴 한글 낱말) 띄우지 않고 붙여요.
  function joinItems(its, right) {
    if (!its.length) return '';
    its = [...its].sort((p, q) => q.y - p.y || p.x - q.x);
    const lines = [];
    for (const it of its) { const ln = lines.find(l => Math.abs(l.y - it.y) < Math.min(l.h, it.h) * .5); if (ln) ln.items.push(it); else lines.push({ y: it.y, h: it.h, items: [it] }); }
    lines.sort((p, q) => q.y - p.y);
    const ls = lines.map(l => { l.items.sort((p, q) => p.x - q.x); let t = '', end = null, prev = null; for (const it of l.items) { if (end != null && (prev?.spAfter || it.x - end > it.h * .3) && !/\s$/.test(t)) t += ' '; t += it.s; end = it.x + it.w; prev = it; } return { t: t.trim(), end, h: l.h }; });
    let out = '';
    ls.forEach((l, i) => {
      if (!i) { out = l.t; return; }
      const p = ls[i - 1], gap = right != null ? right - p.end : Infinity;
      const glue = /[A-Za-z0-9@._\-/:]$/.test(out) && /^[A-Za-z0-9@._\-/]/.test(l.t) && (gap < p.h * 1.6 || /[-@./]$/.test(out));
      // 한글은 칸 안에서 아무 글자 사이에서나 줄이 바뀔 수 있어요. 일단 표시해 두고, 문서 전체 낱말을 보고 나중에 붙일지 정해요.
      out += (glue ? '' : /[가-힣]$/.test(out) && /^[가-힣]/.test(l.t) ? JOIN : ' ') + l.t;
    });
    return out.replace(/\s+/g, ' ').trim();
  }
  const JOIN = '\u2063';
  // 글 조각 가운데에 있던 낱말(앞뒤가 띄어 쓰인 것)만 모아요. 줄 끝에서 잘린 조각은 넣지 않아요.
  const wordsOf = items => { const w = new Set(); for (const it of items) { const ts = it.s.trim().split(/\s+/); ts.slice(1, -1).forEach(t => w.add(t.replace(/[^가-힣A-Za-z0-9]/g, ''))); } return w; };
  const LONE_BEFORE = /^[세네두한각총약그저새온전및또더잘꼭곧안못몇]$/, LONE_AFTER = /^[것수등및때번개명분곳년월일원장쪽권대회차]$/;
  function resolveJoin(t, words) {
    return t.replace(/([가-힣A-Za-z0-9]*)\u2063([가-힣A-Za-z0-9]*)/g, (m, a, b) => {
      // 한 글자 조각은 보통 낱말의 일부라 붙여요. 다만 '세 번', '할 수'처럼 혼자 쓰는 한 글자 낱말은 띄워요.
      const glue = words.has(a + b) || (b.length === 1 && !words.has(b) && !LONE_AFTER.test(b)) || (a.length === 1 && !words.has(a) && !LONE_BEFORE.test(a)) || /^(다|는다|니다|함|됨|음|임|에서|에게|으로|부터|까지|처럼|보다|이나|이다|이며|했다|한다|된다|습니다|입니다|했음|하고|하여|해서|에는|에도|으며)$/.test(b);
      return a + (glue ? '' : ' ') + b;
    });
  }
  const cluster = (vals, tol) => { const s = [...vals].sort((a, b) => a - b), out = []; for (const v of s) { if (out.length && v - out[out.length - 1].v <= tol) { const c = out[out.length - 1]; c.n++; c.sum += v; c.v = v; } else out.push({ v, n: 1, sum: v }); } return out.map(c => c.sum / c.n); };

  /* ---------- 선이 있는 표 ---------- */
  function ruledTables(pg) {
    const { H, V, items } = pg, tol = 2;
    if (H.length < 2 || V.length < 2) return [];
    // 서로 닿는 가로선과 세로선을 묶어 표 하나로 봐요.
    const all = [...H.map(h => ({ t: 'h', ...h })), ...V.map(v => ({ t: 'v', ...v }))], par = all.map((_, i) => i);
    const find = i => par[i] === i ? i : (par[i] = find(par[i]));
    for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) {
      const a = all[i], b = all[j]; let hit = false;
      if (a.t !== b.t) { const h = a.t === 'h' ? a : b, v = a.t === 'h' ? b : a; hit = v.x >= h.x0 - tol && v.x <= h.x1 + tol && h.y >= v.y0 - tol && h.y <= v.y1 + tol; }
      else if (a.t === 'h') hit = Math.abs(a.y - b.y) < tol && a.x0 <= b.x1 + tol && b.x0 <= a.x1 + tol;
      else hit = Math.abs(a.x - b.x) < tol && a.y0 <= b.y1 + tol && b.y0 <= a.y1 + tol;
      if (hit) par[find(i)] = find(j);
    }
    const groups = new Map(); all.forEach((s, i) => { const r = find(i); (groups.get(r) || groups.set(r, []).get(r)).push(s); });
    const out = [];
    for (const g of groups.values()) {
      const gh = g.filter(s => s.t === 'h'), gv = g.filter(s => s.t === 'v');
      const ys = cluster(gh.map(h => h.y), tol).sort((a, b) => b - a), xs = cluster(gv.map(v => v.x), tol);
      if (ys.length < 2 || xs.length < 2) continue;
      const R = ys.length - 1, C = xs.length - 1;
      if (R * C < 2) continue;
      const hasV = (x, ya, yb) => { const m = (ya + yb) / 2; return gv.some(v => Math.abs(v.x - x) < tol + 1 && v.y0 <= m + tol && v.y1 >= m - tol); };
      const hasH = (y, xa, xb) => { const m = (xa + xb) / 2; return gh.some(h => Math.abs(h.y - y) < tol + 1 && h.x0 <= m + tol && h.x1 >= m - tol); };
      // 칸마다 이웃 칸과 사이 선이 없으면 합친 칸이에요.
      const id = Array.from({ length: R }, (_, r) => Array.from({ length: C }, (_, c) => r * C + c)), up = Array.from({ length: R * C }, (_, i) => i);
      const f2 = i => up[i] === i ? i : (up[i] = f2(up[i]));
      // 세로선이 여러 줄에서 빠져 있으면(한 줄 걸러 칸 선을 긋는 줄무늬 모양) 합친 칸이 아니라 모양이에요. 그 칸 선은 모든 줄에 있다고 봐요.
      const styleV = xs.map((x, c) => c > 0 && c < C && Array.from({ length: R }, (_, r) => !hasV(x, ys[r], ys[r + 1])).filter(Boolean).length >= R * .35 && R >= 3);
      for (let r = 0; r < R; r++) for (let c = 0; c < C; c++) {
        if (c < C - 1 && !styleV[c + 1] && !hasV(xs[c + 1], ys[r], ys[r + 1])) up[f2(id[r][c + 1])] = f2(id[r][c]);
        if (r < R - 1 && !hasH(ys[r + 1], xs[c], xs[c + 1])) up[f2(id[r + 1][c])] = f2(id[r][c]);
      }
      const cells = Array.from({ length: R }, () => Array(C).fill('')), merges = [], spans = new Map();
      for (let r = 0; r < R; r++) for (let c = 0; c < C; c++) { const k = f2(id[r][c]); const s = spans.get(k) || { r0: r, c0: c, r1: r, c1: c }; s.r0 = Math.min(s.r0, r); s.c0 = Math.min(s.c0, c); s.r1 = Math.max(s.r1, r); s.c1 = Math.max(s.c1, c); spans.set(k, s); }
      const bucket = new Map();
      for (const it of items) {
        const cx = it.x + it.w / 2, cy = it.y + it.h * .3;
        if (cx < xs[0] || cx > xs[C] || cy > ys[0] || cy < ys[R]) continue;
        const c = xs.findIndex((x, i) => i < C && cx >= x && cx <= xs[i + 1]), r = ys.findIndex((y, i) => i < R && cy <= y && cy >= ys[i + 1]);
        if (r < 0 || c < 0) continue;
        const k = f2(id[r][c]); (bucket.get(k) || bucket.set(k, []).get(k)).push(it); it.used = true;
      }
      spans.forEach((s, k) => { cells[s.r0][s.c0] = joinItems(bucket.get(k) || [], xs[s.c1 + 1] - 2); if (s.r1 > s.r0 || s.c1 > s.c0) merges.push(s); });
      // 빈 줄·빈 칸만 있는 표(장식 네모)는 버려요.
      const filled = cells.flat().filter(Boolean).length;
      if (filled < 2) continue;
      // 안쪽 세로선이 하나도 없으면(가로줄만 있는 표) 선으로는 칸을 못 나눠요. 글 사이 빈 띠로 나누도록 넘겨요.
      if (C > 1 && !gv.some(v => v.x > xs[0] + tol + 1 && v.x < xs[C] - tol - 1)) { bucket.forEach(its => its.forEach(it => it.used = false)); continue; }
      if (C === 1) { bucket.forEach(its => its.forEach(it => it.used = false)); continue; }
      out.push({ kind: 'ruled', rows: cells, merges, box: { x0: xs[0], x1: xs[C], y0: ys[R], y1: ys[0] }, colX: xs });
    }
    return out;
  }

  /* ---------- 선이 없는 표 ---------- */
  function lineSegs(items) {
    const its = items.filter(it => !it.used).sort((p, q) => q.y - p.y || p.x - q.x), lines = [];
    for (const it of its) { const ln = lines.find(l => Math.abs(l.y - it.y) < Math.min(l.h, it.h) * .5); if (ln) { ln.items.push(it); ln.h = Math.max(ln.h, it.h); } else lines.push({ y: it.y, h: it.h, items: [it] }); }
    lines.sort((p, q) => q.y - p.y);
    for (const l of lines) {
      l.items.sort((p, q) => p.x - q.x); l.segs = [];
      for (const it of l.items) {
        const s = l.segs[l.segs.length - 1];
        if (s && it.x - s.x1 < Math.max(l.h * .9, 5)) { s.items.push(it); s.x1 = Math.max(s.x1, it.x + it.w); }
        else l.segs.push({ x0: it.x, x1: it.x + it.w, items: [it] });
      }
      l.segs.forEach(s => s.text = joinItems(s.items));
    }
    return lines;
  }
  function plainTables(pg) {
    const lines = lineSegs(pg.items), cands = [];
    const gapOf = (a, b) => a.y - b.y, hh = (a, b) => Math.max(a.h, b.h);
    let i = 0;
    while (i < lines.length) {
      if (lines[i].segs.length < 2) { i++; continue; }
      const block = [lines[i]]; let j = i;
      while (j + 1 < lines.length) {
        const cur = lines[j], nx = lines[j + 1], g = gapOf(cur, nx);
        if (nx.segs.length >= 2 && g < hh(cur, nx) * 3.2) { block.push(nx); j++; continue; }
        // 칸 안에서 줄이 바뀐 글: 한 조각뿐이고, 줄 간격이 좁고, 위 줄의 한 칸 시작점에 맞춰 있어요.
        const row = [...block].reverse().find(l => !l.cont);
        if (nx.segs.length === 1 && g < hh(cur, nx) * 1.8 && row.segs.some(sg => Math.abs(sg.x0 - nx.segs[0].x0) < 3)) { nx.cont = true; block.push(nx); j++; continue; }
        break;
      }
      if (block.filter(l => !l.cont).length >= 2) cands.push(block);
      i = j + 1;
    }
    // 빈 줄로 띄운 묶음이라도 칸 시작점이 같으면 한 표로 이어요.
    const starts = bl => [...new Set(bl.flatMap(l => l.segs.map(sg => Math.round(sg.x0))))];
    const blocks = [];
    for (const bl of cands) {
      const p = blocks[blocks.length - 1];
      if (p) {
        const last = p[p.length - 1], g = gapOf(last, bl[0]), sp = starts(p), sb = starts(bl);
        const same = sb.filter(x => sp.some(y => Math.abs(x - y) < 4)).length;
        if (g < hh(last, bl[0]) * 6 && same >= Math.min(sb.length, sp.length) && same >= 2) { p.push(...bl); continue; }
      }
      blocks.push(bl);
    }
    const out = [];
    for (const block of blocks) {
      if (block.filter(l => !l.cont).length < 3) continue;
      // 글이 차지한 가로 구간을 모두 겹쳐 보고, 어느 줄도 지나가지 않는 빈 세로 띠로 칸을 나눠요.
      const iv = block.flatMap(l => l.segs.map(sg => [sg.x0, sg.x1])).sort((a, b) => a[0] - b[0]), cols = [];
      for (const [a, b] of iv) { const c = cols[cols.length - 1]; if (c && a <= c[1] + 2) c[1] = Math.max(c[1], b); else cols.push([a, b]); }
      if (cols.length < 2) continue;
      const rows = [];
      for (const l of block) {
        const r = l.cont && rows.length ? rows[rows.length - 1] : Array(cols.length).fill('');
        for (const sg of l.segs) { const c = cols.findIndex(([a, b]) => sg.x0 >= a - 2 && sg.x0 <= b + 2); if (c >= 0) r[c] = r[c] ? r[c] + (l.cont && /[가-힣]$/.test(r[c]) && /^[가-힣]/.test(sg.text) ? JOIN : ' ') + sg.text : sg.text; }
        if (!(l.cont && rows.length)) rows.push(r);
      }
      // 거의 모든 줄이 한 칸만 차 있으면 표가 아니라 글이에요.
      const multi = rows.filter(r => r.filter(Boolean).length >= 2).length;
      // 칸마다 긴 문장이 들어 있으면 두 단으로 나뉜 글이에요. 표로 꺼내지 않아요.
      const filled = rows.flat().filter(Boolean), prose = filled.filter(t => t.length >= 16 && (t.match(/\s/g) || []).length >= 3).length;
      if (multi >= Math.max(3, rows.length * .6) && prose < filled.length * .4) out.push({ kind: 'plain', rows, merges: [], box: { x0: cols[0][0], x1: cols[cols.length - 1][1], y0: block[block.length - 1].y, y1: block[0].y + block[0].h }, colX: cols.map(c => c[0]) });
    }
    return out;
  }

  /* ---------- 문서 전체 ---------- */
  async function extract(bytes, onPage) {
    const L = await pdfjs(), pdf = await L.getDocument({ data: bytes.slice() }).promise, tables = [], words = new Set();
    let chars = 0;
    try {
      for (let i = 1; i <= pdf.numPages; i++) {
        const pg = await readPage(L, await pdf.getPage(i));
        chars += pg.items.reduce((n, it) => n + it.s.replace(/\s/g, '').length, 0);
        wordsOf(pg.items).forEach(w => words.add(w));
        const ts = [...ruledTables(pg), ...plainTables(pg)].sort((a, b) => b.box.y1 - a.box.y1);
        ts.forEach(t => { t.page = i; t.atTop = pg.top - t.box.y1 < pg.Ht * .2; t.atBottom = t.box.y0 - pg.bottom < pg.Ht * .2; tables.push(t); });
        onPage?.(i, pdf.numPages);
        if (i % 5 === 0) await new Promise(r => setTimeout(r));
      }
    } finally { pdf.destroy(); }
    if (pdf.numPages && chars / pdf.numPages < 15) return { scan: true, pages: pdf.numPages, tables: [] };
    tables.forEach(t => { t.rows = t.rows.map(r => r.map(v => resolveJoin(v, words))); });
    // 다음 쪽 맨 위에서 같은 칸 모양으로 이어지는 표는 하나로 이어 붙일 수 있게 표시해요.
    for (let k = 1; k < tables.length; k++) {
      const a = tables[k - 1], b = tables[k];
      if (b.page === a.page + 1 && a.atBottom && b.atTop && a.rows[0].length === b.rows[0].length && a.colX.every((x, i) => Math.abs(x - b.colX[i]) < 6)) b.cont = true;
    }
    return { scan: false, pages: pdf.numPages, tables };
  }
  // 이어지는 표를 하나로 합쳐요. 다음 쪽에서 되풀이된 머리 줄은 한 번만 남겨요.
  function joinTables(tables) {
    const out = [];
    for (const t of tables) {
      const p = out[out.length - 1];
      if (t.cont && p) {
        const head = p.rows[0].join('\u0001'), off = p.rows.length;
        let rows = t.rows[0].join('\u0001') === head ? t.rows.slice(1) : t.rows; const skip = t.rows.length - rows.length;
        // 쪽이 바뀌며 한 줄이 둘로 나뉘면 다음 쪽 첫 줄은 첫 칸이 비고 몇 칸만 차 있어요. 앞 쪽 마지막 줄에 이어 붙여요.
        const r0 = rows[0], last = p.rows[p.rows.length - 1];
        if (r0 && last && !r0[0] && r0.some(Boolean) && r0.filter(Boolean).length <= r0.length / 2) { r0.forEach((v, i) => { if (v) last[i] = last[i] ? last[i] + (/[A-Za-z0-9@._\-/]$/.test(last[i]) && /^[A-Za-z0-9.@]/.test(v) ? '' : ' ') + v : v; }); rows = rows.slice(1); }
        p.rows.push(...rows); p.pages.push(t.page);
        p.merges.push(...t.merges.filter(m => m.r0 >= skip).map(m => ({ ...m, r0: m.r0 - skip + off, r1: m.r1 - skip + off })));
      } else out.push({ ...t, rows: t.rows.map(r => [...r]), merges: [...t.merges], pages: [t.page] });
    }
    return out;
  }

  /* ---------- 엑셀 만들기 ---------- */
  // 숫자 모양이면 숫자로, 앞에 0이 붙은 코드·전화번호·날짜는 글로 둬요. 퍼센트는 퍼센트 숫자로 넣어요.
  function cellValue(s) {
    const t = String(s ?? '').trim();
    if (!t) return null;
    if (/^0\d/.test(t.replace(/^[-+]/, '')) && !/^0[.,]/.test(t)) return { s: t };
    // 엑셀은 숫자를 15자리까지만 지켜요. 주문·카드·송장 번호처럼 더 긴 숫자는 끝자리가 0으로 바뀌니 글로 넣어요.
    if ((t.match(/\d/g) || []).length > 15) return { s: t };
    let m = t.match(/^\(([\d,]+)(\.\d+)?\)$/); if (m && validCommas(m[1])) return { n: -+(m[1].replace(/,/g, '') + (m[2] || '')), comma: m[1].includes(','), dec: (m[2] || '').length - 1 };
    m = t.match(/^([-+−]?)([\d,]+(\.\d+)?)%$/); if (m && validCommas(m[2])) return { n: (m[1] === '-' || m[1] === '−' ? -1 : 1) * +m[2].replace(/,/g, '') / 100, pct: (m[3] || '').length > 1 ? 2 : 1 };
    m = t.match(/^([-+−]?)([\d,]+)(\.\d+)?$/); if (m && validCommas(m[2])) return { n: (m[1] === '-' || m[1] === '−' ? -1 : 1) * +(m[2].replace(/,/g, '') + (m[3] || '')), comma: m[2].includes(','), dec: (m[3] || '').length - 1 };
    return { s: t };
  }
  const validCommas = s => !s.includes(',') || /^\d{1,3}(,\d{3})+$/.test(s);
  const xmlEsc = s => s.replace(/[<>&"]/g, c => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;' })[c]).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '');
  const colName = c => { let s = ''; c++; while (c) { const m = (c - 1) % 26; s = String.fromCharCode(65 + m) + s; c = Math.floor((c - 1) / 26); } return s; };
  // 숫자 모양: 0 일반, 1 #,##0, 2 #,##0.00 같은 소수, 3 0%, 4 0.0%
  function xlsx(sheets) {
    const enc = new TextEncoder(), files = [];
    const add = (name, text) => files.push({ name, bytes: enc.encode(text) });
    const fmts = [], fmtId = code => { let i = fmts.indexOf(code); if (i < 0) { fmts.push(code); i = fmts.length - 1; } return 1 + i; };
    const sheetXml = sh => {
      const widths = [];
      const rows = sh.rows.map((r, ri) => `<row r="${ri + 1}">${r.map((v, ci) => {
        const ref = colName(ci) + (ri + 1), cv = sh.asText ? (v ? { s: String(v) } : null) : cellValue(v);
        widths[ci] = Math.max(widths[ci] || 6, Math.min(60, [...String(v || '')].reduce((n, ch) => n + (/[ -~]/.test(ch) ? 1 : 2), 0) + 2));
        if (!cv) return '';
        if (cv.s != null) return `<c r="${ref}" t="inlineStr"${ri === 0 && sh.head ? ' s="1"' : ''}><is><t xml:space="preserve">${xmlEsc(cv.s)}</t></is></c>`;
        const code = cv.pct ? (cv.pct === 2 ? '0.0%' : '0%') : cv.dec > 0 ? (cv.comma ? '#,##0.' : '0.') + '0'.repeat(cv.dec) : cv.comma ? '#,##0' : null;
        return `<c r="${ref}"${code ? ` s="${fmtId(code) + 1}"` : ''}><v>${cv.n}</v></c>`;
      }).join('')}</row>`).join('');
      const cols = widths.length ? `<cols>${widths.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join('')}</cols>` : '';
      const mg = sh.merges?.length ? `<mergeCells count="${sh.merges.length}">${sh.merges.map(m => `<mergeCell ref="${colName(m.c0)}${m.r0 + 1}:${colName(m.c1)}${m.r1 + 1}"/>`).join('')}</mergeCells>` : '';
      return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetViews><sheetView workbookViewId="0">${sh.head ? '<pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/>' : ''}</sheetView></sheetViews>${cols}<sheetData>${rows}</sheetData>${mg}</worksheet>`;
    };
    const bodies = sheets.map(sheetXml);
    const names = [], uniq = n => { n = (n || '표').replace(/[\\/?*[\]:]/g, ' ').slice(0, 31).trim() || '표'; let m = n, i = 2; while (names.includes(m)) m = n.slice(0, 28) + ' ' + i++; names.push(m); return m; };
    sheets.forEach(s => uniq(s.name));
    add('[Content_Types].xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${sheets.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')}</Types>`);
    add('_rels/.rels', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>');
    add('xl/workbook.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>${names.map((n, i) => `<sheet name="${xmlEsc(n)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets></workbook>`);
    add('xl/_rels/workbook.xml.rels', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${sheets.map((_, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('')}<Relationship Id="rId${sheets.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`);
    // 스타일: 0 기본, 1 머리 줄(굵게), 2부터 숫자 모양
    add('xl/styles.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">${fmts.length ? `<numFmts count="${fmts.length}">${fmts.map((f, i) => `<numFmt numFmtId="${164 + i}" formatCode="${xmlEsc(f)}"/>`).join('')}</numFmts>` : ''}<fonts count="2"><font><sz val="11"/><name val="맑은 고딕"/></font><font><b/><sz val="11"/><name val="맑은 고딕"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="${2 + fmts.length}"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/>${fmts.map((_, i) => `<xf numFmtId="${164 + i}" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>`).join('')}</cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`);
    bodies.forEach((b, i) => add(`xl/worksheets/sheet${i + 1}.xml`, b));
    return PdfOps.zip(files);
  }
  // 수식처럼 시작하는 글(= + - @, 탭)은 앞에 ' 를 붙여 엑셀이 수식으로 돌리지 않게 해요. -1,200 같은 진짜 숫자는 그대로 둬요.
  const csvCell = v => {
    v = String(v ?? '');
    if (/^[=+\-@\t\r\uff1d\uff0b\uff0d\uff20]/.test(v) && cellValue(v)?.n == null) v = "'" + v;
    return /[",\n\r]/.test(v) || /^[=+\-@]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v;
  };
  const csv = rows => '\ufeff' + rows.map(r => r.map(csvCell).join(',')).join('\r\n') + '\r\n';

  /* ---------- 화면 ---------- */
  if (!$ || !$('v-table')) { window.Tbl = { _t: { readPage, extract, joinTables, cellValue, xlsx, csv } }; return; }
  const T = { file: null, raw: null, view: [], busy: false };
  const isNum = v => { const c = cellValue(v); return c && c.n != null; };
  function grid(t, ti) {
    // 합친 칸은 rowspan/colspan으로 그려요. 가려진 칸은 그리지 않아요.
    const R = t.rows.length, C = t.rows[0].length, hide = new Set(), span = new Map();
    for (const m of t.merges) { span.set(m.r0 + ',' + m.c0, m); for (let r = m.r0; r <= m.r1; r++) for (let c = m.c0; c <= m.c1; c++) if (r !== m.r0 || c !== m.c0) hide.add(r + ',' + c); }
    let h = `<table class="tbgrid${t.head ? ' head' : ''}" data-g="${ti}"><thead><tr><th class="rn"></th>${Array.from({ length: C }, (_, c) => `<th>${colName(c)}</th>`).join('')}</tr></thead><tbody>`;
    for (let r = 0; r < R; r++) {
      h += `<tr><th class="rn">${r + 1}</th>`;
      for (let c = 0; c < C; c++) {
        if (hide.has(r + ',' + c)) continue;
        const m = span.get(r + ',' + c), v = t.rows[r][c];
        h += `<td contenteditable="plaintext-only" spellcheck="false" data-t="${ti}" data-r="${r}" data-c="${c}"${m ? ` rowspan="${m.r1 - m.r0 + 1}" colspan="${m.c1 - m.c0 + 1}"` : ''}${isNum(v) ? ' class="num"' : ''}>${esc(v)}</td>`;
      }
      h += '</tr>';
    }
    return h + '</tbody></table>';
  }
  function render() {
    T.view = $('tbJoin').checked ? joinTables(T.raw.tables) : joinTables(T.raw.tables.map(t => ({ ...t, cont: false })));
    T.view.forEach(t => { if (t.keep == null) t.keep = true; t.head = t.head ?? true; });
    const n = T.view.length;
    $('tbSum').textContent = n ? `표 ${n}개를 찾았어요` : '이 PDF에서 표를 찾지 못했어요';
    $('tbHint').hidden = !n; $('tbXlsx').disabled = !n;
    $('tbJoin').closest('label').hidden = !T.raw.tables.some(t => t.cont);
    $('tbList').innerHTML = n ? T.view.map((t, i) => `<div class="card tbcard" data-i="${i}">
      <div class="tbhead"><label class="chk"><input type="checkbox" data-keep="${i}" ${t.keep ? 'checked' : ''}> <b>표 ${i + 1}</b></label>
        <span class="fine">${t.pages.length > 1 ? `${t.pages[0]}~${t.pages[t.pages.length - 1]}쪽` : `${t.pages[0]}쪽`} · ${t.rows.length}줄 × ${t.rows[0].length}칸 · ${t.kind === 'ruled' ? '칸 선이 있는 표' : '칸 선이 없는 표, 칸 나눔을 확인해 주세요'}${t.merges.length ? ` · 합친 칸 ${t.merges.length}개` : ''}</span>
        <span class="row"><label class="chk"><input type="checkbox" data-head="${i}" ${t.head ? 'checked' : ''}> 첫 줄은 머리 줄</label><span class="tbcsv"><button type="button" class="btn ghost sm" data-csv="${i}" aria-describedby="tbCsvNote${i}">CSV</button><small id="tbCsvNote${i}">엑셀에서 바로 열면 007의 0이나 긴 번호 끝자리가 바뀌어요. 그런 값은 '엑셀로 받기'가 지켜요</small></span></span></div>
      <div class="tbwrap">${grid(t, i)}</div></div>`).join('')
      : `<div class="card pad"><p>표를 찾지 못했어요. 그림으로 들어간 표나 스캔본은 글자 인식을 먼저 해야 해요. 칸 선도 칸 사이 빈 띠도 없는 글은 표로 보지 않아요.</p></div>`;
    $('tbOut').hidden = false; placeAll?.();
  }
  $('tbList').addEventListener('input', e => {
    const td = e.target.closest('td[data-t]'); if (!td) return;
    T.view[+td.dataset.t].rows[+td.dataset.r][+td.dataset.c] = td.textContent.replace(/\s+/g, ' ').trim();
    td.classList.toggle('num', isNum(td.textContent));
  });
  $('tbList').addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.closest('td[data-t]')) { e.preventDefault(); e.target.blur(); } });
  $('tbList').addEventListener('change', e => {
    const k = e.target.dataset.keep, h = e.target.dataset.head;
    if (k != null) T.view[+k].keep = e.target.checked;
    if (h != null) { T.view[+h].head = e.target.checked; document.querySelector(`.tbgrid[data-g="${h}"]`)?.classList.toggle('head', e.target.checked); }
    const any = T.view.some(t => t.keep); $('tbXlsx').disabled = !any;
    $('tbXlsx').textContent = any ? `엑셀로 받기${T.view.filter(t => t.keep).length > 1 ? ` (표 ${T.view.filter(t => t.keep).length}개)` : ''}` : '받을 표를 골라 주세요';
  });
  $('tbList').addEventListener('click', e => {
    const b = e.target.closest('[data-csv]'); if (!b) return;
    const i = +b.dataset.csv; saveFile(`${baseName(T.file.name)} 표${i + 1}.csv`, new Blob([csv(T.view[i].rows)], { type: 'text/csv;charset=utf-8' }));
  });
  $('tbJoin').addEventListener('change', () => T.raw && render());
  $('tbXlsx').addEventListener('click', async () => {
    const keep = T.view.filter(t => t.keep); if (!keep.length) return;
    const blob = xlsx(keep.map((t, i) => ({ name: `표${T.view.indexOf(t) + 1} (${t.pages[0]}쪽)`, rows: t.rows, merges: t.merges, head: t.head })));
    await saveFile(`${baseName(T.file.name)} 표.xlsx`, new Blob([blob], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }));
    say('tbMsg', `표 ${keep.length}개를 엑셀 파일로 받았어요. 표마다 시트 하나예요.`, 'ok');
  });
  async function open(f) {
    if (!f) return;
    if (!isPdf(f)) { toast('PDF 파일을 넣어 주세요. 엑셀이나 Word 문서는 이미 표로 열 수 있어요'); return; }
    if (T.busy) return; T.busy = true;
    T.file = f; T.raw = null; $('tbOut').hidden = true; $('tbScan').hidden = true;
    $('tbName').textContent = f.name; $('tbMeta').textContent = kb(f.size); $('tbBar').hidden = false; $('tbDrop').hidden = true;
    try {
      const bytes = await readBytes(f);
      say('tbMsg', '표를 찾는 중이에요…');
      const r = await extract(bytes, (i, n) => say('tbMsg', `표를 찾는 중이에요… ${i} / ${n}쪽`));
      $('tbMeta').textContent = `${r.pages}쪽, ${kb(f.size)}`;
      if (r.scan) { $('tbScanTxt').innerHTML = `<b>${esc(f.name)}은 스캔한 PDF라 글자가 없어요.</b> 글자 인식으로 글을 넣은 다음, 그 PDF를 다시 넣어 주세요.`; $('tbScan').hidden = false; say('tbMsg', ''); return; }
      T.raw = r; render();
      $('tbXlsx').textContent = T.view.length > 1 ? `엑셀로 받기 (표 ${T.view.length}개)` : '엑셀로 받기';
      say('tbMsg', T.view.length ? '표를 찾았어요. 아래에서 확인하고, 틀린 칸은 눌러서 고친 뒤 받아 주세요.' : '', T.view.length ? 'ok' : '');
    } catch (e) { say('tbMsg', e.message || 'PDF를 읽지 못했어요.', 'err'); }
    finally { T.busy = false; }
  }
  dropZone($('tbDrop'), $('tbFile'), fs => open(fs[0]));
  $('tbSwap').addEventListener('change', () => { const f = $('tbSwap').files[0]; $('tbSwap').value = ''; open(f); });
  $('tbOcr').addEventListener('click', async () => { if (!T.file) return; await window.More?.load('#ocr', [T.file]); location.hash = 'ocr'; });

  window.Tbl = { open, show() { fillIcons?.($('v-table')); }, _t: { readPage, extract, joinTables, cellValue, xlsx, csv } };
})();
