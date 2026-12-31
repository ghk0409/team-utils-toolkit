// 점검용 파일을 만들어요. 모두 지어낸 내용이에요(저장소가 공개라 실제 문서는 쓰지 않아요).
import fs from 'fs';
import path from 'path';
import { createRequire } from 'module';
import { ROOT, OUT } from './lib.mjs';
const require = createRequire(import.meta.url);
const { PDFDocument, StandardFonts, degrees } = require(path.join(ROOT, 'vendor/pdf-lib-1.17.1/pdf-lib.min.js'));
fs.mkdirSync(OUT, { recursive: true });

// 세로 쪽, 90° 돌린 쪽, 가로 쪽
{
  const d = await PDFDocument.create(), f = await d.embedFont(StandardFonts.Helvetica);
  const sizes = [[595, 842], [595, 842], [842, 595]];
  sizes.forEach(([w, h], i) => {
    const p = d.addPage([w, h]); p.drawText(`page ${i + 1}`, { x: 50, y: h - 60, size: 18, font: f });
    for (let k = 0; k < 10; k++) p.drawRectangle({ x: 50, y: h - 120 - k * 30, width: w - 100, height: 18, borderWidth: 1 });
    if (i === 1) p.setRotation(degrees(90));
  });
  fs.writeFileSync(path.join(OUT, 'three.pdf'), await d.save());
}
// 찾아야 할 번호와 찾으면 안 되는 번호
{
  const d = await PDFDocument.create(), f = await d.embedFont(StandardFonts.Helvetica), p = d.addPage([595, 842]);
  ['Call 1588-1234 now', 'Office (031)123-4567', 'Mobile +82 10 9876 5432', 'Mail test.person@example.com', 'Cell 01012345678',
   'Date 2026.12.29 amount 15881234', 'Doc 2026-1234-0001 ref 2026-12-29', 'Card 4111 1111 1111 1111', 'Biz no 124-81-00998', 'Bank account 123456-01-123456'].forEach((t, i) => p.drawText(t, { x: 60, y: 780 - i * 30, size: 14, font: f }));
  fs.writeFileSync(path.join(OUT, 'pii.pdf'), await d.save());
}

