import { defineConfig } from "vitest/config";

/** Builds and starts the real site against a throwaway local Postgres. Run with `npm run test:e2e`. */
export default defineConfig({
  test: {
    environment: "node",
    include: ["e2e/**/*.test.ts"],
    testTimeout: 90_000,
    hookTimeout: 300_000,
    // One story, told in order: each test starts where the last one ended.
    bail: 1,
  },
});
