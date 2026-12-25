import AxeBuilder from "@axe-core/playwright";
import { expect, type Page, test } from "@playwright/test";

const SEEN = () => localStorage.setItem("dolmong.onboarded", "1");
const overflow = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
const axe = async (page: Page) => (await new AxeBuilder({ page }).analyze()).violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(" ")}`);

// 사진은 밖에서 오므로 테스트에서는 막는다. 못 불러왔을 때의 화면도 함께 확인하게 된다.
test.beforeEach(async ({ page }) => {
  await page.route("https://upload.wikimedia.org/**", (r) => r.abort());
});

for (const colorScheme of ["light", "dark"] as const) {
  test(`접근성과 가로 넘침 (${colorScheme})`, async ({ page }) => {
    await page.addInitScript(SEEN);
    await page.emulateMedia({ colorScheme, reducedMotion: "reduce" });
    for (const path of ["/", "/?days=30&budget=280&first=비용", "/data", "/ops", "/no-such-page"]) {
      await page.goto(path);
      expect(await axe(page), path).toEqual([]);
      expect(await overflow(page), path).toBe(0);
    }
    await page.goto("/");
    await page.getByRole("button", { name: "돌몽이에게 물어보기" }).click();
    await page.getByRole("button", { name: "예산 줄이는 방법" }).click();
    await expect(page.getByText("돌몽이가 확인한 것")).toBeVisible();
    expect(await axe(page)).toEqual([]);
  });
}

test("문답도 접근성을 지키고, 고른 조건이 본 화면에 담긴다", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: /혼저 옵서예/ })).toBeVisible();
  expect(await axe(page)).toEqual([]);
  await page.getByRole("button", { name: "좋수다, 같이 찾아봅주!" }).click();
  await page.getByLabel("부를 이름").fill("몽이");
  const next = page.getByRole("button", { name: "계속", exact: true });
  await next.click();
  await page.getByRole("button", { name: /^3월/ }).click();
  await next.click();
  for (const answer of ["두 달", "혼자", "아니요, 사람끼리 가요", "버스 타고 걸을래요", "아직 모르겠어요", "이미 꿈나라", "노트북은 필수예요"]) {
    await page.getByRole("button", { name: new RegExp(`^${answer}`) }).click();
    await next.click();
  }
  await page.getByRole("button", { name: "우리 동네 찾으러 갑주!" }).click();
  await expect(page.getByText("추천 1위")).toBeVisible({ timeout: 15_000 });
  await page.getByRole("button", { name: "전체 동네 비교하기" }).click();
  await expect(page.locator("#result")).toContainText("3월 출발, 두 달, 1명, 버스와 도보, 원격근무, 한적한 곳");
  await page.reload();
  await expect(page.locator("#result")).toContainText("3월 출발, 두 달, 1명");
  await expect(page.getByRole("dialog")).toHaveCount(0);
});

test("조건을 바꾸면 다시 계산하고 무엇이 달라졌는지 알려 준다", async ({ page }) => {
  await page.addInitScript(SEEN);
  await page.goto("/");
  await page.getByLabel("이동").selectOption("bus");
  await expect(page.getByRole("status").filter({ hasText: "바꾼 결과예요" })).toContainText("줄었어요");
  await expect(page).toHaveURL(/car=no/);
  await page.getByRole("button", { name: "자연 환경", exact: true }).click();
  await expect(page).toHaveURL(/first=/);
  await expect(page.getByRole("button", { name: /자연 환경 1 ?번째로 중요/ })).toHaveAttribute("aria-pressed", "true");
});

test("문장으로 적은 조건만 채운다", async ({ page }) => {
  await page.addInitScript(SEEN);
  await page.goto("/");
  await page.getByLabel("말로 적어도 돼요").fill("석 달 동안 혼자, 차 없이");
  await page.getByRole("button", { name: "조건 채우기" }).click();
  await expect(page.getByText("조건 3개를 채웠어요")).toBeVisible();
  await expect(page.locator("#result")).toContainText("석 달, 1명, 버스와 도보");
});

test("예산이 빠듯하면 대안을, 하나도 없으면 가까운 곳을 알려 준다", async ({ page }) => {
  await page.addInitScript(SEEN);
  await page.goto("/?days=30&budget=280");
  await expect(page.getByRole("region", { name: "예산을 넘은 동네" })).toContainText("빠진 동네");
  await page.goto("/?days=365&people=4&budget=150");
  await expect(page.getByText("예산 안에 드는 동네가 없어요")).toBeVisible();
});

test("동네를 고르고 계산 근거를 펼친다", async ({ page }) => {
  await page.addInitScript(SEEN);
  await page.goto("/?days=30&region=aewol");
  const detail = page.getByRole("region", { name: "애월읍 자세히" });
  await expect(detail.getByRole("heading", { name: "애월읍", exact: true })).toBeVisible();
  await detail.getByRole("button", { name: "숙소 근거 보기" }).click();
  await expect(detail).toContainText("권역 월 기준가");
  await page.getByRole("button", { name: /^\d+ ?위 성산읍/ }).click();
  await expect(page.getByRole("region", { name: "성산읍 자세히" })).toBeVisible();
  await expect(page).toHaveURL(/region=seongsan/);
});

test("상담이 과정과 출처를 보여 주고, 제안은 눌러야 적용된다", async ({ page }) => {
  await page.addInitScript(SEEN);
  await page.goto("/");
  await page.getByRole("button", { name: "돌몽이에게 물어보기" }).click();
  await page.getByLabel("돌몽이에게 물어볼 내용").fill("차 없이 두 달이면 어디가 좋아? 리포트도 바꿔줘");
  await page.getByRole("button", { name: "보내기" }).click();
  const card = page.getByRole("region", { name: "리포트 수정 제안" });
  await expect(card).toContainText("버스와 도보");
  await expect(page).not.toHaveURL(/car=no/);
  await page.getByText("돌몽이가 확인한 것").last().click();
  await expect(page.getByRole("log")).toContainText("출처:");
  await card.getByRole("button", { name: "적용하기" }).click();
  await expect(card).toContainText("리포트에 적용했어요");
  await expect(page).toHaveURL(/days=60.*car=no/);
});
