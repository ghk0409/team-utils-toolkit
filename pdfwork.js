/* PDF 엔진(MuPDF, WebAssembly)을 화면과 따로 돌리는 Worker예요. 무거운 일을 해도 화면이 멈추지 않아요.
   엔진(약 10MB)은 이 Worker가 처음 일할 때 한 번만 받아요. 파일은 이 브라우저 밖으로 나가지 않아요. */
let mu = null, ops = null;
async function lib() {
  if (!mu) { mu = await import('./vendor/mupdf-1.28.6/mupdf.js'); ops = await import('./pdfmu.js'); }
}
self.onmessage = async e => {
  const { id, op, bytes, arg } = e.data;
  try {
    if (!mu) self.postMessage({ id, progress: 'PDF 엔진을 준비하는 중이에요. 처음 한 번만 조금 걸려요…' });
    await lib();
    const r = ops[op](mu, bytes, arg, t => self.postMessage({ id, progress: t }));
    if (r.files) self.postMessage({ id, ok: true, files: r.files }, r.files.map(f => f.buffer));
    else self.postMessage({ id, ok: true, bytes: r.bytes, fallback: r.fallback }, [r.bytes.buffer]);
  } catch (err) {
    self.postMessage({ id, ok: false, error: err?.message || String(err) });
  }
};
