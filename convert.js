/* 문서를 PDF로: Word, PowerPoint, Excel 문서를 팀 서버의 변환기(LibreOffice)로 PDF로 바꿔요.
   툴킷에서 이 도구만 파일이 서버로 올라가요. 서버는 바꾸는 동안만 파일을 들고 있다가 바로 지워요.
   변환기는 인터넷과 끊긴 따로 된 컨테이너에서 돌아요(server/converter). */
(() => {
  const { $, esc, kb, say, toast, saveFile, baseName, dropZone, placeAll, srvBase, srvHeaders, fetchT, isArtifact } = window.TK;
  const EXT = /\.(docx?|odt|rtf|txt|xlsx?|ods|csv|pptx?|odp)$/i;
  const MAX = 50 * 1024 * 1024;
  const C = { items: [], busy: false, seq: 0, ready: null };
  const isOffice = f => EXT.test(f.name);

  function add(files) {
    const ok = files.filter(isOffice), big = ok.filter(f => f.size > MAX);
    if (ok.length < files.length) toast('Word, PowerPoint, Excel 문서만 넣을 수 있어요');
    if (big.length) toast('50MB보다 큰 문서는 바꿀 수 없어요');
    for (const f of ok.filter(f => f.size <= MAX)) C.items.push({ id: ++C.seq, file: f, st: '', msg: '' });
    render();
  }
  function render() {
    const has = C.items.length > 0;
    $('cvMain').hidden = !has; $('cvDrop').classList.toggle('slim', has);
    $('cvList').innerHTML = C.items.map(it => `<li data-id="${it.id}" class="${it.st}">
      <span class="ficon" data-i="doc"></span>
      <span class="nm"><b>${esc(it.file.name)}</b><span>${it.msg ? esc(it.msg) : kb(it.file.size)}</span></span>
      ${it.st === 'done' ? `<button type="button" class="btn ghost sm" data-again="${it.id}">다시 받기</button>` : it.st === 'run' ? '<span class="spin" aria-label="바꾸는 중"></span>'
        : `<button type="button" class="x" data-rm="${it.id}" aria-label="${esc(it.file.name)} 빼기"${C.busy ? ' disabled' : ''}>×</button>`}
    </li>`).join('');
    window.TK.fillIcons?.($('cvList'));
    const todo = C.items.filter(it => it.st !== 'done').length;
    $('cvGo').disabled = C.busy || !todo;
    $('cvGo').textContent = C.busy ? 'PDF로 바꾸는 중…' : todo > 1 ? `${todo}개를 PDF로 바꾸기` : 'PDF로 바꾸기';
    placeAll?.();
  }
  $('cvList').addEventListener('click', e => {
    const rm = e.target.closest('[data-rm]'), ag = e.target.closest('[data-again]');
    if (rm && !C.busy) { C.items = C.items.filter(it => it.id !== +rm.dataset.rm); render(); }
    if (ag) { const it = C.items.find(x => x.id === +ag.dataset.again); it?.pdf && saveFile(it.out, it.pdf, true); }
  });
  dropZone($('cvDrop'), $('cvFile'), add);

  // 서버가 문서 변환을 받을 수 있는지 미리 봐요.
  async function check() {
    const base = srvBase();
    if (!base) {
      C.ready = false;
      say('cvSrv', isArtifact() ? '이 미리보기에서는 서버에 연결할 수 없어요. 팀에서 쓰는 툴킷 주소에서 열면 바꿀 수 있어요.' : '연결할 서버를 찾지 못했어요. 팀에서 쓰는 툴킷 주소에서 열어 주세요.', 'err');
      return false;
    }
    try {
      const r = await fetchT(base + '/api/health', { headers: srvHeaders() }, 4000);
      const j = r.ok ? await r.json() : {};
      if (j.code_ok === false || r.status === 401) { C.ready = false; say('cvSrv', '접속 코드가 필요해요. 관리자에게 받은 코드를 서버 연결 화면에 넣어 주세요.', 'err'); return false; }
      if (!j.convert) { C.ready = false; say('cvSrv', '팀 서버에 문서 변환기가 아직 켜져 있지 않아요. 관리자에게 알려 주세요.', 'err'); return false; }
      C.ready = true; say('cvSrv', ''); return true;
    } catch (e) {
      C.ready = false;
      say('cvSrv', e.login ? '로그인이 끝났어요. 페이지를 새로 고쳐 다시 로그인해 주세요.' : '팀 서버에 연결하지 못했어요. 잠시 뒤 다시 해 보고, 계속되면 관리자에게 알려 주세요.', 'err');
      return false;
    }
  }

  async function one(it) {
    const r = await fetchT(`${srvBase()}/api/convert?name=${encodeURIComponent(it.file.name)}`,
      { method: 'POST', headers: { ...srvHeaders(), 'Content-Type': 'application/octet-stream' }, body: it.file }, 120000);
    if (!r.ok) {
      let m = ''; try { m = (await r.json()).detail; } catch {}
      if (r.status === 401) m = '접속 코드가 맞지 않아요. 서버 연결 화면에서 코드를 다시 넣어 주세요.';
      throw new Error(m || '이 문서는 바꾸지 못했어요. 잠시 뒤 다시 해 보고, 계속되면 관리자에게 알려 주세요.');
    }
    return new Uint8Array(await r.arrayBuffer());
  }
  $('cvGo').addEventListener('click', async () => {
    if (C.busy) return;
    if (!(await check())) return;
    C.busy = true; let done = 0, bad = 0;
    for (const it of C.items.filter(x => x.st !== 'done')) {
      it.st = 'run'; it.msg = '팀 서버에서 PDF로 바꾸는 중이에요…'; render();
      try {
        it.pdf = await one(it); it.out = baseName(it.file.name) + '.pdf';
        it.st = 'done'; it.msg = `PDF로 바꿨어요 (${kb(it.pdf.length)})`; done++;
        await saveFile(it.out, it.pdf);
      } catch (e) {
        it.st = 'err'; it.msg = e.name === 'AbortError' ? '시간이 너무 오래 걸려서 멈췄어요. 문서를 나눠서 올려 주세요.' : e.message; bad++;
        if (e.login) { C.busy = false; render(); say('cvMsg', e.message, 'err'); return; }
      }
      render();
    }
    C.busy = false; render();
    say('cvMsg', bad ? `${done}개는 바꿨고, ${bad}개는 바꾸지 못했어요. 이유는 문서 이름 아래에 있어요.` : `${done}개를 PDF로 바꿔 받았어요. 서버에서는 지웠어요.`, bad ? 'err' : 'ok');
  });

  window.Conv = {
    isOffice,
    async open(files) { C.items = C.items.filter(it => it.st !== 'done'); add([].concat(files)); },
    show() { render(); check(); }
  };
  render();
  if ((location.hash.slice(1) || '') === 'convert') window.Conv.show();
})();
