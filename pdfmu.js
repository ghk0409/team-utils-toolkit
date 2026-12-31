/* MuPDF(WebAssembly)로 PDF 안의 내용을 진짜로 지워요. pdfwork.js(Worker)가 불러 써요.
   - redact: 칠한 곳의 글자, 그림의 그 부분 픽셀, 선과 도형을 파일에서 지우고 까맣게 칠해요.
     겹치는 메모와 입력 칸, 첨부, 문서 정보, 책갈피, 쪽 미리보기 그림도 지워요. 칠하지 않은 곳의 글자는 그대로라 검색돼요.
   - cropWipe: 자른 쪽에서 보이는 범위(CropBox) 바깥의 글자, 그림, 도형을 파일에서 지워요. 남은 글자, 책갈피, 입력 칸은 그대로예요.
   지운 뒤 쪽마다 글자를 다시 뽑아 보고, 지웠어야 할 자리에 한 글자라도 남으면 그 쪽 번호를 돌려줘요(그 쪽은 그림으로 굳혀요).
   MuPDF는 AGPL-3.0 라이선스예요. */
const BIG = 1e5;
const tr = (m, x, y) => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];
function trRect(m, r) {
  const p = [tr(m, r[0], r[1]), tr(m, r[2], r[1]), tr(m, r[0], r[3]), tr(m, r[2], r[3])];
  return [Math.min(...p.map(q => q[0])), Math.min(...p.map(q => q[1])), Math.max(...p.map(q => q[0])), Math.max(...p.map(q => q[1]))];
}
const hit = (a, b) => a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3];
const inside = (x, y, r) => x > r[0] && x < r[2] && y > r[1] && y < r[3];

function open(mupdf, bytes) {
  const doc = mupdf.Document.openDocument(bytes, 'application/pdf');
  if (doc.needsPassword()) throw new Error('암호가 걸린 PDF라 열 수 없어요. 암호를 푼 파일로 다시 넣어 주세요.');
  return doc.asPDF ? doc.asPDF() : doc;
}
// 쪽에서 글자를 다시 뽑아, 주어진 칸들 안에 글자가 남았는지 봐요.
function leftover(page, rects) {
  const st = page.toStructuredText('preserve-whitespace'); let n = 0;
  st.walk({ onChar(c, origin, font, size, q) {
    if (!c.trim()) return;
    const cx = (q[0] + q[2] + q[4] + q[6]) / 4, cy = (q[1] + q[3] + q[5] + q[7]) / 4;
    if (rects.some(r => inside(cx, cy, r))) n++;
  } });
  st.destroy?.(); return n;
}
function dropThumb(page) { try { page.getObject().delete('Thumb'); } catch {} }

