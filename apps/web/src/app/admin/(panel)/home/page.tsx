"use client";

import { FormEvent, useCallback, useEffect, useState } from "react";
import { authClient } from "@/lib/auth-client";
import { adminFetch } from "@/lib/admin-api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { FieldLabel } from "@/components/ui/field";
import { TableSkeleton } from "@/components/admin/table-skeleton";
import { useListLoading } from "@/hooks/use-admin-list-load";
import { focusFirstInvalidField, normalizeTextInput } from "@/lib/form-ux";
import { KrajeeFileInput } from "@/components/krajee-file-input";
import { AdminToast } from "@/components/admin/admin-toast";
import {
  EntityTranslationsPanel,
  UNSAVED_PT_REASON,
} from "@/components/admin/entity-translations-panel";
import { saveButtonState } from "@/lib/admin-feedback";
import { useDirtyState, useUnsavedChangesWarning } from "@/hooks/use-unsaved-changes";
import { useAdminSave } from "@/hooks/use-admin-save";
import { ADMIN_AREA_TAGS } from "@/lib/cache-tags";
import {
  HOME_SECTION_LABELS_PT,
  moveHomeSection,
  normalizeHomeSectionOrder,
  normalizeHomeSectionVisibility,
  type HomeSectionKey,
} from "@/lib/home-sections";
import { buildHomeUpdatePayload } from "@/lib/home-admin-payload";
import { mediaUrl } from "@/lib/utils";
import { normalizeHeroImagePosition } from "@vh/shared";

const HERO_POSITION_OPTIONS: { value: string; label: string }[] = [
  { value: "center", label: "Centro" },
  { value: "top", label: "Topo" },
  { value: "bottom", label: "Fundo" },
  { value: "left", label: "Esquerda" },
  { value: "right", label: "Direita" },
  { value: "top left", label: "Canto superior esquerdo" },
  { value: "top right", label: "Canto superior direito" },
  { value: "bottom left", label: "Canto inferior esquerdo" },
  { value: "bottom right", label: "Canto inferior direito" },
  { value: "50% 20%", label: "Rosto / topo (50% 20%)" },
  { value: "50% 30%", label: "Peito / meio-alto (50% 30%)" },
];

type Home = {
  id?: string;
  heroTitle: string;
  heroSubtitle: string;
  bodyText: string;
  ctaPrimaryLabel: string;
  ctaPrimaryHref: string;
  ctaSecondaryLabel?: string | null;
  ctaSecondaryHref?: string | null;
  heroImageKey?: string | null;
  heroImagePosition?: string | null;
  logoKey?: string | null;
  faviconKey?: string | null;
  clubIntro?: string | null;
  quickInfoCtaLabel?: string | null;
  sectionOrder?: string[] | null;
  sectionVisibility?: Record<string, boolean> | null;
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
  clubIntro: string;
  quickInfoCtaLabel: string;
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
    clubIntro: data.clubIntro ?? data.bodyText ?? "",
    quickInfoCtaLabel: data.quickInfoCtaLabel ?? "",
  };
}

