import path from "node:path";
import { defineConfig } from "vitest/config";

export default defineConfig({
  // Next keeps JSX as-is (tsconfig "preserve"); component specs need the React 17+ runtime.
  esbuild: { jsx: "automatic" },
  test: {
    environment: "node",
    include: ["src/**/*.spec.ts", "src/**/*.spec.tsx"],
  },
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
});
