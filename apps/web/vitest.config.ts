import path from "node:path";
import { defineConfig } from "vitest/config";

/**
 * Node 25+ ships its own Web Storage, switched on by default: the global `localStorage` it puts in
 * place (broken without --localstorage-file) shadows the jsdom one and the specs that use it fail.
 * Switch it off in the test workers there; Node 22 (CI) does not need it.
 */
const NODE_MAJOR = Number(process.versions.node.split(".")[0]);
const WORKER_EXEC_ARGV = NODE_MAJOR >= 25 ? ["--no-experimental-webstorage"] : [];

/**
 * Web tests. `pnpm --filter web test:cov` (CI) enforces the coverage floor below,
 * so CI fails if coverage drops. Raise the numbers when coverage grows; do not lower
 * them without an explicit decision.
 */
export default defineConfig({
  // Next keeps JSX as-is (tsconfig "preserve"); component specs need the React 17+ runtime.
  esbuild: { jsx: "automatic" },
  test: {
    environment: "node",
    execArgv: WORKER_EXEC_ARGV,
    include: ["src/**/*.spec.ts", "src/**/*.spec.tsx"],
    coverage: {
      provider: "v8",
      reporter: ["text-summary", "lcov", "html"],
      reportsDirectory: "./coverage",
      include: ["src/**/*.{ts,tsx}"],
      exclude: ["src/**/*.spec.{ts,tsx}", "src/**/*.d.ts"],
      thresholds: {
        // Whole app (pages included), measured at 49–55 % in December 2026.
        lines: 54,
        statements: 53,
        functions: 48,
        branches: 50,
        // Pure logic (validators, formatters, payload builders): measured at 84–92 %.
        "src/lib/**": {
          lines: 88,
          statements: 87,
          functions: 90,
          branches: 82,
        },
        // Hooks shared by the admin forms (useFieldErrors, useAdminSave…): measured at 79–84 %.
        "src/hooks/**": {
          lines: 82,
          statements: 82,
          functions: 81,
          branches: 77,
        },
        // Admin pages, tested through their forms (src/app/admin/**/*.spec.tsx): measured at 27–30 %.
        "src/app/admin/**": {
          lines: 29,
          statements: 29,
          functions: 26,
          branches: 26,
        },
      },
    },
  },
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
});
