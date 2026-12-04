"use client";

import { useCallback, useEffect, useState } from "react";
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
}: EntityTranslationsPanelProps) {
  const [data, setData] = useState<EntityTranslations | null>(null);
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
      aria-label={title}
      className="space-y-5 rounded-md border border-line bg-panel p-5 text-cream md:p-6"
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
            key={`${entityType}.${entry.field}`}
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
          />
        ))}
      </div>
      <AdminToast toast={toast} onDismiss={dismiss} />
    </section>
  );
}
