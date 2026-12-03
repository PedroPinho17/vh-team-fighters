import { ForbiddenException } from "@nestjs/common";
import { PlanKind } from "@vh/database";
import { ModulesService } from "../modules/modules.service";
import { moduleKeyForKind } from "./billing.utils";

/** At least one of payments / membership must be on for shared billing admin. */
export async function assertBillingEnabled(modules: ModulesService): Promise<{
  payments: boolean;
  membership: boolean;
}> {
  const [payments, membership] = await Promise.all([
    modules.isEnabled("payments"),
    modules.isEnabled("membership"),
  ]);
  if (!payments && !membership) {
    throw new ForbiddenException(
      "Os módulos «payments» e «membership» estão desactivados.",
    );
  }
  return { payments, membership };
}

export async function assertKindModule(
  modules: ModulesService,
  kind: PlanKind,
): Promise<void> {
  const key = moduleKeyForKind(kind);
  const enabled = await modules.isEnabled(key);
  if (!enabled) {
    throw new ForbiddenException(`O módulo «${key}» está desactivado.`);
  }
}

export async function assertAthleteMemberFlags(
  modules: ModulesService,
  flags: { isAthlete?: boolean; isMember?: boolean },
): Promise<void> {
  const { payments, membership } = await assertBillingEnabled(modules);
  if (flags.isAthlete && !payments) {
    throw new ForbiddenException("O módulo «payments» está desactivado.");
  }
  if (flags.isMember && !membership) {
    throw new ForbiddenException("O módulo «membership» está desactivado.");
  }
}

/** Charge / plan kinds whose module is on: payments → TRAINING, membership → MEMBERSHIP. */
export function enabledKinds(flags: { payments: boolean; membership: boolean }): PlanKind[] {
  const kinds: PlanKind[] = [];
  if (flags.payments) kinds.push(PlanKind.TRAINING);
  if (flags.membership) kinds.push(PlanKind.MEMBERSHIP);
  return kinds;
}
