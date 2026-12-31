// 브라우저 없이 도는 점검: 개인정보 찾기 규칙, 한글 문서(hwpx) 엔진.
import fs from 'fs';
import path from 'path';
import { ROOT, OUT, checker } from './lib.mjs';
const { ok, done } = checker('엔진');

// 찾기 규칙은 pii.js 하나를 PDF(more.js)와 한글·Word 문서(hwpx.js)가 같이 써요.
const src = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
ok(!/phone: \{ name:/.test(src('more.js')) && !/phone: \{ name:/.test(src('hwpx.js')) && /window\.PII/.test(src('more.js')), '찾기 규칙은 pii.js 한 곳에만 있어요');
globalThis.window = globalThis;
await import(path.join(ROOT, 'pii.js'));
await import(path.join(ROOT, 'hwpx.js'));
const H = window.Hwpx._t;
const re = H.rules(['phone'], [])[0].re, rrn = H.rules(['rrn'], [])[0].re;
const yes = ['010-1234-5678', '010 1234 5678', '010.1234.5678', '01012345678', '011-123-4567', '02-345-6789', '02)345-6789', '(02) 345-6789', '(031)123-4567', '031-123-4567', '0311234567', '064 712 3456', '070-1234-5678', '0507-1234-5678', '0505 123 4567', '1588-1234', '1544 9999', '1661.5678', '1899-0000', '+82-10-1234-5678', '+82 10 1234 5678', '+82 (0)10-1234-5678', '+82-2-345-6789', '+821012345678'];
const no = ['2026.12.29', '2026-12-29', '1,500,000원', '15,881,234', '15881234', '제2026-1234호', '1588-1234-5678', '110-123-456789', '1002-123-456789', '12345678901', '05.12.2023', '010-1234-56789', '계좌 123-456-7890', '09:30-12:00', '2026-0101-1234'];
const hit = (r, s) => { r.lastIndex = 0; return (` ${s} `.match(r) || [])[0]; };
ok(yes.every(s => hit(re, s)?.trim() === s), `전화번호 ${yes.length}꼴을 찾아요: ${yes.filter(s => hit(re, s)?.trim() !== s)}`);
ok(no.every(s => !hit(re, s)), `날짜·금액·문서 번호 ${no.length}꼴은 잡지 않아요: ${no.filter(s => hit(re, s))}`);
ok(hit(rrn, '900101-1234567') && !hit(rrn, '1234567890123'), '주민등록번호는 앞 6자리가 날짜일 때만');
// 계좌·카드·사업자등록번호: 검증 숫자와 모양, 주변 낱말로 걸러요.
const all = H.rules(['phone', 'email', 'rrn', 'card', 'biz', 'account'], []);
const kindOf = t => window.PII.scan(` ${t} `, all).map(h => h.rule.kind + ':' + h.text.trim());
const want = { '4111 1111 1111 1111': 'card', '4111-1111-1111-1111': 'card', '4111111111111111': 'card', '3782-822463-10005': 'card', '124-81-00998': 'biz', '국민 123456-01-123456': 'account', '신한 110-123-456789': 'account', '우리 1002-123-456789': 'account', '하나 123-456789-12345': 'account', '입금: 3333-01-1234567': 'account', '계좌 1000-1234-5678': 'account' };
const bad = Object.entries(want).filter(([t, k]) => { const r = kindOf(t); return r.length !== 1 || !r[0].startsWith(k + ':'); });
ok(!bad.length, `계좌·카드·사업자등록번호 ${Object.keys(want).length}꼴을 찾아요 ${bad.map(([t]) => t + '→' + kindOf(t)).join(', ')}`);
const notAny = ['4111-1111-1111-1112', '1234-5678-9012-3456', '123-45-67890', '문서 2026-1234-0001', '제2026-1234-0001호', '2026-12-29-1234', '1588-1234-5678', '12345678901234', '0000-0000-0000-0000'];
ok(notAny.every(t => !kindOf(t).length), `검증 숫자가 틀리거나 문서 번호 모양인 ${notAny.length}꼴은 잡지 않아요 ${notAny.filter(t => kindOf(t).length)}`);
ok(kindOf('010-1234-5678').join() === 'phone:010-1234-5678', '전화번호는 계좌번호로 두 번 잡지 않아요');

// 한글 문서 가리기
const bytes = new Uint8Array(fs.readFileSync(path.join(OUT, 'pii.hwpx')));
const doc = await H.load(bytes);
const rs = H.rules(['phone', 'email', 'rrn'], ['홍길동', '김영희']);
const body = H.scanBody(doc, rs), out = H.scanOutside(doc, rs);
const has = (t, place) => body.some(h => h.text === t && (!place || h.place === place));
ok(has('010-1234-5678', '본문') && has('900101-1234567') && has('010-5555-6666', '머리말') && has('kim@test.co.kr', '각주') && has('box@example.org', '글상자'), '본문, 머리말, 각주, 글상자에서 찾아요');
ok(body.some(h => h.del && h.text === '010-7777-1212'), '지운 글(변경 기록)에서도 찾아요');
ok(body.filter(h => h.text.replace(/\s/g, '') === '홍길동').length >= 4, '나뉜 글자와 메모, 문서 정보의 이름도 찾아요');
ok(!body.some(h => h.para.text.startsWith('날짜')), '날짜·금액·계좌 줄은 잡지 않아요');
ok(out.some(h => h.text === 'hong@example.com' && /링크/.test(h.place)) && out.some(h => h.text === '홍길동' && /책갈피/.test(h.place) && /그림/.test(h.place)), '링크 주소, 책갈피 이름, 그림 설명도 찾아요');
const kept = body.filter(h => h.text === '031-111-2222'), chosen = [...body.filter(h => !kept.includes(h)), ...out];
const p13 = doc.paras.find(p => p.text.includes('9999-8888')), s13 = p13.text.indexOf('010-'), e13 = p13.text.indexOf('8888') + 4;
chosen.push({ para: p13, s: s13, e: e13, us: [...p13.text.slice(0, s13)].length, ue: [...p13.text.slice(0, e13)].length, text: p13.text.slice(s13, e13), hand: true });
const gone = ['1588-1234', '+82 10 9876 5432', '010-1234-5678', 'hong@example.com', '900101-1234567', '02-345-6789', '홍길동', '010-5555-6666', 'kim@test.co.kr', 'box@example.org', '010-7777-1212', '9999-8888', '김영희', 'Kim Tester'];
for (const mode of ['fixed', 'len']) {
  const r = await H.redact(doc, chosen, { mode, who: true }), c = await H.checkRedacted(r.bytes, rs, chosen, kept);
  ok(c.ok, `${mode}: 다시 열어 찾아도 남은 곳이 없어요`);
  const z = H.readZip(r.bytes); let raw = '';
  for (const e of z.entries) raw += new TextDecoder().decode(await H.entryBytes(z, e));
  ok(gone.every(t => !raw.includes(t)), `${mode}: 고른 글자가 zip 안 어느 파일에도 없어요 ${gone.filter(t => raw.includes(t))}`);
  ok(raw.includes('031-111-2222'), `${mode}: 뺀 곳은 남아요`);
  const t1 = (await H.load(r.bytes)).paras.find(p => p.text.startsWith('담당자')).text;
  ok(mode === 'fixed' ? t1 === '담당자 ■■■(■■■, ■■■)이 접수했어요.' : /^담당자 ■■■\(■{13}, ■{16}\)/.test(t1), `${mode}: ■ 모양 ${t1}`);
}
const missing = chosen.filter(h => h.text !== 'kim@test.co.kr'), r3 = await H.redact(doc, missing, { mode: 'fixed', who: true });
ok(!(await H.checkRedacted(r3.bytes, rs, missing, kept)).ok, '고르지도 빼지도 않은 곳이 남으면 확인에서 잡아요');
// 낱말 바꾸기: 이모지 뒤 위치
const f = H.find(doc, '김영희');
const r4 = await H.apply(doc, f, '■'); const t4 = (await H.load(r4.bytes)).paras.find(p => p.text.startsWith('이모지')).text;
ok(t4 === '이모지 😀 뒤 ■ 씨', '낱말 바꾸기는 이모지 뒤에서도 제자리를 고쳐요: ' + t4);

// Word 문서(docx) 가리기
{
  const doc = await H.loadAny(new Uint8Array(fs.readFileSync(path.join(OUT, 'pii.docx'))));
  ok(doc.kind === 'docx', 'Word 문서로 열어요');
  const rs = H.rules(['phone', 'email', 'rrn', 'card', 'biz', 'account'], ['홍길동', '김영희', '이민수']);
  const body = H.scanBody(doc, rs), out = H.scanOutside(doc, rs);
  const has = (t, place) => body.some(h => h.text === t && (!place || h.place === place));
  ok(has('010-1234-5678', '본문') && has('124-81-00998') && has('123456-01-123456') && has('4111-1111-1111-1111'), 'Word: 본문의 번호들을 찾아요');
  ok(has('010-5555-6666', '표') && has('02-345-6789', '머리말') && has('010-3333-4444', '각주') && has('010-9999-8888', '메모') && has('box@example.org', '글상자'), 'Word: 표, 머리말, 각주, 메모, 글상자에서 찾아요');
  ok(body.some(h => h.del && h.text === '010-7777-1212'), 'Word: 지운 글(변경 기록)에서도 찾아요');
  ok(body.filter(h => h.text === '홍길동').length >= 3, 'Word: 나뉜 이름과 문서 정보의 이름도 찾아요');
  ok(!body.some(h => h.para.text.startsWith('날짜')), 'Word: 날짜·문서 번호 줄은 잡지 않아요');
  ok(out.some(h => h.text === 'hong@example.com' && /링크/.test(h.place)) && out.some(h => h.text === '홍길동' && /그림/.test(h.place)), 'Word: 링크 주소와 필드 코드, 그림 설명도 찾아요');
  const kept = body.filter(h => h.text === '1588-1234'), chosen = [...body.filter(h => !kept.includes(h)), ...out];
  const r = await H.redact(doc, chosen, { mode: 'fixed', who: true }), c = await H.checkRedacted(r.bytes, rs, chosen, kept);
  ok(c.ok, 'Word: 다시 열어 찾아도 남은 곳이 없어요');
  const z = H.readZip(r.bytes); let raw = '';
  for (const e of z.entries) raw += new TextDecoder().decode(await H.entryBytes(z, e));
  const gone = ['홍길동', '010-1234-5678', 'hong@example.com', '900101-1234567', '124-81-00998', '123456-01-123456', '4111-1111-1111-1111', '김영희', '010-5555-6666', 'kim@test.co.kr', '02-345-6789', '010-9999-8888', '010-7777-1212', '이민수', '010-3333-4444', 'box@example.org', '김담당', '이검토', '박수정'];
  ok(gone.every(t => !raw.includes(t)), `Word: 고른 글자와 작성자 이름이 zip 안 어느 파일에도 없어요 ${gone.filter(t => raw.includes(t))}`);
  ok(raw.includes('1588-1234') && raw.includes('2026-1234-0001'), 'Word: 뺀 곳과 날짜·문서 번호는 남아요');
  ok(/w:author="익명"/.test(raw), 'Word: 메모·변경 기록의 이름은 "익명"으로 바꿔요');
  let bad = null; try { await H.loadDocx(new Uint8Array(fs.readFileSync(path.join(OUT, 'old.doc')))); } catch (e) { bad = e.code; }
  ok(bad === 'cfb', 'Word: 예전 .doc나 암호 걸린 문서는 받지 않아요');
}
// PDF 암호 걸기(pdfmu.js lock): 127바이트 한계, 저장 설정처럼 생긴 글자
{
  const mupdf = await import(path.join(ROOT, 'vendor/mupdf-1.28.6/mupdf.js'));
  const { lock } = await import(path.join(ROOT, 'pdfmu.js'));
  const src = fs.readFileSync(path.join(OUT, 'three.pdf'));
  const pws = ['a'.repeat(127), 'x'.repeat(127), '가'.repeat(42) + 'a', 'k=v;encrypt=none', 'user-password=zz', 'p"w\\d ;=#%&'];
  const res = pws.map(pw => { try { const d = mupdf.Document.openDocument(lock(mupdf, src, { password: pw }).bytes, 'application/pdf'); return d.needsPassword() && d.authenticatePassword(pw) ? '' : pw; } catch (e) { return pw + ':' + e.message; } });
  ok(res.every(r => !r), `암호 걸기: 127바이트 암호와 '='·';'가 든 암호도 걸리고 그 암호로 열려요 ${res.filter(Boolean)}`);
  let e128 = ''; try { lock(mupdf, src, { password: 'a'.repeat(128) }); } catch (e) { e128 = e.message; }
  let eComma = ''; try { lock(mupdf, src, { password: 'ab,cd' }); } catch (e) { eComma = e.message; }
  ok(e128 === 'LOCK:bad' && eComma === 'LOCK:bad', '암호 걸기: 128바이트가 넘거나 쉼표가 든 암호는 엔진도 받지 않아요');
}
done();