export function redact(mupdf, bytes, boxes, progress) {
  const doc = open(mupdf, bytes), fallback = [], P = mupdf.PDFPage;
  const pages = Object.keys(boxes).map(Number).sort((a, b) => a - b);
  for (const [k, i] of pages.entries()) {
    progress?.(`${k + 1} / ${pages.length}쪽에서 지우는 중이에요…`);
    const page = doc.loadPage(i), b = page.getBounds(), W = b[2] - b[0], H = b[3] - b[1];
    const rects = boxes[i].map(q => [b[0] + q.x * W, b[1] + q.y * H, b[0] + (q.x + q.w) * W, b[1] + (q.y + q.h) * H]);
    // 칠한 곳에 걸치는 메모와 입력 칸은 통째로 지워요(값이 그 안에 들어 있어요).
    for (const a of [...page.getAnnotations(), ...(page.getWidgets?.() || [])]) { try { if (rects.some(r => hit(a.getBounds?.() || a.getRect(), r))) page.deleteAnnotation(a); } catch {} }
    for (const r of rects) { const a = page.createAnnotation('Redact'); a.setRect(r); }
    page.applyRedactions(true, P.REDACT_IMAGE_PIXELS, P.REDACT_LINE_ART_REMOVE_IF_TOUCHED, P.REDACT_TEXT_REMOVE);
    if (leftover(page, rects)) fallback.push(i);
  }
  // 문서 전체: 문서 정보, 첨부, 책갈피, 자바스크립트, 열 때 동작, 쪽 미리보기 그림을 지워요(이름이 들어 있을 수 있어요).
  const tl = doc.getTrailer(), root = tl.get('Root');
  tl.delete('Info');
  for (const k of ['Metadata', 'Outlines', 'OpenAction', 'AA', 'PieceInfo', 'StructTreeRoot', 'MarkInfo']) root.delete(k);
  const names = root.get('Names'); if (names && !names.isNull?.()) { names.delete('EmbeddedFiles'); names.delete('JavaScript'); }
  const n = doc.countPages(), live = new Set();
  for (let i = 0; i < n; i++) {
    const page = doc.loadPage(i); dropThumb(page);
    for (const a of page.getAnnotations()) { try { if (/FileAttachment|Sound|Movie|RichMedia|Screen/.test(a.getType())) page.deleteAnnotation(a); } catch {} }
    const an = page.getObject().get('Annots');
    if (an && an.isArray?.()) for (let k = 0; k < an.length; k++) { const o = an.get(k); if (o.isIndirect()) live.add(o.asIndirect()); }
  }
  // 지운 입력 칸은 양식 목록(AcroForm)에서도 빼요. 값이 거기 남아 있을 수 있어요. 남은 칸이 없으면 양식 자체를 지워요.
  const form = root.get('AcroForm');
  if (form && form.isDictionary?.()) {
    const alive = f => { const o = f.resolve ? f.resolve() : f; if (f.isIndirect?.() && live.has(f.asIndirect())) return true; const kids = o.get('Kids'); if (kids && kids.isArray?.()) { let any = false; for (let k = kids.length - 1; k >= 0; k--) { if (alive(kids.get(k))) any = true; else kids.delete(k); } return any; } return false; };
    const fields = form.get('Fields');
    if (fields && fields.isArray?.()) for (let k = fields.length - 1; k >= 0; k--) if (!alive(fields.get(k))) fields.delete(k);
    if (!fields || !fields.isArray?.() || fields.length === 0) root.delete('AcroForm');
  }
  progress?.('파일로 저장하는 중이에요…');
  const out = doc.saveToBuffer('garbage=4,compress,clean').asUint8Array().slice();
  doc.destroy?.();
  return { bytes: out, fallback };
}

export function cropWipe(mupdf, bytes, pageList, progress) {
  const doc = open(mupdf, bytes), fallback = [], P = mupdf.PDFPage;
  for (const [k, i] of pageList.entries()) {
    progress?.(`${k + 1} / ${pageList.length}쪽에서 잘라 낸 부분을 지우는 중이에요…`);
    const page = doc.loadPage(i), obj = page.getObject(), m = page.getTransform();
    const arr = (obj.get('CropBox').isNull?.() ? obj.get('MediaBox') : obj.get('CropBox'));
    const cb = [0, 1, 2, 3].map(j => arr.get(j).asNumber()), [x0, y0, x1, y1] = [Math.min(cb[0], cb[2]), Math.min(cb[1], cb[3]), Math.max(cb[0], cb[2]), Math.max(cb[1], cb[3])];
    const strips = [[-BIG, -BIG, x0, BIG], [x1, -BIG, BIG, BIG], [x0, -BIG, x1, y0], [x0, y1, x1, BIG]].map(r => trRect(m, r));
    const keep = trRect(m, [x0, y0, x1, y1]);
    // 보이는 범위에 전혀 안 걸치는 메모와 입력 칸은 지워요.
    for (const a of [...page.getAnnotations(), ...(page.getWidgets?.() || [])]) { try { if (!hit(a.getBounds?.() || a.getRect(), keep)) page.deleteAnnotation(a); } catch {} }
    for (const r of strips) { const a = page.createAnnotation('Redact'); a.setRect(r); }
    page.applyRedactions(false, P.REDACT_IMAGE_PIXELS, P.REDACT_LINE_ART_REMOVE_IF_COVERED, P.REDACT_TEXT_REMOVE);
    dropThumb(page);
    if (leftover(page, strips)) fallback.push(i);
  }
  progress?.('파일로 저장하는 중이에요…');
  const out = doc.saveToBuffer('garbage=4,compress').asUint8Array().slice();
  doc.destroy?.();
  return { bytes: out, fallback };
}

