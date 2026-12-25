import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { defaults, fromQuery, merge, startMonths, toQuery } from "../lib/conditions.ts";
import { apply, EMPTY, pieces, readEvents } from "../lib/consult.ts";
import { jeju, WORDS } from "../lib/jeju.ts";
import { josa, period, seasonEvents } from "../lib/text.ts";

const NOW = new Date("2026-12-31T16:00:00Z"); // 한국은 이미 1월 1일

test("제주어 변환이 서버와 글자까지 같다", () => {
  const { words, cases } = JSON.parse(readFileSync(new URL("./jeju-cases.json", import.meta.url), "utf8"));
  assert.deepEqual(WORDS, words);
  for (const [plain, dialect] of cases) assert.equal(jeju(plain), dialect);
});

test("출발 달은 한국 날짜로 다음 달부터 12달이다", () => {
  assert.deepEqual([startMonths(NOW)[0], startMonths(NOW).length], ["2027-02-01", 12]);
});

test("조건을 주소에 담았다가 그대로 읽는다", () => {
  const c = { ...defaults(NOW), days: 60, car: false, budget_total: 300, with_pet: true, priorities: ["비용", "자연"] as const };
  const cond = { ...c, priorities: [...c.priorities] };
  assert.deepEqual(fromQuery(new URLSearchParams(toQuery(cond, "aewol")), NOW), cond);
});

test("주소의 잘못된 값은 버린다", () => {
  const bad = new URLSearchParams("start=2027-13&days=9999&people=x&budget=-5&first=없는것,비용&with=??");
  assert.deepEqual(fromQuery(bad, NOW), { ...defaults(NOW), priorities: ["비용"] });
});

test("제안을 합칠 때 말하지 않은 조건은 그대로 둔다", () => {
  const c = { ...defaults(NOW), budget_total: 300 };
  assert.equal(merge(c, { days: 60 }).budget_total, 300);
  assert.equal(merge(c, { budget_total: null }).budget_total, null);
});

test("이벤트가 중간에서 끊겨 와도 이어서 읽는다", async () => {
  const bytes = new TextEncoder().encode('data: {"type":"line","text":"돌몽이"}\n\ndata: {"type":"reset"}\n\n');
  const stream = new ReadableStream<Uint8Array>({
    start(c) {
      for (let i = 0; i < bytes.length; i += 5) c.enqueue(bytes.slice(i, i + 5));
      c.close();
    },
  });
  const got = [];
  for await (const e of readEvents(stream)) got.push(e);
  assert.deepEqual(got, [{ type: "line", text: "돌몽이" }, { type: "reset" }]);
});

test("다시 쓰라는 신호가 오면 받은 글을 지우고, 처음부터면 과정도 지운다", () => {
  const step = { type: "step" as const, id: "1", tool: "t", label: "찾기", state: "running" as const, found: [], sources: [] };
  let a = apply(apply(EMPTY, step), { ...step, state: "done" });
  assert.deepEqual(a.steps.map((s) => s.state), ["done"]);
  a = apply(a, { type: "line", text: "가" });
  assert.deepEqual([apply(a, { type: "reset" }).steps.length, apply(a, { type: "reset" }).lines.length], [1, 0]);
  assert.deepEqual(apply(a, { type: "restart" }), EMPTY);
});

test("답은 굵은 글씨와 https 링크만 알아듣는다", () => {
  assert.deepEqual(pieces("- **애월** [식당](https://a.b/c) 끝"), [
    { text: "- " }, { text: "애월", bold: true }, { text: " " }, { text: "식당", href: "https://a.b/c" }, { text: " 끝" },
  ]);
  assert.deepEqual(pieces("[x](javascript:alert(1)) <b>"), [{ text: "[x](javascript:alert(1)) <b>" }]);
});

test("조사와 기간, 계절", () => {
  assert.deepEqual([josa("애월읍", "은", "는"), josa("표선", "은", "는"), josa("비용", "이", "가")], ["애월읍은", "표선은", "비용이"]);
  assert.deepEqual([period(30), period(45)], ["한 달", "45일"]);
  assert.ok(seasonEvents(12, 60).some((e) => e.warn));
});
