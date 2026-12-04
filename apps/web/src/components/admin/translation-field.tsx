"use client";

import { useState } from "react";
import { LONG_TEXT_FIELDS } from "@vh/shared";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import {
  LOCALE_NAMES_PT,
  LOCALE_TAB_LABELS,
  TRANSLATION_LOCALES,
  deleteManualTranslation,
  fieldActionState,
  findItem,
  generateTranslations,
  saveManualTranslation,
  statusBadge,
  tabValue,
  type ContentEntityType,
  type NonPtLocale,
  type TranslationItem,
  type TranslationLocale,
} from "@/lib/content-translations";

export type TranslationChange = {
  /** Web cache tags the API says were affected (the caller revalidates the public site). */
  tags: string[];
  message: string;
};

export type TranslationFieldProps = {
  label: string;
  entityType: ContentEntityType;
  /** null until the content is saved: the tabs are shown but disabled. */
  entityId: string | null;
  field: string;
  /** Current Portuguese text (the source of every translation). */
  ptValue: string;
  /** When given, the PT tab edits the Portuguese text; otherwise it is read-only. */
  onPtChange?: (value: string) => void;
  /** Items of GET /api/admin/translations for this entity (null while loading). */
  items: readonly TranslationItem[] | null;
  deeplConfigured: boolean;
  /** Blocks every action, e.g. while the Portuguese has unsaved edits. */
  disabled?: boolean;
  multiline?: boolean;
  onTranslationsChanged: (change: TranslationChange) => void;
  /** Tab open on first render (tests, deep links). */
  initialLocale?: TranslationLocale;
};

/**
 * One text in four languages. PT is the source; EN / ES / FR show the stored translation,
 * its status and the «Gerar com DeepL» / «Repor automática» actions. DeepL is only a
 * suggestion: a text saved by hand is marked Manual and always wins on the public site.
 */
