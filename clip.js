/* 영상·녹음 자르기와 GIF 만들기. 모두 이 브라우저 안에서 해요(파일이 밖으로 나가지 않아요).
   - 자르기: Mediabunny로 다시 변환하지 않고 잘라요(빠름). 시작이 키프레임이 아니면 조금 앞에서부터 담겨요.
     "정확하게"를 고르면 영상만 다시 변환해 고른 시각에 딱 맞춰요(소리는 그대로 옮겨요).
   - GIF: 고른 구간의 장면을 정한 폭과 초당 장면 수로 뽑아 gifenc로 묶어요.
   Mediabunny(MPL-2.0)와 gifenc(MIT)는 이 도구를 열 때만 받아요. */
(() => {
  const { $, esc, kb, say, toast, saveFile, baseName, dropZone, placeAll } = window.TK;
  const MB = 'vendor/mediabunny-1.66.8/mediabunny.min.mjs', GE = 'vendor/gifenc-1.0.3/gifenc.esm.js';
  let mbP = null, geP = null;
  const mb = () => (mbP ||= import(new URL(MB, location.href).href));
  const ge = () => (geP ||= import(new URL(GE, location.href).href));
  const isMedia = f => /^(video|audio)\//.test(f.type) || /\.(mp4|m4v|mov|webm|mkv|mp3|m4a|aac|wav|ogg|oga|opus|flac)$/i.test(f.name);
  const C = { file: null, url: '', dur: 0, video: false, sub: 'cut', start: 0, end: 0, busy: null };

  // 시각 글자: 1:05.3 ↔ 65.3초
  const fmt = t => { t = Math.max(0, t || 0); const m = Math.floor(t / 60), s = t - m * 60; return `${m}:${s.toFixed(1).padStart(4, '0')}`; };
  function parseT(v) {
    v = String(v).trim().replace(',', '.'); if (!v) return NaN;
    const p = v.split(':').map(Number); if (p.some(x => !isFinite(x))) return NaN;
    return p.reduce((a, x) => a * 60 + x, 0);
  }

  async function open(f) {
    if (!isMedia(f)) { toast('영상이나 녹음 파일을 넣어 주세요 (MP4, MOV, WebM, MP3, M4A, WAV)'); return; }
    if (C.url) URL.revokeObjectURL(C.url);
    C.file = f; C.url = URL.createObjectURL(f); C.video = /^video\//.test(f.type) || /\.(mp4|m4v|mov|webm|mkv)$/i.test(f.name);
    const v = $('clVid'); v.src = C.url; v.classList.toggle('audio', !C.video);
    $('clName').textContent = f.name; $('clMeta').textContent = kb(f.size);
    $('clBar').hidden = false; $('clDrop').hidden = true; $('clMain').hidden = false; say('clMsg', '');
    $('clGifTab').hidden = !C.video; if (!C.video && C.sub === 'gif') sub('cut');
    await new Promise(r => { if (v.readyState >= 1) r(); else v.addEventListener('loadedmetadata', r, { once: true }); v.addEventListener('error', r, { once: true }); });
    C.dur = isFinite(v.duration) ? v.duration : 0;
    if (!C.dur) { // 브라우저가 미리보기로 못 여는 형식이면 Mediabunny로 길이를 읽어요
      try { const M = await mb(); const inp = new M.Input({ source: new M.BlobSource(f), formats: M.ALL_FORMATS }); C.dur = await inp.computeDuration(); } catch {}
    }
    C.start = 0; C.end = C.sub === 'gif' ? Math.min(C.dur, 5) : C.dur;
    $('clMeta').textContent = `${fmt(C.dur)}, ${kb(f.size)}`;
    draw(); hint();
  }
  function draw() {
    $('clStart').value = fmt(C.start); $('clEnd').value = fmt(C.end);
    const d = C.dur || 1; $('clSel').style.left = (C.start / d * 100) + '%'; $('clSel').style.width = (Math.max(0, C.end - C.start) / d * 100) + '%';
  }
  function hint() {
    const len = Math.max(0, C.end - C.start);
    if (C.sub === 'gif') {
      const w = +$('clGw').value, fps = +$('clGf').value, n = Math.ceil(len * fps);
      say('clMsg', len > 20 ? 'GIF는 20초까지 만들 수 있어요. 구간을 줄여 주세요.' : `${fmt(len)} 길이, 폭 ${w}px, 장면 ${n}장으로 만들어요.`, len > 20 ? 'err' : '');
    } else say('clMsg', `${fmt(C.start)}부터 ${fmt(C.end)}까지 ${fmt(len)} 길이로 잘라요.`);
  }
  function setT(which, t) {
    t = Math.min(Math.max(0, t), C.dur || 0);
    if (which === 'start') { C.start = t; if (C.end <= C.start) C.end = Math.min(C.dur, C.start + 1); }
    else { C.end = t; if (C.end <= C.start) C.start = Math.max(0, C.end - 1); }
    draw(); hint();
  }
  function sub(s) {
    C.sub = s;
    document.querySelectorAll('#clSubs [data-s]').forEach(b => b.setAttribute('aria-selected', String(b.dataset.s === s)));
    $('clCut').hidden = s !== 'cut'; $('clGif').hidden = s !== 'gif';
    $('clGo').textContent = s === 'gif' ? 'GIF 만들기' : '잘라서 받기';
    if (s === 'gif' && C.end - C.start > 20) { C.end = C.start + 5; draw(); }
    if (C.file) hint();
    if (location.hash !== '#clip-' + s && location.hash.startsWith('#clip')) history.replaceState(null, '', '#clip-' + s);
    placeAll?.();
  }

  // 멈추기: 하는 중에 같은 버튼을 다시 누르면 멈춰요.
  async function run(fn) {
    const btn = $('clGo');
    if (C.busy) { C.busy.stop = true; await C.busy.cancel?.(); btn.disabled = true; btn.textContent = '멈추는 중…'; return; }
    const label = btn.textContent; C.busy = { stop: false }; btn.textContent = '멈추기'; btn.classList.add('stopper');
    try { await fn(C.busy); }
    catch (e) { say('clMsg', C.busy.stop ? '멈췄어요. 만들던 파일은 받지 않았어요.' : e.message, C.busy.stop ? '' : 'err'); console.warn(e); }
    finally { C.busy = null; btn.disabled = false; btn.textContent = label; btn.classList.remove('stopper'); }
  }

  async function cut(job) {
    const M = await mb(); say('clMsg', '자르는 중이에요…');
    const input = new M.Input({ source: new M.BlobSource(C.file), formats: M.ALL_FORMATS });
    const fmtIn = await input.getFormat();
    const webm = /webm|matroska/i.test(fmtIn.name || '') , audioOnly = !(await input.getPrimaryVideoTrack());
    const ext = audioOnly ? (/mp3|mpeg/i.test(fmtIn.name || '') ? 'mp3' : /wav|wave/i.test(fmtIn.name || '') ? 'wav' : /ogg/i.test(fmtIn.name || '') ? 'ogg' : 'm4a') : webm ? 'webm' : 'mp4';
    const make = e => e === 'webm' ? new M.WebMOutputFormat() : e === 'mp3' ? new M.Mp3OutputFormat() : e === 'wav' ? new M.WavOutputFormat() : e === 'ogg' ? new M.OggOutputFormat() : new M.Mp4OutputFormat({ fastStart: 'in-memory' });
    const exact = $('clExact').checked, mute = $('clMute').checked;
    // 소리는 다시 변환하지 않고 옮겨요. 소리 조각 경계에 맞추느라 0.1초 안에서 밀릴 수 있어요(귀로는 느끼기 어려워요).
    const init = async e => {
      const output = new M.Output({ format: make(e), target: new M.BufferTarget() });
      const conv = await M.Conversion.init({ input, output, trim: { start: C.start, end: C.end }, video: { forceTranscode: exact }, audio: mute ? { discard: true } : {}, copy: { shiftTolerance: audioOnly ? Infinity : 0.1 }, showWarnings: false });
      return { output, conv, e };
    };
    let r = await init(ext); if (!r.conv.isValid && audioOnly && ext !== 'm4a') r = await init('m4a');   // MP3를 그대로 못 자르면 M4A로 담아요
    const { output, conv } = r, outExt = r.e;
    job.cancel = () => conv.cancel();
    if (!conv.isValid) throw new Error('이 파일은 이 브라우저에서 자를 수 없어요. 다른 형식(MP4)으로 받은 파일로 해 주세요.');
    conv.onProgress = p => say('clMsg', `자르는 중이에요… ${Math.round(p * 100)}%`);
    await conv.execute();
    const bytes = new Uint8Array(output.target.buffer);
    const name = `${baseName(C.file.name)}_${fmt(C.start).replace(/[:.]/g, '')}-${fmt(C.end).replace(/[:.]/g, '')}.${outExt}`;
    await saveFile(name, bytes);
    say('clMsg', `${fmt(C.end - C.start)} 길이로 잘랐어요 (${kb(bytes.length)}).${outExt !== ext ? ` ${ext.toUpperCase()}로는 그대로 담을 수 없어서 ${outExt.toUpperCase()}로 만들었어요.` : ''}${exact || audioOnly ? '' : ' 다시 변환하지 않아서 일부 플레이어에서는 시작이 조금 앞에서 보일 수 있어요.'}`, 'ok');
  }

  async function gif(job) {
    const len = C.end - C.start; if (len > 20) throw new Error('GIF는 20초까지 만들 수 있어요. 구간을 줄여 주세요.');
    const [M, G] = await Promise.all([mb(), ge()]); say('clMsg', '장면을 뽑는 중이에요…');
    const input = new M.Input({ source: new M.BlobSource(C.file), formats: M.ALL_FORMATS });
    const track = await input.getPrimaryVideoTrack(); if (!track) throw new Error('영상이 없는 파일이라 GIF를 만들 수 없어요.');
    if (!(await track.canDecode())) throw new Error('이 브라우저에서는 이 영상을 풀 수 없어요. 다른 브라우저(Chrome, Edge)에서 해 주세요.');
    const W = +$('clGw').value, fps = +$('clGf').value;
    const w = Math.min(W, track.displayWidth), h = Math.max(2, Math.round(track.displayHeight * w / track.displayWidth));
    const sink = new M.CanvasSink(track, { width: w, height: h, fit: 'fill', poolSize: 2 });
    const times = []; for (let t = C.start; t < C.end - 1e-6; t += 1 / fps) times.push(t);
    const enc = G.GIFEncoder(), delay = Math.round(1000 / fps); let i = 0;
    for await (const wrapped of sink.canvasesAtTimestamps(times)) {
      if (job.stop) throw new Error('stop');
      if (!wrapped) continue;
      const ctx = wrapped.canvas.getContext('2d'), data = ctx.getImageData(0, 0, w, h).data;
      const pal = G.quantize(data, 256, { format: 'rgb444' }), idx = G.applyPalette(data, pal, 'rgb444');
      enc.writeFrame(idx, w, h, { palette: pal, delay });
      if (++i % 5 === 0) { say('clMsg', `GIF를 만드는 중이에요… ${i} / ${times.length}장`); await new Promise(r => setTimeout(r)); }
    }
    enc.finish();
    const bytes = enc.bytes();
    await saveFile(`${baseName(C.file.name)}_${fmt(C.start).replace(/[:.]/g, '')}.gif`, bytes);
    say('clMsg', `장면 ${i}장으로 GIF를 만들었어요 (${kb(bytes.length)}).`, 'ok');
  }

  // 화면 묶기
  dropZone($('clDrop'), $('clFile'), fs => fs[0] && open(fs[0]));
  $('clSwap').addEventListener('change', e => { const f = e.target.files[0]; e.target.value = ''; f && open(f); });
  $('clSubs').addEventListener('click', e => { const b = e.target.closest('[data-s]'); if (b) sub(b.dataset.s); });
  $('clSetS').addEventListener('click', () => setT('start', $('clVid').currentTime));
  $('clSetE').addEventListener('click', () => setT('end', $('clVid').currentTime));
  for (const [id, w] of [['clStart', 'start'], ['clEnd', 'end']]) $(id).addEventListener('change', e => { const t = parseT(e.target.value); if (isFinite(t)) setT(w, t); else draw(); });
  $('clTrack').addEventListener('click', e => { const r = $('clTrack').getBoundingClientRect(); $('clVid').currentTime = (e.clientX - r.left) / r.width * (C.dur || 0); });
  $('clVid').addEventListener('timeupdate', () => { $('clHead').style.left = (($('clVid').currentTime / (C.dur || 1)) * 100) + '%'; });
  ['clGw', 'clGf'].forEach(id => $(id).addEventListener('change', hint));
  $('clGo').addEventListener('click', () => { if (!C.file) { say('clMsg', '먼저 영상이나 녹음 파일을 넣어 주세요.', 'err'); return; } run(C.sub === 'gif' ? gif : cut); });

  window.Clip = { open, show: s => { sub(s === 'gif' ? 'gif' : s === 'cut' ? 'cut' : C.sub); mb().catch(() => {}); }, isMedia };
  const [v0, s0] = (location.hash.slice(1) || '').split(/-(.+)/);
  if (v0 === 'clip') window.Clip.show(s0);
})();
