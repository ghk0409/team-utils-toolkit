/* 한글 문서(hwpx) 낱말 바꾸기. 브라우저 안에서만 처리하고, 원본은 그대로 둔 채 새 파일로 받아요.
   hwpx는 XML 파일 몇 개를 묶은 zip이에요. 글은 Contents/section*.xml의 <hp:p>(문단) > <hp:run> > <hp:t>에 있어요.
   한 낱말이 글자 모양이 다른 여러 <hp:t>에 나뉘어 있을 수 있어서, 문단마다 글자와 원래 XML 위치를 함께 모아 찾아요.
   - 고치는 방법: 바꿀 글자가 있는 자리만 잘라 바꾸고, 나머지 바이트는 그대로 둬요. zip 안의 다른 파일도 원래 바이트 그대로 옮겨요.
   - 고친 문단은 저장된 줄 나눔 정보(linesegarray)를 빼요. 한글이 그 문단의 줄을 다시 나눠요. 그대로 두면 글자가 겹칠 수 있어요.
   - 미리보기 글(Preview/PrvText.txt)은 고친 글로 다시 만들고, 미리보기 그림(PrvImage.png)은 같은 크기의 빈 그림으로 바꿔요.
   - 저장한 파일을 다시 열어 옛 낱말이 남은 곳(고르지 않은 곳, 책갈피 이름, 필드 값, 문서 정보 등)을 찾아 알려 줘요. 그림 속 글자는 못 찾아요.
   - 암호, 배포용, 전자 서명 문서와 옛 한글(.hwp)은 받지 않아요. */
