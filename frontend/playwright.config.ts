import { defineConfig, devices } from "@playwright/test";

// 앱은 docker compose로 먼저 띄워 둔다.
export default defineConfig({
  testDir: "e2e",
  use: { baseURL: process.env.BASE_URL ?? "http://localhost:3000", trace: "retain-on-failure", launchOptions: { executablePath: process.env.CHROMIUM_PATH } },
  // 이미 설치된 크로미움을 쓰려면 CHROMIUM_PATH에 경로를 넣는다.
  projects: [
    { name: "desktop", use: devices["Desktop Chrome"] },
    { name: "mobile", use: devices["Pixel 7"] },
  ],
});