// 아주 작은 한글 문서(hwpx). 한글 프로그램에서 열려고 만든 것이 아니라 툴킷이 읽는 부분만 있어요.
const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ c >>> 1 : c >>> 1; t[n] = c >>> 0; } return t; })();
const crc32 = b => { let c = 0xffffffff; for (const x of b) c = CRC[(c ^ x) & 0xff] ^ c >>> 8; return (c ^ 0xffffffff) >>> 0; };
function zip(files) {
  const te = new TextEncoder(), parts = [], cds = []; let off = 0;
  for (const [name, data0] of files) {
    const data = typeof data0 === 'string' ? te.encode(data0) : data0, nm = te.encode(name), crc = crc32(data);
    const lh = Buffer.alloc(30); lh.writeUInt32LE(0x04034b50, 0); lh.writeUInt16LE(20, 4); lh.writeUInt16LE(0x0800, 6); lh.writeUInt32LE(crc, 14); lh.writeUInt32LE(data.length, 18); lh.writeUInt32LE(data.length, 22); lh.writeUInt16LE(nm.length, 26);
    const cd = Buffer.alloc(46); cd.writeUInt32LE(0x02014b50, 0); cd.writeUInt16LE(20, 4); cd.writeUInt16LE(20, 6); cd.writeUInt16LE(0x0800, 8); cd.writeUInt32LE(crc, 16); cd.writeUInt32LE(data.length, 20); cd.writeUInt32LE(data.length, 24); cd.writeUInt16LE(nm.length, 28); cd.writeUInt32LE(off, 42);
    parts.push(lh, nm, data); cds.push(cd, nm); off += 30 + nm.length + data.length;
  }
  const cdLen = cds.reduce((n, b) => n + b.length, 0), end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(files.length, 8); end.writeUInt16LE(files.length, 10); end.writeUInt32LE(cdLen, 12); end.writeUInt32LE(off, 16);
  return Buffer.concat([...parts.map(p => Buffer.from(p)), ...cds.map(p => Buffer.from(p)), end]);
}
// 사진이 든 PDF(용량 줄이기 점검용): 무늬와 잡티가 섞인 PNG 한 장
{
  const zlib = await import('zlib');
  const W = 2000, H = 1400, raw = Buffer.alloc((W * 3 + 1) * H);
  let seed = 7; const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
  for (let y = 0; y < H; y++) { const o = y * (W * 3 + 1); raw[o] = 0;
    for (let x = 0; x < W; x++) { const k = o + 1 + x * 3, n = rnd() * 40;
      raw[k] = 120 + 80 * Math.sin(x / 90) + n; raw[k + 1] = 120 + 80 * Math.cos(y / 70) + n; raw[k + 2] = 140 + 60 * Math.sin((x + y) / 120) + n; } }
  const chunk = (t, d) => { const b = Buffer.alloc(12 + d.length); b.writeUInt32BE(d.length, 0); b.write(t, 4, 'latin1'); d.copy(b, 8); b.writeUInt32BE(crc32(Buffer.concat([Buffer.from(t, 'latin1'), d])), 8 + d.length); return b; };
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(W, 0); ihdr.writeUInt32BE(H, 4); ihdr[8] = 8; ihdr[9] = 2;
  const png = Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
  const d = await PDFDocument.create(), img = await d.embedPng(png), p = d.addPage([595, 842]);
  p.drawImage(img, { x: 40, y: 200, width: 515, height: 360 });
  fs.writeFileSync(path.join(OUT, 'photo.pdf'), await d.save());
}
const LS = '<hp:linesegarray><hp:lineseg textpos="0" vertpos="0" vertsize="1000" textheight="1000" baseline="850" spacing="600" horzpos="0" horzsize="42520" flags="393216"/></hp:linesegarray>';
const P = (inner, id) => `<hp:p id="${id}" paraPrIDRef="0" styleIDRef="0" pageBreak="0" columnBreak="0" merged="0">${inner}${LS}</hp:p>`;
const R = t => `<hp:run charPrIDRef="0"><hp:t>${t}</hp:t></hp:run>`;
const SUB = ps => `<hp:subList id="" textDirection="HORIZONTAL" lineWrap="BREAK" vertAlign="TOP">${ps}</hp:subList>`;
const body = [
  P(R('담당자 홍길동(010-1234-5678, hong@example.com)이 접수했어요.'), 10),
  P(R('주민등록번호 900101-1234567, 사무실 02-345-6789'), 11),
  P('<hp:run charPrIDRef="0"><hp:t>나뉜 이름: 홍</hp:t></hp:run><hp:run charPrIDRef="1"><hp:t>길동 님</hp:t></hp:run>', 12),
  P(R('탭 낀 번호 010-<hp:tab width="4000" leader="0" type="1"/>9999-8888 끝'), 13),
  P(R('남겨 둘 번호 031-111-2222 입니다'), 14),
  P(R('이모지 😀 뒤 김영희 씨'), 15),
  P('<hp:run charPrIDRef="0"><hp:ctrl><hp:header id="1" applyPageType="BOTH">' + SUB(P(R('머리말 연락처 010-5555-6666'), 30)) + '</hp:header></hp:ctrl></hp:run>', 16),
  P('<hp:run charPrIDRef="0"><hp:t>각주가 붙은 글</hp:t><hp:ctrl><hp:footNote number="1" instId="7">' + SUB(P(R('각주 홍길동 메일 kim@test.co.kr'), 32)) + '</hp:footNote></hp:ctrl><hp:t> 뒤 글</hp:t></hp:run>', 17),
  P('<hp:run charPrIDRef="0"><hp:ctrl><hp:fieldBegin id="50" type="MEMO" name="" editable="1" dirty="0" zorder="-1" fieldid="0">' + SUB(P(R('메모: 홍길동 확인'), 33)) + '</hp:fieldBegin></hp:ctrl><hp:t>메모 붙은 글</hp:t></hp:run>', 18),
  P('<hp:run charPrIDRef="0"><hp:t>고친 기록 </hp:t><hp:deleteBegin Id="1" TcId="1"/><hp:t>지운 010-7777-1212</hp:t><hp:deleteEnd Id="1" TcId="1" paraend="0"/><hp:t> 끝</hp:t></hp:run>', 19),
  P('<hp:run charPrIDRef="0"><hp:ctrl><hp:fieldBegin id="70" type="BOOKMARK" name="홍길동 연락처" editable="0" dirty="0" zorder="-1" fieldid="0"/></hp:ctrl><hp:t>책갈피 글</hp:t></hp:run>', 20),
  P('<hp:run charPrIDRef="0"><hp:ctrl><hp:fieldBegin id="71" type="HYPERLINK" name="" editable="0" dirty="0" zorder="-1" fieldid="0"><hp:parameters cnt="1" name=""><hp:stringParam name="Path">mailto:hong@example.com</hp:stringParam></hp:parameters></hp:fieldBegin></hp:ctrl><hp:t>메일 보내기</hp:t></hp:run>', 21),
  P('<hp:run charPrIDRef="0"><hp:rect id="60"><hp:shapeComment>사진: 홍길동 증명사진</hp:shapeComment><hp:drawText lastWidth="1000" name="" editable="0">' + SUB(P(R('글상자 이메일 box@example.org'), 35)) + '</hp:drawText></hp:rect></hp:run>', 40),
  P(R('대표 1588-1234, (031)123-4567, +82 10 9876 5432, 0505 123 4567'), 42),
  P(R('날짜 2026.12.29 금액 1,500,000원 15881234 제2026-1234호 계좌 110-123-456789 번호 1234567890123'), 43)
];
const NS = 'xmlns:hp="http://www.hancom.co.kr/hwpml/2011/paragraph" xmlns:hs="http://www.hancom.co.kr/hwpml/2011/section"';
const hwpx = zip([
  ['mimetype', 'application/hwp+zip'],
  ['version.xml', '<?xml version="1.0" encoding="UTF-8"?><hv:HCFVersion xmlns:hv="http://www.hancom.co.kr/hwpml/2011/version" major="5" minor="1"/>'],
  ['Contents/content.hpf', '<?xml version="1.0" encoding="UTF-8"?><opf:package xmlns:opf="http://www.idpf.org/2007/opf/"><opf:metadata><opf:title>홍길동 접수 문서</opf:title><opf:meta name="creator" content="text">홍길동</opf:meta><opf:meta name="lastsaveby" content="text">Kim Tester</opf:meta></opf:metadata><opf:manifest><opf:item id="section0" href="Contents/section0.xml" media-type="application/xml"/></opf:manifest></opf:package>'],
  ['Contents/section0.xml', `<?xml version="1.0" encoding="UTF-8"?><hs:sec ${NS}>${body.join('')}</hs:sec>`],
  ['Preview/PrvText.txt', '담당자 홍길동(010-1234-5678, hong@example.com)이\r\n']
]);
fs.writeFileSync(path.join(OUT, 'pii.hwpx'), hwpx);
// 문서 비교용 한글 문서 두 판(지어낸 공고문). 본문, 표, 머리말, 각주, 메모, 지운 글이 있어요.
// 새 판에서 바꾼 것: 본문 날짜, 표의 금액, 머리말, 각주. 메모와 지운 글도 바꿨지만 비교하지 않아야 해요.
function cmpHwpx(v) {
  const n = v === 2;
  const TBL = cells => `<hp:run charPrIDRef="0"><hp:tbl id="80" rowCnt="1" colCnt="${cells.length}"><hp:tr>${cells.map((c, i) => `<hp:tc>${SUB(P(R(c), 90 + i))}</hp:tc>`).join('')}</hp:tr></hp:tbl></hp:run>`;
  const b = [
    P('<hp:run charPrIDRef="0"><hp:ctrl><hp:header id="1" applyPageType="BOTH">' + SUB(P(R(n ? '2027년 시범 사업 공고 (수정)' : '2027년 시범 사업 공고'), 60)) + '</hp:header></hp:ctrl></hp:run>', 1),
    P(R('제1조 목적 이 공고는 시범 사업 참여 기관을 모집하기 위한 것입니다.'), 2),
    P(R(n ? '제2조 신청 기간 2027년 2월 10일부터 2월 28일까지입니다.' : '제2조 신청 기간 2027년 2월 1일부터 2월 28일까지입니다.'), 3),
    P(TBL(['지원 금액', n ? '기관당 5천만 원' : '기관당 3천만 원', '지원 기간 12개월']), 4),
    P('<hp:run charPrIDRef="0"><hp:t>제3조 제출 서류는 신청서와 계획서입니다.</hp:t><hp:ctrl><hp:footNote number="1" instId="7">' + SUB(P(R(n ? '계획서 양식은 누리집에서 받아요.' : '계획서 양식은 별지 1을 따라요.'), 61)) + '</hp:footNote></hp:ctrl></hp:run>', 5),
    P('<hp:run charPrIDRef="0"><hp:ctrl><hp:fieldBegin id="50" type="MEMO" name="" editable="1" dirty="0" zorder="-1" fieldid="0">' + SUB(P(R(n ? '메모: 법무 검토 끝' : '메모: 법무 검토 필요'), 62)) + '</hp:fieldBegin></hp:ctrl><hp:t>제4조 문의는 담당 부서로 해 주세요.</hp:t></hp:run>', 6),
    P(`<hp:run charPrIDRef="0"><hp:t>제5조 선정 결과는 개별 통보합니다.</hp:t><hp:deleteBegin Id="1" TcId="1"/><hp:t>${n ? ' 다른 지운 글' : ' 지운 글'}</hp:t><hp:deleteEnd Id="1" TcId="1" paraend="0"/></hp:run>`, 7)
  ];
  return zip([
    ['mimetype', 'application/hwp+zip'],
    ['version.xml', '<?xml version="1.0" encoding="UTF-8"?><hv:HCFVersion xmlns:hv="http://www.hancom.co.kr/hwpml/2011/version" major="5" minor="1"/>'],
    ['Contents/content.hpf', `<?xml version="1.0" encoding="UTF-8"?><opf:package xmlns:opf="http://www.idpf.org/2007/opf/"><opf:metadata><opf:title>시범 사업 공고 ${v}판</opf:title></opf:metadata><opf:manifest><opf:item id="section0" href="Contents/section0.xml" media-type="application/xml"/></opf:manifest></opf:package>`],
    ['Contents/section0.xml', `<?xml version="1.0" encoding="UTF-8"?><hs:sec ${NS}>${b.join('')}</hs:sec>`]
  ]);
}
fs.writeFileSync(path.join(OUT, 'cmp_v1.hwpx'), cmpHwpx(1));
fs.writeFileSync(path.join(OUT, 'cmp_v2.hwpx'), cmpHwpx(2));
fs.writeFileSync(path.join(OUT, 'locked.hwpx'), (() => { const z = Buffer.from(cmpHwpx(1)); /* 목록의 첫 파일에 암호 표시(flag bit 0)를 켜요 */ const c = z.indexOf(Buffer.from([0x50, 0x4b, 0x01, 0x02])); z.writeUInt16LE(z.readUInt16LE(c + 8) | 1, c + 8); return z; })());
// 아주 작은 Word 문서(docx). 툴킷이 읽는 부분만 있어요.
{
  const W = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"';
  const P = t => `<w:p><w:r><w:t xml:space="preserve">${t}</w:t></w:r></w:p>`;
  const docXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document ${W}><w:body>
${P('지원자 홍길동, 연락처 010-1234-5678, 메일 hong@example.com')}
${P('주민등록번호 900101-1234567, 사업자등록번호 124-81-00998')}
${P('환급 계좌: 국민은행 123456-01-123456, 결제 카드 4111-1111-1111-1111')}
<w:p><w:r><w:t>나뉜 이름 홍</w:t></w:r><w:r><w:rPr><w:b/></w:rPr><w:t>길동</w:t></w:r></w:p>
${P('남겨 둘 대표번호 1588-1234')}
${P('날짜 2026-12-29, 문서 번호 2026-1234-0001, 금액 1,500,000원')}
<w:tbl><w:tr><w:tc>${P('김영희 010-5555-6666')}</w:tc><w:tc>${P('kim@test.co.kr')}</w:tc></w:tr></w:tbl>
<w:p><w:r><w:t xml:space="preserve">고친 기록 </w:t></w:r><w:del w:id="1" w:author="박수정" w:date="2026-12-30T00:00:00Z"><w:r><w:delText>옛 번호 010-7777-1212</w:delText></w:r></w:del></w:p>
<w:p><w:hyperlink r:id="rIdMail"><w:r><w:t>메일 보내기</w:t></w:r></w:hyperlink><w:r><w:fldChar w:fldCharType="begin"/></w:r><w:r><w:instrText xml:space="preserve"> HYPERLINK "mailto:hong@example.com" </w:instrText></w:r></w:p>
<w:p><w:r><w:drawing><wp:inline xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing"><wp:docPr id="1" name="글상자" descr="홍길동 사진"/></wp:inline></w:drawing></w:r><w:r><w:pict><v:shape xmlns:v="urn:schemas-microsoft-com:vml"><v:textbox><w:txbxContent>${P('글상자 이메일 box@example.org')}</w:txbxContent></v:textbox></v:shape></w:pict></w:r></w:p>
<w:sectPr><w:headerReference w:type="default" r:id="rIdH"/></w:sectPr></w:body></w:document>`;
  const docx = zip([
    ['[Content_Types].xml', '<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>'],
    ['_rels/.rels', '<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>'],
    ['word/document.xml', docXml],
    ['word/_rels/document.xml.rels', '<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rIdMail" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/hyperlink" Target="mailto:hong@example.com" TargetMode="External"/></Relationships>'],
    ['word/header1.xml', `<?xml version="1.0" encoding="UTF-8"?><w:hdr ${W}>${P('머리말 담당 02-345-6789')}</w:hdr>`],
    ['word/footnotes.xml', `<?xml version="1.0" encoding="UTF-8"?><w:footnotes ${W}><w:footnote w:id="1">${P('각주 추천인 이민수 010-3333-4444')}</w:footnote></w:footnotes>`],
    ['word/comments.xml', `<?xml version="1.0" encoding="UTF-8"?><w:comments ${W}><w:comment w:id="0" w:author="이검토" w:initials="LG">${P('확인 필요 010-9999-8888')}</w:comment></w:comments>`],
    ['docProps/core.xml', '<?xml version="1.0" encoding="UTF-8"?><cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:title>홍길동 지원서</dc:title><dc:creator>홍길동</dc:creator><cp:lastModifiedBy>김담당</cp:lastModifiedBy></cp:coreProperties>']
  ]);
  fs.writeFileSync(path.join(OUT, 'pii.docx'), docx);
  // 문서 비교: 한글 1판과 같은 내용의 Word 문서
  const T = c => `<w:tc>${P(c)}</w:tc>`;
  const cmpXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document ${W}><w:body>
${P('제1조 목적 이 공고는 시범 사업 참여 기관을 모집하기 위한 것입니다.')}
${P('제2조 신청 기간 2027년 2월 1일부터 2월 28일까지입니다.')}
<w:tbl><w:tr>${T('지원 금액')}${T('기관당 3천만 원')}${T('지원 기간 12개월')}</w:tr></w:tbl>
<w:p><w:r><w:t>제3조 제출 서류는 신청서와 계획서입니다.</w:t></w:r><w:r><w:footnoteReference w:id="1"/></w:r></w:p>
${P('제4조 문의는 담당 부서로 해 주세요.')}
${P('제5조 선정 결과는 개별 통보합니다.')}
<w:sectPr><w:headerReference w:type="default" r:id="rIdH"/></w:sectPr></w:body></w:document>`;
  fs.writeFileSync(path.join(OUT, 'cmp_v1.docx'), zip([
    ['[Content_Types].xml', '<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>'],
    ['_rels/.rels', '<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>'],
    ['word/document.xml', cmpXml],
    ['word/header1.xml', `<?xml version="1.0" encoding="UTF-8"?><w:hdr ${W}>${P('2027년 시범 사업 공고')}</w:hdr>`],
    ['word/footnotes.xml', `<?xml version="1.0" encoding="UTF-8"?><w:footnotes ${W}><w:footnote w:id="1">${P('계획서 양식은 별지 1을 따라요.')}</w:footnote></w:footnotes>`]
  ]));
}
fs.writeFileSync(path.join(OUT, 'old.doc'), Buffer.concat([Buffer.from('d0cf11e0a1b11ae1', 'hex'), Buffer.alloc(600)]));
// 받지 않아야 하는 것: 예전 .hwp, 잠긴 문서, 서명 문서
fs.writeFileSync(path.join(OUT, 'old.hwp'), Buffer.concat([Buffer.from('d0cf11e0a1b11ae1', 'hex'), Buffer.alloc(600)]));
// 암호가 이미 걸린 PDF(열기 암호 old-pass-1): 암호 걸기에서 새 암호로 바꿔 거는지 봐요
{
  const mupdf = await import(path.join(ROOT, 'vendor/mupdf-1.28.6/mupdf.js'));
  const d = mupdf.Document.openDocument(fs.readFileSync(path.join(OUT, 'pii.pdf')), 'application/pdf').asPDF();
  fs.writeFileSync(path.join(OUT, 'enc_old.pdf'), d.saveToBuffer('encrypt=aes-256,user-password=old-pass-1,owner-password=old-pass-1,permissions=-1').asUint8Array().slice());
}
// 도장 그림: 흰 바탕에 빨간 동그라미(바탕 있는 PNG)와 투명 바탕 PNG. 지어낸 도형이에요.
{
  const zlib = await import('zlib');
  const crcT = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
  const crc = b => { let c = 0xffffffff; for (const x of b) c = crcT[(c ^ x) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
  const chunk = (t, d) => { const len = Buffer.alloc(4); len.writeUInt32BE(d.length); const td = Buffer.concat([Buffer.from(t, 'latin1'), d]); const c = Buffer.alloc(4); c.writeUInt32BE(crc(td)); return Buffer.concat([len, td, c]); };
  const png = (w, h, px) => {
    const raw = Buffer.alloc((w * 4 + 1) * h);
    for (let y = 0; y < h; y++) { raw[y * (w * 4 + 1)] = 0; for (let x = 0; x < w; x++) { const p = px(x, y), o = y * (w * 4 + 1) + 1 + x * 4; raw[o] = p[0]; raw[o + 1] = p[1]; raw[o + 2] = p[2]; raw[o + 3] = p[3]; } }
    const ih = Buffer.alloc(13); ih.writeUInt32BE(w, 0); ih.writeUInt32BE(h, 4); ih[8] = 8; ih[9] = 6;
    return Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), chunk('IHDR', ih), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
  };
  const ring = (x, y, w) => { const d = Math.hypot(x - w / 2, y - w / 2); return d < w / 2 - 4 && d > w / 2 - 22; };
  fs.writeFileSync(path.join(OUT, 'seal_white.png'), png(200, 200, (x, y) => ring(x, y, 200) || (Math.abs(x - 100) < 10 && Math.abs(y - 100) < 50) ? [220, 20, 30, 255] : [255, 255, 255, 255]));
  fs.writeFileSync(path.join(OUT, 'seal_clear.png'), png(300, 150, (x, y) => (y > 60 && y < 90 && x > 20 && x < 280) || (x > 135 && x < 165 && y > 20 && y < 130) ? [20, 40, 200, 255] : [0, 0, 0, 0]));
}
console.log('fixtures:', fs.readdirSync(OUT).join(', '));
