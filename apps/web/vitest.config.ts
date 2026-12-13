import path from "node:path";
import { defineConfig } from "vitest/config";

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
    include: ["src/**/*.spec.ts", "src/**/*.spec.tsx"],
    coverage: {
      provider: "v8",
      reporter: ["text-summary", "lcov", "html"],
      reportsDirectory: "./coverage",
      include: ["src/**/*.{ts,tsx}"],
      exclude: ["src/**/*.spec.{ts,tsx}", "src/**/*.d.ts"],
      thresholds: {
        // Whole app (pages included), measured at 48–49 % in December 2026.
        lines: 48,
        statements: 47,
        functions: 42,
        branches: 46,
        // Pure logic (validators, formatters, payload builders): measured at 84–92 %.
        "src/lib/**": {
          lines: 88,
          statements: 87,
          functions: 90,
          branches: 82,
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
