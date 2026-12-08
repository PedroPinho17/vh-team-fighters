import { BadRequestException, ForbiddenException } from "@nestjs/common";
import { ChargeKind, PlanKind } from "@vh/database";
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
      "Os módulos «payments» e «membership» estão desativados.",
    );
  }
  return { payments, membership };
}

export async function assertKindModule(
  modules: ModulesService,
  kind: PlanKind | ChargeKind,
): Promise<void> {
  const key = moduleKeyForKind(kind);
  const enabled = await modules.isEnabled(key);
  if (!enabled) {
    throw new ForbiddenException(`O módulo «${key}» está desativado.`);
  }
  // Training plans also need the optional «plans» module.
  if (kind === PlanKind.TRAINING && !(await modules.isEnabled("plans"))) {
    throw new BadRequestException(PLANS_MODULE_OFF);
  }
}

/** pt-PT 400 for any plan field / training plan while the «plans» module is off. */
export const PLANS_MODULE_OFF =
  "O módulo «Planos» está desativado: a mensalidade vem das modalidades. Ativa-o em Módulos para usar planos de atletas.";

/** Training plans for athletes are usable: «payments» and the optional «plans» both on. */
export async function trainingPlansEnabled(modules: ModulesService): Promise<boolean> {
  const [payments, plans] = await Promise.all([modules.isEnabled("payments"), modules.isEnabled("plans")]);
  return payments && plans;
}

export async function assertAthleteMemberFlags(
  modules: ModulesService,
  flags: { isAthlete?: boolean; isMember?: boolean },
): Promise<void> {
  const { payments, membership } = await assertBillingEnabled(modules);
  if (flags.isAthlete && !payments) {
    throw new ForbiddenException("O módulo «payments» está desativado.");
  }
  if (flags.isMember && !membership) {
    throw new ForbiddenException("O módulo «membership» está desativado.");
  }
}

/** Plan kinds whose module is on (plans catalogue). */
export function enabledKinds(flags: { payments: boolean; membership: boolean }): PlanKind[] {
  const kinds: PlanKind[] = [];
  if (flags.payments) kinds.push(PlanKind.TRAINING);
  if (flags.membership) kinds.push(PlanKind.MEMBERSHIP);
  return kinds;
}

/** Charge kinds visible when the corresponding billing module is enabled. */
export function enabledChargeKinds(flags: {
  payments: boolean;
  membership: boolean;
}): ChargeKind[] {
  const kinds: ChargeKind[] = [];
  if (flags.payments) {
    kinds.push(ChargeKind.REGISTRATION, ChargeKind.MONTHLY);
  }
  if (flags.membership) kinds.push(ChargeKind.MEMBERSHIP);
  return kinds;
}
