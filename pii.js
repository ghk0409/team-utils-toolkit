/* 개인정보 찾기 규칙. PDF 가리기(more.js)와 한글·Word 문서 가리기(hwpx.js)가 함께 써요.
   re로 후보를 찾고, check가 있으면 한 번 더 걸러요(검증 숫자, 주변 낱말).
   - 전화번호: 휴대폰, 지역번호(괄호), 070·050x, +82, 1588 같은 대표번호(띄우거나 줄 그은 것만).
   - 주민등록번호: 앞 6자리가 날짜 모양일 때만.
   - 카드번호: 4자리씩 띄운 16자리, 4-6-5(15자리), 붙여 쓴 15~16자리(3~6으로 시작). 모두 카드 검증 숫자(Luhn)가 맞을 때만.
   - 사업자등록번호: 123-45-67890 꼴이고 검증 숫자가 맞을 때만.
   - 계좌번호: 줄(-)로 나뉜 10~14자리 가운데, 은행에서 흔히 쓰는 모양이거나 바로 앞에 계좌·입금·은행 이름 같은 말이 있을 때만.
     붙여 쓴 계좌번호와 낯선 모양은 찾지 못해요. */
(function (g) {
  'use strict';
  const digits = s => s.replace(/\D/g, '');
  const luhn = s => { const d = digits(s); let sum = 0; for (let i = 0; i < d.length; i++) { let n = +d[d.length - 1 - i]; if (i % 2) { n *= 2; if (n > 9) n -= 9; } sum += n; } return sum % 10 === 0; };
  const sameAll = s => /^(\d)\1+$/.test(digits(s));
  // 사업자등록번호 검증: 가중치 1,3,7,1,3,7,1,3,5
  function bizno(s) {
    const d = digits(s).split('').map(Number); if (d.length !== 10 || sameAll(s)) return false;
    const w = [1, 3, 7, 1, 3, 7, 1, 3, 5]; let sum = 0;
    for (let i = 0; i < 9; i++) sum += d[i] * w[i];
    sum += Math.floor(d[8] * 5 / 10);
    return (10 - sum % 10) % 10 === d[9];
  }
  // 은행에서 흔히 쓰는 계좌번호 모양(자리 수 묶음)
  const SHAPES = new Set(['6-2-6', '3-3-6', '4-3-6', '3-6-5', '3-4-4-2', '3-6-2-3', '4-2-7', '3-2-6', '6-2-7', '3-2-5-1', '4-4-5', '3-3-5', '6-6-2']);
  const NEAR = /(계좌|계 좌|입금|송금|이체|은행|예금주|통장|뱅크|account|bank|농협|국민|신한|우리|하나|기업|카카오|토스|케이뱅크|우체국|새마을|수협|신협|씨티|SC제일|부산|대구|경남|광주|전북|제주|산업)[^\n\d]{0,12}$/i;
  const PHONE = /(?<!\d[-.]?|\+)(?:\+82[-.\s]?(?:\(0\)\s?)?(?:1[016789]|2|[3-6][1-5]|70)[-.\s)]{0,2}\d{3,4}[-.\s]?\d{4}|\((?:02|0[3-6][1-5]|070|050[2-8])\)\s?\d{3,4}[-.\s]?\d{4}|(?:01[016789]|02|0[3-6][1-5]|070|050[2-8])[-.\s)]?\d{3,4}[-.\s]?\d{4}|1[5689]\d{2}[-.\s]\d{4})(?!\d|[-.]\d)/g;
  function account(s, text, at) {
    const d = digits(s); if (d.length < 10 || d.length > 14 || sameAll(s)) return false;
    // 전화번호, 사업자등록번호, 카드번호로 잡히는 것은 그쪽에 맡겨요.
    PHONE.lastIndex = 0; const ph = PHONE.exec(s); if (ph && ph[0] === s) return false;
    if (/^\d{3}-\d{2}-\d{5}$/.test(s) && bizno(s)) return false;
    // 날짜(2026-12-29-…)로 시작하는 번호는 빼요.
    if (/^(19|20)\d{2}-(0?[1-9]|1[0-2])-/.test(s)) return false;
    const shape = s.split('-').map(x => x.length).join('-');
    return SHAPES.has(shape) || NEAR.test(text.slice(Math.max(0, at - 24), at));
  }
  const PII = {
    phone: { name: '전화번호', re: PHONE },
    email: { name: '이메일', re: /[\w.+-]+@[\w-]+(\.[\w-]+)+/g },
    rrn: { name: '주민등록번호', re: /(?<!\d)\d{2}(?:0[1-9]|1[0-2])(?:0[1-9]|[12]\d|3[01])[-\s]?[1-8]\d{6}(?!\d)/g },
    card: { name: '카드번호', re: /(?<!\d[-\s]?)(?:\d{4}([-\s])\d{4}\1\d{4}\1\d{4}|\d{4}([-\s])\d{6}\2\d{5}|[3-6]\d{14,15})(?![-\s]?\d)/g, check: s => luhn(s) && !sameAll(s) },
    biz: { name: '사업자등록번호', re: /(?<!\d[-.]?)\d{3}-\d{2}-\d{5}(?!\d|[-.]\d)/g, check: bizno },
    account: { name: '계좌번호', re: /(?<!\d[-.]?)\d{2,6}(?:-\d{1,7}){2,3}(?!\d|[-.]\d)/g, check: account }
  };
  // 낱말과 고른 종류로 찾기 규칙 목록을 만들어요. 쓸 때마다 새 정규식이라 lastIndex가 섞이지 않아요.
  function rules(kinds, words = []) {
    const r = kinds.filter(k => PII[k]).map(k => ({ kind: k, name: PII[k].name, re: new RegExp(PII[k].re.source, 'g'), check: PII[k].check || null, pat: true }));
    for (const w of words) if (w.trim()) r.push({ name: w.trim(), re: new RegExp(w.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s*'), 'gi'), check: null, pat: false });
    return r;
  }
  // 한 글에서 규칙에 맞는 곳을 모두 찾아요: [{ s, e, text, rule }]
  function scan(text, rs) {
    const out = [];
    for (const r of rs) {
      r.re.lastIndex = 0; let m;
      while ((m = r.re.exec(text))) {
        if (!m[0].length) { r.re.lastIndex++; continue; }
        if (r.check && !r.check(m[0], text, m.index)) continue;
        out.push({ s: m.index, e: m.index + m[0].length, text: m[0], rule: r });
      }
    }
    return out;
  }
  g.PII = { PII, rules, scan, luhn, bizno };
})(typeof window !== 'undefined' ? window : globalThis);
