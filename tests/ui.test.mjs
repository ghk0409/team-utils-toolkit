// 실제 서버(보안 정책 켬)로 띄운 화면 점검. 눈에 보이는지까지 확인해요.
import fs from 'fs';
import path from 'path';
import { BASE, OUT, sleep, checker, browser, page, lastFile, waitText } from './lib.mjs';
const { ok, done } = checker('화면');
const b = await browser();
const pages = [];
const open = async (hash, opt) => { const pg = await page(b, opt); pages.push(pg); await pg.goto(BASE + hash, { waitUntil: 'networkidle0' }); await sleep(300); return pg; };
// 받은 ZIP(압축하지 않은 것) 안의 파일 이름과 바이트
const unzip = u8 => { const out = [], dv = new DataView(u8.buffer, u8.byteOffset); let i = 0;
  while (i + 30 <= u8.length && dv.getUint32(i, true) === 0x04034b50) { const sz = dv.getUint32(i + 18, true), nl = dv.getUint16(i + 26, true), xl = dv.getUint16(i + 28, true);
    const name = new TextDecoder().decode(u8.subarray(i + 30, i + 30 + nl)), s0 = i + 30 + nl + xl; out.push({ name, bytes: u8.subarray(s0, s0 + sz) }); i = s0 + sz; } return out; };
const inkOf = (pg, sel) => pg.$eval(sel, c => { if (c.hidden || !c.width) return 0; const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 0; i < d.length; i += 4) if (d[i] < 160 && d[i + 3] > 0) n++; return n; });

