"use client";

import { useEffect, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { FieldHint, FieldLabel } from "@/components/ui/field";
import { KrajeeFileInput } from "@/components/krajee-file-input";
import {
  EntityTranslationsPanel,
  UNSAVED_PT_REASON,
} from "@/components/admin/entity-translations-panel";
import { adminFetch } from "@/lib/admin-api";
import { saveButtonState } from "@/lib/admin-feedback";
import { ADMIN_AREA_TAGS } from "@/lib/cache-tags";
import { saveAndTranslate } from "@/lib/save-and-translate";
import { cn } from "@/lib/utils";
import { useDirtyState } from "@/hooks/use-unsaved-changes";
import type { useAdminSave } from "@/hooks/use-admin-save";
import { useBrand } from "@/components/brand-provider";
import { brandText } from "@/lib/brand-text";

type AdminSave = ReturnType<typeof useAdminSave>;

/** «Quem lidera o clube» as GET /api/admin/history returns it. */
export type LeadershipAdmin = {
  settingsId: string | null;
  leadershipEnabled: boolean;
  leadershipTitle: string | null;
  leadershipIntro: string | null;
  presidentName: string | null;
  presidentRoleLabel: string | null;
  presidentQuote: string | null;
  presidentPhotoKey: string | null;
  leadershipShowFounder: boolean;
  founderBlurb: string | null;
};

export type LeadershipFounder = {
  id: string;
  name: string;
  published?: boolean;
  publicationConsent?: boolean;
} | null;

/** Same limits as the API (history.dto.ts LEADERSHIP_LIMITS). */
export const LEADERSHIP_MAX = {
  leadershipTitle: 120,
  leadershipIntro: 400,
  presidentName: 80,
  presidentRoleLabel: 80,
  presidentQuote: 280,
  founderBlurb: 200,
} as const;

export const LEADERSHIP_DEFAULT_TITLE = "Quem lidera o clube";
export const LEADERSHIP_DEFAULT_INTRO =
  "As pessoas que dão a cara pela VH Team Fighters, dentro e fora do tatami.";
export const NO_FOUNDER_WARNING =
  "Ainda não há treinador escolhido em «Fundador / treinador principal». Sem ele, o cartão do fundador não aparece no site.";
export const FOUNDER_HIDDEN_WARNING =
  "O treinador escolhido não está publicado (ou não tem autorização para publicação). O cartão do fundador só aparece no site quando o perfil estiver público.";

type LeadershipForm = {
  leadershipEnabled: boolean;
  leadershipTitle: string;
  leadershipIntro: string;
  presidentName: string;
  presidentRoleLabel: string;
  presidentQuote: string;
  presidentPhotoKey: string | null;
  leadershipShowFounder: boolean;
  founderBlurb: string;
};

export function leadershipFormFrom(data: LeadershipAdmin | null | undefined): LeadershipForm {
  return {
    leadershipEnabled: data?.leadershipEnabled ?? false,
    leadershipTitle: data?.leadershipTitle ?? "",
    leadershipIntro: data?.leadershipIntro ?? "",
    presidentName: data?.presidentName ?? "",
    presidentRoleLabel: data?.presidentRoleLabel ?? "",
    presidentQuote: data?.presidentQuote ?? "",
    presidentPhotoKey: data?.presidentPhotoKey ?? null,
    leadershipShowFounder: data?.leadershipShowFounder ?? true,
    founderBlurb: data?.founderBlurb ?? "",
  };
}

/** PUT body: blank texts go as null, so the site uses its default copy. */
export function leadershipPayload(form: LeadershipForm) {
  const textOrNull = (value: string) => value.trim() || null;
  return {
    leadershipEnabled: form.leadershipEnabled,
    leadershipTitle: textOrNull(form.leadershipTitle),
    leadershipIntro: textOrNull(form.leadershipIntro),
    presidentName: textOrNull(form.presidentName),
    presidentRoleLabel: textOrNull(form.presidentRoleLabel),
    presidentQuote: textOrNull(form.presidentQuote),
    presidentPhotoKey: form.presidentPhotoKey,
    leadershipShowFounder: form.leadershipShowFounder,
    founderBlurb: textOrNull(form.founderBlurb),
  };
}

function CharCount({ id, value, max }: { id: string; value: string; max: number }) {
  return (
    <p id={id} className="text-xs text-muted">
      {value.length} de {max} caracteres
    </p>
  );
}

function Switch({
  id,
  checked,
  onChange,
  label,
}: {
  id: string;
  checked: boolean;
  onChange: (next: boolean) => void;
  label: string;
}) {
  return (
    <label htmlFor={id} className="flex min-h-11 cursor-pointer items-center gap-3 text-sm font-medium">
      <button
        id={id}
        type="button"
        role="switch"
        aria-checked={checked}
        onClick={() => onChange(!checked)}
        className={cn(
          "relative h-7 w-12 shrink-0 rounded-full transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent",
          checked ? "bg-accent" : "bg-white/15",
        )}
      >
        <span
          className={cn(
            "absolute top-0.5 h-6 w-6 rounded-full bg-field shadow transition",
            checked ? "left-[1.35rem]" : "left-0.5",
          )}
        />
      </button>
      {label}
    </label>
  );
}

type Props = {
  data: LeadershipAdmin | null;
  founder: LeadershipFounder;
  saving: boolean;
  canTranslate: boolean;
  deeplConfigured: boolean;
  run: AdminSave["run"];
  showSuccess: AdminSave["showSuccess"];
  showError: AdminSave["showError"];
  onSaved: () => Promise<void>;
  onDirtyChange?: (dirty: boolean) => void;
};

/** Card «Quem lidera o clube» on /admin/historia: president and founder cards of /historia. */
export function LeadershipCard({
  data,
  founder,
  saving,
  canTranslate,
  deeplConfigured,
  run,
  showSuccess,
  showError,
  onSaved,
  onDirtyChange,
}: Props) {
  const brand = useBrand();
  const [form, setForm] = useState<LeadershipForm>(() => leadershipFormFrom(data));
  const [translating, setTranslating] = useState(false);
  const [translationDirty, setTranslationDirty] = useState(false);
  const dirtyState = useDirtyState(form);

  // Fresh data (after any save on the page) replaces the form, unless it has unsaved edits.
  useEffect(() => {
    if (dirtyState.dirty) return;
    const next = leadershipFormFrom(data);
    setForm(next);
    dirtyState.markClean(next);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data]);

  useEffect(() => {
    onDirtyChange?.(dirtyState.dirty || translationDirty);
  }, [dirtyState.dirty, translationDirty, onDirtyChange]);

  const button = saveButtonState({
    saving: saving || translating,
    dirty: dirtyState.dirty,
    idleLabel: "Guardar secção",
  });

  async function save() {
    return adminFetch<{ leadership?: LeadershipAdmin | null }>("/api/admin/history", {
      method: "PUT",
      body: JSON.stringify(leadershipPayload(form)),
    });
  }

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!dirtyState.dirty || saving || translating) return;
    const ok = await run(() => save(), { tags: ADMIN_AREA_TAGS.history });
    if (ok) {
      dirtyState.markClean(form);
      await onSaved();
    }
  }

  async function onSaveAndTranslate() {
    if (!dirtyState.dirty || saving || translating) return;
    setTranslating(true);
    try {
      const outcome = await saveAndTranslate({
        entityType: "site_settings",
        save: async () => {
          const saved = await save();
          return saved.leadership?.settingsId ?? data?.settingsId ?? "";
        },
      });
      showSuccess(outcome.message);
      dirtyState.markClean(form);
      await onSaved();
    } catch (err) {
      showError(err instanceof Error ? err.message : null);
    } finally {
      setTranslating(false);
    }
  }

  const founderVisible = Boolean(founder && founder.published !== false && founder.publicationConsent !== false);

  return (
    <section className="space-y-4" aria-labelledby="hist-leadership-title" data-testid="hist-leadership">
      <form
        id="historia-leadership-form"
        onSubmit={onSubmit}
        className="space-y-4 rounded-xl border border-line bg-panel p-5"
        noValidate
      >
        <div>
          <h2 id="hist-leadership-title" className="font-semibold text-cream">
            Quem lidera o clube
          </h2>
          <p className="mt-1 text-sm text-muted">
            Aparece na página História, entre a linha temporal e «Escreve o próximo capítulo».
          </p>
        </div>

        <Switch
          id="hist-leadership-enabled"
          checked={form.leadershipEnabled}
          onChange={(leadershipEnabled) => setForm((f) => ({ ...f, leadershipEnabled }))}
          label="Mostrar no site"
        />

        <div>
          <FieldLabel htmlFor="hist-leadership-heading">Título (opcional)</FieldLabel>
          <Input
            id="hist-leadership-heading"
            value={form.leadershipTitle}
            maxLength={LEADERSHIP_MAX.leadershipTitle}
            placeholder={LEADERSHIP_DEFAULT_TITLE}
            onChange={(e) => setForm((f) => ({ ...f, leadershipTitle: e.target.value }))}
            aria-describedby="hist-leadership-heading-hint"
          />
          <FieldHint id="hist-leadership-heading-hint">
            Em branco, o site mostra «{LEADERSHIP_DEFAULT_TITLE}».
          </FieldHint>
        </div>
        <div>
          <FieldLabel htmlFor="hist-leadership-intro">Introdução (opcional)</FieldLabel>
          <Textarea
            id="hist-leadership-intro"
            value={form.leadershipIntro}
            rows={2}
            maxLength={LEADERSHIP_MAX.leadershipIntro}
            placeholder={brandText(LEADERSHIP_DEFAULT_INTRO, brand)}
            onChange={(e) => setForm((f) => ({ ...f, leadershipIntro: e.target.value }))}
            aria-describedby="hist-leadership-intro-hint"
          />
          <FieldHint id="hist-leadership-intro-hint">
            Em branco, o site mostra o texto do exemplo.
          </FieldHint>
        </div>

        <fieldset className="space-y-3 rounded-lg border border-line p-4">
          <legend className="px-1 text-sm font-semibold text-cream">Presidente</legend>
          <KrajeeFileInput
            label="Foto"
            folder="people"
            value={form.presidentPhotoKey}
            onChange={(presidentPhotoKey) => setForm((f) => ({ ...f, presidentPhotoKey }))}
            preview="portrait"
            optional
            hint="Recorte vertical 4:5 — o mesmo formato dos cartões no site. Sem foto, o site mostra as iniciais."
          />
          <div>
            <FieldLabel htmlFor="hist-president-name">Nome</FieldLabel>
            <Input
              id="hist-president-name"
              value={form.presidentName}
              maxLength={LEADERSHIP_MAX.presidentName}
              onChange={(e) => setForm((f) => ({ ...f, presidentName: e.target.value }))}
              aria-describedby="hist-president-name-hint"
            />
            <FieldHint id="hist-president-name-hint">
              Sem nome, o cartão do presidente não aparece.
            </FieldHint>
          </div>
          <div>
            <FieldLabel htmlFor="hist-president-role">Cargo</FieldLabel>
            <Input
              id="hist-president-role"
              value={form.presidentRoleLabel}
              maxLength={LEADERSHIP_MAX.presidentRoleLabel}
              placeholder={`Presidente da ${brand.clubName}`}
              onChange={(e) => setForm((f) => ({ ...f, presidentRoleLabel: e.target.value }))}
            />
          </div>
          <div>
            <FieldLabel htmlFor="hist-president-quote">Citação (opcional)</FieldLabel>
            <Textarea
              id="hist-president-quote"
              value={form.presidentQuote}
              rows={3}
              maxLength={LEADERSHIP_MAX.presidentQuote}
              onChange={(e) => setForm((f) => ({ ...f, presidentQuote: e.target.value }))}
              aria-describedby="hist-president-quote-count"
            />
            <CharCount
              id="hist-president-quote-count"
              value={form.presidentQuote}
              max={LEADERSHIP_MAX.presidentQuote}
            />
          </div>
        </fieldset>

        <fieldset className="space-y-3 rounded-lg border border-line p-4">
          <legend className="px-1 text-sm font-semibold text-cream">Fundador</legend>
          <Switch
            id="hist-leadership-founder"
            checked={form.leadershipShowFounder}
            onChange={(leadershipShowFounder) => setForm((f) => ({ ...f, leadershipShowFounder }))}
            label="Mostrar fundador"
          />
          {!founder ? (
            <p role="status" className="rounded-md border border-amber-400/40 bg-amber-400/10 p-3 text-sm text-amber-100" data-testid="hist-leadership-no-founder">
              {NO_FOUNDER_WARNING}
            </p>
          ) : !founderVisible ? (
            <p role="status" className="rounded-md border border-amber-400/40 bg-amber-400/10 p-3 text-sm text-amber-100" data-testid="hist-leadership-founder-hidden">
              {FOUNDER_HIDDEN_WARNING}
            </p>
          ) : (
            <p className="text-sm text-muted">
              Foto, nome e perfil vêm de {founder.name}, o treinador escolhido em «Fundador / treinador principal».
            </p>
          )}
          <div>
            <FieldLabel htmlFor="hist-founder-blurb">Texto curto (opcional)</FieldLabel>
            <Textarea
              id="hist-founder-blurb"
              value={form.founderBlurb}
              rows={2}
              maxLength={LEADERSHIP_MAX.founderBlurb}
              onChange={(e) => setForm((f) => ({ ...f, founderBlurb: e.target.value }))}
              aria-describedby="hist-founder-blurb-count"
            />
            <CharCount id="hist-founder-blurb-count" value={form.founderBlurb} max={LEADERSHIP_MAX.founderBlurb} />
          </div>
        </fieldset>

        <div className="flex flex-wrap gap-3">
          <Button type="submit" disabled={button.disabled}>
            {button.label}
          </Button>
          {canTranslate && deeplConfigured ? (
            <Button
              type="button"
              variant="secondary"
              disabled={saving || translating || !dirtyState.dirty}
              onClick={() => void onSaveAndTranslate()}
            >
              Guardar e traduzir
            </Button>
          ) : null}
        </div>
      </form>

      <EntityTranslationsPanel
        title="Traduções de «Quem lidera o clube»"
        entityType="site_settings"
        entityId={data?.settingsId ?? null}
        disabled={dirtyState.dirty}
        onDirtyChange={setTranslationDirty}
        disabledReason={UNSAVED_PT_REASON}
        fields={[
          { field: "leadershipTitle", ptValue: form.leadershipTitle },
          { field: "leadershipIntro", ptValue: form.leadershipIntro },
          { field: "presidentRoleLabel", ptValue: form.presidentRoleLabel },
          { field: "presidentQuote", ptValue: form.presidentQuote },
          { field: "founderBlurb", ptValue: form.founderBlurb },
        ]}
      />
    </section>
  );
}