/* 합치기·나누기·쪽 정리를 책갈피와 입력 칸을 살려서 해요.
   arg: { docs: [PDF 바이트…], names: [파일 이름…], groups: [[{ d, p, rot }…]…], title, fileHeads }
   groups 하나가 결과 파일 하나예요. d는 docs 순번, p는 그 파일의 쪽 순번(0부터), rot는 더할 회전.
   - 책갈피: 원래 파일의 책갈피를 새 쪽 번호로 옮겨요. 결과에 없는 쪽을 가리키는 책갈피는 빼고, 그 아래 책갈피는 위로 올려요.
     fileHeads가 참이면(여러 파일을 합칠 때) 파일마다 파일 이름 책갈피를 만들고 그 아래에 원래 책갈피를 둬요.
   - 입력 칸: 옮긴 쪽에 있는 칸만 양식 목록에 다시 넣어요. 다른 파일과 이름이 겹치면 뒤에 _2처럼 붙여 값이 섞이지 않게 해요. */
export function assemble(mupdf, _bytes, arg, progress) {
  const srcs = arg.docs.map(b => open(mupdf, b));
  const outlines = srcs.map(s => { try { return s.loadOutline() || []; } catch { return []; } });
  // MuPDF의 쪽 옮기기는 메모·입력 칸·링크(Annots)를 빼고 옮겨요. 그래서 따로 옮겨요.
  // 옮기기 전에 원본(메모리 안 사본)에서 쪽을 가리키는 연결을 떼어 둬요. 안 그러면 원래 쪽 전체가 딸려 와요.
  const linkTo = srcs.map(() => new Map());   // 링크 객체 번호 → 원래 쪽 순번
  const annotsOf = srcs.map(src => {
    const num = new Map(); for (let i = 0; i < src.countPages(); i++) { const o = src.loadPage(i).getObject(); if (o.isIndirect?.()) num.set(o.asIndirect(), i); }
    const per = [];
    for (let i = 0; i < src.countPages(); i++) {
      const list = [], arr = src.loadPage(i).getObject().get('Annots');
      if (arr && arr.isArray?.()) for (let a = 0; a < arr.length; a++) {
        const ref = arr.get(a), ad = ref.resolve ? ref.resolve() : ref; if (!ad.isDictionary?.()) continue;
        const st = ad.get('Subtype'), type = st && st.isName?.() ? st.asName() : '';
        if (type === 'Popup') continue;
        ad.delete('P'); ad.delete('Popup');
        if (type === 'Link') {
          let dest = ad.get('Dest'); const act = ad.get('A');
          if ((!dest || dest.isNull?.()) && act && act.isDictionary?.() && act.get('S')?.asName?.() === 'GoTo') dest = act.get('D');
          const isUri = act && act.isDictionary?.() && act.get('S')?.asName?.() === 'URI';
          if (!isUri) {
            const pg = dest && dest.isArray?.() && dest.length ? dest.get(0) : null;
            const target = pg && pg.isIndirect?.() ? num.get(pg.asIndirect()) : undefined;
            if (target === undefined || !ref.isIndirect?.()) continue;   // 이름으로 된 목적지 같은 건 빼요
            ad.delete('Dest'); ad.delete('A'); linkTo[srcs.indexOf(src)].set(ref.asIndirect(), target);
          }
        }
        list.push(ref);
      }
      per.push(list);
    }
    return per;
  });
  const files = [];
  arg.groups.forEach((plan, gi) => {
    if (arg.groups.length > 1) progress?.(`${gi + 1} / ${arg.groups.length}번째 파일을 만드는 중이에요…`);
    const out = new mupdf.PDFDocument();
    const maps = srcs.map(() => out.newGraftMap());
    const where = new Map();           // "d:p" → 결과 쪽 번호(처음 나온 곳)
    const fromDoc = [];                // 결과 쪽 번호 → 원래 파일 순번
    plan.forEach((x, k) => {
      maps[x.d].graftPage(-1, srcs[x.d], x.p);
      const key = x.d + ':' + x.p; if (!where.has(key)) where.set(key, k);
      fromDoc.push(x.d);
      const add = (((x.rot || 0) % 360) + 360) % 360;
      if (add) {
        const pobj = out.loadPage(k).getObject(), cur = pobj.get('Rotate');
        const now = cur && cur.isNumber?.() ? cur.asNumber() : 0;
        pobj.put('Rotate', (((now + add) % 360) + 360) % 360);
      }
    });
    if (!plan.length) throw new Error('남은 페이지가 없어요.');
    // 메모·입력 칸·링크 옮기기
    plan.forEach((x, k) => {
      const list = annotsOf[x.d][x.p]; if (!list.length) return;
      const pref = out.findPage(k), arr = out.newArray();
      for (const ref of list) {
        const target = ref.isIndirect?.() ? linkTo[x.d].get(ref.asIndirect()) : undefined;
        if (linkTo[x.d].has(ref.asIndirect?.()) && !where.has(x.d + ':' + target)) continue;   // 결과에 없는 쪽으로 가는 링크는 빼요
        const g = maps[x.d].graftObject(ref), gd = g.resolve ? g.resolve() : g;
        gd.put('P', pref);
        if (target !== undefined) { const dest = out.newArray(); dest.push(out.findPage(where.get(x.d + ':' + target))); dest.push(out.newName('Fit')); gd.put('Dest', dest); }
        arr.push(g);
      }
      if (arr.length) pref.put('Annots', arr);
    });

    // 책갈피
    const uri = n => out.formatLinkURI({ type: 'Fit', chapter: 0, page: n, x: 0, y: 0, width: 0, height: 0, zoom: 0 });
    const remap = (d, items) => {
      const res = [];
      for (const x of items) {
        const kids = remap(d, x.down || []);
        const pg = typeof x.page === 'number' && x.page >= 0 ? where.get(d + ':' + x.page) : undefined;
        if (pg !== undefined) res.push({ title: x.title || '', uri: uri(pg), down: kids });
        else if (x.uri && !x.uri.startsWith('#') && x.page === undefined) res.push({ title: x.title || '', uri: x.uri, down: kids });
        else res.push(...kids);   // 결과에 없는 쪽이면 이 책갈피는 빼고 아래 것을 올려요
      }
      return res;
    };
    let tree = [];
    const used = [...new Set(plan.map(x => x.d))];
    if (arg.fileHeads && used.length > 1 && used.some(d => outlines[d].length)) {
      for (const d of used) {
        const first = fromDoc.indexOf(d);
        tree.push({ title: arg.names?.[d] || `파일 ${d + 1}`, uri: uri(first), down: remap(d, outlines[d]) });
      }
    } else for (const d of used) tree.push(...remap(d, outlines[d]));
    if (tree.length) {
      const it = out.outlineIterator();
      const write = items => { for (const x of items) { it.insert({ title: x.title, uri: x.uri, open: false }); if (x.down.length) { it.prev(); it.down(); write(x.down); it.up(); it.next(); } } };
      write(tree);
    }

    // 입력 칸
    const root = out.getTrailer().get('Root');
    const fields = out.newArray(), seen = new Set(), names = new Map();
    let form = null;
    for (let k = 0; k < out.countPages(); k++) {
      const annots = out.loadPage(k).getObject().get('Annots');
      if (!annots || !annots.isArray?.()) continue;
      for (let a = 0; a < annots.length; a++) {
        let w = annots.get(a); const wd = w.resolve ? w.resolve() : w;
        const st = wd.get('Subtype'); if (!st || st.asName?.() !== 'Widget') continue;
        let top = w; for (let guard = 0; guard < 32; guard++) { const par = (top.resolve ? top.resolve() : top).get('Parent'); if (!par || par.isNull?.()) break; top = par; }
        const id = top.isIndirect?.() ? top.asIndirect() : null; if (id == null || seen.has(id)) continue;
        seen.add(id); fields.push(top);
        const td = top.resolve ? top.resolve() : top, t = td.get('T'), nm = t && !t.isNull?.() ? t.asString() : '';
        if (nm) {
          const d = fromDoc[k];
          if (names.has(nm) && names.get(nm) !== d) { let n = 2; while (names.has(`${nm}_${n}`)) n++; td.put('T', out.newString(`${nm}_${n}`)); names.set(`${nm}_${n}`, d); }
          else names.set(nm, d);
        }
        if (!form) {
          const sf = srcs[fromDoc[k]].getTrailer().get('Root').get('AcroForm');
          form = out.newDictionary();
          if (sf && sf.isDictionary?.()) for (const key of ['DR', 'DA', 'NeedAppearances', 'Q']) { const v = sf.get(key); if (v && !v.isNull?.()) form.put(key, maps[fromDoc[k]].graftObject(v)); }
        }
      }
    }
    if (form && fields.length) { form.put('Fields', fields); root.put('AcroForm', out.addObject(form)); }
    if (arg.title) out.setMetaData('info:Title', arg.title);
    out.setMetaData('info:Producer', '팀 유틸 툴킷');
    files.push(out.saveToBuffer('garbage,compress').asUint8Array().slice());
  });
  return { files };
}

