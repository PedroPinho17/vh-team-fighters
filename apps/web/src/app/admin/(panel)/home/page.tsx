"use client";

import { FormEvent, useCallback, useEffect, useRef, useState } from "react";
import { authClient } from "@/lib/auth-client";
import { adminFetch } from "@/lib/admin-api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { FieldError, FieldHint, FieldLabel } from "@/components/ui/field";
import { TableSkeleton } from "@/components/admin/table-skeleton";
import { useListLoading } from "@/hooks/use-admin-list-load";
import { normalizeTextInput } from "@/lib/form-ux";
import { routeApiErrors, useFieldErrors } from "@/hooks/use-field-errors";
import { HOME_API_FIELDS, homeFieldErrors } from "@/lib/admin-form-errors";
import { KrajeeFileInput } from "@/components/krajee-file-input";
import { AdminToast } from "@/components/admin/admin-toast";
import { SITE_LIMITS_COPY, SiteLimitsCard } from "@/components/admin/site-limits-card";
import { HomeHeroImageFields } from "@/components/admin/home-hero-image-fields";
import {
  HomeClubPillarsFields,
  homeClubPillarsDefaults,
} from "@/components/admin/home-club-pillars-fields";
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
import {
  can,
  isClubPillarIcon,
  normalizeHeroImageMode,
  normalizeHeroImagePosition,
  type HeroImageMode,
} from "@vh/shared";
import { useDeeplStatus } from "@/hooks/use-deepl-status";
import { scrollToTranslationsSection } from "@/hooks/use-admin-edit-query";
import { saveAndTranslate } from "@/lib/save-and-translate";
import { normalizeRole } from "@/lib/roles";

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
  heroImageMode?: HeroImageMode | null;
  logoKey?: string | null;
  faviconKey?: string | null;
  loginImageKey?: string | null;
  clubIntro?: string | null;
  clubHeading?: string | null;
  clubLinkLabel?: string | null;
  clubPillar1Icon?: string | null;
  clubPillar1Title?: string | null;
  clubPillar1Text?: string | null;
  clubPillar2Icon?: string | null;
  clubPillar2Title?: string | null;
  clubPillar2Text?: string | null;
  clubPillar3Icon?: string | null;
  clubPillar3Title?: string | null;
  clubPillar3Text?: string | null;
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
  clubHeading: string;
  clubLinkLabel: string;
  clubPillar1Icon: string;
  clubPillar1Title: string;
  clubPillar1Text: string;
  clubPillar2Icon: string;
  clubPillar2Title: string;
  clubPillar2Text: string;
  clubPillar3Icon: string;
  clubPillar3Title: string;
  clubPillar3Text: string;
  quickInfoCtaLabel: string;
};

function fieldsFromHome(data: Home): FormFields {
  const defaults = homeClubPillarsDefaults();
  return {
    heroTitle: data.heroTitle ?? "",
    heroSubtitle: data.heroSubtitle ?? "",
    bodyText: data.bodyText ?? "",
    ctaPrimaryLabel: data.ctaPrimaryLabel ?? "",
    ctaPrimaryHref: data.ctaPrimaryHref ?? "",
    ctaSecondaryLabel: data.ctaSecondaryLabel ?? "",
    ctaSecondaryHref: data.ctaSecondaryHref ?? "",
    clubIntro: data.clubIntro ?? data.bodyText ?? "",
    clubHeading: data.clubHeading?.trim() || defaults.clubHeading,
    clubLinkLabel: data.clubLinkLabel?.trim() || defaults.clubLinkLabel,
    clubPillar1Icon: isClubPillarIcon(data.clubPillar1Icon)
      ? data.clubPillar1Icon
      : defaults.clubPillar1Icon,
    clubPillar1Title: data.clubPillar1Title?.trim() || defaults.clubPillar1Title,
    clubPillar1Text: data.clubPillar1Text?.trim() || defaults.clubPillar1Text,
    clubPillar2Icon: isClubPillarIcon(data.clubPillar2Icon)
      ? data.clubPillar2Icon
      : defaults.clubPillar2Icon,
    clubPillar2Title: data.clubPillar2Title?.trim() || defaults.clubPillar2Title,
    clubPillar2Text: data.clubPillar2Text?.trim() || defaults.clubPillar2Text,
    clubPillar3Icon: isClubPillarIcon(data.clubPillar3Icon)
      ? data.clubPillar3Icon
      : defaults.clubPillar3Icon,
    clubPillar3Title: data.clubPillar3Title?.trim() || defaults.clubPillar3Title,
    clubPillar3Text: data.clubPillar3Text?.trim() || defaults.clubPillar3Text,
    quickInfoCtaLabel: data.quickInfoCtaLabel ?? "",
  };
}