(() => {
  'use strict';
  const td = new TextDecoder('utf-8'), te = new TextEncoder();

  /* ---------------- zip ---------------- */
  const u16 = (b, o) => b[o] | b[o + 1] << 8, u32 = (b, o) => (b[o] | b[o + 1] << 8 | b[o + 2] << 16 | b[o + 3] << 24) >>> 0;
  class HwpxError extends Error { constructor(code, msg) { super(msg); this.code = code; } }
  function readZip(bytes) {
    if (bytes.length >= 8 && bytes[0] === 0xd0 && bytes[1] === 0xcf && bytes[2] === 0x11 && bytes[3] === 0xe0) throw new HwpxError('hwp', 'hwp');
    if (!(bytes[0] === 0x50 && bytes[1] === 0x4b)) throw new HwpxError('notzip', 'notzip');
    let e = -1;
    for (let i = bytes.length - 22; i >= Math.max(0, bytes.length - 22 - 65557); i--) if (u32(bytes, i) === 0x06054b50) { e = i; break; }
    if (e < 0) throw new HwpxError('notzip', 'notzip');
    const n = u16(bytes, e + 10), cdSize = u32(bytes, e + 12), cdOff = u32(bytes, e + 16);
    if (n === 0xffff || cdOff === 0xffffffff || cdSize === 0xffffffff) throw new HwpxError('zip64', 'zip64');
    const entries = [];
    let p = cdOff;
    for (let k = 0; k < n; k++) {
      if (u32(bytes, p) !== 0x02014b50) throw new HwpxError('notzip', 'cd');
      const flags = u16(bytes, p + 8), method = u16(bytes, p + 10), crc = u32(bytes, p + 16), csize = u32(bytes, p + 20), usize = u32(bytes, p + 24);
      const nl = u16(bytes, p + 28), xl = u16(bytes, p + 30), cl = u16(bytes, p + 32), lho = u32(bytes, p + 42);
      const name = td.decode(bytes.subarray(p + 46, p + 46 + nl));
      const cdRaw = bytes.slice(p, p + 46 + nl + xl + cl);
      if (csize === 0xffffffff || usize === 0xffffffff || lho === 0xffffffff) throw new HwpxError('zip64', 'zip64');
      if (u32(bytes, lho) !== 0x04034b50) throw new HwpxError('notzip', 'local');
      const dataStart = lho + 30 + u16(bytes, lho + 26) + u16(bytes, lho + 28), dataEnd = dataStart + csize;
      let localEnd = dataEnd;
      if (flags & 8) localEnd += u32(bytes, dataEnd) === 0x08074b50 ? 16 : 12;
      entries.push({ name, flags, method, crc, csize, usize, lho, cdRaw, dataStart, dataEnd, localEnd });
      p += 46 + nl + xl + cl;
    }
    return { bytes, entries };
  }
  async function pipe(data, stream) {
    const out = new Response(new Blob([data]).stream().pipeThrough(stream));
    return new Uint8Array(await out.arrayBuffer());
  }
  async function entryBytes(z, e) {
    const raw = z.bytes.subarray(e.dataStart, e.dataEnd);
    if (e.method === 0) return raw.slice();
    if (e.method === 8) return pipe(raw, new DecompressionStream('deflate-raw'));
    throw new HwpxError('method', 'method');
  }
  const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ c >>> 1 : c >>> 1; t[n] = c >>> 0; } return t; })();
  const crc32 = b => { let c = 0xffffffff; for (let i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 0xff] ^ c >>> 8; return (c ^ 0xffffffff) >>> 0; };
  // 바뀌지 않은 파일은 원래 바이트를 그대로 옮기고, 바뀐 파일만 새로 압축해요. 순서도 원래대로(mimetype이 맨 앞).
  async function writeZip(z, changed) {
    const parts = [], cds = []; let off = 0;
    const w32 = (a, o, v) => { a[o] = v & 255; a[o + 1] = v >>> 8 & 255; a[o + 2] = v >>> 16 & 255; a[o + 3] = v >>> 24 & 255; };
    const w16 = (a, o, v) => { a[o] = v & 255; a[o + 1] = v >>> 8 & 255; };
    for (const e of z.entries) {
      const nb = changed.get(e.name);
      if (!nb) {
        const loc = z.bytes.subarray(e.lho, e.localEnd); parts.push(loc);
        const cd = e.cdRaw.slice(); w32(cd, 42, off); cds.push(cd); off += loc.length; continue;
      }
      const method = e.method === 0 ? 0 : 8, data = method ? await pipe(nb, new CompressionStream('deflate-raw')) : nb, crc = crc32(nb);
      const name = te.encode(e.name), lh = new Uint8Array(30 + name.length);
      w32(lh, 0, 0x04034b50); w16(lh, 4, 20); w16(lh, 6, e.flags & 0x0800); w16(lh, 8, method);
      lh.set(e.cdRaw.subarray(12, 16), 10); w32(lh, 14, crc); w32(lh, 18, data.length); w32(lh, 22, nb.length); w16(lh, 26, name.length); w16(lh, 28, 0); lh.set(name, 30);
      const cd = new Uint8Array(46 + name.length);
      w32(cd, 0, 0x02014b50); cd.set(e.cdRaw.subarray(4, 6), 4); w16(cd, 6, 20); w16(cd, 8, e.flags & 0x0800); w16(cd, 10, method);
      cd.set(e.cdRaw.subarray(12, 16), 12); w32(cd, 16, crc); w32(cd, 20, data.length); w32(cd, 24, nb.length); w16(cd, 28, name.length);
      cd.set(e.cdRaw.subarray(36, 42), 36); w32(cd, 42, off); cd.set(name, 46);
      parts.push(lh, data); cds.push(cd); off += lh.length + data.length;
    }
    const cdOff = off, cdLen = cds.reduce((n, c) => n + c.length, 0), end = new Uint8Array(22);
    w32(end, 0, 0x06054b50); w16(end, 8, cds.length); w16(end, 10, cds.length); w32(end, 12, cdLen); w32(end, 16, cdOff);
    const out = new Uint8Array(off + cdLen + 22); let p = 0;
    for (const a of [...parts, ...cds, end]) { out.set(a, p); p += a.length; }
    return out;
  }

  /* ---------------- 문서 읽기 ---------------- */
  const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
  const decEnt = s => s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, g) => g[0] === '#' ? String.fromCodePoint(g[1] === 'x' || g[1] === 'X' ? parseInt(g.slice(2), 16) : +g.slice(1)) : ENT[g] ?? m);
  const escXml = s => s.replace(/[&<>]/g, c => c === '&' ? '&amp;' : c === '<' ? '&lt;' : '&gt;');
  const BAR = '\uFFFC';
  // 글 안의 특수 요소: 글자로 보되(문맥에 보이게) 이 자리를 지나는 낱말은 고칠 수 없어요.
  const INLINE = { 'hp:tab': '\t', 'hp:lineBreak': '\n', 'hp:fwSpace': ' ', 'hp:nbSpace': ' ', 'hp:hyphen': '-' };
  const PLACE = [['hp:footNote', '각주'], ['hp:endNote', '미주'], ['hp:header', '머리말'], ['hp:footer', '꼬리말'], ['hp:hiddenComment', '숨은 설명'], ['MEMO', '메모'], ['hp:caption', '그림·표 제목'], ['hp:drawText', '글상자'], ['hp:tc', '표']];
  function placeOf(stack) {
    for (let i = stack.length - 1; i >= 0; i--) for (const [k, v] of PLACE) if (stack[i] === k) return v;
    return '본문';
  }
  // 문단 목록을 만들어요. 문단마다 units: [{ch, rs, re, node}] (rs/re: 원래 글의 위치, 특수 요소는 null)
  function parseParas(src, entry) {
    const paras = [], pst = [], stack = [];
    let tNode = 0, inT = 0, del = 0, i = 0, nodeSeq = 0;
    const meta = /\.hpf$/.test(entry);
    let metaPara = null;
    while (i < src.length) {
      const lt = src.indexOf('<', i);
      const textEnd = lt < 0 ? src.length : lt;
      if (textEnd > i) {
        const cur = pst[pst.length - 1];
        const target = inT && cur ? cur : metaPara;
        if (target) {
          const node = ++nodeSeq; let k = i;
          while (k < textEnd) {
            let rs = k, ch;
            if (src[k] === '&') { const sc = src.indexOf(';', k); const ent = src.slice(k, sc + 1); ch = decEnt(ent); k = sc + 1; }
            else { const cp = src.codePointAt(k); ch = String.fromCodePoint(cp); k += ch.length; }
            target.units.push({ ch, rs, re: k, node, del });
          }
        }
      }
      if (lt < 0) break;
      if (src.startsWith('<!--', lt)) { i = src.indexOf('-->', lt) + 3; continue; }
      if (src.startsWith('<?', lt)) { i = src.indexOf('?>', lt) + 2; continue; }
      if (src.startsWith('<![CDATA[', lt)) { i = src.indexOf(']]>', lt) + 3; continue; }
      const gt = src.indexOf('>', lt), tag = src.slice(lt, gt + 1); i = gt + 1;
      const close = tag[1] === '/', self = tag[tag.length - 2] === '/';
      const name = tag.slice(close ? 2 : 1).match(/^[^\s/>]+/)[0];
      const cur = pst[pst.length - 1];
      if (close) {
        if (name === 'hp:t') inT = 0;
        else if (name === 'hp:p') { const p = pst.pop(); p.end = gt + 1; }
        else if (name === 'hp:linesegarray' && cur && cur.lsegOpen) { cur.lseg = [cur.lsegOpen, gt + 1]; cur.lsegOpen = 0; }
        if (meta && metaPara && (name === 'opf:title' || name === 'opf:meta' || name.startsWith('dc:'))) metaPara = null;
        stack.pop();
        continue;
      }
      if (name === 'hp:p') {
        const p = { id: paras.length, entry, place: placeOf(stack), start: lt, units: [], lseg: null, depth: pst.length };
        paras.push(p); if (!self) { pst.push(p); stack.push(name); }
        continue;
      }
      if (cur && name === 'hp:linesegarray' && stack[stack.length - 1] === 'hp:p') { cur.lsegOpen = lt; if (self) { cur.lseg = [lt, gt + 1]; cur.lsegOpen = 0; } }
      if (name === 'hp:t') { if (!self) { inT = 1; tNode++; stack.push(name); } continue; }
      if (inT && cur) {
        if (INLINE[name] != null) cur.units.push({ ch: INLINE[name], rs: null, re: null, node: 0, del });
        else if (name === 'hp:deleteBegin') del = 1;
        else if (name === 'hp:deleteEnd') del = 0;
        if (!self) stack.push(name);
        continue;
      }
      if (cur && stack[stack.length - 1] === 'hp:run' && name !== 'hp:t') {
        if (name === 'hp:deleteBegin') del = 1; else if (name === 'hp:deleteEnd') del = 0;
        else if (!/^hp:(insertBegin|insertEnd|markpenBegin|markpenEnd)$/.test(name) && cur.units.length && cur.units[cur.units.length - 1].ch !== BAR) cur.units.push({ ch: BAR, rs: null, re: null, node: 0, del });
      }
      if (meta && (name === 'opf:title' || name === 'opf:meta' || name.startsWith('dc:')) && !self) {
        const nm = (tag.match(/\bname="([^"]*)"/) || [])[1] || name.replace(/^\w+:/, '');
        metaPara = { id: paras.length, entry, place: '문서 정보', field: nm, start: lt, units: [], lseg: null, depth: 0, meta: true }; paras.push(metaPara);
      }
      if (!self) {
        let nm2 = name;
        if (name === 'hp:fieldBegin' && /\btype="MEMO"/.test(tag)) nm2 = 'MEMO';
        stack.push(nm2);
      }
    }
    for (const p of paras) { p.text = p.units.map(u => u.ch).join(''); delete p.lsegOpen; }
    return paras;
  }
  const isWordCh = c => !!c && /[\p{L}\p{N}]/u.test(c);
  const isHangul = c => !!c && /[\uac00-\ud7a3]/.test(c);
  // 낱말 뒤에 붙는 흔한 조사·어미. 이 말이 뒤따르면 다른 낱말의 일부가 아니라고 봐요.
  const JOSA = ['으로써', '으로서', '에게서', '께서는', '에서는', '에서도', '으로는', '이라는', '이라고', '이라면', '이며', '이고', '이다', '입니다', '이었', '에서', '에게', '께서', '으로', '까지', '부터', '보다', '처럼', '마다', '이나', '이랑', '라는', '라고', '와는', '과는', '에는', '에도', '로는', '로서', '로써', '만큼', '밖에', '조차', '마저', '하고', '이', '가', '은', '는', '을', '를', '의', '에', '와', '과', '로', '도', '만', '께', '나', '랑', '요', '님', '들', '씨'];
  // 찾은 글자가 더 긴 낱말의 일부인지 봐요. "이사"를 찾을 때 "이사회"는 일부, "이사가"·"이사는"은 조사가 붙은 것으로 봐요.
  function partOfWord(text, s, e) {
    let ws = s, we = e;
    while (ws > 0 && isWordCh(text[ws - 1])) ws--;
    while (we < text.length && isWordCh(text[we])) we++;
    const whole = text.slice(ws, we), prev = text[s - 1], next = text[e];
    const sameKind = (a, b) => isHangul(a) === isHangul(b);
    if (isWordCh(prev) && sameKind(prev, text[s])) return { part: true, whole };
    if (!isWordCh(next) || !sameKind(next, text[e - 1])) return { part: false, whole };
    if (isHangul(next)) return { part: !JOSA.includes(text.slice(e, we)), whole };
    return { part: true, whole };
  }
  // p.text의 위치(UTF-16)를 units 번호로 바꿔요. 이모지처럼 두 칸짜리 글자가 있으면 둘이 달라요.
  function uix(p, k) {
    if (!p.u16) { p.u16 = []; let o = 0; p.units.forEach((u, i) => { for (let j = 0; j < u.ch.length; j++) p.u16[o++] = i; }); p.u16[o] = p.units.length; }
    return p.u16[k] ?? p.units.length;
  }
  function find(doc, word) {
    const out = [];
    if (!word) return out;
    for (const p of doc.paras) {
      let k = 0;
      while ((k = p.text.indexOf(word, k)) >= 0) {
        const e = k + word.length, us = p.units.slice(uix(p, k), uix(p, e));
        const fixed = us.some(u => u.rs == null);
        const { part, whole } = partOfWord(p.text, k, e);
        out.push({ i: out.length, para: p, s: k, e, us: uix(p, k), ue: uix(p, e), place: p.place, field: p.field, editable: !fixed, part, whole, del: us.some(u => u.del),
          before: p.text.slice(Math.max(0, k - 40), k).replace(/[\uFFFC]/g, ' '), hit: p.text.slice(k, e), after: p.text.slice(e, e + 40).replace(/[\uFFFC]/g, ' ') });
        k = e;
      }
    }
    return out;
  }

  /* ---------------- 열기 ---------------- */
  const XMLISH = /\.(xml|hpf|rdf|txt)$/i;
  async function load(bytes) {
    const z = readZip(bytes);
    const names = z.entries.map(e => e.name);
    const mt = z.entries.find(e => e.name === 'mimetype');
    if (!mt) throw new HwpxError('notzip', 'mimetype');
    const mime = td.decode(await entryBytes(z, mt)).trim();
    if (mime !== 'application/hwp+zip') throw new HwpxError('notzip', 'mime ' + mime);
    if (z.entries.some(e => e.flags & 1)) throw new HwpxError('locked', 'encrypted entry');
    if (names.some(n => /signature|\.sig$|\.p7s$/i.test(n))) throw new HwpxError('signed', 'signature');
    const man = z.entries.find(e => e.name === 'META-INF/manifest.xml');
    if (man && /encryption|<odf:file-entry[^>]*>[\s\S]*?algorithm/i.test(td.decode(await entryBytes(z, man)))) throw new HwpxError('locked', 'manifest encryption');
    const texts = new Map(), paras = [];
    for (const e of z.entries) {
      if (!XMLISH.test(e.name)) continue;
      const b = await entryBytes(z, e);
      const s = td.decode(b);
      texts.set(e.name, s);
      if (/^Contents\/.*\.(xml|hpf)$/i.test(e.name) && (s.includes('<hp:t') || /\.hpf$/.test(e.name))) paras.push(...parseParas(s, e.name));
    }
    if (!texts.has('Contents/content.hpf') && !names.some(n => /^Contents\/section\d+\.xml$/.test(n))) throw new HwpxError('notzip', 'no sections');
    // 문단마다 번호를 다시 매겨요(파일이 여러 개라서).
    paras.forEach((p, i) => { p.id = i; });
    const sectionChars = paras.filter(p => !p.meta).reduce((n, p) => n + p.text.length, 0);
    return { kind: 'hwpx', z, texts, paras, sectionChars, bin: z.entries.filter(e => /^BinData\//.test(e.name)).map(e => e.name) };
  }

  /* ---------------- Word 문서(docx) 읽기 ----------------
     docx도 XML 파일을 묶은 zip이에요. 글은 word/document.xml 등의 <w:p>(문단) > <w:r> > <w:t>에 있고,
     지운 글(변경 기록)은 <w:delText>에 있어요. 머리말·꼬리말·각주·미주·메모는 파일이 따로 있어요.
     문서 정보(작성자 등)는 docProps/core.xml, app.xml에 있어요. 고치는 방법은 한글 문서와 같아요. */
  const DOCX_INLINE = { 'w:tab': '\t', 'w:br': '\n', 'w:cr': '\n', 'w:noBreakHyphen': '-', 'w:ptab': '\t' };
  const DOCX_FILE_PLACE = [[/^word\/header\d*\.xml$/, '머리말'], [/^word\/footer\d*\.xml$/, '꼬리말'], [/^word\/footnotes\.xml$/, '각주'], [/^word\/endnotes\.xml$/, '미주'], [/^word\/comments\.xml$/, '메모']];
  const DOCX_META = new Set(['dc:title', 'dc:subject', 'dc:creator', 'cp:keywords', 'dc:description', 'cp:lastModifiedBy', 'cp:category', 'Company', 'Manager']);
  const DOCX_TEXT = /^word\/(document|header\d*|footer\d*|footnotes|endnotes|comments)\.xml$/;
  function docxPlace(entry, stack) {
    if (stack.includes('w:txbxContent')) return '글상자';
    if (stack.includes('w:tbl')) return '표';
    for (const [re, v] of DOCX_FILE_PLACE) if (re.test(entry)) return v;
    return '본문';
  }
  function parseDocx(src, entry) {
    const paras = [], pst = [], stack = [], meta = /^docProps\/(core|app)\.xml$/.test(entry);
    let inT = 0, del = 0, i = 0, nodeSeq = 0, metaPara = null;
    while (i < src.length) {
      const lt = src.indexOf('<', i), textEnd = lt < 0 ? src.length : lt;
      if (textEnd > i) {
        const cur = pst[pst.length - 1], target = inT && cur ? cur : metaPara;
        if (target) {
          const node = ++nodeSeq; let k = i;
          while (k < textEnd) {
            const rs = k; let ch;
            if (src[k] === '&') { const sc = src.indexOf(';', k); ch = decEnt(src.slice(k, sc + 1)); k = sc + 1; }
            else { ch = String.fromCodePoint(src.codePointAt(k)); k += ch.length; }
            target.units.push({ ch, rs, re: k, node, del: del || inT === 2 ? 1 : 0 });
          }
        }
      }
      if (lt < 0) break;
      if (src.startsWith('<!--', lt)) { i = src.indexOf('-->', lt) + 3; continue; }
      if (src.startsWith('<?', lt)) { i = src.indexOf('?>', lt) + 2; continue; }
      if (src.startsWith('<![CDATA[', lt)) { i = src.indexOf(']]>', lt) + 3; continue; }
      const gt = src.indexOf('>', lt), tag = src.slice(lt, gt + 1); i = gt + 1;
      const close = tag[1] === '/', self = tag[tag.length - 2] === '/', name = tag.slice(close ? 2 : 1).match(/^[^\s/>]+/)[0];
      const cur = pst[pst.length - 1];
      if (close) {
        if (name === 'w:t' || name === 'w:delText') inT = 0;
        else if (name === 'w:p') pst.pop();
        else if (name === 'w:del') del = 0;
        if (meta && metaPara && DOCX_META.has(name)) metaPara = null;
        stack.pop(); continue;
      }
      if (name === 'w:p') {
        const p = { id: paras.length, entry, place: docxPlace(entry, stack), start: lt, units: [], lseg: null, depth: pst.length || (stack.includes('w:tbl') ? 1 : 0) };
        paras.push(p); if (!self) { pst.push(p); stack.push(name); }
        continue;
      }
      if (name === 'w:t' || name === 'w:delText') { if (!self) { inT = name === 'w:t' ? 1 : 2; stack.push(name); } continue; }
      if (name === 'w:del' && !self) del = 1;
      if (cur && stack[stack.length - 1] === 'w:r') {
        if (DOCX_INLINE[name] != null) cur.units.push({ ch: DOCX_INLINE[name], rs: null, re: null, node: 0, del });
        else if (!/^w:(rPr|lastRenderedPageBreak|softHyphen)$/.test(name) && cur.units.length && cur.units[cur.units.length - 1].ch !== BAR) cur.units.push({ ch: BAR, rs: null, re: null, node: 0, del });
      }
      if (meta && DOCX_META.has(name) && !self) {
        metaPara = { id: paras.length, entry, place: '문서 정보', field: name.replace(/^\w+:/, ''), start: lt, units: [], lseg: null, depth: 0, meta: true }; paras.push(metaPara);
      }
      if (!self) stack.push(name);
    }
    for (const p of paras) p.text = p.units.map(u => u.ch).join('');
    return paras;
  }
  async function loadDocx(bytes) {
    let z;
    try { z = readZip(bytes); } catch (e) { if (e.code === 'hwp') throw new HwpxError('cfb', 'cfb'); throw e; }
    const names = z.entries.map(e => e.name);
    if (!names.includes('[Content_Types].xml') || !names.includes('word/document.xml')) throw new HwpxError('notdocx', 'no word/document.xml');
    if (z.entries.some(e => e.flags & 1)) throw new HwpxError('locked', 'encrypted entry');
    if (names.some(n => /^_xmlsignatures\//i.test(n))) throw new HwpxError('signed', 'signature');
    const texts = new Map(), paras = [];
    for (const e of z.entries) {
      if (!/\.(xml|rels)$/i.test(e.name)) continue;
      const s = td.decode(await entryBytes(z, e));
      texts.set(e.name, s);
      if (DOCX_TEXT.test(e.name) || /^docProps\/(core|app)\.xml$/.test(e.name)) paras.push(...parseDocx(s, e.name));
    }
    // 본문을 먼저, 문서 정보는 맨 뒤에 둬요.
    const ord = p => p.meta ? 9 : p.entry === 'word/document.xml' ? 0 : /header/.test(p.entry) ? 1 : /footer/.test(p.entry) ? 2 : 3;
    paras.sort((a, b) => ord(a) - ord(b) || 0);
    paras.forEach((p, i) => { p.id = i; });
    const sectionChars = paras.filter(p => !p.meta).reduce((n, p) => n + p.text.length, 0);
    return { kind: 'docx', z, texts, paras, sectionChars, bin: z.entries.filter(e => /^word\/(media|embeddings)\//.test(e.name)).map(e => e.name) };
  }
  // zip 안을 보고 한글 문서인지 Word 문서인지 골라 열어요.
  async function loadAny(bytes) {
    let z;
    try { z = readZip(bytes); } catch (e) { throw e; }
    if (z.entries.some(e => e.name === 'word/document.xml')) return loadDocx(bytes);
    return load(bytes);
  }

  /* ---------------- 바꾸기 ---------------- */
  function pngSize(b) { return b.length > 24 && b[1] === 0x50 && b[2] === 0x4e ? { w: u32be(b, 16), h: u32be(b, 20) } : null; }
  const u32be = (b, o) => (b[o] << 24 | b[o + 1] << 16 | b[o + 2] << 8 | b[o + 3]) >>> 0;
  async function blankImg(w, h, type) {
    if (typeof OffscreenCanvas === 'undefined') return null;
    const c = new OffscreenCanvas(w, h), g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, w, h);
    return new Uint8Array(await (await c.convertToBlob({ type, quality: 0.8 })).arrayBuffer());
  }
  async function blankPng(w, h) {
    w = Math.max(1, Math.min(w || 1, 2000)); h = Math.max(1, Math.min(h || 1, 2000));
    if (typeof OffscreenCanvas !== 'undefined') {
      const c = new OffscreenCanvas(w, h), g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, w, h);
      return new Uint8Array(await (await c.convertToBlob({ type: 'image/png' })).arrayBuffer());
    }
    return null;
  }
  // 미리보기 글: 한글처럼 문단마다 줄을 바꾸고, 표 안 글은 <>로 묶어요. 원래 길이만큼만 써요.
  function previewText(doc, oldLen) {
    const out = []; let inTbl = null;
    for (const p of doc.paras) {
      if (p.meta || !/section\d+\.xml$/.test(p.entry)) continue;
      const t = p.text.replace(/\uFFFC/g, '').replace(/[\t\n]/g, ' ');
      if (p.depth === 0) { if (inTbl) { out.push('<' + inTbl.join(' ') + '>'); inTbl = null; } out.push(t); }
      else { (inTbl ||= []).push(t.trim()); }
    }
    if (inTbl) out.push('<' + inTbl.join(' ') + '>');
    let s = out.join('\r\n') + '\r\n';
    if (oldLen && s.length > oldLen) s = s.slice(0, oldLen);
    return s;
  }
  async function apply(doc, picks, repl, extra) {
    const byEntry = new Map(), touched = new Set();
    const rep = escXml(repl);
    for (const m of picks) {
      if (!m.editable && !m.redact) continue;
      const p = m.para, us = p.units.slice(m.us ?? m.s, m.ue ?? m.e), r = m.repl != null ? escXml(m.repl) : rep;
      const edits = byEntry.get(p.entry) || []; byEntry.set(p.entry, edits);
      let first = true;
      for (let a = 0; a < us.length;) {
        // 탭 같은 특수 요소는 글자가 아니라서 그대로 두고, 그 앞뒤 글자만 고쳐요(가리기에서만 이런 곳을 고쳐요).
        if (us[a].rs == null) { a++; continue; }
        let b = a; while (b + 1 < us.length && us[b + 1].node === us[a].node && us[b + 1].rs != null) b++;
        edits.push([us[a].rs, us[b].re, first ? r : '']);
        first = false; a = b + 1;
      }
      touched.add(p);
    }
    for (const p of touched) if (p.lseg) byEntry.get(p.entry).push([p.lseg[0], p.lseg[1], '']);
    const changed = new Map();
    for (const [entry, edits] of byEntry) {
      edits.sort((x, y) => y[0] - x[0]);
      let s = doc.texts.get(entry), last = Infinity;
      for (const [a, b, r] of edits) { if (b > last) throw new HwpxError('overlap', 'overlap'); s = s.slice(0, a) + r + s.slice(b); last = a; }
      changed.set(entry, te.encode(s));
    }
    const bodyChanged = [...touched].some(p => !p.meta);
    // 고친 글로 미리보기를 다시 만들어요.
    if (bodyChanged && doc.kind !== 'docx') {
      const pv = doc.z.entries.find(e => e.name === 'Preview/PrvText.txt');
      if (pv) changed.set(pv.name, te.encode(previewText(await load(await writeZip(doc.z, changed)), doc.texts.get(pv.name)?.length)));
      const pi = doc.z.entries.find(e => e.name === 'Preview/PrvImage.png');
      if (pi) { const sz = pngSize(await entryBytes(doc.z, pi)); const png = await blankPng(sz?.w, sz?.h); if (png) changed.set(pi.name, png); }
    }
    // Word 문서의 미리보기 그림(docProps/thumbnail)도 옛 글이 보일 수 있어서 빈 그림으로 바꿔요.
    if (bodyChanged && doc.kind === 'docx') {
      const th = doc.z.entries.find(e => /^docProps\/thumbnail\.(jpe?g|png)$/i.test(e.name));
      if (th) { const png = /png$/i.test(th.name), b = await blankImg(256, 362, png ? 'image/png' : 'image/jpeg'); if (b) changed.set(th.name, b); }
    }
    if (extra) for (const [name, b] of await extra(changed)) changed.set(name, b);
    const out = await writeZip(doc.z, changed);
    return { bytes: out, changed: [...changed.keys()], count: picks.filter(m => m.editable || m.redact).length, previewImage: changed.has('Preview/PrvImage.png') || [...changed.keys()].some(n => /^docProps\/thumbnail/.test(n)) };
  }

  /* ---------------- 다시 열어 확인 ---------------- */
  const ATTR_PLACE = { 'hp:fieldBegin': '책갈피·필드 이름', 'hp:stringParam': '필드 값(링크 주소 등)', 'hh:style': '스타일 이름', 'hp:bookmark': '책갈피 이름' };
  async function verify(bytes, word) {
    const doc = await load(bytes), left = find(doc, word), other = [];
    for (const [name, s] of doc.texts) {
      // 문단 글 밖에서 낱말이 나오는 곳: 속성 값과, hp:t 밖의 글
      const re = /<([\w:]+)([^>]*)>/g; let m;
      while ((m = re.exec(s))) {
        if (m[1][0] === '/' || m[1][0] === '?' || m[1][0] === '!') continue;
        const at = decEnt(m[2]);
        if (at.includes(word)) { const an = (m[2].match(new RegExp(`([\\w:]+)="[^"]*${word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`)) || [])[1]; other.push({ entry: name, place: ATTR_PLACE[m[1]] || `${m[1]} ${an || ''}`.trim(), sample: (at.match(/="([^"]*)"/g) || []).find(v => v.includes(word))?.slice(2, -1) || '' }); }
      }
      if (/\.(xml|hpf|rdf)$/i.test(name)) {
        const plain = decEnt(s.replace(/<hp:t>[\s\S]*?<\/hp:t>/g, '').replace(/<opf:(?:title|meta)\b[^>]*>[^<]*<\/opf:(?:title|meta)>/g, '').replace(/<[^>]*>/g, '\u0000'));
        let k = 0; while ((k = plain.indexOf(word, k)) >= 0) { other.push({ entry: name, place: '다른 글', sample: plain.slice(Math.max(0, k - 20), k + word.length + 20).replace(/\u0000+/g, ' ').trim() }); k += word.length; }
      } else if (/\.txt$/i.test(name) && name !== 'Preview/PrvText.txt') {
        let k = 0, n = 0; while ((k = s.indexOf(word, k)) >= 0) { n++; k += word.length; }
        if (n) other.push({ entry: name, place: name, sample: `${n}곳` });
      }
    }
    return { left, other, bin: doc.bin, doc };
  }

  /* ---------------- 개인정보 가리기 ----------------
     고른 글자를 ■로 바꿔요. 바꾸는 방법은 낱말 바꾸기와 같아서 나머지 바이트는 그대로예요.
     - 본문 밖(책갈피 이름, 링크 주소, 그림 설명 같은 속성과 글)에서 찾은 것도 같은 글자를 모두 ■로 바꿔요.
     - 저장한 파일을 다시 열어 같은 방법으로 찾아서, 남겨 두기로 하지 않은 곳이 하나라도 남았으면 받지 않아요.
     - 그림(BinData) 속 글자와 문서에 넣은 다른 파일은 찾지도 지우지도 못해요. */
  // 찾기 규칙은 pii.js에 있어요(PDF 가리기와 같이 써요).
  const rules = (kinds, words) => (globalThis.PII || window.PII).rules(kinds, words);
  const ctx = (t, a, b) => ({ before: t.slice(Math.max(0, a - 24), a).replace(/\uFFFC/g, ' '), after: t.slice(b, b + 24).replace(/\uFFFC/g, ' ') });
  // 문서 글(본문, 표, 머리말, 각주, 메모, 문서 정보…)에서 찾아요.
  function scanBody(doc, rs) {
    const out = [], seen = new Set();
    for (const p of doc.paras) {
      if (!p.text) continue;
      for (const { s, e, text, rule } of (globalThis.PII || window.PII).scan(p.text, rs)) {
        const k = `${p.id}:${s}:${e}`;
        if (seen.has(k)) continue; seen.add(k);
        out.push({ para: p, s, e, us: uix(p, s), ue: uix(p, e), text, why: rule.name, place: p.place, field: p.field, del: p.units.slice(uix(p, s), uix(p, e)).some(u => u.del), ...ctx(p.text, s, e) });
      }
    }
    return out;
  }
  // 본문 밖: 속성 값과, 글 칸(hp:t)·문서 정보 밖의 글. 미리보기 글은 고친 글로 다시 만들어서 빼요.
  const OUT_PLACE = { 'hp:stringParam': '링크 주소·필드 값', 'hp:bookmark': '책갈피 이름', 'hp:fieldBegin': '책갈피·필드 이름', 'hh:style': '스타일 이름', 'hp:shapeComment': '그림·도형 설명', 'hh:trackChangeAuthor': '변경 기록의 사람 이름',
    'Relationship': '링크 주소·연결 파일', 'w:instrText': '필드 코드(링크 등)', 'wp:docPr': '그림·도형 설명', 'w:comment': '메모 정보', 'w:ins': '변경 기록 정보', 'w:del': '변경 기록 정보', 'w15:person': '사람 목록' };
  const META_TAG = /^(opf:title|opf:meta|dc:\w+)$/;
  // 글 칸(본문 글자)과 문서 정보 칸: 한글 문서와 Word 문서가 이름이 달라요.
  const T_TAGS = { hwpx: new Set(['hp:t']), docx: new Set(['w:t', 'w:delText']) };
  const isMetaTag = (kind, name, nm) => kind === 'docx' ? /^docProps\/(core|app)\.xml$/.test(name) && DOCX_META.has(nm) : META_TAG.test(nm);
  const XML_LIKE = /\.(xml|hpf|rdf|rels)$/i;
  function outsideSegs(name, s, kind = 'hwpx') {
    const segs = [], TT = T_TAGS[kind];
    if (name === 'Preview/PrvText.txt') return segs;
    if (!XML_LIKE.test(name)) { segs.push({ entry: name, place: '문서 속 다른 글', v: s }); return segs; }
    const re = /<!--[\s\S]*?-->|<\?[\s\S]*?\?>|<!\[CDATA\[[\s\S]*?\]\]>|<[^>]*>/g; let m, last = 0, inT = 0, inMeta = 0; const stack = [];
    while (true) {
      m = re.exec(s); const end = m ? m.index : s.length;
      if (end > last && !inT && !inMeta) { const v = decEnt(s.slice(last, end)); if (v.trim()) segs.push({ entry: name, place: OUT_PLACE[stack[stack.length - 1]] || '문서 속 다른 글', v }); }
      if (!m) break;
      last = re.lastIndex;
      const tag = m[0]; if (tag[1] === '!' || tag[1] === '?') continue;
      const close = tag[1] === '/', self = tag.endsWith('/>'), nm = (tag.match(/^<\/?([^\s/>]+)/) || [])[1];
      if (close) { if (TT.has(nm)) inT = 0; if (isMetaTag(kind, name, nm)) inMeta = 0; stack.pop(); continue; }
      let a; const ar = /([\w:]+)="([^"]*)"/g;
      while ((a = ar.exec(tag))) { const v = decEnt(a[2]); if (v.trim()) segs.push({ entry: name, place: OUT_PLACE[nm] || `${nm} ${a[1]}`, v, attr: true }); }
      if (!self) { stack.push(nm); if (TT.has(nm)) inT = 1; if (isMetaTag(kind, name, nm)) inMeta = 1; }
    }
    return segs;
  }
  function scanOutside(doc, rs) {
    const byText = new Map();
    // 숫자만 있는 속성 값(번호, 크기)은 번호 규칙으로 보지 않고, 낱말 규칙만 봐요.
    const words = rs.filter(r => !r.pat);
    for (const [name, s] of doc.texts) for (const g of outsideSegs(name, s, doc.kind)) {
      for (const { s: a, e: b, text, rule } of (globalThis.PII || window.PII).scan(g.v, g.attr && /^\d+$/.test(g.v) ? words : rs)) {
        const h = byText.get(text) || { outside: true, text, why: rule.name, places: [], n: 0, ...ctx(g.v, a, b) };
        h.n++; if (!h.places.includes(g.place)) h.places.push(g.place); h.place = h.places.join(', '); byText.set(text, h);
      }
    }
    return [...byText.values()];
  }
  // 가린 자리에 넣을 글: 기본은 길이를 숨기려고 늘 ■ 세 개, 고르면 글자 수만큼(띄어쓰기는 그대로).
  const maskOf = (t, mode) => mode === 'len' ? t.replace(/[^\s\uFFFC]/gu, '■').replace(/\uFFFC/g, '') : '■■■';
  // 본문 밖에서 같은 글자를 모두 ■로 바꿔요. 글 칸(hp:t)과 문서 정보는 위에서 고쳤으니 건드리지 않아요.
  function scrubXml(s, strs, mode, hits, kind = 'hwpx', name = '') {
    const TT = T_TAGS[kind];
    const re = /<!--[\s\S]*?-->|<\?[\s\S]*?\?>|<!\[CDATA\[[\s\S]*?\]\]>|<[^>]*>/g; let m, last = 0, inT = 0, inMeta = 0, out = '';
    const swap = (v, attr) => { for (const t of strs) { const f = attr ? escXml(t).replace(/"/g, '&quot;') : escXml(t); if (v.includes(f)) { hits.n += v.split(f).length - 1; v = v.split(f).join(escXml(maskOf(t, mode))); } } return v; };
    while (true) {
      m = re.exec(s); const end = m ? m.index : s.length;
      if (end > last) out += !inT && !inMeta ? swap(s.slice(last, end), false) : s.slice(last, end);
      if (!m) break;
      last = re.lastIndex;
      const tag = m[0]; if (tag[1] === '!' || tag[1] === '?') { out += tag; continue; }
      const close = tag[1] === '/', self = tag.endsWith('/>'), nm = (tag.match(/^<\/?([^\s/>]+)/) || [])[1];
      if (close) { if (TT.has(nm)) inT = 0; if (isMetaTag(kind, name, nm)) inMeta = 0; out += tag; continue; }
      out += tag.replace(/="([^"]*)"/g, (q, v) => '="' + swap(v, true) + '"');
      if (!self) { if (TT.has(nm)) inT = 1; if (isMetaTag(kind, name, nm)) inMeta = 1; }
    }
    return out;
  }
  const WHO = /^(creator|lastsaveby|lastModifiedBy|dc:creator)$/;
  // Word 문서의 메모·변경 기록에 붙은 사람 이름(속성)
  const DOCX_AUTHOR = /\b(w:author|w15:author|w:initials)="([^"]*)"/g;
  // hits: 가릴 곳(본문 hits와 본문 밖 hits). opts: { mode, who }
  async function redact(doc, hits, opts = {}) {
    const mode = opts.mode || 'fixed', body = hits.filter(h => !h.outside), clear = new Set();
    if (opts.who) for (const p of doc.paras) if (p.meta && WHO.test(p.field || '') && p.text.trim()) clear.add(p);
    // 문단마다 겹치는 곳을 하나로 합쳐요.
    const byPara = new Map();
    for (const h of body) { if (clear.has(h.para)) continue; (byPara.get(h.para) || byPara.set(h.para, []).get(h.para)).push(h); }
    const picks = [];
    for (const [p, l] of byPara) {
      l.sort((a, b) => a.us - b.us);
      let cur = null;
      for (const h of l) { if (cur && h.us < cur.ue) cur.ue = Math.max(cur.ue, h.ue); else { cur = { para: p, us: h.us, ue: h.ue, redact: true }; picks.push(cur); } }
    }
    for (const m of picks) m.repl = maskOf(m.para.units.slice(m.us, m.ue).map(u => u.ch).join(''), mode);
    for (const p of clear) picks.push({ para: p, us: 0, ue: p.units.length, redact: true, repl: '' });
    const strs = [...new Set(hits.map(h => h.text.trim()).filter(t => [...t].length >= 2))].sort((a, b) => b.length - a.length);
    const scrubbed = { n: 0 }, authors = { n: 0 };
    const r = await apply(doc, picks, '', async changed => {
      const out = [];
      const who = opts.who && doc.kind === 'docx';
      if (!strs.length && !who) return out;
      for (const [name, s0] of doc.texts) {
        if (name === 'Preview/PrvText.txt') continue;
        const s = changed.has(name) ? td.decode(changed.get(name)) : s0;
        let s2 = !strs.length ? s : XML_LIKE.test(name) ? scrubXml(s, strs, mode, scrubbed, doc.kind, name) : strs.reduce((v, t) => { const k = v.split(t).length - 1; scrubbed.n += k; return k ? v.split(t).join(maskOf(t, mode)) : v; }, s);
        if (who && XML_LIKE.test(name)) s2 = s2.replace(DOCX_AUTHOR, (q, a, v) => { if (!v || v === '익명') return q; authors.n++; return `${a}="${a === 'w:initials' ? '' : '익명'}"`; });
        if (s2 !== s) out.push([name, te.encode(s2)]);
      }
      return out;
    });
    return { ...r, places: picks.length - clear.size, cleared: clear.size + authors.n, scrubbed: scrubbed.n };
  }
  // 저장한 파일을 다시 열어 같은 규칙으로 찾아요. kept: 남겨 두기로 한 곳(고르지 않은 곳).
  async function checkRedacted(bytes, rs, chosen, kept) {
    const doc = await loadAny(bytes), left = [], warn = [];
    const keyOf = h => `${h.para.id}|${h.text}`, want = new Map();
    for (const h of kept.filter(h => !h.outside)) want.set(keyOf(h), (want.get(keyOf(h)) || 0) + 1);
    for (const h of scanBody(doc, rs)) { const k = keyOf(h), n = want.get(k) || 0; if (n) want.set(k, n - 1); else left.push(h); }
    const keptOut = new Set(kept.filter(h => h.outside).map(h => h.text));
    for (const h of scanOutside(doc, rs)) if (!keptOut.has(h.text)) left.push(h);
    // 직접 고른 글이 다른 곳에도 나오면 알려 줘요(찾기 규칙에 없는 글이라 위에서 안 걸려요).
    const keptN = t => kept.filter(h => h.text === t).length;
    for (const t of new Set(chosen.filter(h => h.hand).map(h => h.text.trim()).filter(t => [...t].length >= 2))) {
      const n = doc.paras.reduce((c, p) => c + (p.text.split(t).length - 1), 0) - keptN(t);
      if (n > 0) warn.push({ text: t, n });
    }
    const bin = doc.bin.filter(n => !/\.(ole|bin)$/i.test(n) && !/embeddings\//.test(n)).length, ole = doc.bin.length - bin;
    return { ok: !left.length, left, warn, bin, ole, doc };
  }

  const _t = { readZip, writeZip, load, loadDocx, loadAny, parseDocx, find, apply, verify, parseParas, previewText, crc32, HwpxError, entryBytes, rules, scanBody, scanOutside, redact, checkRedacted, maskOf };
  const $ = id => (typeof document !== 'undefined' ? document.getElementById(id) : null);
  if (!$('v-hwpx')) { window.Hwpx = { _t }; return; }

  /* ---------------- 화면 ---------------- */
  const { kb, saveFile, say, baseName } = window.TK;
  const H = { file: null, doc: null, hits: [], bytes: null, name: '', round: 0, result: null };
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  const show = (id, on) => { const el = $(id); if (el) el.hidden = !on; };
  const WERR = {
    doc: '예전 Word 파일(.doc)은 바로 고칠 수 없어요. Word에서 [파일] → [다른 이름으로 저장]으로 "Word 문서(.docx)"를 골라 저장한 뒤 넣어 주세요.',
    cfb: '암호가 걸린 Word 문서는 열 수 없어요. Word에서 암호를 푼 뒤 저장해 넣어 주세요.',
    locked: '암호가 걸린 Word 문서는 열 수 없어요. Word에서 암호를 푼 뒤 저장해 넣어 주세요.',
    signed: '전자 서명된 Word 문서예요. 글을 바꾸면 서명이 깨져서 고치지 않아요. 서명 전 파일로 해 주세요.',
    zip64: '파일이 너무 커서 열 수 없어요.',
    notzip: 'Word 문서(.docx)가 아니거나 파일이 깨졌어요. Word에서 다시 저장해 넣어 주세요.',
    notdocx: 'Word 문서(.docx)가 아니거나 파일이 깨졌어요. Word에서 다시 저장해 넣어 주세요.',
    method: '이 파일은 지원하지 않는 방식으로 묶여 있어요. Word에서 다시 저장해 넣어 주세요.'
  };
  const ERR = {
    hwp: '예전 한글 파일(.hwp)은 아직 바로 고칠 수 없어요. 한글에서 [파일] → [다른 이름으로 저장]으로 "HWPX"를 골라 저장한 뒤 넣어 주세요.',
    locked: '암호가 걸렸거나 배포용으로 잠긴 문서라 열 수 없어요. 문서를 만든 사람에게 잠기지 않은 파일을 받아 주세요.',
    signed: '전자 서명된 문서예요. 글을 바꾸면 서명이 깨져서 고치지 않아요. 서명 전 파일로 해 주세요.',
    zip64: '파일이 너무 커서 열 수 없어요.',
    notzip: '한글 문서(.hwpx)가 아니거나 파일이 깨졌어요. 한글에서 HWPX로 다시 저장해 넣어 주세요.',
    method: '이 파일은 지원하지 않는 방식으로 묶여 있어요. 한글에서 다시 저장해 넣어 주세요.'
  };
  function reset() {
    H.hits = []; H.result = null;
    show('hxFind', !!H.doc); show('hxOut', false); show('hxDone', false);
    $('hxList').innerHTML = '';
  }
  async function open(f) {
    if (!f) return;
    H.file = f; H.name = f.name; H.round = 0; H.doc = null; reset();
    $('hxName').textContent = f.name; $('hxMeta').textContent = kb(f.size);
    show('hxDrop', false); show('hxBar', true); say('hxMsg', '여는 중이에요…');
    if (/\.hwp$/i.test(f.name)) { show('hxFind', false); return say('hxMsg', ERR.hwp, 'err'); }
    try {
      H.bytes = new Uint8Array(await f.arrayBuffer());
      H.doc = await load(H.bytes);
      $('hxMeta').textContent = `${kb(f.size)} · 글 ${H.doc.sectionChars.toLocaleString()}자`;
      say('hxMsg', '바꿀 낱말을 넣고 찾아 주세요. 원본은 그대로 두고 새 파일로 받아요.', 'ok');
      show('hxFind', true); setTimeout(() => $('hxWord').focus(), 60);
    } catch (e) {
      show('hxFind', false);
      say('hxMsg', ERR[e.code] || '파일을 열지 못했어요. 한글에서 HWPX로 다시 저장해 넣어 주세요.', 'err');
    }
  }
  const PLACE_ORDER = ['본문', '표', '머리말', '꼬리말', '각주', '미주', '글상자', '그림·표 제목', '메모', '숨은 설명', '문서 정보'];
  function renderHits() {
    const hits = H.hits, word = $('hxWord').value;
    const counts = {}; hits.forEach(h => counts[h.place] = (counts[h.place] || 0) + 1);
    const picked = hits.filter(h => h.pick).length;
    $('hxSum').textContent = hits.length ? `"${word}"을(를) ${hits.length}곳에서 찾았어요` : `"${word}"은(는) 이 문서에 없어요`;
    $('hxWhere').textContent = hits.length ? PLACE_ORDER.filter(p => counts[p]).map(p => `${p} ${counts[p]}`).join(' · ') : '띄어쓰기나 글자가 조금 다른지 확인해 주세요. 그림 속 글자는 찾지 못해요.';
    const parts = hits.filter(h => h.part).length;
    $('hxPartNote').textContent = parts ? `다른 낱말의 일부로 보이는 ${parts}곳은 빼 두었어요. 바꾸려면 직접 골라 주세요.` : '';
    const repl = $('hxRepl').value;
    $('hxApply').disabled = !picked;
    $('hxApply').textContent = picked ? (repl ? `고른 ${picked}곳 바꾸기` : `고른 ${picked}곳 지우기`) : '바꿀 곳을 골라 주세요';
    show('hxOut', hits.length > 0); show('hxEmpty', !hits.length && word);
    $('hxList').innerHTML = hits.map(h => `<label class="hxhit${h.editable ? '' : ' off'}${h.pick ? ' on' : ''}" data-h="${h.i}">
      <input type="checkbox" data-pick="${h.i}" ${h.pick ? 'checked' : ''} ${h.editable ? '' : 'disabled'}>
      <span class="hxbody"><span class="hxplace">${esc(h.place)}${h.field ? ' · ' + esc(h.field) : ''}${h.del ? ' · 지운 글(변경 기록)' : ''}</span>
      <span class="hxctx">${esc(h.before)}<mark>${esc(h.hit)}</mark>${h.pick && h.editable ? `<ins>${esc(repl)}</ins>` : ''}${esc(h.after)}</span>
      ${!h.editable ? '<small>탭이나 기호가 사이에 끼어 있어 여기서는 고칠 수 없어요</small>' : h.part ? `<small>"${esc(h.whole)}"의 일부 같아요</small>` : ''}</span></label>`).join('');
  }
  function doFind() {
    const word = $('hxWord').value;
    if (!word.trim()) { say('hxMsg', '찾을 낱말을 넣어 주세요.', 'err'); $('hxWord').focus(); return; }
    show('hxDone', false); H.result = null;
    H.hits = find(H.doc, word).map(h => ({ ...h, pick: h.editable && !h.part }));
    renderHits();
    say('hxMsg', H.hits.length ? '바꿀 곳을 확인하고 골라 주세요. 앞뒤 글을 보고 다른 뜻으로 쓰인 곳은 빼 주세요.' : '찾은 곳이 없어요.', H.hits.length ? 'ok' : '');
  }
  async function doApply() {
    const picks = H.hits.filter(h => h.pick && h.editable), word = $('hxWord').value, repl = $('hxRepl').value;
    if (!picks.length) return;
    const btn = $('hxApply'); btn.disabled = true; btn.textContent = '바꾸는 중…';
    try {
      const r = await apply(H.doc, picks, repl);
      const v = await verify(r.bytes, word);
      H.round++;
      H.result = { bytes: r.bytes, word, repl, count: r.count, v, previewImage: r.previewImage, name: `${baseName(H.name)} 고침${H.round > 1 ? ' ' + H.round : ''}.hwpx` };
      renderDone();
      show('hxOut', false);
      say('hxMsg', `${r.count}곳을 ${repl ? '바꿨어요' : '지웠어요'}. 아래에서 남은 곳을 확인하고 새 파일을 받아 주세요.`, 'ok');
    } catch (e) {
      console.error(e);
      say('hxMsg', '바꾸지 못했어요. 파일이 이 도구가 모르는 모양일 수 있어요. 원본은 그대로예요.', 'err');
      renderHits();
    }
  }
  function renderDone() {
    const R = H.result, v = R.v, w = R.word;
    const leftBody = v.left.length;
    const rows = [];
    rows.push(`<li class="ok"><b>${R.count}곳</b>을 ${R.repl ? `"${esc(R.repl)}"(으)로 바꿨어요` : '지웠어요'}.</li>`);
    rows.push(leftBody ? `<li class="warn">문서 글에 "${esc(w)}"이(가) <b>${leftBody}곳</b> 남았어요. 고르지 않은 곳이에요${v.left.some(h => !h.editable) ? '(기호가 끼어 고칠 수 없는 곳 포함)' : ''}.</li>` : `<li class="ok">문서 글(본문, 표, 머리말·꼬리말, 각주, 메모, 문서 정보)에는 "${esc(w)}"이(가) 남지 않았어요.</li>`);
    const groups = {}; v.other.forEach(o => (groups[o.place] ||= []).push(o));
    for (const [pl, os] of Object.entries(groups)) rows.push(`<li class="warn">${esc(pl)}에 ${os.length}곳 남았어요: ${os.slice(0, 3).map(o => `"${esc(o.sample.slice(0, 40))}"`).join(', ')}. 한글에서 직접 고쳐 주세요.</li>`);
    if (!v.other.length) rows.push('<li class="ok">책갈피 이름, 링크 주소, 미리보기 글 같은 다른 곳에도 남지 않았어요.</li>');
    if (R.previewImage) rows.push('<li>파일 탐색기에 보이는 미리보기 그림은 옛 글이 보일 수 있어서 빈 그림으로 바꿨어요. 한글에서 한 번 저장하면 다시 생겨요.</li>');
    rows.push(`<li>${v.bin.length ? `그림 ${v.bin.length}개 속 글자는 확인하지 못했어요.` : '그림 속 글자는 확인하지 못해요.'} 한글에서 열어 고친 곳의 줄 나눔이 괜찮은지도 봐 주세요.</li>`);
    $('hxReport').innerHTML = rows.join('');
    $('hxSave').textContent = `새 파일 받기 (${kb(R.bytes.length)})`;
    $('hxSaveName').textContent = R.name;
    show('hxDone', true);
  }
  window.TK.dropZone($('hxDrop'), $('hxFile'), fs => fs[0] && open(fs[0]));
  $('hxSwap').addEventListener('change', e => { open(e.target.files[0]); e.target.value = ''; });
  $('hxFind').addEventListener('submit', e => { e.preventDefault(); doFind(); });
  $('hxRepl').addEventListener('input', () => { if (H.hits.length && !H.result) renderHits(); });
  $('hxList').addEventListener('change', e => { const c = e.target.closest('[data-pick]'); if (!c) return; H.hits[+c.dataset.pick].pick = c.checked; renderHits(); });
  $('hxAll').addEventListener('click', () => { H.hits.forEach(h => h.pick = h.editable); renderHits(); });
  $('hxNone').addEventListener('click', () => { H.hits.forEach(h => h.pick = false); renderHits(); });
  $('hxApply').addEventListener('click', doApply);
  $('hxSave').addEventListener('click', () => { const R = H.result; if (R) saveFile(R.name, new Blob([R.bytes], { type: 'application/hwp+zip' })); });
  // 이어서 고치기: 방금 만든 파일을 바탕으로 다른 낱말을 찾아요. 원본 파일은 여전히 그대로예요.
  $('hxNext').addEventListener('click', async () => {
    const R = H.result; if (!R) return;
    H.doc = R.v.doc; H.bytes = R.bytes; H.result = null; H.hits = [];
    $('hxMeta').textContent = `고친 판 · 글 ${H.doc.sectionChars.toLocaleString()}자`;
    show('hxDone', false); show('hxOut', false); $('hxWord').value = ''; $('hxRepl').value = '';
    say('hxMsg', '고친 판에서 이어서 찾아요. 다 고친 뒤 마지막 파일을 받아 주세요.', 'ok');
    $('hxWord').focus();
  });
  window.Hwpx = { open, show() { window.fillIcons?.($('v-hwpx')); }, _t };

  /* ---------------- 화면: 개인정보 가리기의 한글 문서 쪽 ----------------
     가리기 화면(v-redact)은 PDF와 한글 문서를 함께 받아요. 한글 문서를 넣으면 PDF 쪽 대신 이 쪽이 보여요. */
  if (!$('rxMain')) return;
  const X = { name: '', size: 0, doc: null, hits: [], out: [], rs: [], done: null };
  const PLACE_TAG = p => p.meta ? `문서 정보${p.field ? ' · ' + ({ creator: '작성자', lastsaveby: '마지막 저장', lastModifiedBy: '마지막 저장', title: '제목', subject: '주제', description: '설명', keyword: '키워드', keywords: '키워드', category: '분류', Company: '회사', Manager: '관리자' }[p.field] || p.field) : ' · 제목'}` : p.place === '본문' ? (p.depth ? '표·글상자 안' : '') : p.place;
  const chosen = () => [...X.hits.filter(h => h.on), ...X.out.filter(h => h.on)];
  function rxReady() {
    const n = chosen().length, who = $('rxWho').checked && X.doc?.paras.some(p => p.meta && /^(creator|lastsaveby|lastModifiedBy)$/.test(p.field || '') && p.text.trim());
    $('rxCount').textContent = X.hits.length + X.out.length ? `가릴 곳 ${n}개${X.hits.length + X.out.length > n ? `, 뺀 곳 ${X.hits.length + X.out.length - n}개` : ''}` : '아직 가릴 곳이 없어요. 찾거나 직접 골라 주세요.';
    show('rxAllRow', X.hits.length + X.out.length > 1);
    const can = !!X.doc && (n > 0 || who);
    $('rxGo').disabled = !can || !$('rxCheck').checked;
    $('rxGoWhy').textContent = !X.doc ? '' : !can ? '가릴 곳을 찾거나 직접 골라 주세요.' : !$('rxCheck').checked ? '문서 전체를 확인했다고 표시하면 받을 수 있어요.' : '';
  }
  // 문단 하나를 그려요. 가릴 곳은 mark로 감싸요(겹치면 먼저 나온 곳에 붙여요).
  const paraEl = new Map();
  function drawPara(p) {
    const el = paraEl.get(p.id); if (!el) return;
    const t = p.text.replace(/\uFFFC/g, '▫'), hs = X.hits.filter(h => h.para === p).sort((a, b) => a.s - b.s);
    let html = '', at = 0;
    for (const h of hs) { if (h.e <= at) continue; const s0 = Math.max(h.s, at); html += esc(t.slice(at, s0)) + `<mark class="${h.on ? 'on' : 'off'}" data-h="${h.i}" title="${esc(h.why)}">${esc(t.slice(s0, h.e))}</mark>`; at = h.e; }
    el.querySelector('.tx').innerHTML = html + esc(t.slice(at));
  }
  function drawDoc() {
    paraEl.clear();
    const box = $('rxDoc'), frag = document.createDocumentFragment();
    for (const p of X.doc.paras) {
      if (!p.text.trim() && !p.meta) continue;
      if (p.meta && !p.text.trim()) continue;
      const el = document.createElement('p'), tag = PLACE_TAG(p);
      el.className = 'rxp' + (p.meta ? ' meta' : '') + (p.depth ? ' nest' : ''); el.dataset.p = p.id;
      el.innerHTML = (tag ? `<span class="rxpl" contenteditable="false">${esc(tag)}</span>` : '') + '<span class="tx"></span>';
      paraEl.set(p.id, el); frag.append(el);
    }
    box.replaceChildren(frag);
    X.doc.paras.forEach(drawPara);
  }
  function drawList() {
    // 문서 순서대로 보여 줘요. 보이지 않는 곳은 맨 뒤에.
    const all = [...X.hits, ...X.out].map((h, k) => [h, k]).sort(([a], [b]) => (a.outside - b.outside) || (a.outside ? 0 : a.para.id - b.para.id || a.s - b.s));
    $('rxList').innerHTML = all.map(([h, k]) => `<label class="hxhit${h.on ? ' on' : ''}" data-k="${k}">
      <input type="checkbox" data-k="${k}" ${h.on ? 'checked' : ''}>
      <span class="hxbody"><span class="hxplace">${esc(h.why)} · ${esc(h.outside ? `보이지 않는 곳(${h.place})${h.n > 1 ? ` ${h.n}곳` : ''}` : PLACE_TAG(h.para) || '본문')}${h.del ? ' · 지운 글(변경 기록)' : ''}</span>
      <span class="hxctx">${esc(h.before)}<mark>${esc(h.text)}</mark>${esc(h.after)}</span></span></label>`).join('');
  }
  function redrawAll() { drawList(); X.doc.paras.forEach(drawPara); rxReady(); }
  const hitOf = (p, s, e, why, hand) => ({ i: X.hits.length, para: p, s, e, us: uix(p, s), ue: uix(p, e), text: p.text.slice(s, e), why, hand, on: true, place: p.place, del: p.units.slice(uix(p, s), uix(p, e)).some(u => u.del), ...ctx(p.text, s, e) });
  async function rxOpen(f) {
    if (!f) return;
    $('rdName').textContent = f.name; $('rdMeta').textContent = kb(f.size);
    show('rdBar', true); show('rdDrop', false); show('rdMain', false); show('rxMain', true);
    Object.assign(X, { name: f.name, size: f.size, doc: null, hits: [], out: [], done: null });
    $('rxDoc').innerHTML = ''; $('rxList').innerHTML = ''; $('rxCheck').checked = false; show('rxReport', false);
    say('rxMsg', ''); say('rxFindMsg', '여는 중이에요…'); rxReady();
    X.word = /\.docx?$/i.test(f.name);
    const E = X.word ? WERR : ERR, app = X.word ? 'Word' : '한글';
    // 열었으면 true, 열지 못했으면 { why }를 돌려줘요(여러 파일 목록에 이유로 적어요).
    if (/\.hwp$/i.test(f.name)) { say('rxFindMsg', ERR.hwp, 'err'); return { why: '예전 .hwp라 열 수 없어요. 한글에서 HWPX로 저장해 넣어 주세요' }; }
    if (/\.doc$/i.test(f.name)) { say('rxFindMsg', WERR.doc, 'err'); return { why: '예전 .doc라 열 수 없어요. Word에서 .docx로 저장해 넣어 주세요' }; }
    try {
      X.doc = await (X.word ? loadDocx : load)(new Uint8Array(await f.arrayBuffer()));
      $('rdMeta').textContent = `${X.word ? 'Word' : '한글'} 문서 · ${kb(f.size)} · 글 ${X.doc.sectionChars.toLocaleString()}자`;
      drawDoc();
      const pics = X.doc.bin.length;
      $('rxNotCover').textContent = `그림 속 글자와 문서에 넣은 다른 파일은 찾지도 지우지도 못해요.${pics ? ` 이 문서에는 그림이나 개체가 ${pics}개 있어요. 그 안에 개인정보가 보이면 ${app}에서 직접 지워 주세요.` : ''}`;
      await rxFind();
      return true;
    } catch (e) {
      (e.code ? console.warn : console.error)(e); X.doc = null; rxReady();
      const m = E[e.code] || (X.word ? WERR.notdocx : '파일을 열지 못했어요. 한글에서 HWPX로 다시 저장해 넣어 주세요.');
      say('rxFindMsg', m, 'err'); return { why: m };
    }
  }
  async function rxFind() {
    if (!X.doc) return;
    const kinds = [...document.querySelectorAll('#rxPat input:checked')].map(c => c.value), words = $('rxWords').value.split(/[,\n]/).map(w => w.trim()).filter(Boolean);
    X.rs = rules(kinds, words);
    // 직접 고른 곳은 그대로 두고, 찾은 곳만 새로 찾아요. 전에 뺀 곳은 다시 찾아도 빼 둔 채예요.
    const offBefore = new Set([...X.hits, ...X.out].filter(h => !h.on && !h.hand).map(h => h.outside ? 'o|' + h.text : `${h.para.id}|${h.s}|${h.e}`));
    const hand = X.hits.filter(h => h.hand);
    X.hits = []; for (const h of hand) X.hits.push({ ...h, i: X.hits.length });
    if (X.rs.length) for (const h of scanBody(X.doc, X.rs)) {
      if (X.hits.some(o => o.hand && o.para === h.para && o.s <= h.s && o.e >= h.e)) continue;
      X.hits.push({ ...h, i: X.hits.length, on: !offBefore.has(`${h.para.id}|${h.s}|${h.e}`) });
    }
    X.out = X.rs.length ? scanOutside(X.doc, X.rs).map(h => ({ ...h, on: !offBefore.has('o|' + h.text) })) : [];
    $('rxCheck').checked = false; show('rxReport', false);
    redrawAll();
    const n = X.hits.filter(h => !h.hand).length + X.out.length;
    say('rxFindMsg', !X.rs.length ? '찾을 낱말을 적거나 찾을 종류를 골라 주세요. 직접 골라 더할 수도 있어요.' : n ? `${n}곳을 찾았어요. 찾기는 놓칠 수 있으니 문서를 직접 확인해 주세요.${X.out.length ? ` 그중 ${X.out.length}곳은 링크 주소처럼 화면에 안 보이는 곳이에요.` : ''}` : '찾은 곳이 없어요. 문서를 직접 확인하고, 필요하면 글을 골라 더해 주세요.', n ? 'ok' : '');
  }
  // 직접 고르기: 문서 글에서 끌어 고른 범위를 문단마다 나눠 가릴 곳으로 더해요.
  function selRanges() {
    const sel = getSelection(); if (!sel.rangeCount || sel.isCollapsed) return [];
    const r = sel.getRangeAt(0), out = [];
    if (!$('rxDoc').contains(r.commonAncestorContainer)) return [];
    for (const el of $('rxDoc').querySelectorAll('.rxp')) {
      if (!r.intersectsNode(el)) continue;
      const tx = el.querySelector('.tx'), p = X.doc.paras[+el.dataset.p], len = p.text.length;
      const off = (node, o) => { const q = document.createRange(); q.selectNodeContents(tx); q.setEnd(node, o); return q.toString().length; };
      // 고른 범위가 이 문단 앞에서 시작하면 0부터, 뒤에서 끝나면 끝까지예요.
      const s = tx.contains(r.startContainer) ? off(r.startContainer, r.startOffset) : 0;
      const e = tx.contains(r.endContainer) ? off(r.endContainer, r.endOffset) : r.comparePoint(tx, tx.childNodes.length) === 1 ? 0 : len;
      // 앞뒤 빈칸은 빼요.
      let a = Math.max(0, Math.min(s, len)), b = Math.max(a, Math.min(e, len));
      while (a < b && /\s/.test(p.text[a])) a++; while (b > a && /\s/.test(p.text[b - 1])) b--;
      // 두 칸짜리 글자(이모지)를 반으로 자르지 않아요.
      if (a > 0 && /[\udc00-\udfff]/.test(p.text[a])) a--; if (b < len && /[\udc00-\udfff]/.test(p.text[b])) b++;
      if (b > a) out.push([p, a, b]);
    }
    return out;
  }
  const selCheck = () => { const n = X.doc ? selRanges().reduce((c, [, a, b]) => c + b - a, 0) : 0; $('rxAddSel').disabled = !n; $('rxSelHint').textContent = n ? `고른 글 ${n}자를 가릴 곳에 더해요.` : '글을 끌어서 고르면 직접 더할 수 있어요.'; };
  document.addEventListener('selectionchange', () => { if (!$('rxMain').hidden) selCheck(); });
  $('rxAddSel').addEventListener('mousedown', e => e.preventDefault());
  $('rxAddSel').addEventListener('click', () => {
    const rs = selRanges(); if (!rs.length) return;
    for (const [p, a, b] of rs) {
      const same = X.hits.find(h => h.para === p && h.s === a && h.e === b);
      if (same) same.on = true; else X.hits.push(hitOf(p, a, b, '직접 고름', true));
    }
    getSelection().removeAllRanges(); $('rxCheck').checked = false; show('rxReport', false); redrawAll(); selCheck();
    say('rxFindMsg', `고른 글 ${rs.length > 1 ? rs.length + '곳' : ''}을 가릴 곳에 더했어요.`, 'ok');
  });
  $('rxDoc').addEventListener('click', e => {
    const m = e.target.closest('mark[data-h]'); if (!m || !getSelection().isCollapsed) return;
    const h = X.hits[+m.dataset.h]; h.on = !h.on; $('rxCheck').checked = false; show('rxReport', false); redrawAll();
  });
  $('rxList').addEventListener('change', e => {
    const c = e.target.closest('input[data-k]'); if (!c) return;
    const all = [...X.hits, ...X.out], h = all[+c.dataset.k]; h.on = c.checked; $('rxCheck').checked = false; show('rxReport', false);
    c.closest('.hxhit').classList.toggle('on', h.on); if (!h.outside) drawPara(h.para); rxReady();
  });
  // 목록에서 본문 곳을 누르면 문서의 그 자리를 보여 줘요.
  $('rxList').addEventListener('click', e => {
    if (e.target.closest('input')) return; const l = e.target.closest('.hxhit'); if (!l) return;
    const h = [...X.hits, ...X.out][+l.dataset.k]; if (h.outside) return;
    const el = paraEl.get(h.para.id); if (!el) return;
    const box = $('rxDoc'); box.scrollTo({ top: el.offsetTop - box.clientHeight / 3, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    el.classList.remove('flash'); void el.offsetWidth; el.classList.add('flash');
  });
  $('rxAll').addEventListener('click', () => { [...X.hits, ...X.out].forEach(h => h.on = true); $('rxCheck').checked = false; redrawAll(); });
  $('rxNone').addEventListener('click', () => { [...X.hits, ...X.out].forEach(h => h.on = false); $('rxCheck').checked = false; redrawAll(); });
  $('rxFindGo').addEventListener('click', () => rxFind());
  $('rxWords').addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); rxFind(); } });
  $('rxPat').addEventListener('change', () => rxFind());
  for (const id of ['rxCheck', 'rxWho', 'rxMask']) $(id).addEventListener('change', () => { show('rxReport', false); rxReady(); });
  $('rxGo').addEventListener('click', async () => {
    const btn = $('rxGo'), pick = chosen(), kept = [...X.hits, ...X.out].filter(h => !h.on);
    // 시작할 때의 문서와 줄 항목을 잡아 두고, 도는 동안 다른 파일로 바꾸지 못하게 막아요.
    const S = { doc: X.doc, name: X.name, word: X.word, rs: X.rs, item: window.More?.rdItem?.() || null };
    const M = window.More; M?.lockFiles?.(true);
    btn.disabled = true; say('rxMsg', '가리는 중이에요…'); show('rxReport', false);
    try {
      const r = await redact(S.doc, pick, { mode: $('rxMask').value, who: $('rxWho').checked });
      say('rxMsg', '다시 열어 남은 곳을 확인하는 중이에요…');
      const c = await checkRedacted(r.bytes, S.rs, pick, kept);
      const rows = [];
      if (!c.ok) {
        rows.push(`<li class="warn">저장한 파일을 다시 열어 보니 가리기로 한 글이 <b>${c.left.length}곳</b> 남아 있어서 받지 않았어요: ${c.left.slice(0, 3).map(h => `"${esc(h.text)}"(${esc(h.place)})`).join(', ')}. 원본은 그대로예요. 문서를 ${S.word ? 'Word' : '한글'}에서 다시 저장해 넣거나, 관리자에게 알려 주세요.</li>`);
        $('rxReport').innerHTML = rows.join(''); show('rxReport', true); say('rxMsg', '받지 않았어요. 아래 내용을 확인해 주세요.', 'err'); return;
      }
      const name = `${baseName(S.name)}_가림.${S.word ? 'docx' : 'hwpx'}`;
      const kept1 = await M?.rdKeep?.(S.item, name, r.bytes, `${r.places}곳을 가렸어요`, 'rxMsg');
      if (!kept1) await saveFile(name, new Blob([r.bytes], { type: S.word ? 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' : 'application/hwp+zip' }));
      rows.push(`<li class="ok">문서 글 <b>${r.places}곳</b>을 ■로 바꿨어요${r.cleared ? `. 작성자 이름 ${r.cleared}곳도 지웠어요` : ''}.</li>`);
      if (r.scrubbed) rows.push(`<li class="ok">링크 주소, 책갈피 이름처럼 보이지 않는 곳의 같은 글자 <b>${r.scrubbed}곳</b>도 ■로 바꿨어요.</li>`);
      rows.push(`<li class="ok">저장한 파일을 다시 열어 찾아보니 가리기로 한 글이 남지 않았어요${kept.length ? `. 뺀 곳 ${kept.length}곳은 그대로예요` : ''}.</li>`);
      for (const w of c.warn) rows.push(`<li class="warn">직접 고른 "${esc(w.text)}"이(가) 다른 곳에 <b>${w.n}곳</b> 더 있어요. 가려야 하면 낱말 칸에 적고 다시 찾아 주세요.</li>`);
      if (r.previewImage) rows.push(`<li>파일 탐색기의 미리보기 그림은 빈 그림으로 바꿨어요. ${S.word ? 'Word' : '한글'}에서 한 번 저장하면 다시 생겨요.</li>`);
      rows.push(`<li>${c.bin + c.ole ? `그림이나 개체 ${c.bin + c.ole}개 속 글자는 확인하지 못했어요.` : '그림 속 글자는 확인하지 못해요.'} ${S.word ? 'Word' : '한글'}에서 열어 가린 곳의 줄 나눔이 괜찮은지도 봐 주세요.</li>`);
      $('rxReport').innerHTML = rows.join(''); show('rxReport', true);
      if (!kept1) say('rxMsg', `${name}을(를) 받았어요.`, 'ok');
    } catch (e) {
      console.error(e); say('rxMsg', '가리지 못했어요. 파일이 이 도구가 모르는 모양일 수 있어요. 원본은 그대로예요.', 'err');
    } finally { M?.lockFiles?.(false); rxReady(); }
  });
  window.HwpxRedact = { open: rxOpen, isMine: f => /\.(hwpx?|docx?)$/i.test(f?.name || ''), show() { rxReady(); } };
})();
