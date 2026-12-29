import { defineConfig } from "@playwright/test";

/** Browser tests. They use the Edge browser already on the computer. */
export default defineConfig({
  testDir: "e2e",
  timeout: 60_000,
  use: { baseURL: "http://localhost:3000", channel: "msedge", permissions: ["clipboard-read", "clipboard-write"] },
  webServer: { command: "node e2e/server.mjs", url: "http://localhost:3000", reuseExistingServer: true, timeout: 60_000 },
});