export default function AdminHomeContentPage() {
  const { data: session } = authClient.useSession();
  const { toast, dismiss, saving, run } = useAdminSave();
  const [home, setHome] = useState<Home | null>(null);
  const [fields, setFields] = useState<FormFields | null>(null);
  const [logoKey, setLogoKey] = useState<string | null>(null);
  const [faviconKey, setFaviconKey] = useState<string | null>(null);
  const [heroImageKey, setHeroImageKey] = useState<string | null>(null);
  const [heroImagePosition, setHeroImagePosition] = useState("center");
  const [sectionOrder, setSectionOrder] = useState<HomeSectionKey[]>([]);
  const [sectionVisibility, setSectionVisibility] = useState<Record<HomeSectionKey, boolean>>(
    normalizeHomeSectionVisibility(null),
  );
  const { loading, runLoad } = useListLoading();
  const { dirty, markClean } = useDirtyState({
    fields,
    logoKey,
    faviconKey,
    heroImageKey,
    heroImagePosition,
    sectionOrder,
    sectionVisibility,
  });

  const applyHome = useCallback(
    (data: Home) => {
      const next = {
        fields: fieldsFromHome(data),
        logoKey: data.logoKey ?? null,
        faviconKey: data.faviconKey ?? null,
        heroImageKey: data.heroImageKey ?? null,
        heroImagePosition: normalizeHeroImagePosition(data.heroImagePosition),
        sectionOrder: normalizeHomeSectionOrder(data.sectionOrder),
        sectionVisibility: normalizeHomeSectionVisibility(data.sectionVisibility),
      };
      setHome(data);
      setFields(next.fields);
      setLogoKey(next.logoKey);
      setFaviconKey(next.faviconKey);
      setHeroImageKey(next.heroImageKey);
      setHeroImagePosition(next.heroImagePosition);
      setSectionOrder(next.sectionOrder);
      setSectionVisibility(next.sectionVisibility);
      markClean(next);
    },
    [markClean],
  );

  useEffect(() => {
    if (!session) return;
    runLoad(async () => {
      applyHome(await adminFetch<Home>("/api/admin/home"));
    }).catch(console.error);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session]);

  // Unsaved text in a translation tab counts as unsaved work too.
  const [translationDirty, setTranslationDirty] = useState(false);
  useUnsavedChangesWarning(dirty || translationDirty, saving);
  const button = saveButtonState({ saving, dirty });

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!fields || !dirty || saving) return;
    const formEl = e.currentTarget;
    if (!formEl.checkValidity()) {
      requestAnimationFrame(() => focusFirstInvalidField(formEl));
      return;
    }
    const normalizedFields: FormFields = {
      heroTitle: normalizeTextInput(fields.heroTitle),
      heroSubtitle: normalizeTextInput(fields.heroSubtitle),
      bodyText: normalizeTextInput(fields.bodyText),
      ctaPrimaryLabel: normalizeTextInput(fields.ctaPrimaryLabel),
      ctaPrimaryHref: normalizeTextInput(fields.ctaPrimaryHref),
      ctaSecondaryLabel: normalizeTextInput(fields.ctaSecondaryLabel),
      ctaSecondaryHref: normalizeTextInput(fields.ctaSecondaryHref),
      clubIntro: normalizeTextInput(fields.clubIntro),
      quickInfoCtaLabel: normalizeTextInput(fields.quickInfoCtaLabel),
    };
    const payload = buildHomeUpdatePayload({
      fields: normalizedFields,
      sectionOrder,
      sectionVisibility,
      heroImageKey,
      heroImagePosition,
      logoKey,
      faviconKey,
    });
    await run(
      async () => {
        const updated = await adminFetch<Home>("/api/admin/home", {
          method: "PUT",
          body: JSON.stringify(payload),
        });
        applyHome(updated);
      },
      { tags: ADMIN_AREA_TAGS.home },
    );
  }

  if (loading || !home || !fields) {
    return (
      <div className="max-w-3xl space-y-6">
        <TableSkeleton rows={10} cols={1} />
      </div>
    );
  }

  function patchField<K extends keyof FormFields>(key: K, value: FormFields[K]) {
    setFields((prev) => (prev ? { ...prev, [key]: value } : prev));
  }

  return (
    <>
      <form onSubmit={onSubmit} noValidate className="max-w-3xl space-y-6">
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
              <FieldLabel htmlFor={name}>{label}</FieldLabel>
              <Input
                id={name}
                name={name}
                value={fields[name]}
                onChange={(e) => patchField(name, e.target.value)}
              />
            </div>
          ))}
          <div className="space-y-2">
            <FieldLabel htmlFor="bodyText">Texto (legado / fallback)</FieldLabel>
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
          <div className="space-y-2">
            <FieldLabel htmlFor="heroImagePosition">Zona da imagem a mostrar</FieldLabel>
            <p className="text-xs text-muted">
              Define o ponto focal do recorte (`background-position`). Útil quando o herói corta
              a cara ou mostra só o tronco.
            </p>
            <select
              id="heroImagePosition"
              className="flex h-10 w-full rounded-md border border-line bg-ink px-3 text-sm text-cream"
              value={heroImagePosition}
              onChange={(e) => setHeroImagePosition(e.target.value)}
            >
              {HERO_POSITION_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
              {/* Keep a saved custom value selectable even if not in the preset list. */}
              {!HERO_POSITION_OPTIONS.some((o) => o.value === heroImagePosition) && (
                <option value={heroImagePosition}>{heroImagePosition}</option>
              )}
            </select>
            <div
              className="mt-2 h-28 overflow-hidden rounded-md border border-line bg-ink bg-cover"
              style={{
                backgroundImage: heroImageKey
                  ? `url(${mediaUrl(heroImageKey, home.updatedAt) ?? ""})`
                  : undefined,
                backgroundPosition: heroImagePosition,
              }}
              aria-hidden
            />
            <p className="text-xs text-muted">Pré-visualização do recorte (proporção ilustrativa).</p>
          </div>
        </section>

        <section className="space-y-5 rounded-md border border-line bg-panel p-5 text-cream md:p-6">
          <div>
            <h2 className="font-display text-3xl tracking-wide">Faixa rápida e O clube</h2>
            <p className="mt-1 text-sm text-muted">
              CTA da faixa sob o hero e texto curto da secção «O clube».
            </p>
          </div>
          <div className="space-y-2">
            <FieldLabel htmlFor="quickInfoCtaLabel">CTA faixa rápida (label)</FieldLabel>
            <Input
              id="quickInfoCtaLabel"
              name="quickInfoCtaLabel"
              value={fields.quickInfoCtaLabel}
              onChange={(e) => patchField("quickInfoCtaLabel", e.target.value)}
              placeholder="Aula experimental grátis"
            />
          </div>
          <div className="space-y-2">
            <FieldLabel htmlFor="clubIntro">Introdução «O clube»</FieldLabel>
            <Textarea
              id="clubIntro"
              name="clubIntro"
              value={fields.clubIntro}
              onChange={(e) => patchField("clubIntro", e.target.value)}
              rows={4}
            />
          </div>
        </section>

        <section className="space-y-5 rounded-md border border-line bg-panel p-5 text-cream md:p-6">
          <div>
            <h2 className="font-display text-3xl tracking-wide">Secções da página</h2>
            <p className="mt-1 text-sm text-muted">
              Liga/desliga e reordena (setas). O hero fica sempre no topo. Secções sem conteúdo
              continuam ocultas no site público.
            </p>
          </div>
          <ul className="divide-y divide-line border border-line">
            {sectionOrder.map((key, index) => (
              <li key={key} className="flex flex-wrap items-center gap-3 px-4 py-3">
                <label className="flex flex-1 items-center gap-3 text-sm">
                  <input
                    type="checkbox"
                    checked={sectionVisibility[key]}
                    onChange={(e) =>
                      setSectionVisibility((prev) => ({ ...prev, [key]: e.target.checked }))
                    }
                    className="size-4 accent-[var(--accent)]"
                  />
                  <span>{HOME_SECTION_LABELS_PT[key]}</span>
                </label>
                <div className="flex gap-1">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={index === 0}
                    onClick={() => setSectionOrder((prev) => moveHomeSection(prev, key, -1))}
                    aria-label={`Subir ${HOME_SECTION_LABELS_PT[key]}`}
                  >
                    ↑
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={index === sectionOrder.length - 1}
                    onClick={() => setSectionOrder((prev) => moveHomeSection(prev, key, 1))}
                    aria-label={`Descer ${HOME_SECTION_LABELS_PT[key]}`}
                  >
                    ↓
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        </section>

        <Button type="submit" disabled={button.disabled}>
          {button.label}
        </Button>
      </form>
      <div className="mt-6 max-w-3xl">
        <EntityTranslationsPanel
          entityType="site_home"
          entityId={home.id}
          disabled={dirty}
          onDirtyChange={setTranslationDirty}
          disabledReason={UNSAVED_PT_REASON}
          fields={[
            { field: "heroTitle", label: "Título hero", ptValue: fields.heroTitle },
            { field: "heroSubtitle", label: "Subtítulo", ptValue: fields.heroSubtitle },
            { field: "ctaPrimaryLabel", label: "CTA principal (label)", ptValue: fields.ctaPrimaryLabel },
            { field: "ctaSecondaryLabel", label: "CTA secundário (label)", ptValue: fields.ctaSecondaryLabel },
            { field: "quickInfoCtaLabel", label: "CTA faixa rápida (label)", ptValue: fields.quickInfoCtaLabel },
            // The form pre-fills «O clube» from the legacy text; only the stored value is translatable.
            { field: "clubIntro", label: "Introdução «O clube»", ptValue: home.clubIntro ? fields.clubIntro : "" },
            { field: "bodyText", label: "Texto (legado / fallback)", ptValue: fields.bodyText },
          ]}
        />
      </div>
      <AdminToast toast={toast} onDismiss={dismiss} />
    </>
  );
}
