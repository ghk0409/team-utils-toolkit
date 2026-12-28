/* PDF 처리 핵심 함수. 브라우저 안에서만 돌고 파일을 어디에도 보내지 않아요.
   pdf-lib(MIT)를 씁니다. 페이지 번호는 화면에서는 1부터, 코드 안에서는 0부터 셉니다. */
(function (root) {
  'use strict';
  const L = () => root.PDFLib;

  /* "1-3, 5, 8-" 같은 문자열을 [[0,1,2],[4],[7,8,...]] 묶음으로 바꿔요. */
  function parseRanges(text, total) {
    const groups = [];
    const parts = String(text || '').split(/[,，\n]+/).map(s => s.trim()).filter(Boolean);
    if (!parts.length) throw new Error('페이지 범위를 적어 주세요. 예: 1-3, 5, 8-');
    for (const p of parts) {
      const m = p.match(/^(\d*)\s*[-~–]\s*(\d*)$/);
      let a, b;
      if (m) {
        a = m[1] ? +m[1] : 1;
        b = m[2] ? +m[2] : total;
      } else if (/^\d+$/.test(p)) {
        a = b = +p;
      } else {
        throw new Error(`"${p}"는 범위로 읽을 수 없어요. 숫자와 - 만 써 주세요.`);
      }
      if (a < 1 || b < 1 || a > total || b > total) throw new Error(`"${p}"가 전체 ${total}쪽을 벗어나요.`);
      const g = [];
      if (a <= b) for (let i = a; i <= b; i++) g.push(i - 1);
      else for (let i = a; i >= b; i--) g.push(i - 1);
      groups.push({ label: a === b ? String(a) : `${a}-${b}`, pages: g });
    }
    return groups;
  }

  async function load(bytes) {
    try {
      return await L().PDFDocument.load(bytes, { updateMetadata: false });
    } catch (e) {
      if (/encrypt/i.test(e.message)) {
        const err = new Error('암호가 걸린 PDF라 열 수 없어요. 암호를 푼 파일로 다시 넣어 주세요.');
        err.code = 'encrypted';
        throw err;
      }
      throw new Error('PDF를 읽지 못했어요. 파일이 손상됐거나 PDF가 아닐 수 있어요.');
    }
  }

  async function pageCount(bytes) {
    return (await load(bytes)).getPageCount();
  }

  /* 합치거나 나누면 사라지는 것: 책갈피(목차)와 입력 칸(양식). 있으면 미리 알려 주려고 봐요. */
  function features(doc) {
    const { PDFName } = L();
    let outline = false, form = 0;
    try { outline = !!doc.catalog.lookup(PDFName.of('Outlines')); } catch {}
    try { form = doc.getForm().getFields().length; } catch {}
    return { outline, form };
  }
  async function info(bytes) {
    const doc = await load(bytes);
    return { pages: doc.getPageCount(), ...features(doc) };
  }

  async function newDoc(title) {
    const d = await L().PDFDocument.create();
    if (title) d.setTitle(title);
    d.setProducer('팀 유틸 툴킷');
    d.setCreator('팀 유틸 툴킷');
    return d;
  }

  /* 이미지 한 장을 한 페이지로. fit: 'a4'는 A4 세로에 맞추고, 'image'는 이미지 크기 그대로. */
  async function addImagePage(doc, bytes, mime, fit) {
    const img = /png/i.test(mime) ? await doc.embedPng(bytes) : await doc.embedJpg(bytes);
    if (fit === 'a4') {
      const W = 595.28, H = 841.89, M = 28;
      const land = img.width > img.height;
      const pw = land ? H : W, ph = land ? W : H;
      const s = Math.min((pw - M * 2) / img.width, (ph - M * 2) / img.height, 1);
      const w = img.width * s, h = img.height * s;
      const p = doc.addPage([pw, ph]);
      p.drawImage(img, { x: (pw - w) / 2, y: (ph - h) / 2, width: w, height: h });
    } else {
      const p = doc.addPage([img.width, img.height]);
      p.drawImage(img, { x: 0, y: 0, width: img.width, height: img.height });
    }
  }

  /* items: [{kind:'pdf'|'img', bytes, mime, range:'' | '1-3'}] */
  async function merge(items, opts = {}) {
    const out = await newDoc(opts.title);
    for (const it of items) {
      if (it.kind === 'img') { await addImagePage(out, it.bytes, it.mime, opts.imageFit || 'a4'); continue; }
      const src = await load(it.bytes);
      const total = src.getPageCount();
      const idx = it.range && it.range.trim()
        ? parseRanges(it.range, total).flatMap(g => g.pages)
        : src.getPageIndices();
      const pages = await out.copyPages(src, idx);
      pages.forEach(p => out.addPage(p));
    }
    if (!out.getPageCount()) throw new Error('합칠 페이지가 없어요.');
    return out.save();
  }

  /* 같은 문서에서 고른 페이지만 새 PDF로. order: [{i, rot}] rot는 더할 회전(90의 배수). */
  async function build(bytes, order, opts = {}) {
    const src = await load(bytes);
    const out = await newDoc(opts.title);
    const copied = await out.copyPages(src, order.map(o => o.i));
    copied.forEach((p, k) => {
      const add = ((order[k].rot || 0) % 360 + 360) % 360;
      if (add) p.setRotation(L().degrees((p.getRotation().angle + add) % 360));
      out.addPage(p);
    });
    if (!out.getPageCount()) throw new Error('남은 페이지가 없어요.');
    return out.save();
  }

  /* 사진 한 장을 한 쪽짜리 PDF로 (책갈피를 살려 합칠 때 써요) */
  async function imagePdf(bytes, mime, fit) {
    const d = await newDoc(); await addImagePage(d, bytes, mime, fit || 'a4'); return d.save();
  }

  /* 나누기 묶음: [{label, pages:[..]}] */
  function splitGroups(total, mode, value) {
    let groups;
    if (mode === 'each') groups = src.getPageIndices().map(i => ({ label: String(i + 1), pages: [i] }));
    else if (mode === 'every') {
      const n = Math.max(1, parseInt(value, 10) || 1);
      groups = [];
      for (let i = 0; i < total; i += n) {
        const pages = [];
        for (let j = i; j < Math.min(i + n, total); j++) pages.push(j);
        groups.push({ label: pages.length > 1 ? `${i + 1}-${i + pages.length}` : String(i + 1), pages });
      }
    } else groups = parseRanges(value, total);
    return groups;
  }
  const splitName = (base, total, g) => `${base}_p${g.label.split('-').map(n => n.padStart(String(total).length, '0')).join('-')}.pdf`;

  /* mode: 'ranges' | 'every' | 'each'. 결과: [{name, pages:[..], bytes}] */
  async function split(bytes, mode, value, base) {
    const src = await load(bytes);
    const total = src.getPageCount();
    const groups = splitGroups(total, mode, value);
    const files = [];
    for (const g of groups) {
      const out = await newDoc();
      (await out.copyPages(src, g.pages)).forEach(p => out.addPage(p));
      files.push({ name: splitName(base, total, g), pages: g.pages, bytes: await out.save() });
    }
    return files;
  }

  /* 화면에서 본 여백(top,right,bottom,left; pt)을 회전을 감안해 PDF 상자 좌표로 바꿔요. */
  function visualToBox(m, rot) {
    const r = ((rot % 360) + 360) % 360;
    if (r === 90) return { top: m.right, right: m.bottom, bottom: m.left, left: m.top };
    if (r === 180) return { top: m.bottom, right: m.left, bottom: m.top, left: m.right };
    if (r === 270) return { top: m.left, right: m.top, bottom: m.right, left: m.bottom };
    return { ...m };
  }

  /* margins: 화면 기준 여백. unit 'mm' 또는 'pct'(그 페이지 크기의 %). pages: 0부터 세는 목록, 비우면 전체. */
  async function crop(bytes, margins, unit, pages) {
    const doc = await load(bytes);
    const MM = 72 / 25.4;
    const all = doc.getPages();
    const pick = pages && pages.length ? new Set(pages) : null;
    let changed = 0;
    all.forEach((p, i) => {
      if (pick && !pick.has(i)) return;
      const box = p.getCropBox();
      const rot = p.getRotation().angle;
      const sideways = rot % 180 !== 0;
      const vw = sideways ? box.height : box.width, vh = sideways ? box.width : box.height;
      const toPt = (v, along) => unit === 'pct' ? (Math.max(0, +v || 0) / 100) * along : Math.max(0, +v || 0) * MM;
      const vis = { top: toPt(margins.top, vh), bottom: toPt(margins.bottom, vh), left: toPt(margins.left, vw), right: toPt(margins.right, vw) };
      const b = visualToBox(vis, rot);
      const w = box.width - b.left - b.right, h = box.height - b.top - b.bottom;
      if (w < 10 || h < 10) throw new Error(`${i + 1}쪽은 여백이 너무 커서 남는 영역이 없어요.`);
      const x = box.x + b.left, y = box.y + b.bottom;
      p.setCropBox(x, y, w, h);
      p.setMediaBox(x, y, w, h);
      p.setTrimBox(x, y, w, h);
      p.setBleedBox(x, y, w, h);
      p.setArtBox(x, y, w, h);
      changed++;
    });
    if (!changed) throw new Error('자를 페이지가 없어요.');
    return doc.save();
  }

  /* 압축하지 않는(stored) ZIP. 여러 파일을 한 번에 받을 때 써요. */
  const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
  function crc32(u8) { let c = 0xffffffff; for (let i = 0; i < u8.length; i++) c = CRC[(c ^ u8[i]) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; }
  function zip(files) {
    const enc = new TextEncoder();
    const parts = [], central = [];
    let off = 0;
    const now = new Date();
    const dt = ((now.getHours() << 11) | (now.getMinutes() << 5) | (now.getSeconds() >> 1)) & 0xffff;
    const dd = (((now.getFullYear() - 1980) << 9) | ((now.getMonth() + 1) << 5) | now.getDate()) & 0xffff;
    for (const f of files) {
      const name = enc.encode(f.name);
      const data = f.bytes instanceof Uint8Array ? f.bytes : new Uint8Array(f.bytes);
      const crc = crc32(data);
      const lh = new DataView(new ArrayBuffer(30));
      lh.setUint32(0, 0x04034b50, true); lh.setUint16(4, 20, true); lh.setUint16(6, 0x0800, true);
      lh.setUint16(8, 0, true); lh.setUint16(10, dt, true); lh.setUint16(12, dd, true);
      lh.setUint32(14, crc, true); lh.setUint32(18, data.length, true); lh.setUint32(22, data.length, true);
      lh.setUint16(26, name.length, true); lh.setUint16(28, 0, true);
      parts.push(new Uint8Array(lh.buffer), name, data);
      const ch = new DataView(new ArrayBuffer(46));
      ch.setUint32(0, 0x02014b50, true); ch.setUint16(4, 20, true); ch.setUint16(6, 20, true); ch.setUint16(8, 0x0800, true);
      ch.setUint16(10, 0, true); ch.setUint16(12, dt, true); ch.setUint16(14, dd, true);
      ch.setUint32(16, crc, true); ch.setUint32(20, data.length, true); ch.setUint32(24, data.length, true);
      ch.setUint16(28, name.length, true); ch.setUint32(42, off, true);
      central.push(new Uint8Array(ch.buffer), name);
      off += 30 + name.length + data.length;
    }
    const csize = central.reduce((s, u) => s + u.length, 0);
    const end = new DataView(new ArrayBuffer(22));
    end.setUint32(0, 0x06054b50, true); end.setUint16(8, files.length, true); end.setUint16(10, files.length, true);
    end.setUint32(12, csize, true); end.setUint32(16, off, true);
    return new Blob([...parts, ...central, new Uint8Array(end.buffer)], { type: 'application/zip' });
  }

  root.PdfOps = { parseRanges, load, pageCount, info, merge, build, split, crop, visualToBox, zip, crc32, imagePdf, splitGroups, splitName };
})(typeof window !== 'undefined' ? window : globalThis);