export default function AdminHomeContentPage() {
  const { data: session } = authClient.useSession();
  const userId = session?.user?.id ?? null;
  const canTranslate = can(
    normalizeRole((session?.user as { role?: string } | undefined)?.role),
    "sistema.traducoes",
  );
  const { deeplConfigured } = useDeeplStatus(canTranslate);
  const { toast, dismiss, saving, run, showError, showSuccess } = useAdminSave();
  const homeErrors = useFieldErrors("home");
  const formRef = useRef<HTMLFormElement>(null);
  const [translating, setTranslating] = useState(false);
  const [home, setHome] = useState<Home | null>(null);
  const [fields, setFields] = useState<FormFields | null>(null);
  const [logoKey, setLogoKey] = useState<string | null>(null);
  const [faviconKey, setFaviconKey] = useState<string | null>(null);
  const [loginImageKey, setLoginImageKey] = useState<string | null>(null);
  const [heroImageKey, setHeroImageKey] = useState<string | null>(null);
  const [heroImagePosition, setHeroImagePosition] = useState("center");
  const [heroImageMode, setHeroImageMode] = useState<HeroImageMode>("BACKGROUND");
  const [sectionOrder, setSectionOrder] = useState<HomeSectionKey[]>([]);
  const [sectionVisibility, setSectionVisibility] = useState<Record<HomeSectionKey, boolean>>(
    normalizeHomeSectionVisibility(null),
  );
  const { loading, runLoad } = useListLoading();
  const { dirty, markClean } = useDirtyState({
    fields,
    logoKey,
    faviconKey,
    loginImageKey,
    heroImageKey,
    heroImagePosition,
    heroImageMode,
    sectionOrder,
    sectionVisibility,
  });

  const applyHome = useCallback(
    (data: Home) => {
      const next = {
        fields: fieldsFromHome(data),
        logoKey: data.logoKey ?? null,
        faviconKey: data.faviconKey ?? null,
        loginImageKey: data.loginImageKey ?? null,
        heroImageKey: data.heroImageKey ?? null,
        heroImagePosition: normalizeHeroImagePosition(data.heroImagePosition),
        heroImageMode: normalizeHeroImageMode(data.heroImageMode),
        sectionOrder: normalizeHomeSectionOrder(data.sectionOrder),
        sectionVisibility: normalizeHomeSectionVisibility(data.sectionVisibility),
      };
      setHome(data);
      setFields(next.fields);
      setLogoKey(next.logoKey);
      setFaviconKey(next.faviconKey);
      setLoginImageKey(next.loginImageKey);
      setHeroImageKey(next.heroImageKey);
      setHeroImagePosition(next.heroImagePosition);
      setHeroImageMode(next.heroImageMode);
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
  }, [userId]);

  useEffect(() => {
    if (!home || loading) return;
    if (typeof window !== "undefined" && window.location.hash === "#traducoes") {
      scrollToTranslationsSection();
    }
  }, [home, loading]);

  // Unsaved text in a translation tab counts as unsaved work too.
  const [translationDirty, setTranslationDirty] = useState(false);
  useUnsavedChangesWarning(dirty || translationDirty, saving);
  const button = saveButtonState({ saving: saving || translating, dirty });

  function buildHomePayload(formEl?: HTMLFormElement | null): ReturnType<typeof buildHomeUpdatePayload> | null {
    if (!fields) return null;
    if (homeErrors.show(homeFieldErrors(fields), formEl ?? null)) return null;
    const normalizedFields: FormFields = {
      heroTitle: normalizeTextInput(fields.heroTitle),
      heroSubtitle: normalizeTextInput(fields.heroSubtitle),
      bodyText: normalizeTextInput(fields.bodyText),
      ctaPrimaryLabel: normalizeTextInput(fields.ctaPrimaryLabel),
      ctaPrimaryHref: normalizeTextInput(fields.ctaPrimaryHref),
      ctaSecondaryLabel: normalizeTextInput(fields.ctaSecondaryLabel),
      ctaSecondaryHref: normalizeTextInput(fields.ctaSecondaryHref),
      clubIntro: normalizeTextInput(fields.clubIntro),
      clubHeading: normalizeTextInput(fields.clubHeading),
      clubLinkLabel: normalizeTextInput(fields.clubLinkLabel),
      clubPillar1Icon: normalizeTextInput(fields.clubPillar1Icon),
      clubPillar1Title: normalizeTextInput(fields.clubPillar1Title),
      clubPillar1Text: normalizeTextInput(fields.clubPillar1Text),
      clubPillar2Icon: normalizeTextInput(fields.clubPillar2Icon),
      clubPillar2Title: normalizeTextInput(fields.clubPillar2Title),
      clubPillar2Text: normalizeTextInput(fields.clubPillar2Text),
      clubPillar3Icon: normalizeTextInput(fields.clubPillar3Icon),
      clubPillar3Title: normalizeTextInput(fields.clubPillar3Title),
      clubPillar3Text: normalizeTextInput(fields.clubPillar3Text),
      quickInfoCtaLabel: normalizeTextInput(fields.quickInfoCtaLabel),
    };
    return buildHomeUpdatePayload({
      fields: normalizedFields,
      sectionOrder,
      sectionVisibility,
      heroImageKey,
      heroImagePosition,
      heroImageMode,
      logoKey,
      faviconKey,
      loginImageKey,
    });
  }

  async function onSaveAndTranslate() {
    if (!fields || saving || translating) return;
    if (!dirty) return;
    const payload = buildHomePayload(formRef.current);
    if (!payload) return;
    setTranslating(true);
    try {
      const outcome = await saveAndTranslate({
        entityType: "site_home",
        save: async () => {
          const updated = await adminFetch<Home>("/api/admin/home", {
            method: "PUT",
            body: JSON.stringify(payload),
          });
          applyHome(updated);
          return updated.id ?? home?.id ?? "";
        },
      });
      showSuccess(outcome.message);
    } catch (err) {
      showError(showHomeApiErrors(err));
    } finally {
      setTranslating(false);
    }
  }

  /** API messages about the buttons' links go under those fields; the rest is the toast text. */
  function showHomeApiErrors(err: unknown): string {
    const routed = routeApiErrors(err, HOME_API_FIELDS, "Não foi possível guardar a página inicial.");
    homeErrors.show(routed.fields, formRef.current);
    return routed.form || "Corrige os campos assinalados.";
  }

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!fields || !dirty || saving || translating) return;
    const formEl = e.currentTarget;
    const payload = buildHomePayload(formEl);
    if (!payload) return;
    await run(
      async () => {
        const updated = await adminFetch<Home>("/api/admin/home", {
          method: "PUT",
          body: JSON.stringify(payload),
        });
        applyHome(updated);
      },
      { tags: ADMIN_AREA_TAGS.home, onError: showHomeApiErrors },
    );
  }

  if (loading || !home || !fields) {
    return (
      <div className="max-w-5xl space-y-6">
        <TableSkeleton rows={10} cols={1} />
      </div>
    );
  }

  function patchField<K extends keyof FormFields>(key: K, value: FormFields[K]) {
    setFields((prev) => (prev ? { ...prev, [key]: value } : prev));
    homeErrors.clear(key);
  }

  function resetClubPillarsToOriginals() {
    const defaults = homeClubPillarsDefaults();
    setFields((prev) => (prev ? { ...prev, ...defaults } : prev));
  }

  return (
    <>
      <form ref={formRef} onSubmit={onSubmit} noValidate className="max-w-5xl space-y-6">
        <h1 className="font-display text-4xl sm:text-5xl text-cream">Página inicial</h1>

        <section className="space-y-5 rounded-md border border-line bg-panel p-5 text-cream md:p-6">
          <div>
            <h2 className="font-display text-3xl tracking-wide">Marca do clube</h2>
            <p className="mt-1 text-sm text-muted">
              Sem imagem carregada, o site usa o logótipo padrão.
            </p>
          </div>
          <div className="grid gap-5 md:grid-cols-2">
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
              label="Ícone do separador"
              folder="branding"
              value={faviconKey}
              onChange={setFaviconKey}
              preview="square"
              optional
              hint="Ícone do separador do navegador. Ideal: imagem PNG quadrada."
            />
            <div className="md:col-span-2">
              <KrajeeFileInput
                label="Imagem da página de entrada do backoffice"
                folder="branding"
                value={loginImageKey}
                onChange={setLoginImageKey}
                preview="portrait"
                optional
                hint="Aparece ao lado do formulário de entrada no backoffice. Sem imagem, usa a imagem do topo da página inicial. Ideal: imagem vertical."
              />
            </div>
          </div>
        </section>

        <section className="space-y-5 rounded-md border border-line bg-panel p-5 text-cream md:p-6">
          <div>
            <h2 className="font-display text-3xl tracking-wide">Topo da página inicial</h2>
            <p className="mt-1 text-sm text-muted">
              Título, botões e imagem da primeira secção.
            </p>
          </div>
          {(
            [
              ["heroTitle", "Título"],
              ["heroSubtitle", "Subtítulo"],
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
            <FieldLabel htmlFor="ctaPrimaryLabel">Botão principal: texto</FieldLabel>
            <Input
              id="ctaPrimaryLabel"
              name="ctaPrimaryLabel"
              value={fields.ctaPrimaryLabel}
              onChange={(e) => patchField("ctaPrimaryLabel", e.target.value)}
            />
          </div>
          <div className="space-y-2">
            <FieldLabel htmlFor="ctaPrimaryHref" required>
              Botão principal: para onde leva
            </FieldLabel>
            <Input
              id="ctaPrimaryHref"
              name="ctaPrimaryHref"
              value={fields.ctaPrimaryHref}
              onChange={(e) => patchField("ctaPrimaryHref", e.target.value)}
              required
              maxLength={2048}
              {...homeErrors.field("ctaPrimaryHref", "ctaPrimaryHref-hint")}
            />
            <FieldError id={homeErrors.errorId("ctaPrimaryHref")}>
              {homeErrors.errors.ctaPrimaryHref}
            </FieldError>
            <FieldHint id="ctaPrimaryHref-hint">Ex.: /contactos</FieldHint>
          </div>
          <div className="space-y-2">
            <FieldLabel htmlFor="ctaSecondaryLabel">Botão secundário: texto</FieldLabel>
            <Input
              id="ctaSecondaryLabel"
              name="ctaSecondaryLabel"
              value={fields.ctaSecondaryLabel}
              onChange={(e) => patchField("ctaSecondaryLabel", e.target.value)}
            />
          </div>
          <div className="space-y-2">
            <FieldLabel htmlFor="ctaSecondaryHref">Botão secundário: para onde leva</FieldLabel>
            <Input
              id="ctaSecondaryHref"
              name="ctaSecondaryHref"
              value={fields.ctaSecondaryHref}
              onChange={(e) => patchField("ctaSecondaryHref", e.target.value)}
              maxLength={2048}
              {...homeErrors.field("ctaSecondaryHref", "ctaSecondaryHref-hint")}
            />
            <FieldError id={homeErrors.errorId("ctaSecondaryHref")}>
              {homeErrors.errors.ctaSecondaryHref}
            </FieldError>
            <FieldHint id="ctaSecondaryHref-hint">Ex.: /contactos</FieldHint>
          </div>
          <div className="space-y-2">
            <FieldLabel htmlFor="bodyText">Texto de apresentação</FieldLabel>
            <Textarea
              id="bodyText"
              name="bodyText"
              value={fields.bodyText}
              onChange={(e) => patchField("bodyText", e.target.value)}
              aria-describedby="bodyText-hint"
            />
            <FieldHint id="bodyText-hint">
              Aparece na secção «O clube» quando a introdução dedicada está vazia.
            </FieldHint>
          </div>
          <HomeHeroImageFields
            heroImageKey={heroImageKey}
            onHeroImageKeyChange={setHeroImageKey}
            heroImageMode={heroImageMode}
            onHeroImageModeChange={setHeroImageMode}
            heroImagePosition={heroImagePosition}
            onHeroImagePositionChange={setHeroImagePosition}
            mediaVersion={home.updatedAt}
          />
        </section>

        <section className="space-y-5 rounded-md border border-line bg-panel p-5 text-cream md:p-6">
          <div>
            <h2 className="font-display text-3xl tracking-wide">Faixa rápida e introdução «O clube»</h2>
            <p className="mt-1 text-sm text-muted">
              Botão da faixa sob o topo e texto curto da introdução «O clube».
            </p>
          </div>
          <div className="space-y-2">
            <FieldLabel htmlFor="quickInfoCtaLabel">Botão da faixa rápida: texto</FieldLabel>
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

        <HomeClubPillarsFields
          values={{
            clubHeading: fields.clubHeading,
            clubLinkLabel: fields.clubLinkLabel,
            clubPillar1Icon: fields.clubPillar1Icon,
            clubPillar1Title: fields.clubPillar1Title,
            clubPillar1Text: fields.clubPillar1Text,
            clubPillar2Icon: fields.clubPillar2Icon,
            clubPillar2Title: fields.clubPillar2Title,
            clubPillar2Text: fields.clubPillar2Text,
            clubPillar3Icon: fields.clubPillar3Icon,
            clubPillar3Title: fields.clubPillar3Title,
            clubPillar3Text: fields.clubPillar3Text,
          }}
          onChange={patchField}
          onResetDefaults={resetClubPillarsToOriginals}
        />

        <section className="space-y-5 rounded-md border border-line bg-panel p-5 text-cream md:p-6">
          <div>
            <h2 className="font-display text-3xl tracking-wide">Secções da página</h2>
            <p className="mt-1 text-sm text-muted">
              Liga/desliga e reordena (setas). O topo da página inicial fica sempre em primeiro
              lugar. Secções sem conteúdo continuam ocultas no site público.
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

        <div className="flex flex-wrap gap-3">
          <Button type="submit" disabled={button.disabled}>
            {button.label}
          </Button>
          {canTranslate && deeplConfigured ? (
            <Button
              type="button"
              variant="secondary"
              disabled={saving || translating || !dirty}
              onClick={() => void onSaveAndTranslate()}
            >
              Guardar e traduzir
            </Button>
          ) : null}
        </div>
      </form>
      <div className="mt-6 max-w-5xl">
        <EntityTranslationsPanel
          entityType="site_home"
          entityId={home.id}
          disabled={dirty}
          onDirtyChange={setTranslationDirty}
          disabledReason={UNSAVED_PT_REASON}
          fields={[
            { field: "heroTitle", label: "Título", ptValue: fields.heroTitle },
            { field: "heroSubtitle", label: "Subtítulo", ptValue: fields.heroSubtitle },
            { field: "ctaPrimaryLabel", label: "Botão principal: texto", ptValue: fields.ctaPrimaryLabel },
            { field: "ctaSecondaryLabel", label: "Botão secundário: texto", ptValue: fields.ctaSecondaryLabel },
            { field: "quickInfoCtaLabel", label: "Botão da faixa rápida: texto", ptValue: fields.quickInfoCtaLabel },
            // The form pre-fills «O clube» from the legacy text; only the stored value is translatable.
            { field: "clubIntro", label: "Introdução «O clube»", ptValue: home.clubIntro ? fields.clubIntro : "" },
            {
              field: "clubHeading",
              label: "Título «O clube»",
              ptValue: home.clubHeading ? fields.clubHeading : "",
            },
            {
              field: "clubLinkLabel",
              label: "Atalho da história «O clube»",
              ptValue: home.clubLinkLabel ? fields.clubLinkLabel : "",
            },
            {
              field: "clubPillar1Title",
              label: "Cartão 1: título",
              ptValue: home.clubPillar1Title ? fields.clubPillar1Title : "",
            },
            {
              field: "clubPillar1Text",
              label: "Cartão 1: texto",
              ptValue: home.clubPillar1Text ? fields.clubPillar1Text : "",
            },
            {
              field: "clubPillar2Title",
              label: "Cartão 2: título",
              ptValue: home.clubPillar2Title ? fields.clubPillar2Title : "",
            },
            {
              field: "clubPillar2Text",
              label: "Cartão 2: texto",
              ptValue: home.clubPillar2Text ? fields.clubPillar2Text : "",
            },
            {
              field: "clubPillar3Title",
              label: "Cartão 3: título",
              ptValue: home.clubPillar3Title ? fields.clubPillar3Title : "",
            },
            {
              field: "clubPillar3Text",
              label: "Cartão 3: texto",
              ptValue: home.clubPillar3Text ? fields.clubPillar3Text : "",
            },
            { field: "bodyText", label: "Texto de apresentação", ptValue: fields.bodyText },
          ]}
        />
      </div>
      <div className="mt-8 max-w-3xl">
        <SiteLimitsCard
          testId="home-limits"
          title={SITE_LIMITS_COPY.homeTitle}
          fields={[
            {
              key: "homeNewsCount",
              label: SITE_LIMITS_COPY.homeNewsCount,
              help: SITE_LIMITS_COPY.homeNewsCountHelp,
            },
            {
              key: "homeEventsCount",
              label: SITE_LIMITS_COPY.homeEventsCount,
              help: SITE_LIMITS_COPY.homeEventsCountHelp,
            },
            {
              key: "homeFeaturedMax",
              label: SITE_LIMITS_COPY.homeFeaturedMax,
              help: SITE_LIMITS_COPY.homeFeaturedMaxHelp,
            },
          ]}
        />
      </div>
      <AdminToast toast={toast} onDismiss={dismiss} />
    </>
  );
}
