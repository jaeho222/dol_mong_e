// 화면 문구와 선택지는 여기서 고친다.
import type { Conditions, Factor } from "./api";

export const POSE = {
  hello: "/dolmong/hello.webp",
  search: "/dolmong/search.webp",
  calc: "/dolmong/calc.webp",
  done: "/dolmong/done.webp",
  main: "/dolmong/main.webp",
  signature: "/dolmong/signature.webp",
  front: "/dolmong/front.webp",
  three4: "/dolmong/three4.webp",
  side: "/dolmong/side.webp",
  back: "/dolmong/back.webp",
} as const;
export type Pose = keyof typeof POSE;

export const DAYS: [number, string][] = [
  [14, "2주"],
  [30, "한 달"],
  [60, "두 달"],
  [90, "석 달"],
  [180, "반년"],
  [365, "1년"],
];
export const BUDGETS = [150, 200, 300, 400, 600, 1000, 2000];

export type OptionKey = "remote_work" | "prefer_quiet" | "with_kids" | "with_pet";
export const OPTIONS: { key: OptionKey; label: string }[] = [
  { key: "remote_work", label: "원격근무" },
  { key: "prefer_quiet", label: "한적한 곳" },
  { key: "with_kids", label: "아이와 함께" },
  { key: "with_pet", label: "반려동물" },
];

/** '가장 중요한 것 3가지'. 누른 순서대로 3, 2, 1배로 본다(backend engine/region.py). */
export const PRIORITIES: { key: Factor; label: string; icon: string }[] = [
  { key: "비용", label: "비용", icon: "cost" },
  { key: "교통", label: "교통", icon: "transit" },
  { key: "생활편의", label: "편의시설", icon: "convenience" },
  { key: "의료", label: "의료", icon: "medical" },
  { key: "조용함", label: "한적함", icon: "quiet" },
  { key: "자연", label: "자연 환경", icon: "nature" },
  { key: "날씨", label: "날씨", icon: "weather" },
  { key: "맛집", label: "맛집", icon: "food" },
  { key: "밤길안심", label: "안전", icon: "safety" },
];
export const FACTOR_LABEL = Object.fromEntries(PRIORITIES.map((p) => [p.key, p.label])) as Record<Factor, string>;

/** 생활 점수 상위 두 항목으로 짓는 동네 성격: [꾸미는 말, 이어 주는 말] */
export const TRAITS: Partial<Record<Factor, [string, string]>> = {
  교통: ["버스 잘 다니는", "버스 잘 다니고"],
  생활편의: ["편의시설 가까운", "편의시설 가깝고"],
  의료: ["병원 가까운", "병원 가깝고"],
  날씨: ["날씨 좋은", "날씨 좋고"],
  조용함: ["한적한", "한적하고"],
  자연: ["자연 환경 좋은", "자연 환경 좋고"],
  맛집: ["맛집 많은", "맛집 많고"],
  밤길안심: ["안전한", "안전하고"],
};

/** 머무는 기간에 걸리는 것만 보여 주는 제주 계절 달력 */
export const SEASONS: { months: number[]; text: string; warn?: boolean }[] = [
  { months: [10, 11, 12, 1], text: "노지 귤 따는 철" },
  { months: [12, 1, 2, 3], text: "동백꽃 피는 철" },
  { months: [12, 1, 2], text: "한라산에 눈, 산간 도로가 자주 통제돼요", warn: true },
  { months: [3, 4], text: "유채꽃과 벚꽃 피는 철" },
  { months: [3, 4, 5], text: "황사·미세먼지가 잦은 철", warn: true },
  { months: [4, 5], text: "고사리 꺾는 철" },
  { months: [6, 7], text: "수국 피는 철" },
  { months: [6, 7], text: "장마철, 빨래가 잘 안 말라요", warn: true },
  { months: [7, 8], text: "해수욕장 여는 철" },
  { months: [9], text: "선선한 바람과 함께 가을 제주가 시작되는 철" },
  { months: [8, 9], text: "태풍이 올 수 있어요", warn: true },
  { months: [10, 11], text: "오름에 억새 피는 철" },
];

/** 동네 지수의 이름과 순서. 서버가 눈에 띄는 차이가 있는 지수만 보낸다. */
export const INDICES: [string, string][] = [
  ["laundry", "빨래 지수"],
  ["hair", "산발 지수"],
  ["rentacar", "렌터카 수"],
  ["gyul", "귤 시즌"],
  ["nopo", "노포 지수"],
  ["oreum", "오름 부자 지수"],
  ["trend", "요즘 뜨는 동네"],
  ["gyul_sweet", "귤 당도"],
  ["food", "맛집 지수"],
  ["festival", "동네 축제"],
  ["pet", "댕댕이 지수"],
  ["noise", "비행기 소리"],
  ["flood", "침수 주의"],
  ["snow", "폭설 주의"],
];

export const SUPPORT_URL = "https://www.jeju.go.kr/move/index.htm";

/** 돌몽이가 귤을 들고 뛰다 넘어지고 줍는 세 장면. */
export const LOADER = {
  frameMs: 2500,
  minMs: 1200, // 결과가 바로 와도 이만큼은 보여 준다
  frames: [
    { img: "/dolmong/sd-run.webp", text: "돌몽이가 귤을 갖고 오고 있어요.", named: "돌몽이가 {name}님에게 줄 귤을 갖고 오고 있어요." },
    { img: "/dolmong/sd-trip.webp", text: "돌몽이가 넘어졌어요. 잠시만 기다려주세요." },
    { img: "/dolmong/sd-pick.webp", text: "돌몽이가 귤을 주워담고 있어요. 잠시만 기다려주세요." },
  ] as { img: string; text: string; named?: string }[],
};