/* PDF 용량 줄이기: 큰 사진을 정한 크기로 줄이고 JPEG로 다시 담아요. 줄어든 사진만 바꿔요.
   글자, 책갈피, 입력 칸, 문서 정보는 그대로예요. 편집 프로그램만 쓰는 숨은 데이터(PieceInfo)와 쪽 미리보기 그림은 빼요.
   arg: { maxPx, quality } */
export function compress(mupdf, bytes, arg, progress) {
  const doc = open(mupdf, bytes), maxPx = arg?.maxPx || 1600, q = arg?.quality || 75;
  const n = doc.countObjects(), masks = new Set();
  let total = 0, changed = 0, before = 0, after = 0;
  for (let i = 1; i < n; i++) {
    const o = doc.newIndirect(i);
    try { if (!o.isStream?.()) continue; const sm = o.get('SMask'); if (sm && sm.isIndirect?.()) masks.add(sm.asIndirect()); if (o.get('Subtype')?.asName?.() === 'Image') total++; } catch {}
  }
  const rgb = mupdf.ColorSpace.DeviceRGB, gray = mupdf.ColorSpace.DeviceGray;
  let seen = 0;
  for (let i = 1; i < n; i++) {
    const o = doc.newIndirect(i);
    try {
      if (!o.isStream?.() || o.get('Subtype')?.asName?.() !== 'Image' || masks.has(i)) continue;
      seen++; if (seen % 5 === 0) progress?.(`사진 ${seen} / ${total}장을 줄이는 중이에요…`);
      const im = o.get('ImageMask'); if (im && im.isBoolean?.() && im.asBoolean()) continue;
      const raw = o.readRawStream(); const old = raw.length; if (old < 20000) continue;   // 작은 그림은 그대로
      const img = doc.loadImage(o), w = img.getWidth(), h = img.getHeight();
      let pix = img.toPixmap();
      const g = pix.getNumberOfComponents() - pix.getAlpha() === 1;
      if (pix.getColorSpace()?.getName?.() !== (g ? 'DeviceGray' : 'DeviceRGB')) pix = pix.convertToColorSpace(g ? gray : rgb, false);
      const s = Math.min(1, maxPx / Math.max(w, h));
      const nw = Math.max(1, Math.round(w * s)), nh = Math.max(1, Math.round(h * s));
      if (s < 1) pix = pix.warp([[0, 0], [w, 0], [w, h], [0, h]], nw, nh);
      const jpg = pix.asJPEG(q);
      if (jpg.length > old * 0.9) continue;   // 거의 안 줄면 그대로 둬요
      o.put('Filter', doc.newName('DCTDecode')); o.delete('DecodeParms'); o.delete('Decode'); o.delete('Length');
      o.put('Width', nw); o.put('Height', nh); o.put('BitsPerComponent', 8); o.put('ColorSpace', doc.newName(g ? 'DeviceGray' : 'DeviceRGB'));
      o.writeRawStream(jpg);
      changed++; before += old; after += jpg.length;
    } catch (e) { /* 읽을 수 없는 그림은 그대로 둬요 */ }
  }
  // 편집 프로그램 전용 데이터와 쪽 미리보기 그림 빼기
  try { doc.getTrailer().get('Root').delete('PieceInfo'); } catch {}
  for (let i = 0; i < doc.countPages(); i++) { try { const po = doc.loadPage(i).getObject(); po.delete('PieceInfo'); po.delete('Thumb'); } catch {} }
  progress?.('파일을 다시 묶는 중이에요…');
  let out;
  try { out = doc.saveToBuffer('garbage=4,compress,compress-fonts,compress-images,objstms').asUint8Array().slice(); }
  catch { out = doc.saveToBuffer('garbage=4,compress').asUint8Array().slice(); }
  return { bytes: out, fallback: [], info: { images: total, changed, before, after } };
}

