import { dirname } from "path";
import { fileURLToPath } from "url";
import { FlatCompat } from "@eslint/eslintrc";

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const compat = new FlatCompat({
  baseDirectory: __dirname,
});

const localeDisplayBan = [
  "error",
  {
    selector: "CallExpression[callee.property.name='toLocaleString']",
    message: "Usa formatNumber / formatCurrency / formatDateTime de @/lib/format (ou @vh/shared).",
  },
  {
    selector: "CallExpression[callee.property.name='toLocaleDateString']",
    message: "Usa formatDate de @/lib/format (ou @vh/shared).",
  },
  {
    selector: "CallExpression[callee.property.name='toLocaleTimeString']",
    message: "Usa formatTime de @/lib/format (ou @vh/shared).",
  },
  {
    selector: "CallExpression[callee.property.name='toFixed']",
    message: "Usa formatNumber de @/lib/format (ou @vh/shared) para valores apresentados.",
  },
];

const eslintConfig = [
  ...compat.extends("next/core-web-vitals", "next/typescript"),
  {
    ignores: [
      "node_modules/**",
      ".next/**",
      "out/**",
      "build/**",
      // HTML report written by `pnpm --filter web test:cov`.
      "coverage/**",
      "next-env.d.ts",
    ],
  },
  {
    files: ["src/**/*.{ts,tsx}"],
    rules: {
      "no-restricted-syntax": localeDisplayBan,
    },
  },
  {
    // The shared format helpers (and this thin re-export) may call Intl APIs directly.
    files: ["src/lib/format.ts"],
    rules: {
      "no-restricted-syntax": "off",
    },
  },
];

export default eslintConfig;