export function TranslationField({
  label,
  entityType,
  entityId,
  field,
  ptValue,
  onPtChange,
  items,
  deeplConfigured,
  disabled = false,
  multiline,
  onTranslationsChanged,
  initialLocale = "pt",
}: TranslationFieldProps) {
  const [locale, setLocale] = useState<TranslationLocale>(initialLocale);
  const [drafts, setDrafts] = useState<Partial<Record<NonPtLocale, string>>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const long = multiline ?? LONG_TEXT_FIELDS.has(field);
  const inputId = `tr-${entityType}-${field}-${locale}`;
  const locked = disabled || entityId == null;

  const activeLocale = locale === "pt" ? null : locale;
  const item = activeLocale ? findItem(items, field, activeLocale) : undefined;
  const draft = activeLocale ? drafts[activeLocale] : undefined;
  const actions = fieldActionState({
    item,
    draft,
    ptValue,
    deeplConfigured,
    busy,
    disabled: locked,
  });

  async function perform(
    work: () => Promise<TranslationChange | null>,
    clearDraft: NonPtLocale,
  ) {
    if (busy || entityId == null) return;
    setBusy(true);
    setError(null);
    try {
      const change = await work();
      setDrafts((prev) => {
        const next = { ...prev };
        delete next[clearDraft];
        return next;
      });
      if (change) onTranslationsChanged(change);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Não foi possível guardar a tradução.");
    } finally {
      setBusy(false);
    }
  }

  function save() {
    if (!activeLocale || entityId == null) return;
    const value = tabValue(item, draft);
    void perform(async () => {
      const result = await saveManualTranslation({ entityType, entityId, field, locale: activeLocale, value });
      return { tags: result.tags, message: `Tradução (${LOCALE_TAB_LABELS[activeLocale]}) guardada como manual.` };
    }, activeLocale);
  }

  function generate() {
    if (!activeLocale || entityId == null) return;
    void perform(async () => {
      const result = await generateTranslations({ entityType, entityId, field, locale: activeLocale });
      return {
        tags: result.tags,
        message:
          result.generated > 0
            ? `Tradução (${LOCALE_TAB_LABELS[activeLocale]}) gerada com DeepL.`
            : "A tradução manual foi mantida. Usa «Repor automática» para a substituir.",
      };
    }, activeLocale);
  }

  function reset() {
    if (!activeLocale || entityId == null) return;
    void perform(async () => {
      await deleteManualTranslation({ entityType, entityId, field, locale: activeLocale });
      // Back to automatic: ask DeepL for a fresh suggestion when it is configured.
      const regenerated = deeplConfigured
        ? await generateTranslations({ entityType, entityId, field, locale: activeLocale })
        : null;
      return {
        tags: regenerated?.tags ?? [],
        message: regenerated
          ? `Tradução (${LOCALE_TAB_LABELS[activeLocale]}) reposta para a automática.`
          : `Tradução manual (${LOCALE_TAB_LABELS[activeLocale]}) removida.`,
      };
    }, activeLocale);
  }

  const common = {
    id: inputId,
    name: inputId,
    className: "w-full",
  };

  return (
    <div className="space-y-2" data-translation-field={`${entityType}.${field}`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Label htmlFor={inputId}>{label}</Label>
        <div role="tablist" aria-label={`Idioma de ${label}`} className="flex gap-1">
          {TRANSLATION_LOCALES.map((code) => {
            const tabItem = code === "pt" ? undefined : findItem(items, field, code);
            const selected = code === locale;
            return (
              <button
                key={code}
                type="button"
                role="tab"
                aria-selected={selected}
                aria-controls={`${inputId}-panel`}
                onClick={() => setLocale(code)}
                className={cn(
                  "inline-flex min-h-9 min-w-11 items-center justify-center gap-1.5 rounded-md border px-2.5 text-xs font-semibold tracking-wider transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent",
                  selected
                    ? "border-accent bg-accent/15 text-cream"
                    : "border-line-strong text-muted hover:bg-white/5 hover:text-cream",
                )}
                title={LOCALE_NAMES_PT[code]}
              >
                {LOCALE_TAB_LABELS[code]}
                {tabItem && tabItem.status !== "missing" ? (
                  <span
                    aria-hidden
                    className={cn(
                      "size-1.5 rounded-full",
                      tabItem.status === "manual" && "bg-emerald-400",
                      tabItem.status === "deepl" && "bg-sky-400",
                      tabItem.status === "stale" && "bg-amber-400",
                    )}
                  />
                ) : null}
              </button>
            );
          })}
        </div>
      </div>

      <div id={`${inputId}-panel`} role="tabpanel" className="space-y-2">
        {activeLocale == null ? (
          <>
            {long ? (
              <Textarea
                {...common}
                value={ptValue}
                onChange={(e) => onPtChange?.(e.target.value)}
                readOnly={!onPtChange}
                rows={long ? 4 : undefined}
              />
            ) : (
              <Input
                {...common}
                value={ptValue}
                onChange={(e) => onPtChange?.(e.target.value)}
                readOnly={!onPtChange}
              />
            )}
            {!onPtChange ? (
              <p className="text-xs text-muted">
                Texto original. Edita-o no formulário acima; as traduções partem daqui.
              </p>
            ) : null}
          </>
        ) : (
          <>
            <div className="flex flex-wrap items-center gap-2">
              {(() => {
                const badge = statusBadge(item?.status ?? "missing");
                return <span className={badge.className}>{badge.label}</span>;
              })()}
              {item?.status === "stale" ? (
                <span className="text-xs text-amber-100/90">
                  O texto em português mudou desde esta tradução.
                </span>
              ) : null}
            </div>
            {long ? (
              <Textarea
                {...common}
                value={tabValue(item, draft)}
                onChange={(e) => setDrafts((prev) => ({ ...prev, [activeLocale]: e.target.value }))}
                disabled={locked}
                rows={4}
                lang={activeLocale}
              />
            ) : (
              <Input
                {...common}
                value={tabValue(item, draft)}
                onChange={(e) => setDrafts((prev) => ({ ...prev, [activeLocale]: e.target.value }))}
                disabled={locked}
                lang={activeLocale}
              />
            )}
            <div className="flex flex-wrap gap-2">
              <Button type="button" size="sm" disabled={!actions.canSave} onClick={save}>
                Guardar tradução
              </Button>
              <Button
                type="button"
                size="sm"
                variant="secondary"
                disabled={!actions.canGenerate}
                onClick={generate}
              >
                Gerar com DeepL
              </Button>
              {item?.source === "manual" ? (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={!actions.canReset}
                  onClick={reset}
                >
                  Repor automática
                </Button>
              ) : null}
            </div>
            {entityId == null ? (
              <p className="text-xs text-muted">Guarda primeiro para poderes traduzir.</p>
            ) : actions.hint ? (
              <p className="text-xs text-muted">{actions.hint}</p>
            ) : null}
          </>
        )}
        {error ? (
          <p role="alert" className="text-sm text-red-200">
            {error}
          </p>
        ) : null}
      </div>
    </div>
  );
}
