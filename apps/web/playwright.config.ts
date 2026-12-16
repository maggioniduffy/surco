import { existsSync } from "node:fs";
import { chromium, defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "./e2e",
  workers: 1,
  timeout: 185 * 60_000,
  expect: { timeout: 60_000 },
  use: {
    baseURL: "http://127.0.0.1:3000",
    headless: false,
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    ...(!existsSync(chromium.executablePath()) && {
      channel: "chrome",
      launchOptions: { executablePath: "/usr/bin/google-chrome" },
    }),
  },
});