/* 암호 PDF 열기: 암호를 아는 사람이 넣으면 암호를 푼 사본을 만들어요. 그 뒤로는 모든 PDF 도구가 이 사본을 써요.
   - 열기 암호(사용자 암호)를 넣었는데 만든 사람이 편집·쪽 정리를 막아 두었으면, 편집 암호(소유자 암호)가 있어야 풀어요.
   - 열기 암호 없이 열리는데 편집만 막힌 파일도 편집 암호를 넣어야 풀어요. 막힌 게 없으면 그냥 풀어요.
   - 암호는 이 함수 안에서만 쓰고 어디에도 남기지 않아요.
   오류 메시지: PW:wrong(암호가 틀림), PW:need-owner(편집 암호가 필요함) */
export function unlock(mupdf, bytes, arg) {
  const doc = mupdf.Document.openDocument(bytes, 'application/pdf');
  try {
    const free = p => doc.hasPermission(p);
    const editable = () => free('edit') && free('assemble');
    const pw = (arg && arg.password) || '';
    if (doc.needsPassword()) {
      const r = doc.authenticatePassword(pw);
      if (!r) throw new Error('PW:wrong');
      if (!(r & 4) && !editable()) throw new Error('PW:need-owner');
    } else if (!editable()) {
      if (!pw) throw new Error('PW:need-owner');
      const r = doc.authenticatePassword(pw);
      if (!(r & 4)) throw new Error('PW:wrong');
    }
    const out = doc.saveToBuffer('encrypt=none,garbage=1').asUint8Array().slice();
    return { bytes: out };
  } finally {
    doc.destroy?.();
  }
}

