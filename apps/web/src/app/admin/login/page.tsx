import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { LoginForm } from "@/components/login-form";
import { AdminDocumentTitle } from "@/components/admin/admin-document-title";
import { getBranding } from "@/lib/branding";
import { publicGet } from "@/lib/api";
import { getSiteContent } from "@/lib/site-content";
import { mediaUrl } from "@/lib/utils";
import { getBrandConfig } from "@vh/shared";

type HomeHero = {
  heroImageKey?: string | null;
  /** Set in the backoffice («Marca do clube»); null = the homepage hero image. */
  loginImageKey?: string | null;
  updatedAt?: string | Date | null;
};

export default async function AdminLoginPage() {
  const [{ logoUrl }, content, home] = await Promise.all([
    getBranding(),
    getSiteContent().catch(() => null),
    publicGet<HomeHero>("/api/public/home").catch(() => null),
  ]);
  const clubName = content?.settings?.clubName ?? getBrandConfig().clubName;
  const brandImageKey = home?.loginImageKey || home?.heroImageKey || null;
  const heroImageUrl = brandImageKey ? mediaUrl(brandImageKey, home?.updatedAt) : null;

  return (
    <main id="conteudo" className="min-h-dvh bg-ink lg:grid lg:grid-cols-[minmax(0,0.45fr)_minmax(0,0.55fr)]">
      <AdminDocumentTitle />

      <aside
        className="relative hidden min-h-dvh flex-col justify-between overflow-hidden border-r border-line px-10 py-10 lg:flex"
        data-testid="login-brand-panel"
      >
        {heroImageUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={heroImageUrl}
            alt=""
            className="absolute inset-0 h-full w-full object-cover object-center"
          />
        ) : null}
        <div
          aria-hidden
          className="absolute inset-0 bg-gradient-to-br from-ink via-ink/92 to-accent/25"
        />
        <div className="relative z-10 flex items-center gap-3">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={logoUrl} alt="" className="h-12 w-12 object-contain" />
          <p className="font-display text-xl tracking-wide text-cream uppercase">{clubName}</p>
        </div>
        <div className="relative z-10 max-w-md">
          <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-accent-bright">
            Backoffice
          </p>
          <h2 className="mt-3 font-display text-5xl tracking-wide text-cream uppercase xl:text-6xl">
            Gere o clube num só sítio
          </h2>
          <p className="mt-4 text-sm leading-relaxed text-cream/80">
            Conteúdo do site, inscrições, sócios, pagamentos e horários.
          </p>
        </div>
      </aside>

      <div className="relative flex min-h-dvh items-center justify-center px-4 pb-10 pt-24 lg:py-10">
        <Link
          href="/"
          className="absolute right-4 top-4 inline-flex min-h-11 items-center gap-2 rounded-full border border-line-strong bg-panel px-4 text-sm font-semibold text-cream transition hover:border-accent hover:text-accent-bright focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent sm:right-6 sm:top-6"
          data-testid="login-back-to-site"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden />
          Voltar ao site
        </Link>
        <LoginForm clubName={clubName} logoUrl={logoUrl} />
      </div>
    </main>
  );
}