try {
  // 첫 화면: 글꼴과 라이브러리가 툴킷 안에서 오고, 바깥으로 나가는 요청이 없어요.
  let pg = await open('');
  ok(await pg.evaluate(() => getComputedStyle(document.body).fontFamily.includes('Pretendard')) && await pg.evaluate(() => [...document.fonts].some(f => /Pretendard/.test(f.family) && f.status === 'loaded')), '첫 화면: Pretendard 글꼴이 툴킷에서 와요');
  ok(await pg.evaluate(() => !!window.PDFLib), '첫 화면: pdf-lib가 있어요');
  ok(await pg.evaluate(() => document.querySelectorAll('.scn').length >= 4), '첫 화면: 장면이 보여요');
  await pg.evaluate(() => document.getElementById('allOpen').click()); await sleep(300);
  const all = await pg.$eval('#allBody', e => e.innerText);
  ok(/한글 문서를 올리면[\s\S]*개인정보 가리기/.test(all), '모든 도구: 한글 문서 묶음에 개인정보 가리기가 있어요');

  // 쪽 정리: 쪽 그림이 그려져요(PDF.js와 worker).
  pg = await open('#pdf-pages');
  await (await pg.$('#docFile')).uploadFile(path.join(OUT, 'three.pdf')); await sleep(2500);
  ok(await pg.evaluate(() => [...document.querySelectorAll('.tbox canvas')].filter(c => c.offsetParent && c.width > 100 && c.getContext('2d').getImageData(0, 0, c.width, c.height).data.some((v, i) => i % 4 === 0 && v < 120)).length === 3), '쪽 정리: 쪽 그림 3장이 화면에 보여요');

  // QR: 코드가 화면에 그려져요.
  pg = await open('#qr');
  await pg.type('#qrText', 'https://example.com/check'); await sleep(1500);
  ok(await inkOf(pg, '#qrCv') > 200 && await pg.$eval('#qrCv', c => c.getBoundingClientRect().width > 50), 'QR: 코드가 보여요');

  // 워터마크: 각도를 적으면 미리보기가 그 각도로 바뀌고, 받은 파일과 미리보기가 같아요(누운 쪽 포함).
  pg = await open('#stamp-mark');
  await (await pg.$('#smFile')).uploadFile(path.join(OUT, 'three.pdf')); await sleep(2500);
  await pg.click('#smDeg', { clickCount: 3 }); await pg.keyboard.type('30'); await sleep(900);
  ok(await pg.$eval('#smKnob', k => k.getAttribute('aria-valuenow')) === '30', '워터마크: 각도 30을 적으면 손잡이도 30');
  await pg.click('#smGo'); await sleep(2500);
  const wm = await lastFile(pg, /\.pdf$/);
  for (let i = 0; i < 3; i++) {
    if (i) await pg.click('#smNext'); await sleep(1200);
    const d = await pg.evaluate(async (bytes, i) => {
      const L = await TK.pdfjs(), pdf = await L.getDocument({ data: new Uint8Array(bytes) }).promise, cv = document.getElementById('smCv');
      const r = await TK.renderPage(pdf, i, Math.min(440, document.getElementById('smPv').clientWidth || 440));
      if (cv.width !== r.cv.width || cv.height !== r.cv.height) return 999;
      const a = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data, c = r.cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data;
      let s = 0; for (let k = 0; k < a.length; k += 4) s += Math.abs(a[k] - c[k]) + Math.abs(a[k + 1] - c[k + 1]) + Math.abs(a[k + 2] - c[k + 2]); return s / (a.length / 4);
    }, [...wm.bytes], i);
    ok(d < 1, `워터마크: ${i + 1}쪽 미리보기와 받은 파일이 같아요 (차이 ${d.toFixed(3)})`);
  }

  // PDF 가리기: 찾은 번호를 지우고(MuPDF), 받은 파일에서 글자가 사라져요.
  pg = await open('#redact');
  await (await pg.$('#rdFile')).uploadFile(path.join(OUT, 'pii.pdf')); await sleep(2000);
  await pg.click('#rdFindGo'); await sleep(2500);
  ok(await pg.$$eval('.rdbox.auto', l => l.length) === 8, 'PDF 가리기: 전화번호 4개, 이메일, 카드, 사업자등록번호, 계좌번호를 칠해요(날짜·금액·문서 번호는 빼요)');
  ok(await pg.$eval('#rdGo', e => e.disabled), 'PDF 가리기: 확인 표시 전에는 못 받아요');
  await pg.click('#rdCheck'); await pg.evaluate(() => document.getElementById('rdGo').click());
  ok(/가렸어요/.test(await waitText(pg, '#rdMsg', /가렸어요|err/, 90000)), 'PDF 가리기: 받았어요');
  const rd = await lastFile(pg, /\.pdf$/);
  const txt = await pg.evaluate(async bytes => { const L = await TK.pdfjs(), pdf = await L.getDocument({ data: new Uint8Array(bytes) }).promise, t = await (await pdf.getPage(1)).getTextContent(); return t.items.map(i => i.str).join(' '); }, [...rd.bytes]);
  ok(!['1588-1234', '(031)', '9876', 'example.com', '01012345678', '4111', '124-81', '123456-01'].some(t => txt.includes(t)) && /2026-1234-0001/.test(txt) && /2026\.12\.29/.test(txt), 'PDF 가리기: 받은 파일에서 칠한 글자는 없고 나머지는 남아요 ' + JSON.stringify(txt.slice(0, 160)));

  // 한글 문서 가리기
  pg = await open('#redact');
  await (await pg.$('#rdFile')).uploadFile(path.join(OUT, 'pii.hwpx'));
  await pg.waitForFunction(() => document.querySelectorAll('#rxDoc .rxp').length > 5, { timeout: 20000 }); await sleep(300);
  ok(await pg.$eval('#rxMain', e => !e.hidden) && await pg.$eval('#rdMain', e => e.hidden), '한글 문서: 같은 화면에서 한글 쪽이 보여요');
  ok(await pg.evaluate(() => { const m = document.querySelector('#rxDoc mark.on'); if (!m) return false; const s = getComputedStyle(m); return s.backgroundColor !== s.color && m.getBoundingClientRect().height > 10; }), '한글 문서: 찾은 곳이 까맣게 보여요');
  await pg.evaluate(() => [...document.querySelectorAll('#rxDoc mark')].find(m => m.textContent === '031-111-2222').click()); await sleep(200);
  ok(await pg.evaluate(() => [...document.querySelectorAll('#rxDoc mark')].find(m => m.textContent === '031-111-2222').classList.contains('off')), '한글 문서: 눌러서 뺄 수 있어요');
  await pg.evaluate(() => { const p = [...document.querySelectorAll('#rxDoc .rxp')].find(p => p.textContent.includes('9999-8888')), t = p.querySelector('.tx').firstChild, r = document.createRange(); r.setStart(t, t.data.indexOf('010-')); r.setEnd(t, t.data.indexOf('8888') + 4); getSelection().removeAllRanges(); getSelection().addRange(r); });
  await sleep(200); await pg.click('#rxAddSel'); await sleep(300);
  ok(await pg.evaluate(() => [...document.querySelectorAll('#rxDoc mark.on')].some(m => m.textContent.includes('9999-8888'))), '한글 문서: 끌어 고른 글을 더해요');
  ok(await pg.$eval('#rxGo', e => e.disabled), '한글 문서: 확인 표시 전에는 못 받아요');
  await pg.click('#rxCheck'); await pg.click('#rxGo');
  await pg.waitForFunction(() => !document.getElementById('rxReport').hidden, { timeout: 30000 });
  ok(/남지 않았어요/.test(await pg.$eval('#rxReport', e => e.innerText)), '한글 문서: 다시 열어 확인한 결과를 보여 줘요');
  const hx = await lastFile(pg, /\.hwpx$/);
  ok(hx && hx.name === 'pii_가림.hwpx', '한글 문서: pii_가림.hwpx로 받아요');
  await (await pg.$('#rdSwap')).uploadFile(path.join(OUT, 'old.hwp')); await sleep(800);
  ok(/HWPX/.test(await pg.$eval('#rxFindMsg', e => e.textContent)), '한글 문서: 예전 .hwp는 HWPX로 저장하라고 알려 줘요');

  // Word 문서 가리기: 같은 화면, 받은 파일은 .docx
  pg = await open('#redact');
  await (await pg.$('#rdFile')).uploadFile(path.join(OUT, 'pii.docx'));
  await pg.waitForFunction(() => document.querySelectorAll('#rxDoc .rxp').length > 5, { timeout: 20000 }); await sleep(300);
  ok(/Word 문서/.test(await pg.$eval('#rdMeta', e => e.textContent)) && await pg.$eval('#rxMain', e => !e.hidden), 'Word 문서: 같은 화면에서 열려요');
  ok(await pg.evaluate(() => ['123456-01-123456', '4111-1111-1111-1111', '124-81-00998'].every(t => [...document.querySelectorAll('#rxDoc mark.on')].some(m => m.textContent === t))), 'Word 문서: 계좌·카드·사업자등록번호가 까맣게 보여요');
  ok(await pg.evaluate(() => [...document.querySelectorAll('#rxDoc .rxpl')].map(e => e.textContent).join(',')).then(t => /머리말/.test(t) && /각주/.test(t) && /메모/.test(t)), 'Word 문서: 머리말, 각주, 메모가 표시돼요');
  await pg.click('#rxCheck'); await pg.click('#rxGo');
  await pg.waitForFunction(() => !document.getElementById('rxReport').hidden, { timeout: 30000 });
  ok(/남지 않았어요/.test(await pg.$eval('#rxReport', e => e.innerText)), 'Word 문서: 다시 열어 확인했어요');
  const dx = await lastFile(pg, /\.docx$/);
  ok(dx && dx.name === 'pii_가림.docx', 'Word 문서: pii_가림.docx로 받아요');
  await (await pg.$('#rdSwap')).uploadFile(path.join(OUT, 'old.doc')); await sleep(800);
  ok(/\.docx/.test(await pg.$eval('#rxFindMsg', e => e.textContent)), 'Word 문서: 예전 .doc는 .docx로 저장하라고 알려 줘요');

  // 여러 파일 한 번에: 쪽 번호
  pg = await open('#stamp-num');
  await (await pg.$('#smFile')).uploadFile(path.join(OUT, 'three.pdf'), path.join(OUT, 'pii.pdf'));
  await pg.waitForFunction(() => document.querySelectorAll('#smBatch li').length === 2 && !document.getElementById('smMain').hidden, { timeout: 15000 }); await sleep(400);
  ok(await pg.$eval('#smGo', e => e.textContent) === '2개 파일에 쪽 번호 넣어 받기', '여러 파일: 쪽 번호 버튼이 파일 수를 알려 줘요');
  await pg.click('#smGo'); await waitText(pg, '#smMsg', /ZIP으로 받았어요/);
  let z = await lastFile(pg, /\.zip$/), zs = z ? unzip(z.bytes) : [];
  ok(z && z.name === '쪽번호_2개.zip' && zs.map(f => f.name).join() === 'three_쪽번호.pdf,pii_쪽번호.pdf' && zs.every(f => /^%PDF/.test(new TextDecoder().decode(f.bytes.subarray(0, 4)))), `여러 파일: 두 PDF를 ZIP 하나로 받아요 ${z?.name} ${zs.map(f => f.name)}`);
  ok(await pg.$$eval('#smBatch li.bq-done', l => l.length) === 2, '여러 파일: 목록에 둘 다 넣었다고 나와요');
  // 고른 쪽이 없는 파일은 이유와 함께 빼요
  await pg.select('#smScope', 'range'); await pg.$eval('#smRange', e => { e.value = '2-3'; e.dispatchEvent(new Event('input')); });
  await pg.click('#smGo'); await waitText(pg, '#smMsg', /하지 못해서/);
  ok(await pg.$$eval('#smBatch li.bq-err', l => l.length) === 1 && /1개는 하지 못해서/.test(await pg.$eval('#smMsg', e => e.textContent)), '여러 파일: 쪽이 모자란 파일은 빼고 이유를 보여 줘요');

  // 여러 파일 한 번에: 용량 줄이기
  pg = await open('#compress');
  await (await pg.$('#cpFile')).uploadFile(path.join(OUT, 'photo.pdf'), path.join(OUT, 'three.pdf'));
  await pg.waitForFunction(() => document.querySelectorAll('#cpBatch li').length === 2 && !document.getElementById('cpMain').hidden, { timeout: 15000 });
  await pg.click('#cpGo'); await waitText(pg, '#cpMsg', /ZIP으로 받았어요|받을 파일이 없어요/, 90000);
  z = await lastFile(pg, /\.zip$/); zs = z ? unzip(z.bytes) : [];
  ok(zs.length === 1 && zs[0].name === 'photo_줄임.pdf' && zs[0].bytes.length < fs.statSync(path.join(OUT, 'photo.pdf')).size / 2, `여러 파일: 사진 PDF는 줄이고 ${zs.map(f => f.name + ' ' + f.bytes.length)}`);
  ok(/줄일 사진이 거의 없어서/.test(await pg.$eval('#cpBatch', e => e.textContent)), '여러 파일: 줄일 게 없는 파일은 빼고 알려 줘요');

  // 여러 파일 한 번에: 가리기는 파일마다 확인해야 모아져요
  pg = await open('#redact');
  await (await pg.$('#rdFile')).uploadFile(path.join(OUT, 'pii.pdf'), path.join(OUT, 'pii.hwpx'), path.join(OUT, 'pii.docx'));
  await pg.waitForFunction(() => document.querySelectorAll('#rdBatch li').length === 3 && document.querySelectorAll('.rdbox.auto').length > 0, { timeout: 30000 }); await sleep(500);
  ok(await pg.$$eval('.rdbox.auto', l => l.length) === 8, '가리기 여러 파일: 첫 PDF를 같은 설정으로 바로 찾아 칠해요');
  ok(await pg.$eval('#rdGo', e => e.disabled && e.textContent === '가려서 모아 두기'), '가리기 여러 파일: 확인 표시 전에는 모을 수 없어요');
  await pg.click('#rdCheck'); await pg.click('#rdGo'); await waitText(pg, '#rdMsg', /모아 뒀어요/, 60000);
  ok(!(await lastFile(pg, /_가림\.pdf$/)) && await pg.$('#rdBatch [data-bq=next]') && await pg.$eval('#rdBatch [data-bq=zip]', e => e.textContent === '1개를 ZIP으로 받기'), '가리기 여러 파일: 바로 받지 않고 모아 두고, 확인한 1개만 ZIP에 들어가요');
  await pg.click('#rdBatch [data-bq=next]');
  await pg.waitForFunction(() => !document.getElementById('rxMain').hidden && document.querySelectorAll('#rxDoc mark.on').length > 0, { timeout: 20000 }); await sleep(300);
  ok(await pg.$eval('#rxCheck', e => !e.checked) && await pg.$eval('#rxGo', e => e.disabled), '가리기 여러 파일: 다음 파일은 다시 확인해야 해요');
  await pg.click('#rxCheck'); await pg.click('#rxGo'); await waitText(pg, '#rxMsg', /모아 뒀어요/, 30000);
  await pg.click('#rdBatch [data-bq=next]');
  await pg.waitForFunction(() => /Word/.test(document.getElementById('rdMeta').textContent) && document.querySelectorAll('#rxDoc mark.on').length > 0, { timeout: 20000 }); await sleep(300);
  await pg.click('#rxCheck'); await pg.click('#rxGo'); await waitText(pg, '#rxMsg', /모든 파일을 했으니/, 30000);
  await pg.click('#rdBatch [data-bq=zip]'); await sleep(800);
  z = await lastFile(pg, /\.zip$/); zs = z ? unzip(z.bytes) : [];
  ok(z && z.name === '가림_3개.zip' && zs.map(f => f.name).join() === 'pii_가림.pdf,pii_가림.hwpx,pii_가림.docx', `가리기 여러 파일: 세 파일을 ZIP 하나로 받아요 ${zs.map(f => f.name)}`);
  ok(zs.length === 3 && !new TextDecoder('latin1').decode(zs[0].bytes).includes('4111'), '가리기 여러 파일: ZIP 안의 PDF에도 가린 번호가 없어요');

  // 가리는 중에는 다른 파일을 열 수 없어요(결과가 다른 파일에 섞이지 않게)
  pg = await open('#redact');
  await (await pg.$('#rdFile')).uploadFile(path.join(OUT, 'pii.pdf'), path.join(OUT, 'pii.hwpx'));
  await pg.waitForFunction(() => document.querySelectorAll('.rdbox.auto').length > 0, { timeout: 30000 }); await sleep(500);
  await pg.click('#rdCheck');
  await pg.evaluate(() => { document.getElementById('rdGo').click(); document.querySelector('#rdBatch [data-bq=open]')?.click(); document.getElementById('rdSwap').disabled || null; });
  await waitText(pg, '#rdMsg', /모아 뒀어요|가렸어요|받지/, 60000); await sleep(1500);
  const st1 = await pg.evaluate(() => ({ li: [...document.querySelectorAll('#rdBatch li')].map(l => l.className), name: document.getElementById('rdName').textContent }));
  ok(st1.li[0] === 'bq-done' && st1.li[1] !== 'bq-done' && st1.name === 'pii.pdf', `가리기 여러 파일: 가리는 중에 다른 파일을 눌러도 결과가 섞이지 않아요 ${JSON.stringify(st1)}`);

  // 열 수 없는 한글·Word 파일은 목록에서 빼고 다음 파일을 열어요
  pg = await open('#redact');
  await (await pg.$('#rdFile')).uploadFile(path.join(OUT, 'old.hwp'), path.join(OUT, 'old.doc'), path.join(OUT, 'pii.pdf'));
  await sleep(4000);
  const st2 = await pg.evaluate(() => ({ li: [...document.querySelectorAll('#rdBatch li')].map(l => l.className + ':' + l.querySelector('.bqnm span').textContent), name: document.getElementById('rdName').textContent }));
  ok(/^bq-bad:.*hwpx/i.test(st2.li[0]) && /^bq-bad:.*docx/i.test(st2.li[1]) && st2.name === 'pii.pdf', `가리기 여러 파일: 예전 .hwp, .doc는 이유와 함께 빼고 다음 파일을 열어요 ${JSON.stringify(st2)}`);

  // 쪽 번호: 설정을 바꾸면 앞서 만든 결과를 지워요
  pg = await open('#stamp-num');
  await (await pg.$('#smFile')).uploadFile(path.join(OUT, 'three.pdf'), path.join(OUT, 'pii.pdf'));
  await pg.waitForFunction(() => document.querySelectorAll('#smBatch li').length === 2, { timeout: 15000 }); await sleep(400);
  await pg.click('#smGo'); await waitText(pg, '#smMsg', /ZIP으로 받았어요/);
  await pg.select('#smFmt', 'of'); await sleep(400);
  ok(!(await pg.$('#smBatch [data-bq=zip]')) && await pg.$$eval('#smBatch li.bq-done', l => l.length) === 0, '여러 파일: 설정을 바꾸면 예전 설정으로 만든 결과는 지워요');

  // 첫 화면: 올린 파일로 못 쓰는 바로 가기 알약은 흐리고 눌리지 않아요
  pg = await open('#home');
  const pill = (name) => pg.$$eval('#jump a', (l, n) => { const a = l.find(x => x.textContent === n); return a && { dim: a.classList.contains('dim'), dis: a.getAttribute('aria-disabled'), tab: a.getAttribute('tabindex'), title: a.title, label: a.getAttribute('aria-label') }; }, name);
  ok(await pg.$$eval('#jump a.dim, #jump a[aria-disabled]', l => l.length) === 0, '첫 화면: 아무것도 안 올렸을 때는 모든 알약이 눌려요');
  ok(await pg.$eval('#urlForm button', e => e.textContent) === '불러오기' && /끌어다 놓아도/.test(await pg.$eval('#tray .fine', e => e.textContent)), '첫 화면: 유튜브 칸 버튼은 "불러오기", 끌어다 놓기 안내');
  await (await pg.$('#homeFile')).uploadFile(path.join(OUT, 'three.pdf')); await sleep(2500);
  ok(await pg.$eval('#held .hh', e => e.textContent) === '올린 파일' && /파일 추가/.test(await pg.$eval('#held .addmore', e => e.textContent)) && await pg.$eval('#clearDesk', e => e.textContent) === '모두 지우기', '첫 화면: "올린 파일", "파일 추가", "모두 지우기"');
  let v = await pill('소리 받기');
  ok(v && v.dim && v.dis === 'true' && v.tab === '-1' && /유튜브 주소/.test(v.title) && /유튜브 주소/.test(v.label), `첫 화면: PDF만 올리면 소리 받기 알약은 흐리고 눌리지 않고, 이유가 나와요 ${JSON.stringify(v)}`);
  const y0 = await pg.evaluate(() => scrollY);
  await pg.evaluate(() => scrollTo(0, 0)); await sleep(300);
  await pg.$$eval('#jump a', l => l.find(x => x.textContent === '소리 받기').click()); await sleep(1200);
  ok(await pg.evaluate(() => scrollY) < 50, '첫 화면: 흐린 알약을 눌러도 장면으로 가지 않아요');
  ok(!(await pill('합치기')).dim && !(await pill('문서 비교')).dim && !(await pill('QR 코드')).dim && !(await pill('나누기')).dim, '첫 화면: 합치기, 문서 비교(파일 하나 더), QR 코드, 나누기는 그대로 눌려요');
  ok(await pg.$$eval('.s-need', l => l.some(e => /1개 더 올리면 바로 합칠 수 있어요/.test(e.textContent))), '첫 화면: 합치기 안내가 몇 개 더 올리면 되는지 알려 줘요');
  const tabbable = await pg.$$eval('#jump a', l => l.filter(a => a.tabIndex >= 0).map(a => a.textContent));
  ok(!tabbable.includes('소리 받기') && tabbable.includes('나누기'), '첫 화면: 흐린 알약은 키보드(Tab)로도 가지 않아요');
  await pg.type('#homeUrl', 'https://www.youtube.com/watch?v=dQw4w9WgXcQ'); await pg.click('#urlForm button');
  // 넣은 뒤 맞는 장면으로 내려가는 움직임이 끝날 때까지 기다려요(움직이는 중에 누르면 다른 곳이 눌려요).
  const settle = async () => { let y = -1; for (let i = 0; i < 40; i++) { await sleep(150); const n = await pg.evaluate(() => scrollY); if (n === y) break; y = n; } };
  await sleep(900); await settle();
  v = await pill('소리 받기');
  ok(v && !v.dim && !v.dis && !v.tab, '첫 화면: 유튜브 주소를 넣으면 소리 받기 알약이 바로 다시 눌려요');
  ok(/올린 파일 2개/.test(await pg.$eval('#carryTxt', e => e.textContent)) && /^올린 파일:/.test(await pg.$eval('#carry', e => e.getAttribute('aria-label'))), '위쪽 막대: "올린 파일 2개"');
  await pg.$eval('#clearDesk', e => e.click()); await sleep(500);
  ok(await pg.$$eval('#jump a.dim, #jump a[aria-disabled]', l => l.length) === 0, '첫 화면: 모두 지우면 알약이 다시 모두 눌려요');
  ok(await pg.$eval('#held', e => e.hidden), '첫 화면: 모두 지우면 올린 파일 칸이 사라져요');

  // 의견 보내기: 서버에만 쌓이고, 올린 파일 이름은 보내지 않아요
  {
    const FB = path.join(OUT, 'fb', 'feedback.jsonl'), before = fs.existsSync(FB) ? fs.readFileSync(FB, 'utf8').split('\n').filter(Boolean).length : 0;
    pg = await open('#home');
    await (await pg.$('#homeFile')).uploadFile(path.join(OUT, 'pii.pdf')); await sleep(1500);
    await pg.click('#fbOpen'); await sleep(300);
    ok(await pg.$eval('#fbDlg', d => d.open) && /보낸 사람\(이름, 이메일, 접속한 곳\)이 남지 않아요/.test(await pg.$eval('#fbDlg', d => d.textContent)) && await pg.$eval('#fbSend', b => b.disabled), '의견: 창이 열리고 보낸 사람이 남지 않는다고 알려 줘요, 빈 글은 못 보내요');
    await pg.type('#fbText', '시험 의견: 합치기가 좋아요');
    ok(await pg.$eval('#fbCount', e => e.textContent) === '15 / 1000자' && await pg.$eval('#fbSend', b => !b.disabled), '의견: 글자 수를 세요');
    // 서버에 닿지 않을 때
    await pg.setRequestInterception(true);
    const block = r => r.url().includes('/api/feedback') ? r.abort('connectionrefused') : r.continue(); pg.on('request', block);
    await pg.click('#fbSend'); await waitText(pg, '#fbMsg', /닿지 않아/, 15000);
    ok(/닿지 않아/.test(await pg.$eval('#fbMsg', e => e.textContent)) && await pg.$eval('#fbText', e => e.value) === '시험 의견: 합치기가 좋아요' && await pg.$eval('#fbDlg', d => d.open), '의견: 서버에 닿지 않으면 알려 주고 적은 글은 그대로 둬요');
    pg.off('request', block); await pg.setRequestInterception(false);
    pg.log.errors = pg.log.errors.filter(t => !/ERR_CONNECTION_REFUSED/.test(t));   // 일부러 끊은 요청이에요
    await pg.click('#fbSend'); await sleep(1500);
    const sent = !(await pg.$eval('#fbDlg', d => d.open));
    if (fs.existsSync(path.dirname(FB))) {
      const rows = fs.readFileSync(FB, 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l));
      const mine = rows.filter(x => x.text === '시험 의견: 합치기가 좋아요');
      ok(sent && rows.length === before + 1 && mine.length >= 1 && mine.every(x => Object.keys(x).sort().join() === 'date,page,text') && !fs.readFileSync(FB, 'utf8').includes('pii.pdf'), `의견: 서버에 쌓이고 올린 파일 이름이나 보낸 사람은 들어가지 않아요 ${JSON.stringify(mine[0])}`);
    } else ok(sent || /설정되지 않았어요/.test(await pg.$eval('#fbMsg', e => e.textContent)), '의견: 보내기를 눌렀어요(이 서버는 의견 폴더가 없어요)');
  }

  // PDF 암호 걸기: AES-256으로 걸리고, 암호는 화면 밖으로 나가지 않아요
  {
    const mupdf = await import(path.join(path.dirname(new URL(import.meta.url).pathname), '..', 'vendor/mupdf-1.28.6/mupdf.js'));
    const opens = (b, pw) => { const d = mupdf.Document.openDocument(b, 'application/pdf'); const need = d.needsPassword(); const r = pw == null ? 0 : d.authenticatePassword(pw); const n = need && !r ? 0 : d.countPages(); d.destroy?.(); return { need, r, n }; };
    const PW = 'Team#유틸2027';
    let leaked = false;
    pg = await open('#lock');
    pg.on('request', r => { const b = (r.postData() || '') + r.url(); if (b.includes(PW) || b.includes(encodeURIComponent(PW))) leaked = true; });
    await (await pg.$('#lkFile')).uploadFile(path.join(OUT, 'three.pdf')); await sleep(1200);
    ok(await pg.$eval('#lkMain', e => !e.hidden && e.getBoundingClientRect().height > 0) && await pg.$eval('#lkGo', b => b.disabled), '암호 걸기: 파일을 넣으면 암호 칸이 보이고, 암호 전에는 버튼이 꺼져 있어요');
    const note = async () => pg.$eval('#lkPwNote', e => e.className + '|' + e.textContent);
    await pg.type('#lkPw', 'ab1'); ok(/err\|.*4자/.test(await note()), '암호 걸기: 너무 짧은 암호는 이유를 보여 줘요');
    await pg.$eval('#lkPw', e => { e.value = ''; }); await pg.type('#lkPw', 'ab,cd12'); ok(/err\|.*쉼표/.test(await note()), '암호 걸기: 쉼표가 든 암호는 막아요');
    await pg.$eval('#lkPw', e => { e.value = ''; }); await pg.type('#lkPw', PW); await pg.type('#lkPw2', PW + 'x');
    ok(/두 암호가 달라요/.test(await pg.$eval('#lkPw2Note', e => e.textContent)) && /한\/영/.test(await note()) && await pg.$eval('#lkGo', b => b.disabled), '암호 걸기: 두 암호가 다르면 막고, 한글 암호에는 안내를 보여 줘요');
    await pg.$eval('#lkPw2', e => { e.value = ''; }); await pg.type('#lkPw2', PW);
    ok(await pg.$eval('#lkGo', b => b.disabled), '암호 걸기: 잊으면 열 수 없다는 안내를 확인하기 전에는 받지 않아요');
    await pg.click('#lkOk'); ok(await pg.$eval('#lkGo', b => !b.disabled), '암호 걸기: 확인하면 버튼이 켜져요');
    await pg.click('#lkGo'); await waitText(pg, '#lkMsg', /ok\||err\|/, 60000);
    const msg = await pg.$eval('#lkMsg', e => e.className + '|' + e.textContent);
    let f = await lastFile(pg, /_암호\.pdf$/);
    const a = f && opens(f.bytes), b = f && opens(f.bytes, PW), c = f && opens(f.bytes, PW.slice(0, -1));
    ok(/ok\|/.test(msg) && f?.name === 'three_암호.pdf' && a.need && !a.n && b.r && b.n === 3 && !c.r && /\/V 5/.test(Buffer.from(f.bytes).toString('latin1')), `암호 걸기: 받은 파일은 암호 없이는 안 열리고 넣은 암호로만 열려요(AES-256) ${msg}`);
    ok(await pg.$eval('#lkPw', e => e.value === '') && await pg.$eval('#lkPw2', e => e.value === '') && await pg.evaluate(p => !JSON.stringify({ ...localStorage, ...sessionStorage }).includes(p), PW), '암호 걸기: 받은 뒤에는 암호 칸을 비우고 어디에도 저장하지 않아요');
    ok(await pg.$eval('#lkGo', b => b.disabled && b.textContent.trim() === '암호 걸어 받기'), '암호 걸기: 받은 뒤 칸이 비면 버튼도 꺼져요(빈 칸인데 버튼만 켜져 있지 않아요)');
    // 여러 파일: 같은 암호로 모두 걸어 ZIP으로
    await (await pg.$('#lkSwap')).uploadFile(path.join(OUT, 'three.pdf'), path.join(OUT, 'pii.pdf')); await sleep(1500);
    await pg.type('#lkPw', 'batch-pass-9'); await pg.type('#lkPw2', 'batch-pass-9');
    if (!(await pg.$eval('#lkOk', e => e.checked))) await pg.click('#lkOk');
    await pg.click('#lkGo'); await waitText(pg, '#lkMsg', /ok\||err\|/, 60000);
    const z = await lastFile(pg, /암호PDF_2개\.zip$/);
    let zipOk = false;
    if (z) {
      const zlib = await import('zlib'); const B = Buffer.from(z.bytes); const ents = [];
      for (let i = 0; i + 30 < B.length; ) {
        if (B.readUInt32LE(i) !== 0x04034b50) break;
        const meth = B.readUInt16LE(i + 8), cs = B.readUInt32LE(i + 18), nl = B.readUInt16LE(i + 26), xl = B.readUInt16LE(i + 28), st = i + 30 + nl + xl, raw = B.subarray(st, st + cs);
        ents.push(meth === 8 ? zlib.inflateRawSync(raw) : raw); i = st + cs;
      }
      zipOk = ents.length === 2 && ents.every(e => { const x = opens(e), y = opens(e, 'batch-pass-9'); return x.need && !x.n && y.r && y.n > 0; });
    }
    ok(zipOk, '암호 걸기: 여러 파일은 같은 암호로 모두 걸어 ZIP으로 받아요');
    // 이미 암호가 걸린 PDF: 원래 암호로 연 뒤 새 암호로 바꿔 걸어요
    pg = await open('#lock');
    await (await pg.$('#lkFile')).uploadFile(path.join(OUT, 'enc_old.pdf')); await sleep(1500);
    await pg.waitForSelector('#pwDlg[open]', { timeout: 15000 }).catch(() => {});
    await pg.type('#pwPassword', 'old-pass-1'); await pg.keyboard.press('Enter'); await sleep(2000);
    await pg.type('#lkPw', 'new-pass-2'); await pg.type('#lkPw2', 'new-pass-2'); await pg.click('#lkOk');
    await pg.click('#lkGo'); await waitText(pg, '#lkMsg', /ok\||err\|/, 60000);
    f = await lastFile(pg, /enc_old_암호\.pdf$/);
    ok(f && opens(f.bytes, 'new-pass-2').r && !opens(f.bytes, 'old-pass-1').r, '암호 걸기: 암호가 이미 걸린 PDF는 원래 암호로 연 뒤 새 암호로 바꿔 걸어요');
    ok(!leaked && !pg.log.outside.length, '암호 걸기: 암호는 서버나 다른 곳으로 보내지 않아요');
  }

  // 도장·서명 넣기: 미리보기에서 놓은 자리에 그대로 들어가요(누운 쪽, 가로 쪽 포함)
  {
    pg = await open('#sign');
    await (await pg.$('#sgFile')).uploadFile(path.join(OUT, 'three.pdf')); await sleep(1500);
    ok(await pg.$eval('#sgGo', b => b.disabled) && await pg.$eval('#sgBox', b => b.hidden), '도장 넣기: 그림을 넣기 전에는 받기 버튼이 꺼져 있어요');
    await (await pg.$('#sgImgFile')).uploadFile(path.join(OUT, 'seal_white.png')); await sleep(1200);
    const corner = await pg.$eval('#sgBoxImg', async im => { await im.decode(); const c = document.createElement('canvas'); c.width = im.naturalWidth; c.height = im.naturalHeight; const g = c.getContext('2d'); g.drawImage(im, 0, 0); return [g.getImageData(2, 2, 1, 1).data[3], g.getImageData(100, 12, 1, 1).data[3]]; });
    ok(await pg.$eval('#sgWhite', e => e.checked) && corner[0] === 0 && corner[1] === 255 && await pg.$eval('#sgBox', b => !b.hidden && b.getBoundingClientRect().width > 10) && await pg.$eval('#sgGo', b => !b.disabled), `도장 넣기: 바탕이 흰 그림은 흰 바탕만 투명하게 바꾸고 미리보기에 보여요 ${corner}`);
    // 쪽마다: 끌어서 옮기고, 받은 파일을 다시 그려 도장 자리가 미리보기와 같은지 재요.
    const red = async (bytes, i) => pg.evaluate(async (b64, i) => {
      const bin = Uint8Array.from(atob(b64), c => c.charCodeAt(0)), lib = await window.TK.pdfjs(), pdf = await lib.getDocument({ data: bin }).promise;
      const cssW = parseFloat(document.getElementById('sgCv').style.width), r = await window.TK.renderPage(pdf, i, cssW), cv = r.cv, d = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data;
      let x0 = 1e9, y0 = 1e9, x1 = -1, y1 = -1;
      for (let y = 0; y < cv.height; y++) for (let x = 0; x < cv.width; x++) { const k = (y * cv.width + x) * 4; if (d[k] > 150 && d[k + 1] < 90 && d[k + 2] < 90) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); } }
      const s = cv.width; pdf.destroy();
      let white = 0, tot = 0; for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { const k = (y * cv.width + x) * 4; tot++; if (d[k] > 245 && d[k + 1] > 245 && d[k + 2] > 245) white++; }
      return x1 < 0 ? null : { x0: x0 / s, y0: y0 / s, x1: (x1 + 1) / s, y1: (y1 + 1) / s, white: white / tot };
    }, Buffer.from(bytes).toString('base64'), i);
    const want = () => pg.evaluate(() => { const c = document.getElementById('sgCv').getBoundingClientRect(), b = document.getElementById('sgBox').getBoundingClientRect(); return { x0: (b.left - c.left) / c.width, y0: (b.top - c.top) / c.width, x1: (b.right - c.left) / c.width, y1: (b.bottom - c.top) / c.width }; });
    const bad = [];
    for (let i = 0; i < 3; i++) {
      if (i) { await pg.click('#sgNext'); await sleep(900); }
      await pg.$eval('#sgPv', e => e.scrollIntoView({ block: 'center' })); await sleep(300);
      const bx = await pg.$eval('#sgBox', e => { const r = e.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 3 }; });
      const cv = await pg.$eval('#sgCv', e => { const r = e.getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; });
      await pg.mouse.move(bx.x, bx.y); await pg.mouse.down(); await pg.mouse.move(cv.x + cv.w * (0.3 + i * 0.1), cv.y + cv.h * 0.3, { steps: 6 }); await pg.mouse.up(); await sleep(200);
      const w = await want();
      // 앞 쪽의 '받았어요' 안내가 남아 있어서, 만든 파일 수가 늘 때까지 기다려요.
      const n0 = await pg.evaluate(() => window.TK.R.length + ':' + (window.TK.R[0]?.at?.getTime() || 0));
      await pg.click('#sgGo');
      for (let t = 0; t < 120 && (await pg.evaluate(() => window.TK.R.length + ':' + (window.TK.R[0]?.at?.getTime() || 0))) === n0; t++) await sleep(250);
      const f = await lastFile(pg, /_도장\.pdf$/), got = f && await red(f.bytes, i);
      // 동그라미는 그림 칸에 꼭 맞게 그렸어요(가장자리 4px 여백). 칸의 3% 안으로 맞아야 해요.
      const tol = (w.x1 - w.x0) * 0.06 + 0.01;
      if (!got || ['x0', 'y0', 'x1', 'y1'].some(k => Math.abs(got[k] - w[k]) > tol)) bad.push(`${i + 1}쪽 ${JSON.stringify({ w, got })}`);
    }
    ok(!bad.length, `도장 넣기: 세로·누운·가로 쪽 모두 미리보기에서 놓은 자리에 들어가요 ${bad.join(' ')}`);
    // 손잡이 끌기: 왼쪽 위는 그대로 두고, 오른쪽 아래 모서리가 손가락(마우스)을 따라가요. 쪽 끝을 넘으면 거기서 멈춰요.
    {
      await pg.$eval('#sgPv', e => e.scrollIntoView({ block: 'center' })); await sleep(300);
      const R = () => pg.$eval('#sgBox', e => { const r = e.getBoundingClientRect(); return { l: r.left, t: r.top, r: r.right, b: r.bottom }; });
      const C = await pg.$eval('#sgCv', e => { const r = e.getBoundingClientRect(); return { l: r.left, t: r.top, r: r.right, b: r.bottom }; });
      const a = await R(), h = await pg.$eval('#sgBox .sg-handle', e => { const r = e.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
      await pg.mouse.move(h.x, h.y); await pg.mouse.down(); await pg.mouse.move(h.x + 50, h.y + 20, { steps: 8 }); await pg.mouse.up(); await sleep(150);
      const b = await R();
      await pg.mouse.move(b.r, b.b); await pg.mouse.down(); await pg.mouse.move(C.r + 300, b.b + 10, { steps: 8 }); await pg.mouse.up(); await sleep(150);
      const c = await R();
      ok(Math.abs(b.l - a.l) < 1.5 && Math.abs(b.t - a.t) < 1.5 && Math.abs(b.r - (a.r + 50)) < 3 && Math.abs(c.l - a.l) < 1.5 && Math.abs(c.t - a.t) < 1.5 && c.r <= C.r + 1 && c.b <= C.b + 1,
        `도장 넣기: 손잡이를 끌면 왼쪽 위는 그대로이고 모서리가 따라오며, 쪽 끝에서 멈춰요 ${JSON.stringify({ a, b, c, C })}`);
    }
    // 키보드: 화살표로 옮기고 +로 키워요
    await pg.$eval('#sgW', e => { e.value = 30; e.dispatchEvent(new Event('input')); }); await sleep(100);
    await pg.focus('#sgBox'); const before = await pg.$eval('#sgPos', e => e.textContent);
    await pg.keyboard.press('ArrowRight'); await pg.keyboard.down('Shift'); await pg.keyboard.press('ArrowDown'); await pg.keyboard.up('Shift'); await pg.keyboard.press('+');
    const after = await pg.$eval('#sgPos', e => e.textContent);
    const num = (t, re) => +(t.match(re) || [])[1];
    ok(num(after, /가로 (\d+)mm/) === num(before, /가로 (\d+)mm/) + 1 && num(after, /위에서 (\d+)mm/) - num(before, /위에서 (\d+)mm/) >= 9, `도장 넣기: 화살표 키로 옮기고 + 키로 키워요 ${before} → ${after}`);
    // 모든 쪽에 넣기와 투명 PNG
    await (await pg.$('#sgImgSwap')).uploadFile(path.join(OUT, 'seal_clear.png'));
    await pg.waitForFunction(() => document.getElementById('sgImgName').textContent === 'seal_clear.png', { timeout: 15000 }).catch(() => {}); await sleep(200);
    ok(!(await pg.$eval('#sgWhite', e => e.checked)), '도장 넣기: 투명 바탕 PNG는 흰 바탕 지우기를 끈 채로 시작해요');
    await pg.select('#sgScope', 'all'); await pg.$eval('#sgMsg', e => { e.textContent = ''; e.className = 'msg'; }); await pg.click('#sgGo'); await waitText(pg, '#sgMsg', /ok\||err\|/, 30000);
    const f2 = await lastFile(pg, /_도장\.pdf$/);
    const m2 = await pg.$eval('#sgMsg', e => e.textContent);
    ok(f2 && /3쪽에 넣었어요/.test(m2), `도장 넣기: 모든 쪽에 넣어요 ${m2}`);
    ok(/전자서명이 아니/.test(await pg.$eval('#v-sign', e => e.innerText)), '도장 넣기: 인증된 전자서명이 아니라고 화면에 적어 둬요');
  }

  // 도장·서명 만들기: 이름 도장(지어낸 이름), 없는 글자 알리기, 서명 그리기, PDF 없이 쓰기
  {
    pg = await open('#sign');
    ok(await pg.$eval('#sgMakeCard', e => !e.hidden && e.getBoundingClientRect().height > 0), '도장 만들기: PDF가 없어도 만들기 버튼이 보여요');
    await pg.click('#sgMake2'); await sleep(300);
    const seal = async (t, shape = 'circle', font = 'myeongjo') => {
      await pg.click(`#mkShape [data-v=${shape}]`); await pg.click(`#mkFont [data-v=${font}]`);
      await pg.$eval('#mkText', (e, t) => { e.value = t; e.dispatchEvent(new Event('input')); }, t);
      await pg.waitForFunction(() => !/받는 중/.test(document.getElementById('mkSealNote').textContent), { timeout: 20000 }).catch(() => {}); await sleep(400);
      return pg.evaluate(() => {
        const c = document.getElementById('mkSealCv'), d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let red = 0, clear = 0, mid = 0;
        for (let i = 0; i < d.length; i += 4) { if (d[i + 3] === 0) clear++; else if (d[i] > 150 && d[i + 1] < 80) red++; }
        // 가운데 1/3 칸(글자 자리)의 빨간 점
        const W = c.width; for (let y = W / 3 | 0; y < W * 2 / 3; y++) for (let x = W / 3 | 0; x < W * 2 / 3; x++) { const k = (y * W + x) * 4; if (d[k + 3] > 0) mid++; }
        return { red, clear, mid, note: document.getElementById('mkSealNote').className + '|' + document.getElementById('mkSealNote').textContent, use: !document.getElementById('mkUse').disabled };
      });
    };
    const fontOk = await pg.evaluate(() => { let n = 0; document.fonts.forEach(f => { if (/Nanum Myeongjo/.test(f.family) && f.status === 'loaded') n++; }); return n; });
    const results = [];
    for (const [t, sh, f] of [['홍길동', 'circle', 'myeongjo'], ['이순', 'oval', 'myeongjo'], ['김가나다', 'square', 'gothic'], ['남궁가람', 'circle', 'myeongjo'], ['주식회사가나다라', 'square', 'myeongjo']]) results.push([t, await seal(t, sh, f)]);
    ok(results.every(([, r]) => r.use && r.red > 3000 && r.clear > r.red && r.mid > 500 && !/err/.test(r.note)), `도장 만들기: 2~8자 이름이 모양·글씨마다 빨간 도장으로 그려져요 ${results.map(([t, r]) => t + ':' + r.red + '/' + r.mid).join(' ')}`);
    ok(await pg.evaluate(() => { let n = 0; document.fonts.forEach(f => { if (/Nanum Myeongjo/.test(f.family) && f.status === 'loaded') n++; }); return n; }) > fontOk, '도장 만들기: 명조 글꼴을 받은 뒤에 그려요');
    ok(/네 글자는 오른쪽 줄부터/.test(results[2][1].note), '도장 만들기: 네 글자는 읽는 순서를 알려 줘요');
    let r = await seal('홍😀동');
    ok(/err\|.*😀.*없어서/.test(r.note) && !r.use && r.red === 0, `도장 만들기: 글꼴에 없는 글자는 네모로 그리지 않고 알려 줘요 ${r.note}`);
    r = await seal('가나다라마바사아자차카타파'); ok(/12자까지/.test(r.note) && !r.use, '도장 만들기: 너무 긴 글자는 받지 않아요');
    r = await seal('홍길동');
    await pg.click('#mkPng'); await sleep(800);
    let f = await lastFile(pg, /^도장_홍길동\.png$/);
    ok(f && f.bytes[25] === 6, '도장 만들기: 투명 바탕 PNG로 받아요');
    // PDF 없이 '이 그림 쓰기' → 나중에 PDF를 넣으면 바로 놓여요
    await pg.click('#mkUse'); await sleep(800);
    ok(!(await pg.$eval('#mkDlg', d => d.open)) && /도장_홍길동\.png/.test(await pg.$eval('#sgHeld', e => e.hidden ? '' : e.textContent)), '도장 만들기: PDF가 없으면 그림을 준비해 두었다고 알려요');
    await (await pg.$('#sgFile')).uploadFile(path.join(OUT, 'three.pdf')); await sleep(1500);
    ok(await pg.$eval('#sgBox', b => !b.hidden) && await pg.$eval('#sgImgName', e => e.textContent) === '도장_홍길동.png' && !(await pg.$eval('#sgWhite', e => e.checked)) && await pg.$eval('#sgGo', b => !b.disabled), '도장 만들기: PDF를 넣으면 만든 도장이 바로 미리보기에 놓여요');
    // 서명: 손가락으로 그려도 화면이 움직이지 않고, 둘러싼 만큼만 투명 PNG로
    const ph = await open('#sign', { w: 390, h: 844, touch: true });
    await ph.click('#sgMake2'); await sleep(300); await ph.click('#mkTabSig'); await sleep(300); await ph.click('#mkSig .mkmode [data-v=draw]'); await sleep(400);
    const box = await ph.$eval('#mkSigCv', e => { e.scrollIntoView({ block: 'center' }); const r = e.getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; });
    const sy0 = await ph.evaluate(() => [scrollY, document.getElementById('mkDlg').scrollTop]);
    const cdp = await ph.target().createCDPSession();
    const pts = Array.from({ length: 14 }, (_, i) => ({ x: box.x + 30 + i * 18, y: box.y + 120 - Math.sin(i / 2) * 50 }));
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [pts[0]] });
    for (const p of pts.slice(1)) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [p] });
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await sleep(300);
    const sy1 = await ph.evaluate(() => [scrollY, document.getElementById('mkDlg').scrollTop]);
    const inked = await ph.$eval('#mkSigCv', c => { const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i] > 0) n++; return n; });
    ok(inked > 200 && sy0.join() === sy1.join() && await ph.$eval('#mkUse', b => !b.disabled), `서명 그리기: 손가락으로 그려지고 화면은 움직이지 않아요 ${inked} ${sy0}→${sy1}`);
    await ph.click('#mkUndo'); await sleep(150);
    ok(await ph.$eval('#mkUse', b => b.disabled), '서명 그리기: 되돌리면 지워져요');
    await ph.mouse.move(box.x + 40, box.y + 100); await ph.mouse.down(); await ph.mouse.move(box.x + 200, box.y + 140, { steps: 10 }); await ph.mouse.up(); await sleep(200);
    await ph.click('#mkPng'); await sleep(800);
    f = await lastFile(ph, /^서명\.png$/);
    const dim = f && { w: Buffer.from(f.bytes).readUInt32BE(16), h: Buffer.from(f.bytes).readUInt32BE(20) };
    ok(f && f.bytes[25] === 6 && dim.w > dim.h * 2, `서명 그리기: 서명을 둘러싼 만큼만 투명 PNG로 받아요 ${JSON.stringify(dim)}`);
    ok(/인감이나 인증된 전자서명을 대신하지 않아요/.test(await ph.$eval('#mkDlg', e => e.innerText)) && await ph.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), '도장 만들기: 인감·전자서명을 대신하지 않는다고 적고, 휴대폰 폭에 맞아요');
    // 두 손가락: 서명하던 손가락의 선만 이어지고, 다른 손가락은 무시해요
    await ph.click('#mkClear'); await sleep(100);
    const b2 = await ph.$eval('#mkSigCv', e => { const r = e.getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; });
    const A = i => ({ x: b2.x + 30 + i * 20, y: b2.y + 60, id: 1 }), B = i => ({ x: b2.x + 40 + i * 5, y: b2.y + 170, id: 2 });
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [A(0)] });
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [A(0), B(0)] });
    for (let i = 1; i < 10; i++) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [A(i), B(i)] });
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [A(9)] });
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await sleep(200);
    const two = await ph.evaluate(() => { const M = window.Seal._t.M; return { n: M.strokes.length, ys: M.strokes.flatMap(s => s.p.map(p => p[1])) }; });
    ok(two.n === 1 && Math.max(...two.ys) - Math.min(...two.ys) < 0.05, `서명 그리기: 두 손가락이 닿아도 처음 손가락의 선만 이어져요 ${two.n} ${Math.min(...two.ys).toFixed(2)}~${Math.max(...two.ys).toFixed(2)}`);
    // 도장 '인' 붙이기: 옵션대로 붙여요(이름이 '인'으로 끝나도). 두 글자 이름은 '인'이 왼쪽 줄 두 칸을 다 써요.
    await ph.click('#mkTabSeal'); await sleep(200);
    const G = await ph.evaluate(() => { const g = window.Seal._t.grid; return { two: g(['이', '순', '인'], true).cells, three: g(['홍', '길', '동', '인'], true).cells }; });
    ok(JSON.stringify(G.two) === JSON.stringify([['이', 1, 0, 1], ['순', 1, 1, 1], ['인', 0, 0, 2]]) && JSON.stringify(G.three) === JSON.stringify([['홍', 1, 0, 1], ['길', 1, 1, 1], ['동', 0, 0, 1], ['인', 0, 1, 1]]),
      `도장 '인': 오른쪽 줄부터 두 자씩, 두 글자 이름의 '인'은 두 칸 높이 ${JSON.stringify(G)}`);
    await ph.$eval('#mkIn', e => { e.checked = true; e.dispatchEvent(new Event('change')); });
    for (const [nm, want] of [['김인', '김인인'], ['이순', '이순인']]) {
      await ph.$eval('#mkText', (e, t) => { e.value = t; e.dispatchEvent(new Event('input')); }, nm);
      await ph.waitForFunction(w => window.Seal._t.M.seal?.text === w, { timeout: 20000 }, want).catch(() => {});
      await ph.click('#mkPng'); await sleep(900);
      ok(!!(await lastFile(ph, new RegExp(`^도장_${want}\\.png$`))), `도장 '인': ${nm}에 '인'을 붙여 ${want} 도장을 만들어요`);
    }
    const thumbs = await ph.$$eval('#mkShape canvas, #mkFont canvas', l => l.map(c => { const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i]) n++; return n; }));
    ok(thumbs.length === 9 && thumbs.every(n => n > 1000), `도장 만들기: 모양 5가지와 글씨 4가지를 지금 이름으로 그려 보여 줘요 ${thumbs.length}`);
    await ph.$eval('#mkIn', e => { e.checked = false; e.dispatchEvent(new Event('change')); });
    // 이름을 바꾸고 바로 누르면 바뀐 이름의 도장을 받아요
    await ph.click('#mkTabSeal'); await sleep(200);
    await ph.$eval('#mkText', e => { e.value = '홍길동'; e.dispatchEvent(new Event('input')); }); await sleep(1500);
    await ph.$eval('#mkText', e => { e.value = '김나래'; e.dispatchEvent(new Event('input')); });
    const offNow = await ph.$eval('#mkPng', b => b.disabled);
    await ph.evaluate(() => document.getElementById('mkPng').disabled = false); await ph.click('#mkPng'); await sleep(1500);
    ok(offNow && await lastFile(ph, /^도장_김나래\.png$/), '도장 만들기: 이름을 바꾸면 바로 버튼을 끄고, 눌러도 바뀐 이름으로 만들어요');
    ok(await ph.evaluate(() => { const ex = document.getElementById('mkInEx').getBoundingClientRect(), t = document.createRange(), lab = document.getElementById('mkIn').closest('label'); t.selectNodeContents(lab); const node = [...lab.childNodes].find(n => n.nodeType === 3 && n.textContent.trim()); t.selectNodeContents(node); const r = t.getBoundingClientRect(); return Math.abs((ex.top + ex.height / 2) - (r.top + r.height / 2)) < 2; }), "도장 '인': 예시 글이 옆 글과 같은 높이에 있어요");
    // 도장 글꼴을 받는 사이에 서명 탭으로 옮겨도, 서명이 없으면 버튼이 켜지지 않아요
    await ph.$eval('#mkText', e => { e.value = '박서진'; e.dispatchEvent(new Event('input')); }); await sleep(230);
    await ph.click('#mkTabSig'); await sleep(200); await ph.click('#mkSig .mkmode [data-v=type]'); await ph.$eval('#mkSigText', e => { e.value = ''; e.dispatchEvent(new Event('input')); }); await sleep(2500);
    ok(await ph.$eval('#mkUse', b => b.disabled) && await ph.$eval('#mkPng', b => b.disabled), '도장 만들기: 도장을 그리는 사이에 서명 탭으로 옮기면 서명 쪽 버튼은 꺼진 채예요');
    await ph.click('#mkTabSeal'); await sleep(1500);
    // 서명 이름 적기: 한글과 영문 이름을 손글씨체 4가지로 보여 주고, 고른 글씨로 받아요
    await pg.bringToFront();
    {
      await pg.evaluate(() => { location.hash = '#sign'; }); await sleep(300);
      if (!(await pg.$eval('#mkDlg', d => d.open))) { await pg.$eval(await pg.$eval('#sgMakeCard', e => e.hidden) ? '#sgMake' : '#sgMake2', b => b.click()); await sleep(300); }
      await pg.click('#mkTabSig'); await sleep(200); await pg.click('#mkSig .mkmode [data-v=type]'); await sleep(200);
      const hand = async t => {
        await pg.$eval('#mkSigText', (e, t) => { e.value = t; e.dispatchEvent(new Event('input')); }, t);
        await pg.waitForFunction(() => !document.getElementById('mkUse').disabled || [...document.querySelectorAll('#mkHand .why')].some(e => e.textContent), { timeout: 20000 }).catch(() => {}); await sleep(300);
        return pg.$$eval('#mkHand button', l => l.map(b => { const c = b.querySelector('canvas'), d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i]) n++; return { ink: n, off: b.disabled, why: b.querySelector('.why').textContent }; }));
      };
      const ko = await hand('홍길동'), en = await hand('Gildong Hong');
      ok([...ko, ...en].every(x => x.ink > 300 && !x.off), `서명 이름 적기: 한글·영문 이름이 손글씨체 4가지로 보여요 ${ko.map(x => x.ink)} / ${en.map(x => x.ink)}`);
      await pg.click('#mkHand [data-v=dokdo]'); await sleep(400); await pg.click('#mkPng'); await sleep(900);
      const sf = await lastFile(pg, /^서명\.png$/), sd = sf && { w: Buffer.from(sf.bytes).readUInt32BE(16), h: Buffer.from(sf.bytes).readUInt32BE(20) };
      ok(sf && sf.bytes[25] === 6 && sd.w > sd.h * 3, `서명 이름 적기: 고른 손글씨체로 이름을 둘러싼 투명 PNG를 받아요 ${JSON.stringify(sd)}`);
      const em = await hand('홍😀');
      ok(em.every(x => x.off && /😀/.test(x.why)) && await pg.$eval('#mkUse', b => b.disabled), '서명 이름 적기: 손글씨체에 없는 글자는 어떤 글자인지 알려 주고 받지 않아요');
      await hand('홍길동');
      await pg.evaluate(() => { location.hash = '#home'; }); await sleep(300);
      ok(await pg.$eval('#mkSigText', e => e.value === '') && !(await pg.$eval('#mkDlg', d => d.open)), '서명 이름 적기: 다른 화면으로 가면 적은 이름을 지워요');
    }
    await ph.bringToFront();
    // 떠나면 지워요: 적은 이름, 그린 서명, 준비해 둔 그림
    await ph.click('#mkUse'); await sleep(600);
    await ph.evaluate(() => { location.hash = '#home'; }); await sleep(400);
    await ph.evaluate(() => { location.hash = '#sign'; }); await sleep(600);
    const gone = await ph.evaluate(() => ({ text: document.getElementById('mkText').value, strokes: window.Seal._t.M.strokes.length, img: window.Sign._t.S.img, held: document.getElementById('sgHeld').hidden, open: document.getElementById('mkDlg').open }));
    ok(gone.text === '' && gone.strokes === 0 && !gone.img && gone.held && !gone.open, `도장 만들기: 다른 화면으로 가면 적은 이름, 서명, 준비한 그림을 지워요 ${JSON.stringify(gone)}`);
    ok(!pg.log.outside.length && !ph.log.outside.length, '도장 만들기: 글꼴을 포함해 아무것도 밖에서 받거나 보내지 않아요');
  }

  // 문서 비교: 한글(hwpx)끼리, 한글과 Word
  {
    const cmp = async (a, c) => {
      pg = await open('#compare');
      await (await pg.$('#cmFileA')).uploadFile(path.join(OUT, a)); await (await pg.$('#cmFileB')).uploadFile(path.join(OUT, c)); await sleep(300);
      await pg.click('#cmGo'); await waitText(pg, '#cmMsg', /표시했어요|err|바뀐 곳이 없|찾지 못/, 30000); await sleep(400);
      return pg.evaluate(() => ({ msg: document.getElementById('cmMsg').textContent, list: [...document.querySelectorAll('#cmList li')].map(l => l.innerText.replace(/\s+/g, ' ')), edge: document.getElementById('cmEdge').hidden ? '' : document.getElementById('cmEdgeList').innerText, sum: document.getElementById('cmSum').innerText, view: document.getElementById('cmView').innerText, meta: [...document.querySelectorAll('.cmmeta')].map(e => e.textContent) }));
    };
    let r = await cmp('cmp_v1.hwpx', 'cmp_v2.hwpx');
    const all = r.list.join(' | ');
    ok(r.meta.every(m => /^한글/.test(m)) && /2월 10일|10/.test(all) && /5천만/.test(all) && /누리집/.test(all), `문서 비교 한글: 본문, 표, 각주에서 바뀐 곳을 찾아요 ${all}`);
    ok(/수정/.test(r.edge), `문서 비교 한글: 머리말이 바뀐 것을 따로 알려 줘요 ${r.edge}`);
    ok(!/법무|지운 글/.test(all + r.view), '문서 비교 한글: 메모와 지운 글(변경 기록)은 비교하지 않아요');
    ok(await pg.$$eval('#cmView ins, #cmView del', l => l.filter(e => e.getBoundingClientRect().height > 0).length) > 0, '문서 비교 한글: 바뀐 곳이 화면에 보여요');
    r = await cmp('cmp_v1.hwpx', 'cmp_v1.docx');
    ok(r.list.length === 0 && !r.edge && /Word/.test(r.meta[1]), `문서 비교: 같은 내용의 한글과 Word는 바뀐 곳이 없어요 ${r.list.join(' | ')} ${r.edge} ${r.msg}`);
    // 비교하는 동안 다른 파일을 넣어도 결과가 섞이지 않아요
    pg = await open('#compare');
    await (await pg.$('#cmFileA')).uploadFile(path.join(OUT, 'cmp_v1.hwpx')); await (await pg.$('#cmFileB')).uploadFile(path.join(OUT, 'cmp_v2.hwpx'));
    await pg.evaluate(() => { document.getElementById('cmGo').click(); });
    await (await pg.$('#cmFileB')).uploadFile(path.join(OUT, 'cmp_v1.docx'));
    await waitText(pg, '#cmMsg', /표시했어요|err/, 20000); await sleep(300);
    ok(/cmp_v2\.hwpx/.test(await pg.$eval('#cpB .cmname', e => e.textContent)) && /5천만/.test(await pg.$eval('#cmList', e => e.innerText)), '문서 비교: 비교하는 동안 넣은 파일은 받지 않아서 결과가 섞이지 않아요');
    pg = await open('#compare');
    await (await pg.$('#cmFileA')).uploadFile(path.join(OUT, 'locked.hwpx')); await (await pg.$('#cmFileB')).uploadFile(path.join(OUT, 'cmp_v2.hwpx'));
    await pg.click('#cmGo'); await waitText(pg, '#cmMsg', /err/, 15000);
    ok(/잠금/.test(await pg.$eval('#cmMsg', e => e.textContent)), '문서 비교: 잠긴 한글 문서는 이유를 알려 줘요');
    await (await pg.$('#cmFileA')).uploadFile(path.join(OUT, 'old.hwp')); await sleep(400);
    ok(/HWPX로 저장/.test(await pg.$eval('#toast', e => e.textContent)), '문서 비교: 예전 .hwp는 HWPX로 저장하라고 알려 줘요');
  }

  // 안내 글 줄바꿈: 한 줄은 34em 안팎에서 끊고, 문장은 .sen으로 감싸요
  {
    const sel = '.fine,.msg,.notice p,.lkwarn p,.callout>span,.why,.foot p';
    for (const [w, views] of [[1280, ['#lock', '#redact', '#compare', '#youtube', '#convert', '#server']], [390, ['#lock', '#redact']]]) {
      const wp = await open('#home', { w, h: 900, touch: w < 500 });
      let worst = { em: 0 };
      for (const v of views) {
        await wp.evaluate(v => { location.hash = v; }, v); await sleep(400);
        await wp.evaluate(() => { const m = document.querySelector('.view:not([hidden]) .msg, [id^=v-]:not([hidden]) .msg'); if (m) TK.say(m.id, '첫 문장은 짧아요. 두 번째 문장은 조금 더 길어서 넓은 화면에서도 한 줄에 다 들어가지 않을 수 있어요. 세 번째 문장이에요.'); });
        const r = await wp.evaluate(sel => { let m = { em: 0 }; for (const el of document.querySelectorAll(sel)) { if (!el.offsetParent || !el.textContent.trim()) continue; const rg = document.createRange(); rg.selectNodeContents(el); const wmax = Math.max(0, ...[...rg.getClientRects()].map(r => r.width)); const em = wmax / parseFloat(getComputedStyle(el).fontSize); if (em > m.em) m = { em: +em.toFixed(1), id: el.id || el.className, t: el.textContent.slice(0, 30) }; } return m; }, sel);
        if (r.em > worst.em) worst = { ...r, v };
      }
      ok(worst.em <= 34.5, `안내 글 줄바꿈 ${w}px: 안내·알림 글은 한 줄이 34em(한글 34자 안팎)을 넘지 않아요 ${JSON.stringify(worst)}`);
    }
    const sp = pages.at(-1);
    const sen = await sp.evaluate(() => { const el = document.createElement('p'); document.body.append(el); TK.sentences(el, '보고서_v2.1.pdf를 받았어요. 3.5MB예요! "확인"을 눌러 주세요.'); const r = { n: el.querySelectorAll('.sen').length, text: el.textContent, first: el.querySelector('.sen')?.textContent }; el.remove(); return r; });
    ok(sen.n === 3 && sen.text === '보고서_v2.1.pdf를 받았어요. 3.5MB예요! "확인"을 눌러 주세요.' && sen.first === '보고서_v2.1.pdf를 받았어요.', `안내 글 줄바꿈: 문장마다 감싸고 글은 그대로예요 ${JSON.stringify(sen)}`);
  }
  // 어두운 화면: 서명 손글씨체 이름이 버튼 바탕과 대비가 충분해요
  {
    const dk = await page(b, { w: 1280, h: 900 }); pages.push(dk);
    await dk.emulateMediaFeatures([{ name: 'prefers-color-scheme', value: 'dark' }]);
    await dk.goto(BASE + '#sign', { waitUntil: 'networkidle0' }); await sleep(300);
    await dk.$eval('#sgMake2', b => b.click()); await sleep(300); await dk.click('#mkTabSig'); await sleep(200); await dk.click('#mkSig .mkmode [data-v=type]'); await sleep(200);
    const ratio = await dk.$$eval('#mkHand button', l => {
      const rgb = c => c.match(/[\d.]+/g).slice(0, 3).map(Number), lum = c => rgb(c).map(v => v / 255).map(v => v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4).reduce((a, v, i) => a + v * [0.2126, 0.7152, 0.0722][i], 0);
      return Math.min(...l.map(b => { const a = lum(getComputedStyle(b.querySelectorAll('span')[0]).color), c = lum(getComputedStyle(b).backgroundColor); return (Math.max(a, c) + 0.05) / (Math.min(a, c) + 0.05); }));
    });
    ok(ratio >= 4.5, `어두운 화면: 서명 손글씨체 이름 글자 대비가 4.5:1 이상이에요 ${ratio.toFixed(2)}`);
  }
  // 휴대폰 폭: 옆으로 밀리지 않아요.
  for (const h of ['', '#redact', '#stamp-mark', '#qr', '#lock', '#sign']) {
    const ph = await open(h, { w: 390, h: 844, touch: true });
    ok(await ph.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), `휴대폰 폭 ${h || '첫 화면'}: 옆으로 밀리지 않아요`);
  }
} catch (e) {
  ok(false, '점검 중 멈췄어요: ' + (e.stack || e.message));
} finally {
  const errs = pages.flatMap(p => p.log.errors), csp = pages.flatMap(p => p.log.csp), outside = pages.flatMap(p => p.log.outside);
  ok(!outside.length, '이 서버 밖으로 나간 요청이 없어요 ' + outside.slice(0, 3).join(' '));
  ok(!csp.length, '보안 정책에 막힌 것이 없어요 ' + csp.slice(0, 2).join(' | ').slice(0, 300));
  ok(!errs.length, '화면 오류가 없어요 ' + errs.slice(0, 3).join(' | ').slice(0, 300));
  await b.close();
  done();
}
