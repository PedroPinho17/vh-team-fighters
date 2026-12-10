import type { Metadata } from "next";
import Link from "next/link";
import { publicGet } from "@/lib/api";
import { getRequestLocale } from "@/lib/locale-server";
import { languageAlternates } from "@/lib/locale";
import { t } from "@/lib/i18n";
import { PUBLIC_SAFETY_REVALIDATE_SECONDS } from "@/lib/cache-tags";

export const revalidate = PUBLIC_SAFETY_REVALIDATE_SECONDS;

type PublicGraduationAthlete = { fullName: string; promotedAt: string | null };
type PublicGraduationRank = {
  rankId: string;
  rankName: string;
  colorHex: string;
  sortOrder: number;
  athletes: PublicGraduationAthlete[];
};
type PublicGraduationModality = {
  modalityId: string;
  modalityName: string;
  modalitySlug: string;
  ranks: PublicGraduationRank[];
};

async function fetchGraduations(): Promise<PublicGraduationModality[]> {
  return publicGet<PublicGraduationModality[]>("/api/public/graduations", {
    tags: ["graduacoes"],
  }).catch(() => []);
}

export async function generateMetadata(): Promise<Metadata> {
  const locale = await getRequestLocale();
  const copy = t(locale).graduacoes;
  return {
    title: copy.title,
    description: copy.metaDescription,
    alternates: languageAlternates("/graduacoes", locale),
  };
}

export default async function GraduacoesPublicPage() {
  const locale = await getRequestLocale();
  const messages = t(locale);
  const copy = messages.graduacoes;
  const modalities = await fetchGraduations();

  return (
    <div className="bg-ink pb-20 pt-10 text-cream md:pt-14">
      <div className="mx-auto max-w-5xl px-5">
        <p className="mb-6 text-sm text-muted">
          <Link href="/" className="underline hover:text-accent-bright">
            {messages.common.backHome}
          </Link>
        </p>
        <h1 className="font-display text-6xl tracking-wide md:text-7xl">{copy.title}</h1>
        <p className="mt-4 max-w-2xl text-lg text-cream/85">{copy.intro}</p>

        {modalities.length === 0 ? (
          <p className="mt-14 text-cream/75">{copy.empty}</p>
        ) : (
          <div className="mt-14 space-y-16">
            {modalities.map((modality) => (
              <section key={modality.modalityId} aria-labelledby={`mod-${modality.modalityId}`}>
                <h2
                  id={`mod-${modality.modalityId}`}
                  className="font-display text-4xl tracking-wide text-cream"
                >
                  {modality.modalityName}
                </h2>
                <div className="mt-8 space-y-10">
                  {modality.ranks.map((rank) => (
                    <div key={rank.rankId}>
                      <div className="flex items-center gap-3">
                        <span
                          className="inline-block size-4 rounded-full border border-line"
                          style={{ backgroundColor: rank.colorHex }}
                          aria-hidden
                        />
                        <h3 className="text-xl font-semibold text-cream">{rank.rankName}</h3>
                      </div>
                      <ul className="mt-4 space-y-2 border-l border-line pl-4">
                        {rank.athletes.map((athlete) => (
                          <li key={`${rank.rankId}-${athlete.fullName}`} className="text-cream/90">
                            <span className="font-medium">{athlete.fullName}</span>
                            {athlete.promotedAt ? (
                              <span className="ml-2 text-sm text-muted">
                                {copy.promotedAt} {athlete.promotedAt}
                              </span>
                            ) : null}
                          </li>
                        ))}
                      </ul>
                    </div>
                  ))}
                </div>
              </section>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
