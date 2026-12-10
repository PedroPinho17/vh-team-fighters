"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { TRANSLATABLE_FIELDS } from "@vh/shared";
import { AdminToast } from "@/components/admin/admin-toast";
import {
  TranslationField,
  type TranslationChange,
} from "@/components/admin/translation-field";
import { Button } from "@/components/ui/button";
import { useAdminSave, publishSite } from "@/hooks/use-admin-save";
import { publishedMessage } from "@/lib/admin-feedback";
import {
  DEEPL_UNAVAILABLE_HINT,
  anyDirty,
  fetchDeeplStatus,
  fetchEntityTranslations,
  fieldLabel,
  generateSummary,
  generateTranslations,
  translationTagsForEntity,
  type ContentEntityType,
  type EntityTranslations,
} from "@/lib/content-translations";

export type PanelField = {
  field: string;
  label?: string;
  /** Current Portuguese text (may be the unsaved form value). */
  ptValue: string;
  multiline?: boolean;
};

export type EntityTranslationsPanelProps = {
  entityType: ContentEntityType;
  /** Id of the saved content; null/undefined until it exists. */
  entityId: string | null | undefined;
  fields: readonly PanelField[];
  title?: string;
  /** Blocks every action (e.g. the Portuguese form has unsaved edits). */
  disabled?: boolean;
  disabledReason?: string;
  /**
   * True while any translation tab holds text that was typed and not saved. The page ORs it
   * with its own dirty flag so leaving or switching entity warns about lost translations too.
   */
  onDirtyChange?: (dirty: boolean) => void;
};

export const UNSAVED_PT_REASON =
  "Guarda as alterações em português antes de traduzir: as traduções partem do texto guardado.";

/**
 * "Traduções" section of an admin form: one TranslationField (PT | EN | ES | FR) per text,
 * plus «Traduzir tudo». Shown once the content has an id.
 */
export function EntityTranslationsPanel({
  entityType,
  entityId,
  fields,
  title = "Traduções",
  disabled = false,
  disabledReason,
  onDirtyChange,
}: EntityTranslationsPanelProps) {
  const [data, setData] = useState<EntityTranslations | null>(null);
  const [dirtyFlags, setDirtyFlags] = useState<Record<string, boolean>>({});
  const onDirtyRef = useRef(onDirtyChange);
  onDirtyRef.current = onDirtyChange;
  const panelDirty = anyDirty(dirtyFlags);
  const reportedDirty = useRef(false);
  const [deeplConfigured, setDeeplConfigured] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const { toast, dismiss, saving, run, showSuccess } = useAdminSave();
  const id = entityId ?? null;

  const reload = useCallback(async () => {
    if (!id) return;
    try {
      setData(await fetchEntityTranslations(entityType, id));
      setLoadError(null);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : "Não foi possível carregar as traduções.");
    }
  }, [entityType, id]);

  useEffect(() => {
    setData(null);
    void reload();
  }, [reload]);

  const setFieldDirty = useCallback((field: string, dirty: boolean) => {
    setDirtyFlags((prev) => (Boolean(prev[field]) === dirty ? prev : { ...prev, [field]: dirty }));
  }, []);

  useEffect(() => {
    if (reportedDirty.current === panelDirty) return;
    reportedDirty.current = panelDirty;
    onDirtyRef.current?.(panelDirty);
  }, [panelDirty]);
  // Leaving the page: never leave the parent believing there are unsaved translations.
  useEffect(
    () => () => {
      if (reportedDirty.current) onDirtyRef.current?.(false);
    },
    [],
  );

  useEffect(() => {
    fetchDeeplStatus()
      .then((status) => setDeeplConfigured(status.configured))
      .catch(() => setDeeplConfigured(false));
  }, []);

  const known = new Set(TRANSLATABLE_FIELDS[entityType]);
  const visible = fields.filter((entry) => known.has(entry.field));
  const blocked = disabled || id == null;

  async function onChanged(change: TranslationChange) {
    await reload();
    const published = await publishSite(translationTagsForEntity(entityType));
    showSuccess(publishedMessage("save", published, change.message), published ? undefined : { link: false });
  }

  async function translateAll() {
    if (!id || blocked) return;
    const options: { tags: ReturnType<typeof translationTagsForEntity>; message?: string } = {
      tags: translationTagsForEntity(entityType),
    };
    await run(async () => {
      const result = await generateTranslations({ entityType, entityId: id });
      options.message = generateSummary(result);
      await reload();
    }, options);
  }

  if (visible.length === 0) return null;

  return (
    <section
      id="traducoes"
      aria-label={title}
      className="scroll-mt-4 space-y-5 rounded-md border border-line bg-panel p-5 text-cream md:p-6"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="font-display text-3xl tracking-wide">{title}</h2>
          <p className="mt-1 text-sm text-muted">
            O português é o texto original. O DeepL é só uma sugestão; o que escreveres aqui tem
            sempre prioridade no site.
          </p>
        </div>
        <Button
          type="button"
          variant="secondary"
          disabled={blocked || saving || !deeplConfigured}
          onClick={() => void translateAll()}
        >
          {saving ? "A traduzir…" : "Traduzir tudo"}
        </Button>
      </div>

      {!deeplConfigured ? <p className="text-xs text-muted">{DEEPL_UNAVAILABLE_HINT}</p> : null}
      {id == null ? (
        <p className="text-sm text-muted">Guarda primeiro para poderes traduzir.</p>
      ) : disabled && disabledReason ? (
        <p className="text-sm text-amber-100/90">{disabledReason}</p>
      ) : null}
      {loadError ? (
        <p role="alert" className="text-sm text-red-200">
          {loadError}
        </p>
      ) : null}

      <div className="space-y-6">
        {visible.map((entry) => (
          <TranslationField
            // The entity id is part of the key: switching entity drops the drafts of the old one.
            key={`${id ?? "new"}.${entityType}.${entry.field}`}
            label={entry.label ?? fieldLabel(entry.field)}
            entityType={entityType}
            entityId={id}
            field={entry.field}
            ptValue={entry.ptValue}
            multiline={entry.multiline}
            items={data?.items ?? null}
            deeplConfigured={deeplConfigured}
            disabled={disabled}
            onTranslationsChanged={(change) => void onChanged(change)}
            onDirtyChange={(dirty) => setFieldDirty(entry.field, dirty)}
          />
        ))}
      </div>
      <AdminToast toast={toast} onDismiss={dismiss} />
    </section>
  );
}