/* 암호 걸기: 열기 암호를 AES-256으로 걸어요. 암호를 알면 열고 고치는 것까지 모두 돼요(편집 암호도 같은 암호예요).
   - 다 만든 뒤 파일을 다시 열어, 암호 없이는 안 열리고 넣은 암호로는 열리는지, 쪽 수가 같은지 확인해요.
   - 암호는 이 함수 안에서만 쓰고 어디에도 남기지 않아요.
   - MuPDF의 저장 설정은 쉼표로 나뉘어서 쉼표가 든 암호는 쓸 수 없어요. 화면에서 먼저 막아요.
   오류 메시지: LOCK:bad(쓸 수 없는 암호), LOCK:check(확인 실패) */
export function lock(mupdf, bytes, arg) {
  const pw = (arg && arg.password) || '';
  if (!pw || pw.includes(',') || new TextEncoder().encode(pw).length > 127) throw new Error('LOCK:bad');
  const doc = open(mupdf, bytes);
  let out;
  try {
    const n = doc.countPages();
    out = doc.saveToBuffer(`encrypt=aes-256,user-password=${pw},owner-password=${pw},permissions=-1,garbage=1`).asUint8Array().slice();
    const chk = mupdf.Document.openDocument(out, 'application/pdf');
    try {
      if (!chk.needsPassword()) throw new Error('LOCK:check');
      // 틀린 암호로는 안 열려야 해요. 끝에 덧붙이면 127바이트에서 잘려 같아질 수 있어서 첫 글자를 바꿔 봐요.
      const wrong = (pw[0] === 'x' ? 'y' : 'x') + [...pw].slice(1).join('');
      if (chk.authenticatePassword(wrong) || chk.authenticatePassword('')) throw new Error('LOCK:check');
      if (!chk.authenticatePassword(pw) || chk.countPages() !== n) throw new Error('LOCK:check');
    } finally { chk.destroy?.(); }
  } finally { doc.destroy?.(); }
  return { bytes: out };
}
