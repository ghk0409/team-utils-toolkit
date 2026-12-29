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
  function find(doc, word) {
    const out = [];
    if (!word) return out;
    for (const p of doc.paras) {
      let k = 0;
      while ((k = p.text.indexOf(word, k)) >= 0) {
        const e = k + word.length, us = p.units.slice(k, e);
        const fixed = us.some(u => u.rs == null);
        const { part, whole } = partOfWord(p.text, k, e);
        out.push({ i: out.length, para: p, s: k, e, place: p.place, field: p.field, editable: !fixed, part, whole, del: us.some(u => u.del),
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
    return { z, texts, paras, sectionChars, bin: z.entries.filter(e => /^BinData\//.test(e.name)).map(e => e.name) };
  }

  /* ---------------- 바꾸기 ---------------- */
  function pngSize(b) { return b.length > 24 && b[1] === 0x50 && b[2] === 0x4e ? { w: u32be(b, 16), h: u32be(b, 20) } : null; }
  const u32be = (b, o) => (b[o] << 24 | b[o + 1] << 16 | b[o + 2] << 8 | b[o + 3]) >>> 0;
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
  async function apply(doc, picks, repl) {
    const byEntry = new Map(), touched = new Set();
    const rep = escXml(repl);
    for (const m of picks) {
      if (!m.editable) continue;
      const p = m.para, us = p.units.slice(m.s, m.e);
      const edits = byEntry.get(p.entry) || []; byEntry.set(p.entry, edits);
      let first = true;
      for (let a = 0; a < us.length;) {
        let b = a; while (b + 1 < us.length && us[b + 1].node === us[a].node) b++;
        edits.push([us[a].rs, us[b].re, first ? rep : '']);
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
    if (bodyChanged) {
      const tmp = await load(await writeZip(doc.z, changed));
      const pv = doc.z.entries.find(e => e.name === 'Preview/PrvText.txt');
      if (pv) changed.set(pv.name, te.encode(previewText(tmp, doc.texts.get(pv.name)?.length)));
      const pi = doc.z.entries.find(e => e.name === 'Preview/PrvImage.png');
      if (pi) { const sz = pngSize(await entryBytes(doc.z, pi)); const png = await blankPng(sz?.w, sz?.h); if (png) changed.set(pi.name, png); }
    }
    const out = await writeZip(doc.z, changed);
    return { bytes: out, changed: [...changed.keys()], count: picks.filter(m => m.editable).length, previewImage: changed.has('Preview/PrvImage.png') };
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

  const _t = { readZip, writeZip, load, find, apply, verify, parseParas, previewText, crc32, HwpxError, entryBytes };
  const $ = id => (typeof document !== 'undefined' ? document.getElementById(id) : null);
  if (!$('v-hwpx')) { window.Hwpx = { _t }; return; }

  /* ---------------- 화면 ---------------- */
  const { kb, saveFile, say, baseName } = window.TK;
  const H = { file: null, doc: null, hits: [], bytes: null, name: '', round: 0, result: null };
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  const show = (id, on) => { const el = $(id); if (el) el.hidden = !on; };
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
})();
