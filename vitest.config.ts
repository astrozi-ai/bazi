/**
 * The one test configuration (D4: Vitest everywhere, as in the source repository).
 * Run it on the Bun runtime (`bun --bun vitest run`). The setup file loads pinned tzdata
 * into @iching/core once per test file, as a host application would.
 */
import { resolve } from "node:path";
import { defineConfig } from "vitest/config";

const root = import.meta.dirname;

export default defineConfig({
  root,
  test: {
    include: ["packages/*/src/**/*.test.ts", "scripts/**/*.test.ts"],
    exclude: ["**/node_modules/**", "**/dist/**"],
    setupFiles: [resolve(root, "scripts/test-timezone.ts")],
  },
});
