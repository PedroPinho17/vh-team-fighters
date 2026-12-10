"use client";

import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { LONG_TEXT_FIELDS, isCustomPageLongTextField } from "@vh/shared";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { FieldLabel } from "@/components/ui/field";
import { Textarea } from "@/components/ui/textarea";
import { confirm } from "@/lib/admin-dialog";
import { cn } from "@/lib/utils";
import {
  CONFIRM_OVERWRITE_MANUAL,
  LOCALE_NAMES_PT,
  LOCALE_TAB_LABELS,
  RESET_NOT_REGENERATED_MESSAGE,
  TRANSLATION_LOCALES,
  fieldActionState,
  findItem,
  generateTranslations,
  hasUnsavedDrafts,
  nextTabLocale,
  resetTranslation,
  saveManualTranslation,
  statusBadge,
  tabValue,
  translationPanelId,
  translationTabId,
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
  /** True while a translation was typed (EN / ES / FR) and not saved yet. */
  onDirtyChange?: (dirty: boolean) => void;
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
  onDirtyChange,
}: TranslationFieldProps) {
  const [locale, setLocale] = useState<TranslationLocale>(initialLocale);
  const [drafts, setDrafts] = useState<Partial<Record<NonPtLocale, string>>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const tabRefs = useRef<Partial<Record<TranslationLocale, HTMLButtonElement | null>>>({});
  const long = multiline ?? (LONG_TEXT_FIELDS.has(field) || isCustomPageLongTextField(field));
  /** Stable across tabs, so the tab and panel ids do not change while navigating. */
  const baseId = `tr-${entityType}-${field}`;
  const inputId = `${baseId}-${locale}`;
  const panelId = translationPanelId(baseId);
  const locked = disabled || entityId == null;

  // Drafts count as unsaved changes (the page warns before leaving / switching entity).
  const dirty = hasUnsavedDrafts(items, field, drafts);
  const reportedDirty = useRef(false);
  const onDirtyRef = useRef(onDirtyChange);
  onDirtyRef.current = onDirtyChange;
  useEffect(() => {
    if (reportedDirty.current === dirty) return;
    reportedDirty.current = dirty;
    onDirtyRef.current?.(dirty);
  }, [dirty]);
  useEffect(
    () => () => {
      if (reportedDirty.current) {
        reportedDirty.current = false;
        onDirtyRef.current?.(false);
      }
    },
    [],
  );

  function onTabKeyDown(event: KeyboardEvent<HTMLButtonElement>, code: TranslationLocale) {
    const target = nextTabLocale(code, event.key);
    if (!target) return;
    event.preventDefault();
    setLocale(target);
    tabRefs.current[target]?.focus();
  }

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

  async function generate() {
    if (!activeLocale || entityId == null) return;
    // A manual translation is never replaced silently: the admin has to confirm it.
    const replacesManual = item?.source === "manual";
    if (replacesManual && !(await confirm({ text: CONFIRM_OVERWRITE_MANUAL }))) return;
    void perform(async () => {
      const result = await generateTranslations({
        entityType,
        entityId,
        field,
        locale: activeLocale,
        ...(replacesManual ? { overwriteManual: true } : {}),
      });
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
      // One request: remove the manual text and regenerate, so nothing is left half done.
      const result = await resetTranslation({ entityType, entityId, field, locale: activeLocale });
      return {
        // The caller revalidates these even when DeepL did not answer: the manual text is gone.
        tags: result.tags,
        message: result.regenerated
          ? `Tradução (${LOCALE_TAB_LABELS[activeLocale]}) reposta para a automática.`
          : (result.message ?? RESET_NOT_REGENERATED_MESSAGE),
      };
    }, activeLocale);
  }

  const common = {
    id: inputId,
    name: inputId,
    className: "w-full",
    "aria-invalid": error ? true : undefined,
  };

  return (
    <div className="space-y-2" data-translation-field={`${entityType}.${field}`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <FieldLabel htmlFor={inputId}>{label}</FieldLabel>
        <div role="tablist" aria-label={`Idioma de ${label}`} className="flex gap-1">
          {TRANSLATION_LOCALES.map((code) => {
            const tabItem = code === "pt" ? undefined : findItem(items, field, code);
            const selected = code === locale;
            return (
              <button
                key={code}
                ref={(node) => {
                  tabRefs.current[code] = node;
                }}
                id={translationTabId(baseId, code)}
                type="button"
                role="tab"
                aria-selected={selected}
                aria-controls={panelId}
                tabIndex={selected ? 0 : -1}
                onClick={() => setLocale(code)}
                onKeyDown={(event) => onTabKeyDown(event, code)}
                className={cn(
                  "inline-flex min-h-11 min-w-11 items-center justify-center gap-1.5 rounded-md border px-2.5 text-xs font-semibold tracking-wider transition-colors sm:pointer-fine:min-h-9 focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent",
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

      <div
        id={panelId}
        role="tabpanel"
        aria-labelledby={translationTabId(baseId, locale)}
        className="space-y-2"
      >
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
