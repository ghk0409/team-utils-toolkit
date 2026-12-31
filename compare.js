/* 문서 두 개 비교: 옛 판과 새 판에서 바뀐 글자만 보여 줘요.
   PDF, Word(.docx), 한글(.hwpx)을 이 브라우저 안에서 읽어요. 파일은 밖으로 나가지 않아요.
   줄바꿈, 쪽 나눔, 띄어쓰기 차이는 바뀐 곳으로 치지 않아요. 글자만 비교해요.
   쪽 머리말·꼬리말과 쪽 번호처럼 쪽마다 되풀이되는 줄은 빼고 비교해요. */
(() => {
  const { $, esc, kb, say, toast, saveFile, baseName, dropZone, placeAll, pdfjs, readBytes, isPdf, fillIcons } = window.TK;
  const S = { a: null, b: null, res: null, cur: -1, busy: false };
  const isDocx = f => /\.docx$/i.test(f.name);
  const isHwpx = f => /\.hwpx$/i.test(f.name);
  const isOldDoc = f => /\.(doc|hwp|odt|rtf|pages)$/i.test(f.name);

  /* ---------- 읽기: PDF ---------- */
  const PAGE_NO = /^[-–—\s]*(page\s*)?\d{1,4}(\s*(\/|of|쪽|페이지)\s*\d{1,4})?\s*(쪽|페이지)?[-–—\s]*$/i;
  async function readPdf(file, bytes, onPage) {
    const L = await pdfjs(), pdf = await L.getDocument({ data: bytes.slice() }).promise;
    const pages = [];
    try {
      for (let i = 1; i <= pdf.numPages; i++) {
        const pg = await pdf.getPage(i), tc = await pg.getTextContent(), ls = pdfLines(tc.items);
        ls.top = pg.view[3]; ls.bottom = pg.view[1]; pages.push(ls);
        onPage?.(i, pdf.numPages);
        if (i % 10 === 0) await new Promise(r => setTimeout(r));
      }
    } finally { pdf.destroy(); }
    const chars = pages.reduce((n, p) => n + p.reduce((m, l) => m + l.text.replace(/\s/g, '').length, 0), 0);
    if (pages.length && chars / pages.length < 15) return { scan: true, pages: pages.length };
    return { lines: pages, pages: pages.length };
  }
  // 글 조각을 줄로 모아요. 같은 높이(y)에 있으면 한 줄이에요.
  function pdfLines(items) {
    const its = items.filter(it => it.str && it.str.trim()).map(it => ({ s: it.str, x: it.transform[4], y: it.transform[5], w: it.width, h: Math.abs(it.transform[3]) || Math.abs(it.height) || 10 }));
    its.sort((p, q) => q.y - p.y || p.x - q.x);
    const lines = [];
    for (const it of its) {
      const ln = lines.find(l => Math.abs(l.y - it.y) < Math.min(l.h, it.h) * .5);
      if (ln) { ln.items.push(it); ln.h = Math.max(ln.h, it.h); } else lines.push({ y: it.y, h: it.h, items: [it] });
    }
    lines.sort((p, q) => q.y - p.y);
    return lines.map(l => {
      l.items.sort((p, q) => p.x - q.x);
      let t = '', end = null;
      for (const it of l.items) {
        if (end != null && it.x - end > it.h * .18 && !/\s$/.test(t) && !/^\s/.test(it.s)) t += ' ';
        t += it.s; end = it.x + it.w;
      }
      return { y: l.y, h: l.h, text: t.replace(/\s+/g, ' ').trim() };
    }).filter(l => l.text);
  }
  // 쪽마다 맨 위·맨 아래에 되풀이되는 줄(머리말, 꼬리말, 쪽 번호)을 빼요.
  // 쪽마다 맨 위·맨 아래에 되풀이되는 줄(머리말, 꼬리말, 쪽 번호)을 본문에서 빼요.
  // 쪽의 위아래 가장자리(쪽 높이의 12%) 안에 있는 줄만 봐요. 그래서 본문이나 표의 숫자는 빼지 않아요.
  // 되풀이는 한 문서 안에서 세고(숫자는 쪽마다 다를 수 있어서 #로 봐요), 한쪽에서 찾은 머리말은 다른 문서에서도 빼요.
  // 뺀 줄은 따로 모아 두었다가 두 판을 견줘서, 날짜나 판 번호처럼 바뀐 것을 따로 보여 줘요.
  const lineKey = t => t.replace(/\d+/g, '#').replace(/\s/g, '');
  const inEdge = (p, l, at) => { const H = (p.top - p.bottom) || 842; return at === 'top' ? l.y > p.top - H * .12 : l.y < p.bottom + H * .12; };
  const edges = p => [p[0], p[1], p[p.length - 2], p[p.length - 1]].filter(Boolean).filter((l, i, a) => a.indexOf(l) === i && (inEdge(p, l, 'top') || inEdge(p, l, 'bottom')));
  function repeatKeys(pages) {
    const keys = new Set(); if (pages.length < 2) return keys;
    const count = new Map(), texts = new Map();
    pages.forEach(p => new Set(edges(p).map(l => lineKey(l.text))).forEach(k => count.set(k, (count.get(k) || 0) + 1)));
    pages.forEach(p => edges(p).forEach(l => { const k = lineKey(l.text); (texts.get(k) || texts.set(k, new Set()).get(k)).add(l.text); }));
    const many = Math.max(2, Math.ceil(pages.length * .5));
    // 두 쪽짜리 문서는 숫자까지 똑같은 줄만 되풀이로 봐요. 숫자만 다른 본문 두 줄을 머리말로 착각하지 않게요.
    count.forEach((n, k) => { if (n >= many && (pages.length > 2 || texts.get(k).size === 1)) keys.add(k); });
    return keys;
  }
  function dropRepeats(pages, keys) {
    const dropped = [];
    pages.forEach((p, pi) => {
      for (const at of ['top', 'bottom']) {
        for (let n = 0; n < 2 && p.length; n++) {
          const l = at === 'top' ? p[0] : p[p.length - 1];
          if (!inEdge(p, l, at)) break;
          // 숫자만 있는 줄은 그 쪽 번호와 맞을 때만 쪽 번호로 봐요. 표나 본문의 숫자는 남겨요.
          const bare = /^\d{1,4}$/.test(l.text.trim()), pageNo = PAGE_NO.test(l.text) && (!bare || +l.text.trim() === pi + 1 || +l.text.trim() === pi);
          if (pageNo || (keys.has(lineKey(l.text)) && l.text.length < 120)) { at === 'top' ? p.shift() : p.pop(); if (!pageNo) dropped.push({ at, text: l.text, page: pi + 1 }); }
          else break;
        }
      }
    });
    return dropped;
  }
  function dropKnown(pages, known) {
    const out = []; if (!known.size) return out;
    pages.forEach((p, pi) => {
      for (const at of ['top', 'bottom']) {
        const l = at === 'top' ? p[0] : p[p.length - 1];
        if (l && known.has(at + '|' + lineKey(l.text))) { at === 'top' ? p.shift() : p.pop(); out.push({ at, text: l.text, page: pi + 1 }); }
      }
    });
    return out;
  }
  // 뺀 머리말·꼬리말을 줄마다 하나로 줄여요. 쪽마다 달라지는 숫자(쪽 번호 같은 것)만 #로 두고, 나머지 숫자는 그대로 둬요.
  function edgeSummary(dropped) {
    const by = new Map();
    for (const d of dropped) { const k = d.at + '|' + lineKey(d.text); (by.get(k) || by.set(k, []).get(k)).push(d.text); }
    const out = new Map();
    by.forEach((ts, k) => {
      const runs = ts.map(t => t.match(/\d+/g) || []), first = ts[0];
      let i = 0;
      const rep = first.replace(/\d+/g, m => { const j = i++; return runs.every(r => r[j] === m) ? m : '#'; });
      out.set(k, { at: k.split('|')[0], text: rep.replace(/\s+/g, ' ').trim() });
    });
    return out;
  }
  function edgeDiff(ea, eb) {
    const res = [];
    const keys = new Set([...ea.keys(), ...eb.keys()]);
    for (const k of keys) {
      const a = ea.get(k), b = eb.get(k);
      if (a && b && a.text.replace(/\s+/g, '') === b.text.replace(/\s+/g, '')) continue;   // 띄어쓰기만 다른 것은 같은 것으로 봐요
      res.push({ at: (a || b).at, old: a?.text || '', neu: b?.text || '' });
    }
    // 키는 다르지만 같은 자리에서 한쪽은 빠지고 한쪽은 생긴 줄은 고친 것으로 묶어요(예: 낱말이 바뀐 머리말).
    const gone = res.filter(r => !r.neu), born = res.filter(r => !r.old), out = res.filter(r => r.old && r.neu);
    for (const g of gone) { const j = born.findIndex(x => x.at === g.at); if (j >= 0) { out.push({ at: g.at, old: g.old, neu: born[j].neu }); born.splice(j, 1); } else out.push(g); }
    return [...out, ...born];
  }
  // 한글 줄 끝이 낱말 가운데서 나뉘었는지는 쪽만 봐서는 알 수 없어요. 일단 표시해 두고,
  // 두 문서에서 붙여 쓴 낱말로 나온 적이 있으면 붙이고, 아니면 띄워요. 비교는 띄어쓰기를 보지 않아서 보이는 글에만 영향을 줘요.
  const JOIN = '\u2063';
  function resolveJoins(docs) {
    const words = new Set();
    for (const d of docs) for (const p of d.paras) for (const w of p.text.split(/\s+/)) if (!w.includes(JOIN)) words.add(w.replace(/[^가-힣A-Za-z0-9]/g, ''));
    const re = /([가-힣A-Za-z0-9]*)\u2063([가-힣A-Za-z0-9]*)/g;
    for (const d of docs) for (const p of d.paras) p.text = p.text.replace(re, (m, a, b) => {
      const glue = words.has(a + b) || (b.length === 1 && !words.has(b)) || (a.length === 1 && !words.has(a)) || (/^(다|는다|니다|었다|았다|한다|하다)$/.test(b));
      return a + (glue ? '' : ' ') + b;
    });
  }
  const NUMBERED = /^(제\s*\d+\s*(조|항|장|절)|\d+(\.\d+)*[.)]\s|\(\d+\)|[①-⑳]|[가-하][.)]\s|[-•·○●■□▪※]\s?)/;
  function pdfParas(pages) {
    const paras = []; let cur = null, prev = null;
    pages.forEach((p, pi) => p.forEach((l, li) => {
      const gap = prev && prev.page === pi ? prev.y - l.y : 0;
      const brk = !cur || NUMBERED.test(l.text) || (prev.page === pi && gap > Math.max(prev.h, l.h) * 1.9)
        || (prev.page !== pi && /[.?!。:]$|[다요]\.?$/.test(cur.text) && li === 0 && NUMBERED.test(l.text));
      if (brk) { cur = { text: l.text, page: pi + 1 }; paras.push(cur); }
      else if (/[A-Za-z]-$/.test(cur.text) && /^[a-z]/.test(l.text)) cur.text = cur.text.slice(0, -1) + l.text;   // 줄 끝 하이픈으로 나뉜 영어 낱말
      else cur.text += (/[가-힣]$/.test(cur.text) && /^[가-힣]/.test(l.text) ? JOIN : ' ') + l.text;
      prev = { y: l.y, h: l.h, page: pi };
    }));
    return paras;
  }

  /* ---------- 읽기: Word(.docx) ---------- */
  async function unzip(buf, want) {
    const dv = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
    let e = buf.length - 22; while (e >= 0 && dv.getUint32(e, true) !== 0x06054b50) e--;
    if (e < 0) throw new Error('docx');
    const n = dv.getUint16(e + 10, true); let p = dv.getUint32(e + 16, true);
    for (let i = 0; i < n; i++) {
      if (dv.getUint32(p, true) !== 0x02014b50) break;
      const method = dv.getUint16(p + 10, true), csize = dv.getUint32(p + 20, true), nl = dv.getUint16(p + 28, true), xl = dv.getUint16(p + 30, true), cl = dv.getUint16(p + 32, true), lho = dv.getUint32(p + 42, true);
      const name = new TextDecoder().decode(buf.subarray(p + 46, p + 46 + nl));
      if (name === want) {
        const start = lho + 30 + dv.getUint16(lho + 26, true) + dv.getUint16(lho + 28, true), data = buf.subarray(start, start + csize);
        if (method === 0) return data;
        if (method !== 8 || typeof DecompressionStream === 'undefined') throw new Error('docx');
        const out = new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
        return new Uint8Array(await new Response(out).arrayBuffer());
      }
      p += 46 + nl + xl + cl;
    }
    throw new Error('docx');
  }
  async function readDocx(file) {
    const buf = new Uint8Array(await file.arrayBuffer());
    if (buf[0] === 0xd0 && buf[1] === 0xcf) throw new Error('암호가 걸린 Word 문서는 열 수 없어요. Word에서 암호를 풀고 저장한 뒤 넣어 주세요.');
    let xml;
    try { xml = new TextDecoder().decode(await unzip(buf, 'word/document.xml')); }
    catch { throw new Error(`${file.name}을 Word 문서로 읽지 못했어요. Word에서 다시 저장하거나 PDF로 넣어 주세요.`); }
    const doc = new DOMParser().parseFromString(xml, 'application/xml');
    if (doc.querySelector('parsererror')) throw new Error(`${file.name}을 Word 문서로 읽지 못했어요. Word에서 다시 저장하거나 PDF로 넣어 주세요.`);
    const paras = [];
    const textOf = n => {
      let t = '';
      for (const c of n.childNodes) {
        if (c.nodeType !== 1) continue;
        const k = c.localName;
        if (k === 't') t += c.textContent;
        else if (k === 'tab') t += ' ';
        else if (k === 'br' || k === 'cr') t += ' ';
        else if (k === 'del' || k === 'delText' || k === 'instrText' || k === 'p') continue;   // 지운 글(변경 내용 추적), 필드 명령은 빼요
        else t += textOf(c);
      }
      return t;
    };
    const walk = n => {
      for (const c of n.childNodes) {
        if (c.nodeType !== 1) continue;
        if (c.localName === 'p') { const t = textOf(c).replace(/\s+/g, ' ').trim(); if (t) paras.push({ text: t, page: null }); c.querySelectorAll('*').forEach(x => { if (x.localName === 'txbxContent') walk(x); }); }
        else if (c.localName !== 'del') walk(c);
      }
    };
    const body = [...doc.documentElement.childNodes].find(c => c.localName === 'body');
    walk(body || doc.documentElement);
    return { paras, pages: null };
  }

  /* ---------- 읽기: 한글(.hwpx), 그리고 Word의 머리말·각주 ----------
     한글 낱말 바꾸기와 같은 읽기 도구(hwpx.js)를 써요. 본문, 표, 글상자, 그림·표 제목은 본문 순서대로, 각주·미주는 맨 뒤에 모아 비교하고,
     머리말·꼬리말은 PDF와 같은 방식으로 따로 비교해요. 메모와 숨은 설명, 지운 글(변경 기록), 문서 정보는 빼요. */
  const SKIP_PLACE = new Set(['메모', '숨은 설명', '문서 정보']);
  const EDGE_PLACE = { '머리말': 'top', '꼬리말': 'bottom' };
  function sharedDoc(d) {
    const paras = [], notes = [], edges = new Map();
    for (const p of d.paras) {
      if (p.meta || SKIP_PLACE.has(p.place)) continue;
      const text = p.units.filter(u => !u.del).map(u => u.ch === '\uFFFC' ? ' ' : u.ch).join('').replace(/\s+/g, ' ').trim();
      if (!text) continue;
      const at = EDGE_PLACE[p.place];
      if (at) { const k = at + '|' + lineKey(text); if (!edges.has(k)) edges.set(k, { at, text }); continue; }
      // 각주·미주는 문서마다 놓이는 자리가 달라서(한글은 본문 안, Word는 따로, PDF는 쪽 아래) 맨 뒤에 모아 비교해요.
      (p.place === '각주' || p.place === '미주' ? notes : paras).push({ text, page: null, place: p.place });
    }
    return { paras: [...paras, ...notes], pages: null, edges };
  }
  const HWPX_ERR = {
    locked: '암호나 배포용 잠금이 걸린 한글 문서예요. 한글에서 잠금을 풀고 저장한 뒤 넣어 주세요.',
    signed: '전자 서명된 한글 문서는 읽지 않아요. 서명 전 문서나 PDF로 넣어 주세요.',
    notzip: '한글(HWPX) 문서로 읽지 못했어요. 한글에서 HWPX로 다시 저장해 넣어 주세요.'
  };
  async function readHwpx(file) {
    const H = window.Hwpx?._t; if (!H) throw new Error('한글 문서를 읽는 도구를 불러오지 못했어요. 새로 고쳐 주세요.');
    let d;
    try { d = await H.load(new Uint8Array(await file.arrayBuffer())); }
    catch (e) { throw new Error(`${file.name}: ${HWPX_ERR[e.code] || HWPX_ERR.notzip}`); }
    return sharedDoc(d);
  }
  async function readWord(file) {
    // 머리말·꼬리말·각주까지 읽는 공유 도구를 먼저 쓰고, 못 쓰면 본문만 읽는 예전 방법으로 읽어요.
    const H = window.Hwpx?._t;
    if (H?.loadDocx) {
      const buf = new Uint8Array(await file.arrayBuffer());
      if (buf[0] === 0xd0 && buf[1] === 0xcf) throw new Error('암호가 걸린 Word 문서는 열 수 없어요. Word에서 암호를 풀고 저장한 뒤 넣어 주세요.');
      try { return sharedDoc(await H.loadDocx(buf)); } catch (e) { if (e.code === 'signed' || e.code === 'locked') throw new Error(`${file.name}: ${HWPX_ERR[e.code].replace('한글', 'Word').replace('HWPX', 'DOCX')}`); }
    }
    return readDocx(file);
  }
  async function readDoc(file, onPage) {
    if (isPdf(file)) { const bytes = await readBytes(file); return { ...(await readPdf(file, bytes, onPage)), kind: 'pdf' }; }
    if (isDocx(file)) return { ...(await readWord(file)), kind: 'docx' };
    if (isHwpx(file)) return { ...(await readHwpx(file)), kind: 'hwpx' };
    throw new Error('PDF, Word(.docx), 한글(.hwpx) 문서만 비교할 수 있어요.');
  }

  /* ---------- 비교 ---------- */
  // 영어 낱말과 숫자는 덩어리로, 한글과 그 밖의 글자는 한 글자씩 나눠요. 띄어쓰기는 빼고 기억만 해 둬요.
  const TOK = /[A-Za-z0-9\u00C0-\u024F]+|\S/gu;
  function tokens(paras) {
    const t = [], p = [], sp = [], w = []; let word = -1;
    paras.forEach((para, pi) => {
      let last = 0, m; TOK.lastIndex = 0;
      while ((m = TOK.exec(para.text))) {
        const s = m.index === 0 || /\s/.test(para.text.slice(last, m.index));
        if (s || m.index === 0) word++;
        t.push(m[0]); p.push(pi); sp.push(s && m.index > 0); w.push(word); last = m.index + m[0].length;
      }
    });
    return { t, p, sp, w };
  }
  // Myers 차이 찾기. a, b의 [a0,a1), [b0,b1) 구간만 봐요. 같은 부분을 [ai, bi, 길이]로 돌려줘요. 너무 다르면 null.
  function myers(A, B, a0, a1, b0, b1, maxD = 6000) {
    while (a0 < a1 && b0 < b1 && A[a0] === B[b0]) { a0++; b0++; }   // 앞뒤에 같은 부분은 미리 덜어요
    const pre = a0, preB = b0; let s = 0;
    while (a1 > a0 && b1 > b0 && A[a1 - 1] === B[b1 - 1]) { a1--; b1--; s++; }
    const N = a1 - a0, M = b1 - b0, out = [];
    const head = [], tail = s ? [[a1, b1, s]] : [];
    if (N === 0 || M === 0) return { eq: tail, ok: true };
    const max = Math.min(N + M, maxD), off = max + 1, V = new Int32Array(2 * max + 3), trace = [];
    let D = -1;
    outer: for (let d = 0; d <= max; d++) {
      trace.push(V.slice(off - d - 1, off + d + 2));
      for (let k = -d; k <= d; k += 2) {
        let x = (k === -d || (k !== d && V[off + k - 1] < V[off + k + 1])) ? V[off + k + 1] : V[off + k - 1] + 1, y = x - k;
        while (x < N && y < M && A[a0 + x] === B[b0 + y]) { x++; y++; }
        V[off + k] = x;
        if (x >= N && y >= M) { D = d; break outer; }
      }
    }
    if (D < 0) return { eq: tail, ok: false };
    let x = N, y = M;
    for (let d = D; d > 0; d--) {
      const v = trace[d], at = k => v[k + d + 1], k = x - y;
      const pk = (k === -d || (k !== d && at(k - 1) < at(k + 1))) ? k + 1 : k - 1, px = at(pk), py = px - pk;
      const sx = pk === k + 1 ? px : px + 1, sy = sx - k;   // 한 걸음 옮긴 뒤 같은 부분이 시작하는 곳
      if (x > sx) out.push([a0 + sx, b0 + sy, x - sx]);
      x = px; y = py;
    }
    if (x > 0) out.push([a0, b0, x]);
    out.reverse();
    return { eq: [...head, ...out, ...tail], ok: true };
  }
  // 문장 단위로 먼저 맞추고, 맞지 않은 사이만 글자 단위로 비교해요. 긴 계약서도 빠르게 돼요.
  function chunks(T) {
    const c = []; let st = 0;
    for (let i = 0; i < T.length; i++) if (/^[.?!。;:]$/.test(T[i]) || i - st > 120 || i === T.length - 1) { c.push([st, i + 1, T.slice(st, i + 1).join('\u0001')]); st = i + 1; }
    return c;
  }
  function diff(A, B) {
    const ca = chunks(A.t), cb = chunks(B.t);
    const r = myers(ca.map(c => c[2]), cb.map(c => c[2]), 0, ca.length, 0, cb.length, 4000);
    const anchors = []; // [aStart, bStart, len] in tokens
    if (r.ok) for (const [ai, bi, n] of r.eq) for (let j = 0; j < n; j++) anchors.push([ca[ai + j][0], cb[bi + j][0], ca[ai + j][1] - ca[ai + j][0]]);
    anchors.push([A.t.length, B.t.length, 0]);
    const eq = []; let pa = 0, pb = 0;
    for (const [ai, bi, n] of anchors) {
      if (ai > pa || bi > pb) {
        const g = myers(A.t, B.t, pa, ai, pb, bi);
        if (g.ok) { // 앞에서 덜어 낸 같은 부분도 다시 넣어요
          let x = pa, y = pb; while (x < ai && y < bi && A.t[x] === B.t[y]) { x++; y++; }
          if (x > pa) eq.push([pa, pb, x - pa]);
          eq.push(...g.eq);
        }
      }
      if (n) eq.push([ai, bi, n]);
      pa = ai + n; pb = bi + n;
    }
    eq.sort((p, q) => p[0] - q[0]);
    // 같은 부분 사이가 바뀐 곳이에요.
    const blocks = []; let x = 0, y = 0;
    for (const [ai, bi, n] of [...eq, [A.t.length, B.t.length, 0]]) {
      if (ai > x || bi > y) blocks.push({ a0: x, a1: ai, b0: y, b1: bi });
      x = Math.max(x, ai + n); y = Math.max(y, bi + n);
    }
    return tidy(blocks, A, B);
  }
  // 바뀐 곳을 낱말 끝까지 넓히고, 아주 짧은 같은 부분 하나를 사이에 둔 바뀐 곳은 하나로 합쳐요.
  function tidy(blocks, A, B) {
    for (const k of blocks) {
      while ((k.a0 > 0 && k.b0 > 0) && ((k.a1 > k.a0 && A.w[k.a0 - 1] === A.w[k.a0]) || (k.b1 > k.b0 && B.w[k.b0 - 1] === B.w[k.b0]) || (k.a1 === k.a0 && A.w[k.a0 - 1] === A.w[k.a0] && k.a0 < A.t.length) || (k.b1 === k.b0 && B.w[k.b0 - 1] === B.w[k.b0] && k.b0 < B.t.length)) && A.t[k.a0 - 1] === B.t[k.b0 - 1]) { k.a0--; k.b0--; }
      while ((k.a1 < A.t.length && k.b1 < B.t.length) && ((k.a1 > k.a0 && A.w[k.a1] === A.w[k.a1 - 1]) || (k.b1 > k.b0 && B.w[k.b1] === B.w[k.b1 - 1]) || (k.a1 === k.a0 && k.a0 > 0 && A.w[k.a1] === A.w[k.a1 - 1]) || (k.b1 === k.b0 && k.b0 > 0 && B.w[k.b1] === B.w[k.b1 - 1])) && A.t[k.a1] === B.t[k.b1]) { k.a1++; k.b1++; }
    }
    const out = [];
    for (const k of blocks) {
      const p = out[out.length - 1];
      if (p && (k.a0 - p.a1 <= 2 && k.b0 - p.b1 <= 2 || (k.a0 <= p.a1 && k.b0 <= p.b1))) { p.a1 = Math.max(p.a1, k.a1); p.b1 = Math.max(p.b1, k.b1); }
      else out.push({ ...k });
    }
    return out.filter(k => k.a1 > k.a0 || k.b1 > k.b0);
  }

  /* ---------- 보여 주기 ---------- */
  const text = (D, i0, i1) => { let s = ''; for (let i = i0; i < i1; i++) s += (i > i0 && (D.sp[i] || D.p[i] !== D.p[i - 1]) ? ' ' : '') + D.t[i]; return s; };
  const where = (doc, D, i) => { const pi = D.p[Math.min(i, D.p.length - 1)] ?? 0, pa = doc.paras[pi]; return pa?.page ? `${pa.page}쪽` : `${pi + 1}번째 문단`; };
  function kindOf(k) { return k.a1 === k.a0 ? 'add' : k.b1 === k.b0 ? 'del' : 'chg'; }
  const NOT_COMPARED = '비교하지 않은 것: 그림과 사진, 도형, 글자 모양(굵기·색·크기), 표의 칸 나눔(칸 글은 순서대로 비교해요), 메모와 숨은 설명, 쪽 번호, 지운 글(변경 기록), 문서 정보. 한글·Word 문서의 머리말·꼬리말은 따로 비교하고, 각주·미주는 문서 맨 뒤에 모아 비교해요. PDF와 한글·Word처럼 종류가 다른 두 문서는 각주 자리와 줄 나눔이 달라 바뀐 곳이 더 나올 수 있어요.';
  const KIND = { add: '더한 곳', del: '뺀 곳', chg: '고친 곳' };

  function render() {
    const { A, B, blocks, da, db } = S.res;
    const nb = blocks.length, cnt = { add: 0, del: 0, chg: 0 };
    blocks.forEach(k => cnt[kindOf(k)]++);
    const ec = S.res.edgeCh || [];
    $('cmSum').innerHTML = nb ? `<b>바뀐 곳 ${nb}군데</b><span>고친 곳 ${cnt.chg} · 더한 곳 ${cnt.add} · 뺀 곳 ${cnt.del}${ec.length ? ` · 머리말·꼬리말 ${ec.length}군데` : ''}</span>`
      : ec.length ? `<b>본문 글은 같아요</b><span>머리말·꼬리말에서 ${ec.length}군데가 바뀌었어요. 아래에서 확인해 주세요.</span>`
      : '<b>바뀐 글자가 없어요</b><span>두 문서의 본문과 머리말·꼬리말 글은 같아요. 줄바꿈, 쪽 나눔, 띄어쓰기만 다를 수 있어요. 아래에 적은 것은 비교하지 않았어요.</span>';
    $('cmEdge').hidden = !ec.length;
    $('cmEdgeList').innerHTML = ec.map(e => `<li><span class="cmk">${e.at === 'top' ? '머리말' : '꼬리말'} ${!e.old ? '더함' : !e.neu ? '뺌' : '고침'}</span> ${e.old ? `<del>${esc(e.old)}</del>` : ''}${e.old && e.neu ? ' → ' : ''}${e.neu ? `<ins>${esc(e.neu)}</ins>` : ''}</li>`).join('');
    $('cmNav').hidden = !nb; $('cmTxt').disabled = !nb && !ec.length;
    // 바뀐 곳 목록
    $('cmList').innerHTML = blocks.map((k, i) => {
      const kd = kindOf(k), old = text(A, k.a0, k.a1), neu = text(B, k.b0, k.b1);
      const ctx = text(B, Math.max(0, k.b0 - 12), k.b0).slice(-24);
      return `<li><button type="button" data-n="${i}" class="cmi k-${kd}"><span class="cmk">${i + 1}. ${KIND[kd]} <em>${kd === 'del' ? '옛 판 ' + where(da, A, k.a0) : '새 판 ' + where(db, B, k.b0)}</em></span>
        <span class="cmx">${ctx ? `<i>…${esc(ctx)}</i> ` : ''}${old ? `<del>${esc(clip(old))}</del>` : ''}${old && neu ? ' → ' : ''}${neu ? `<ins>${esc(clip(neu))}</ins>` : ''}</span></button></li>`;
    }).join('');
    // 새 판 글에 바뀐 곳을 표시해요. 뺀 글은 줄을 긋고, 더한 글은 밑줄을 그어요.
    const at = new Map(blocks.map((k, i) => [k.b0, i])), html = []; let para = -1, i = 0, open = false;
    const startBlock = (k, n) => { html.push(`<mark class="cmb" id="cmb${n}" data-n="${n}">`); if (k.a1 > k.a0) html.push(`<del>${esc(text(A, k.a0, k.a1))}</del>`); };
    while (i <= B.t.length) {
      if (at.has(i)) {
        const n = at.get(i), k = blocks[n];
        // 뺀 글만 있는 곳이 문단 첫머리면, 앞 문단 끝에 붙여 보여 줘요(뺀 글은 보통 앞 문단의 끝이었어요).
        if (i < B.t.length && B.p[i] !== para && (k.b1 > k.b0 || para < 0)) { if (para >= 0) html.push('</p>'); para = B.p[i]; html.push('<p>'); }
        else if (i < B.t.length && B.p[i] === para && B.sp[i]) html.push(' ');
        else if (k.b1 === k.b0 && i > 0) html.push(' ');
        if (para < 0) { html.push('<p>'); para = 0; }
        startBlock(k, n);
        if (k.b1 > k.b0) {
          html.push('<ins>');
          for (let j = k.b0; j < k.b1; j++) {
            if (B.p[j] !== para) { html.push('</ins></mark></p><p><mark class="cmb" data-n="' + n + '"><ins>'); para = B.p[j]; }
            else if (j > k.b0 && B.sp[j]) html.push(' ');
            html.push(esc(B.t[j]));
          }
          html.push('</ins>');
        }
        html.push('</mark>');
        i = Math.max(k.b1, i + (k.b1 === k.b0 ? 0 : 0)); at.delete(k.b0);
        if (k.b1 === k.b0) { if (i >= B.t.length) break; }
        continue;
      }
      if (i >= B.t.length) break;
      if (B.p[i] !== para) { if (para >= 0) html.push('</p>'); para = B.p[i]; html.push('<p>'); }
      else if (B.sp[i]) html.push(' ');
      html.push(esc(B.t[i])); i++;
    }
    if (para >= 0) html.push('</p>');
    $('cmView').innerHTML = html.join('');
    $('cmOut').hidden = false; S.cur = -1;
    $('cmPos').textContent = nb ? `0 / ${nb}` : '';
    placeAll?.();
  }
  const clip = s => s.length > 90 ? s.slice(0, 60) + ' … ' + s.slice(-20) : s;
  function go(n) {
    const nb = S.res?.blocks.length; if (!nb) return;
    S.cur = (n + nb) % nb;
    document.querySelectorAll('#cmView .cmb.on, #cmList .cmi.on').forEach(e => e.classList.remove('on'));
    const marks = document.querySelectorAll(`#cmView .cmb[data-n="${S.cur}"]`), li = document.querySelector(`#cmList .cmi[data-n="${S.cur}"]`);
    marks.forEach(m => m.classList.add('on')); li?.classList.add('on');
    const v = $('cmView'), m = marks[0];
    if (m) v.scrollTo({ top: m.offsetTop - v.clientHeight / 3, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    li?.scrollIntoView({ block: 'nearest' });
    $('cmPos').textContent = `${S.cur + 1} / ${nb}`;
  }
  $('cmList').addEventListener('click', e => { const b = e.target.closest('.cmi'); if (b) go(+b.dataset.n); });
  $('cmView').addEventListener('click', e => { const m = e.target.closest('.cmb'); if (m) go(+m.dataset.n); });
  $('cmPrev').addEventListener('click', () => go(S.cur <= 0 ? -1 : S.cur - 1));
  $('cmNext').addEventListener('click', () => go(S.cur + 1));
  $('cmTxt').addEventListener('click', () => {
    const { A, B, blocks, da, db } = S.res;
    const lines = [`옛 판: ${S.a.file.name}`, `새 판: ${S.b.file.name}`, `바뀐 곳 ${blocks.length}군데`, ''];
    blocks.forEach((k, i) => {
      const kd = kindOf(k);
      lines.push(`${i + 1}. ${KIND[kd]} (옛 판 ${where(da, A, k.a0)}, 새 판 ${where(db, B, k.b0)})`);
      if (k.a1 > k.a0) lines.push(`   옛 판: ${text(A, k.a0, k.a1)}`);
      if (k.b1 > k.b0) lines.push(`   새 판: ${text(B, k.b0, k.b1)}`);
      lines.push('');
    });
    const ec = S.res.edgeCh || [];
    if (ec.length) { lines.push('머리말·꼬리말에서 바뀐 것'); ec.forEach(e => lines.push(`   ${e.at === 'top' ? '머리말' : '꼬리말'}: ${e.old || '(없음)'} → ${e.neu || '(없음)'}`)); lines.push(''); }
    lines.push(NOT_COMPARED);
    saveFile(`${baseName(S.b.file.name)} 바뀐 곳.txt`, new Blob(['\ufeff' + lines.join('\n')], { type: 'text/plain;charset=utf-8' }));
  });

  /* ---------- 파일 넣기 ---------- */
  function slot(side, f) {
    if (S.busy) { toast('비교가 끝난 뒤에 다른 파일을 넣어 주세요'); return; }   // 비교하는 동안 파일이 바뀌면 결과가 섞여요
    if (isOldDoc(f)) { toast(/\.hwp$/i.test(f.name) ? '예전 한글(.hwp) 문서는 읽을 수 없어요. 한글에서 HWPX로 저장해서 넣어 주세요' : '예전 Word(.doc) 같은 문서는 읽을 수 없어요. Word에서 .docx로 저장해서 넣어 주세요'); return; }
    if (!isPdf(f) && !isDocx(f) && !isHwpx(f)) { toast('PDF, Word(.docx), 한글(.hwpx) 문서만 비교할 수 있어요'); return; }
    S[side] = { file: f, doc: null }; S.res = null; $('cmOut').hidden = true; say('cmMsg', ''); $('cmScan').hidden = true;
    paint();
  }
  function paint() {
    for (const side of ['a', 'b']) {
      const s = S[side], box = $(side === 'a' ? 'cpA' : 'cpB');
      box.classList.toggle('has', !!s);
      box.querySelector('.cmname').textContent = s ? s.file.name : '';
      box.querySelector('.cmmeta').textContent = s ? `${isPdf(s.file) ? 'PDF' : isHwpx(s.file) ? '한글' : 'Word'} · ${kb(s.file.size)}` : '';
    }
    $('cmGo').disabled = !(S.a && S.b) || S.busy;
    $('cmSwap').disabled = !(S.a || S.b) || S.busy;
  }
  function add(files) {
    files = files.filter(Boolean);
    if (files.length >= 2) { slot('a', files[files.length - 2]); slot('b', files[files.length - 1]); return; }
    if (files.length === 1) slot(!S.a ? 'a' : 'b', files[0]);
  }
  dropZone($('cmDropA'), $('cmFileA'), fs => fs[0] && slot('a', fs[0]));
  dropZone($('cmDropB'), $('cmFileB'), fs => fs[0] && slot('b', fs[0]));
  document.querySelectorAll('#v-compare [data-swap]').forEach(inp => inp.addEventListener('change', () => { const f = inp.files[0]; inp.value = ''; f && slot(inp.dataset.swap, f); }));
  $('cmSwap').addEventListener('click', () => { if (S.busy) return; [S.a, S.b] = [S.b, S.a]; S.res = null; $('cmOut').hidden = true; paint(); });

  $('cmGo').addEventListener('click', async () => {
    if (!S.a || !S.b || S.busy) return;
    S.busy = true; paint(); $('cmScan').hidden = true; $('cmOut').hidden = true;
    try {
      for (const side of ['a', 'b']) {
        const s = S[side]; s.doc = null;
        say('cmMsg', `${side === 'a' ? '옛 판' : '새 판'}을 읽는 중이에요…`);
        s.doc = await readDoc(s.file, (i, n) => say('cmMsg', `${side === 'a' ? '옛 판' : '새 판'}을 읽는 중이에요… ${i} / ${n}쪽`));
        if (s.doc.scan) {
          const which = side === 'a' ? '옛 판' : '새 판'; s.doc = null;
          $('cmScanTxt').innerHTML = `<b>${which}(${esc(s.file.name)})은 스캔한 PDF라 글자가 없어요.</b> 먼저 글자 인식으로 글을 넣은 다음, 그 PDF를 ${which}에 다시 넣어 주세요.`;
          $('cmScan').hidden = false; S.scanSide = side; say('cmMsg', ''); return;
        }
      }
      const pdfs = [S.a.doc, S.b.doc].filter(d => d.lines);
      if (pdfs.length) {
        const keys = new Set(pdfs.flatMap(d => [...repeatKeys(d.lines)]));
        // 한글·Word 쪽에서 머리말·꼬리말로 읽은 글이 PDF 쪽 맨 위나 맨 아래 줄에 있으면, PDF에서도 머리말·꼬리말로 봐요(한 쪽짜리 PDF도요).
        const known = new Set([S.a.doc, S.b.doc].filter(d => !d.lines && d.edges).flatMap(d => [...d.edges.keys()]));
        pdfs.forEach(d => { d.edges = edgeSummary([...dropRepeats(d.lines, keys), ...dropKnown(d.lines, known)]); });
        pdfs.forEach(d => { d.paras = pdfParas(d.lines); delete d.lines; });
        resolveJoins([S.a.doc, S.b.doc]);
      }
      for (const side of ['a', 'b']) if (!S[side].doc.paras.length) { const f = S[side].file.name; S[side].doc = null; throw new Error(`${f}에서 글을 찾지 못했어요.`); }
      say('cmMsg', '바뀐 곳을 찾는 중이에요…'); await new Promise(r => setTimeout(r, 30));
      const A = tokens(S.a.doc.paras), B = tokens(S.b.doc.paras);
      const blocks = diff(A, B);
      const edgeCh = edgeDiff(S.a.doc.edges || new Map(), S.b.doc.edges || new Map());
      S.res = { A, B, blocks, da: S.a.doc, db: S.b.doc, edgeCh };
      render();
      say('cmMsg', blocks.length ? '바뀐 곳을 표시했어요. 목록이나 다음 버튼으로 하나씩 볼 수 있어요.' : '', blocks.length ? 'ok' : '');
      $('cmOut').scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
    } catch (e) { say('cmMsg', e.message || '문서를 읽지 못했어요.', 'err'); }
    finally { S.busy = false; paint(); }
  });
  $('cmOcr').addEventListener('click', async () => {
    const s = S[S.scanSide]; if (!s) return;
    await window.More?.load('#ocr', [s.file]); location.hash = 'ocr';
  });

  window.Cmp = {
    open: files => add(files),
    show() { paint(); fillIcons?.($('v-compare')); },
    _t: { tokens, diff, text, pdfParas, dropRepeats, repeatKeys, edgeSummary, edgeDiff }
  };
  paint();
})();
