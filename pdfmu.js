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
