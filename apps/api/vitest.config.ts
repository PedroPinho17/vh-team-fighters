import { defineConfig } from "vitest/config";

/**
 * Coverage floors = current repo baseline rounded down (2026-12 measurement),
 * so CI fails if coverage drops. Pedagogical target for business services
 * (members / charges / payments): ≥ 70% lines — see docs/testing.md.
 */
export default defineConfig({
  test: {
    environment: "node",
    include: ["src/**/*.spec.ts"],
    coverage: {
      provider: "v8",
      reporter: ["text", "text-summary", "lcov", "html"],
      reportsDirectory: "./coverage",
      include: ["src/**/*.ts"],
      exclude: [
        "src/**/*.spec.ts",
        "src/main.ts",
        // Thin command-line entry points (logic lives in tested modules).
        "src/**/*.cli.ts",
        "src/**/*.module.ts",
      ],
      thresholds: {
        // Global floor (do not lower without an explicit decision).
        lines: 91,
        statements: 89,
        functions: 89,
        branches: 75,
      },
    },
  },
});
