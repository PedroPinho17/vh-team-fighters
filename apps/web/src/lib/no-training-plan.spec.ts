import { readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");

/** Backoffice code: athletes no longer have a training plan (the fee comes from modalities). */
const SCAN_ROOTS = [join(ROOT, "app", "admin"), join(ROOT, "components", "admin"), join(ROOT, "lib")];

const FORBIDDEN = [/Plano de treino/i, /Plano treino/i, /planos de treino/i, /trainingPlan/, /convert-to-athlete/];

/** The public site still lists the public price plans (TRAINING) and is out of scope. */
const ALLOWED = new Set([join(ROOT, "lib", "i18n.ts")]);

function files(path: string): string[] {
  const stat = statSync(path);
  if (stat.isFile()) return /\.(tsx?|mts)$/.test(path) && !/\.spec\.tsx?$/.test(path) ? [path] : [];
  return readdirSync(path).flatMap((entry) => files(join(path, entry)));
}

describe("«Plano de treino» is gone from the admin", () => {
  it("no admin screen, helper or request mentions a training plan", () => {
    const hits: string[] = [];
    for (const file of SCAN_ROOTS.flatMap(files)) {
      if (ALLOWED.has(file)) continue;
      const text = readFileSync(file, "utf8");
      for (const re of FORBIDDEN) {
        if (re.test(text)) hits.push(`${relative(ROOT, file)}: ${re}`);
      }
    }
    expect(hits).toEqual([]);
  });
});
