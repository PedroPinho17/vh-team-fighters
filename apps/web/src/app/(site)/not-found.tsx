import Link from "next/link";
import { getRequestLocale } from "@/lib/locale-server";
import { t } from "@/lib/i18n";

export default async function SiteNotFound() {
  const locale = await getRequestLocale();
  const messages = t(locale);

  return (
    <div className="mx-auto flex min-h-[50vh] max-w-xl flex-col items-center justify-center px-5 py-20 text-center">
      <p className="text-xs uppercase tracking-widest text-muted">404</p>
      <h1 className="mt-3 font-display text-4xl text-cream sm:text-5xl">
        {messages.common.pageNotFound}
      </h1>
      <p className="mt-4 text-sm text-muted">{messages.common.pageNotFoundHint}</p>
      <Link
        href="/"
        className="mt-8 inline-flex min-h-11 items-center border border-accent bg-accent px-4 py-2 text-sm uppercase tracking-widest text-white transition hover:bg-accent-bright"
      >
        {messages.common.backHome}
      </Link>
    </div>
  );
}
