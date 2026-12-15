import { readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { readFeatureSource } from "@/test-support/feature-source";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");

/** Backoffice code: training plans exist only behind the optional «plans» module. */
const SCAN_ROOTS = [join(ROOT, "app", "admin"), join(ROOT, "components", "admin"), join(ROOT, "lib")];

const TRAINING_PLAN = [/Plano de treino/i, /Plano treino/i, /planos de treino/i, /trainingPlan/];

/** Never again: the old «converter em atleta» endpoint. */
const GONE = [/convert-to-athlete/];

/**
 * A file that mentions training plans must also check the module: one of these gates
 * (see lib/modules.ts trainingPlansOn and the plansEnabled props).
 */
const GATES = [/trainingPlansOn\(/, /plansEnabled/, /withPlans/, /modules\.plans/, /PLANS_MODULE_DESCRIPTION/];

/** Files that only describe the module or render the gated select. */
const ALLOWED = new Set([
  join(ROOT, "lib", "i18n.ts"),
  join(ROOT, "lib", "modules.ts"),
  join(ROOT, "components", "admin", "training-plan-select.tsx"),
]);

function files(path: string): string[] {
  const stat = statSync(path);
  if (stat.isFile()) return /\.(tsx?|mts)$/.test(path) && !/\.spec\.tsx?$/.test(path) ? [path] : [];
  return readdirSync(path).flatMap((entry) => files(join(path, entry)));
}

describe("training plans in the admin are gated by the «plans» module", () => {
  it("every screen, helper or request that mentions a training plan checks the module", () => {
    const hits: string[] = [];
    for (const file of SCAN_ROOTS.flatMap(files)) {
      if (ALLOWED.has(file)) continue;
      const text = readFileSync(file, "utf8");
      const mentions = TRAINING_PLAN.filter((re) => re.test(text));
      if (mentions.length && !GATES.some((re) => re.test(text))) {
        hits.push(`${relative(ROOT, file)}: ${mentions.join(", ")}`);
      }
    }
    expect(hits).toEqual([]);
  });

  it("the old conversion endpoint is gone", () => {
    const hits = SCAN_ROOTS.flatMap(files).filter((file) =>
      GONE.some((re) => re.test(readFileSync(file, "utf8"))),
    );
    expect(hits.map((f) => relative(ROOT, f))).toEqual([]);
  });

  it("the gated places send plan fields only with the module on", () => {
    const grid = readFeatureSource(join(ROOT, "components", "admin", "members-grid.tsx"));
    expect(grid).toContain("if (form.isAthlete && withPlans) body.trainingPlanId");
    expect(grid).toContain("const withPlans = plansEnabled && paymentsEnabled;");
    const athlete = readFileSync(join(ROOT, "lib", "new-athlete.ts"), "utf8");
    expect(athlete).toContain("if (opts.plansEnabled) body.trainingPlanId");
  });
});
