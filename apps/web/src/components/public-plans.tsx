import { publicGet } from "@/lib/api";
import { formatPlanPrice, type PublicPlan } from "@/lib/billing";
import { getRequestLocale } from "@/lib/locale-server";
import { planCycleLabel, t } from "@/lib/i18n";

async function getPublicPlans(): Promise<PublicPlan[] | null> {
  try {
    return await publicGet<PublicPlan[]>("/api/public/plans", 60);
  } catch {
    return null;
  }
}

export async function PublicPlansSection() {
  const locale = await getRequestLocale();
  const copy = t(locale).plans;
  const plans = await getPublicPlans();

  if (plans === null) {
    return (
      <section className="bg-ink">
        <div className="mx-auto max-w-6xl px-5 py-20">
          <h2 className="font-display text-5xl tracking-wide text-cream">{copy.title}</h2>
          <p className="mt-4 max-w-xl text-muted">{copy.loadError}</p>
        </div>
      </section>
    );
  }

  if (plans.length === 0) {
    return (
      <section className="bg-ink">
        <div className="mx-auto max-w-6xl px-5 py-20">
          <h2 className="font-display text-5xl tracking-wide text-cream">{copy.title}</h2>
          <p className="mt-4 max-w-xl text-muted">{copy.empty}</p>
        </div>
      </section>
    );
  }

  return (
    <section className="bg-ink">
      <div className="mx-auto max-w-6xl px-5 py-20">
        <h2 className="font-display text-5xl tracking-wide text-cream">{copy.title}</h2>
        <p className="mt-3 max-w-xl text-muted">{copy.intro}</p>
        <div className="mt-10 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {plans.map((plan) => (
            <article
              key={plan.id}
              className="flex flex-col border border-line bg-panel p-6"
            >
              <h3 className="font-display text-3xl text-cream">{plan.name}</h3>
              <p className="mt-4 font-display text-4xl tracking-wide text-accent-bright">
                {formatPlanPrice(plan.amountCents, plan.billingCycle)}
              </p>
              <p className="mt-1 text-xs uppercase tracking-widest text-muted">
                {copy.cycleLabel} {planCycleLabel(plan.billingCycle, locale)}
              </p>
              {plan.description?.trim() && (
                <p className="mt-4 flex-1 text-sm leading-relaxed text-muted">
                  {plan.description}
                </p>
              )}
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}
