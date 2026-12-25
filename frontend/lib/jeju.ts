// 돌몽이 말투: 문장은 표준어 그대로 두고 문장 끝 어미만 제주어로 바꾼다.
// backend/app/consult/jeju.py와 같은 규칙이다. tests/jeju-cases.json(서버가 만든 정답)으로 둘이 같은지 확인한다.
const B = 17;
const L = 8;
const M = 16; // 받침 번호: ㅂ, ㄹ, ㅁ

/** 받침 규칙보다 먼저 바꾸는 말. 서버의 jeju_rules.json과 같아야 한다(테스트가 비교한다). */
export const WORDS: Record<string, string> = {
  안녕하세요: "혼저 옵서예",
  반가워요: "반갑수다",
  고마워요: "고맙수다",
  감사해요: "고맙수다",
  감사합니다: "고맙수다",
  아니에요: "아니우다",
  아니요: "아니우다",
  커요: "크우다",
  달라요: "다르우다",
  괜찮아요: "괜찮수다",
  몰라요: "몰라마씸",
};
const BY_LENGTH = Object.entries(WORDS).sort((a, b) => b[0].length - a[0].length);

const code = (ch: string | undefined) => (ch ? ch.charCodeAt(0) - 0xac00 : -1);
const isSyllable = (c: number) => c >= 0 && c < 11172;
const jong = (ch: string | undefined) => (isSyllable(code(ch)) ? code(ch) % 28 : -1);
const setJong = (ch: string, j: number) => {
  const c = code(ch);
  return isSyllable(c) ? String.fromCharCode(0xac00 + c - (c % 28) + j) : ch;
};

function convertWord(w: string): string {
  for (const [from, to] of BY_LENGTH) if (w.endsWith(from)) return w.slice(0, -from.length) + to;
  if (w.endsWith("습니다")) return w.slice(0, -3) + "수다";
  if (w.endsWith("습니까")) return w.slice(0, -3) + "수꽈";
  if (w.length >= 3 && /니[다까]$/.test(w) && jong(w.at(-3)) === B) {
    const stem = w.at(-3) === "합" ? "허" : setJong(w.at(-3)!, 0);
    return w.slice(0, -3) + stem + (w.endsWith("니다") ? "우다" : "우꽈");
  }
  if (!w.endsWith("요") || w.length < 2) return w;
  const s = w.slice(0, -1);
  const last = s.at(-1)!;
  const before = s.at(-2);
  if (s.endsWith("이에")) return s.slice(0, -2) + "이우다";
  if (last === "예") return s.slice(0, -1) + "우다";
  if (last === "세" && before) {
    return s.slice(0, -2) + (before === "하" ? "헙" : jong(before) === 0 ? setJong(before, B) : before + "읍") + "서";
  }
  if (last === "게" && jong(before) === L) return s.slice(0, -2) + setJong(before!, 0) + "쿠다";
  if (last === "까") return s + "마씸";
  if (last === "네" && before) return s.slice(0, -1) + "수다";
  if (last === "해") return s.slice(0, -1) + "허우다";
  if (last === "돼" || last === "되") return s.slice(0, -1) + "됨수다";
  if (last === "워" && before) return s.slice(0, -1) + "웁수다";
  if ((last === "어" || last === "아") && jong(before) > 0) return s.slice(0, -1) + "수다";
  if (jong(last) === 0) return s.slice(0, -1) + setJong(last, M) + "수다";
  return w;
}

/** 문장 끝(문장부호, 줄 끝, 괄호 앞)에서만 바꾼다. 링크와 주소는 건드리지 않는다. */
export function jeju(text: string): string {
  return text.replace(/([^\s<>(]*?[가-힣])([^\s<>가-힣(]*)(?=\s|$|<|\()/g, (whole, core: string, mark: string, at: number) => {
    if (core.includes("](") || core.startsWith("http")) return whole;
    const after = text.slice(at + whole.length, at + whole.length + 3);
    const beforeParen = after.trimStart().startsWith("(");
    if (!(/[.?!~:…]/.test(mark) || after === "" || "\n<".includes(after[0]) || beforeParen)) return whole;
    if (!mark && beforeParen && !/(어요|아요|해요|예요|에요|워요|돼요)$/.test(core)) return whole;
    let out = convertWord(core);
    if (mark.includes("?") && out !== core && /[수우]다$/.test(out)) out = out.slice(0, -1) + "꽈";
    return out + mark;
  });
}
