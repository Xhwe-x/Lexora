import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["src/**/*.test.{ts,tsx,js,jsx}"],
    environment: "jsdom",
    poolOptions: { forks: { execArgv: process.allowedNodeEnvironmentFlags.has("--no-experimental-webstorage") ? ["--no-experimental-webstorage"] : [] } },
    setupFiles: ["./src/testSetup.ts"],
  },
});
