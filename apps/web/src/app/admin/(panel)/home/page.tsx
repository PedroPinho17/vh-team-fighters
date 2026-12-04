"use client";

import { FormEvent, useEffect, useState } from "react";
import { authClient } from "@/lib/auth-client";
import { adminFetch } from "@/lib/admin-api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { KrajeeFileInput } from "@/components/krajee-file-input";
import { AdminToast, useAdminToast } from "@/components/admin/admin-toast";
import { saveButtonState } from "@/lib/admin-feedback";
import { useUnsavedChangesWarning } from "@/hooks/use-unsaved-changes";
import { revalidateSiteCache } from "@/lib/revalidate-site";
import { SITE_HOME_TAG } from "@/lib/cache-tags";

type Home = {
  heroTitle: string;
  heroSubtitle: string;
  bodyText: string;
  ctaPrimaryLabel: string;
  ctaPrimaryHref: string;
  ctaSecondaryLabel?: string | null;
  ctaSecondaryHref?: string | null;
  heroImageKey?: string | null;
  logoKey?: string | null;
  faviconKey?: string | null;
  updatedAt?: string | null;
};

type FormFields = {
  heroTitle: string;
  heroSubtitle: string;
  bodyText: string;
  ctaPrimaryLabel: string;
  ctaPrimaryHref: string;
  ctaSecondaryLabel: string;
  ctaSecondaryHref: string;
};

function fieldsFromHome(data: Home): FormFields {
  return {
    heroTitle: data.heroTitle ?? "",
    heroSubtitle: data.heroSubtitle ?? "",
    bodyText: data.bodyText ?? "",
    ctaPrimaryLabel: data.ctaPrimaryLabel ?? "",
    ctaPrimaryHref: data.ctaPrimaryHref ?? "",
    ctaSecondaryLabel: data.ctaSecondaryLabel ?? "",
    ctaSecondaryHref: data.ctaSecondaryHref ?? "",
  };
}

export default function AdminHomeContentPage() {
  const { data: session } = authClient.useSession();
  const { toast, showSuccess, showError, dismiss } = useAdminToast();
  const [home, setHome] = useState<Home | null>(null);
  const [fields, setFields] = useState<FormFields | null>(null);
  const [logoKey, setLogoKey] = useState<string | null>(null);
  const [faviconKey, setFaviconKey] = useState<string | null>(null);
  const [heroImageKey, setHeroImageKey] = useState<string | null>(null);
  const [baseline, setBaseline] = useState("");
  const [saving, setSaving] = useState(false);

  function applyHome(data: Home) {
    const nextFields = fieldsFromHome(data);
    const nextLogo = data.logoKey ?? null;
    const nextFavicon = data.faviconKey ?? null;
    const nextHero = data.heroImageKey ?? null;
    setHome(data);
    setFields(nextFields);
    setLogoKey(nextLogo);
    setFaviconKey(nextFavicon);
    setHeroImageKey(nextHero);
    setBaseline(
      JSON.stringify({
        ...nextFields,
        logoKey: nextLogo,
        faviconKey: nextFavicon,
        heroImageKey: nextHero,
      }),
    );
  }

  useEffect(() => {
    if (!session) return;
    adminFetch<Home>("/api/admin/home")
      .then(applyHome)
      .catch(console.error);
  }, [session]);

  const dirty =
    Boolean(fields) &&
    JSON.stringify({
      ...fields,
      logoKey,
      faviconKey,
      heroImageKey,
    }) !== baseline;

  useUnsavedChangesWarning(dirty, saving);
  const button = saveButtonState({ saving, dirty });

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!fields || !dirty || saving) return;
    setSaving(true);
    const payload = {
      heroTitle: fields.heroTitle,
      heroSubtitle: fields.heroSubtitle,
      bodyText: fields.bodyText,
      ctaPrimaryLabel: fields.ctaPrimaryLabel,
      ctaPrimaryHref: fields.ctaPrimaryHref,
      ctaSecondaryLabel: fields.ctaSecondaryLabel || null,
      ctaSecondaryHref: fields.ctaSecondaryHref || null,
      heroImageKey,
      logoKey,
      faviconKey,
    };
    try {
      const updated = await adminFetch<Home>("/api/admin/home", {
        method: "PUT",
        body: JSON.stringify(payload),
      });
      applyHome(updated);
      try {
        await revalidateSiteCache([SITE_HOME_TAG]);
      } catch (revalidateErr) {
        console.error(revalidateErr);
      }
      showSuccess();
    } catch (err) {
      showError(err instanceof Error ? err.message : null);
    } finally {
      setSaving(false);
    }
  }

  if (!home || !fields) return <p>A carregar...</p>;

  function patchField<K extends keyof FormFields>(key: K, value: FormFields[K]) {
    setFields((prev) => (prev ? { ...prev, [key]: value } : prev));
  }

  return (
    <>
      <form onSubmit={onSubmit} className="max-w-3xl space-y-6">
        <h1 className="font-display text-5xl text-cream">Página inicial</h1>

        <section className="space-y-5 rounded-md border border-line bg-panel p-5 text-cream md:p-6">
          <div>
            <h2 className="font-display text-3xl tracking-wide">Marca do clube</h2>
            <p className="mt-1 text-sm text-muted">
              Sem upload, o site usa o logo padrão em <code className="text-cream/85">/logo.png</code>.
            </p>
          </div>
          <div className="grid gap-5 sm:grid-cols-2">
            <KrajeeFileInput
              label="Logo do clube"
              folder="branding"
              value={logoKey}
              onChange={setLogoKey}
              preview="square"
              optional
              hint="Aparece no topo e no rodapé do site."
            />
            <KrajeeFileInput
              label="Favicon"
              folder="branding"
              value={faviconKey}
              onChange={setFaviconKey}
              preview="square"
              optional
              hint="Ícone da tab do browser. Ideal: PNG quadrado."
            />
          </div>
        </section>

        <section className="space-y-5 rounded-md border border-line bg-panel p-5 text-cream md:p-6">
          <div>
            <h2 className="font-display text-3xl tracking-wide">Hero</h2>
            <p className="mt-1 text-sm text-muted">
              Título, CTAs e imagem de fundo da primeira secção.
            </p>
          </div>
          {(
            [
              ["heroTitle", "Título hero"],
              ["heroSubtitle", "Subtítulo"],
              ["ctaPrimaryLabel", "CTA principal (label)"],
              ["ctaPrimaryHref", "CTA principal (link)"],
              ["ctaSecondaryLabel", "CTA secundário (label)"],
              ["ctaSecondaryHref", "CTA secundário (link)"],
            ] as const
          ).map(([name, label]) => (
            <div key={name} className="space-y-2">
              <Label htmlFor={name}>{label}</Label>
              <Input
                id={name}
                name={name}
                value={fields[name]}
                onChange={(e) => patchField(name, e.target.value)}
              />
            </div>
          ))}
          <div className="space-y-2">
            <Label htmlFor="bodyText">Texto</Label>
            <Textarea
              id="bodyText"
              name="bodyText"
              value={fields.bodyText}
              onChange={(e) => patchField("bodyText", e.target.value)}
            />
          </div>
          <KrajeeFileInput
            label="Imagem de fundo"
            folder="home"
            value={heroImageKey}
            onChange={setHeroImageKey}
            preview="wide"
            optional
            hint="Imagem full-bleed atrás do título. Sem upload, usa o gradiente escuro."
          />
        </section>

        <Button type="submit" disabled={button.disabled}>
          {button.label}
        </Button>
      </form>
      <AdminToast toast={toast} onDismiss={dismiss} />
    </>
  );
}
