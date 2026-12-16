import { defineConfig } from "@playwright/test";

const baseURL = "http://127.0.0.1:4521";

export default defineConfig({
  testDir: "./tests",
  snapshotPathTemplate: "{testDir}/snapshots/{arg}{ext}",
  use: {
    baseURL,
    reducedMotion: "no-preference",
    launchOptions: { args: ["--use-angle=swiftshader"] },
  },
  webServer: {
    command: "pnpm run build && pnpm run preview --host 127.0.0.1 --port 4521",
    url: baseURL,
  },
});