type Answer = { label: string; sub?: string; set: Partial<Conditions>; react?: string };
export type OnboardingStep =
  | { type: "intro" | "ready"; pose: Pose; say: string; sub?: string; cta: string }
  | { type: "name" | "month"; pose: Pose; say: string; sub?: string }
  | { type: "choice"; pose: Pose; say: string; sub?: string; react?: string; options: Answer[] };

/** 첫 방문 문답. 돌몽이 대사는 처음부터 제주어로 적어 둔 것이 많다. 표준어 어미만 jeju()가 바꾼다. */
export const ONBOARDING: OnboardingStep[] = [
  { type: "intro", pose: "hello", say: "혼저 옵서예! 제주살이 동모 돌몽이우다!", sub: "동모는 제주말로 친구라는 뜻이우다. 몇 가지만 물어보고 같이 살 동네를 찾아보쿠다!", cta: "좋수다, 같이 찾아봅주!" },
  { type: "name", pose: "front", say: "돌몽이가 뭐라고 부르면 좋수꽈?", sub: "별명도 좋수다! 안 적고 넘어가도 괜찮수다." },
  { type: "month", pose: "front", say: "언제쯤 제주에 올 거우꽈?" },
  {
    type: "choice", pose: "three4", say: "제주에서 얼마나 머물 거우꽈?",
    options: [
      { label: "2주", sub: "짧게 맛보기", set: { days: 14 }, react: "짧고 굵게! 알차게 지내봅주!" },
      { label: "한 달", set: { days: 30 }, react: "한 달이면 제주를 호꼼 더 알아갈 수 있수다!" },
      { label: "두 달", set: { days: 60 }, react: "두 달이면 제주 생활에 제법 익숙해지쿠다!" },
      { label: "석 달", set: { days: 90 }, react: "석 달이면 동네 삼춘들도 얼굴 알아보쿠다!" },
      { label: "반년", set: { days: 180 }, react: "반년이면 연세 집도 같이 따져보쿠다!" },
      { label: "1년", sub: "진짜 살아보기", set: { days: 365 }, react: "1년이면 거의 제주 사람 다 되쿠다!" },
    ],
  },
  {
    type: "choice", pose: "hello", say: "누구랑 같이 올 거우꽈?",
    options: [
      { label: "혼자", set: { people: 1, with_kids: false }, react: "혼자 와도 걱정 마십서! 돌몽이가 있수다!" },
      { label: "둘이서", sub: "친구·연인·부부", set: { people: 2, with_kids: false }, react: "둘이면 숙소비도 나눌 수 있수다!" },
      { label: "아이와 가족", set: { people: 3, with_kids: true }, react: "아이랑 지내기 좋은 동네도 살펴보쿠다!" },
    ],
  },
  {
    type: "choice", pose: "hello", say: "반려동물도 같이 올 거우꽈?",
    options: [
      { label: "네, 같이 와요!", set: { with_pet: true }, react: "동물병원 있는 동네도 같이 보쿠다!" },
      { label: "아니요, 사람끼리 가요", set: { with_pet: false }, react: "알았수다! 그럼 다음으로 가봅주!" },
    ],
  },
  {
    type: "choice", pose: "side", say: "제주에서 차는 빌릴 거우꽈?",
    options: [
      { label: "렌터카 빌릴래요", set: { car: true }, react: "렌터카 비용도 꼼꼼히 챙겨보쿠다!" },
      { label: "버스 타고 걸을래요", set: { car: false }, react: "그럼 버스 잘 다니는 동네가 좋쿠다!" },
    ],
  },
  {
    type: "choice", pose: "calc", say: "전부 합쳐서 예산은 얼마쯤 생각햄수꽈?", sub: "숙소, 차, 식비, 공과금까지 몽땅 합친 금액이우다!", react: "예산에 맞는 동네를 찾아보쿠다!",
    options: [
      { label: "150만 원 이하", set: { budget_total: 150 } },
      { label: "200만 원 이하", set: { budget_total: 200 } },
      { label: "300만 원 이하", set: { budget_total: 300 } },
      { label: "600만 원 이하", set: { budget_total: 600 } },
      { label: "1,000만 원 이하", set: { budget_total: 1000 } },
      { label: "아직 모르겠어요", set: { budget_total: null }, react: "괜찮수다! 동네마다 얼마 드는지 알려드리쿠다!" },
    ],
  },
  {
    type: "choice", pose: "search", say: "밤 10시, 제주에서 뭐 하고 있을 거 닮수꽈?",
    options: [
      { label: "이미 꿈나라", sub: "일찍 자고 일찍 일어나요", set: { prefer_quiet: true }, react: "조용하고 한적한 동네로 찾아보쿠다! 쉿!" },
      { label: "동네 술집에서 한 잔", sub: "밤에도 놀고 싶어요", set: { prefer_quiet: false }, react: "밤에도 활기찬 동네가 좋쿠다!" },
    ],
  },
  {
    type: "choice", pose: "calc", say: "제주에서도 일해야 햄수꽈?",
    options: [
      { label: "노트북은 필수예요", set: { remote_work: true }, react: "일하기 좋은 카페랑 도서관도 챙겨보쿠다!" },
      { label: "완전히 쉬러 가요", set: { remote_work: false }, react: "좋수다! 일 생각은 공항에 두고 옵서!" },
    ],
  },
  { type: "ready", pose: "done", say: "이제 거의 다 됐수다! 우리 같이 살 동네 찾아봅주!", cta: "우리 동네 찾으러 갑주!" },
];
