import { publicGet } from "@/lib/api";
import {
  billingCycleLabel,
  formatPlanPrice,
  type PublicPlan,
} from "@/lib/billing";

async function getPublicPlans(): Promise<PublicPlan[] | null> {
  try {
    return await publicGet<PublicPlan[]>("/api/public/plans", 60);
  } catch {
    return null;
  }
}

export async function PublicPlansSection() {
  const plans = await getPublicPlans();

  if (plans === null) {
    return (
      <section className="bg-ink">
        <div className="mx-auto max-w-6xl px-5 py-20">
          <h2 className="font-display text-5xl tracking-wide text-cream">Preços</h2>
          <p className="mt-4 max-w-xl text-cream/60">
            Não foi possível carregar os planos de treino de momento. Volta a tentar mais tarde
            ou contacta o clube.
          </p>
        </div>
      </section>
    );
  }

  if (plans.length === 0) {
    return (
      <section className="bg-ink">
        <div className="mx-auto max-w-6xl px-5 py-20">
          <h2 className="font-display text-5xl tracking-wide text-cream">Preços</h2>
          <p className="mt-4 max-w-xl text-cream/60">
            Ainda não há planos de treino públicos. Contacta-nos para saberes as mensalidades.
          </p>
        </div>
      </section>
    );
  }

  return (
    <section className="bg-ink">
      <div className="mx-auto max-w-6xl px-5 py-20">
        <h2 className="font-display text-5xl tracking-wide text-cream">Preços</h2>
        <p className="mt-3 max-w-xl text-cream/60">
          Mensalidades de treino atualizadas. Escolhe o plano que se adequa à tua rotina.
        </p>
        <div className="mt-10 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {plans.map((plan) => (
            <article
              key={plan.id}
              className="flex flex-col border border-white/10 bg-panel p-6"
            >
              <h3 className="font-display text-3xl text-cream">{plan.name}</h3>
              <p className="mt-4 font-display text-4xl tracking-wide text-accent">
                {formatPlanPrice(plan.amountCents, plan.billingCycle)}
              </p>
              <p className="mt-1 text-xs uppercase tracking-widest text-cream/40">
                Ciclo {billingCycleLabel(plan.billingCycle)}
              </p>
              {plan.description?.trim() && (
                <p className="mt-4 flex-1 text-sm leading-relaxed text-cream/65">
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
