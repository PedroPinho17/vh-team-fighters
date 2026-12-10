"use client";

import { FormEvent, useEffect, useState } from "react";
import { authClient } from "@/lib/auth-client";
import { adminFetch } from "@/lib/admin-api";
import { confirm } from "@/lib/admin-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { FieldLabel } from "@/components/ui/field";
import { Textarea } from "@/components/ui/textarea";
import { MarkdownEditor } from "@/components/markdown-editor";
import { AdminToast } from "@/components/admin/admin-toast";
import { TableSkeleton } from "@/components/admin/table-skeleton";
import {
  EntityTranslationsPanel,
  UNSAVED_PT_REASON,
} from "@/components/admin/entity-translations-panel";
import { useAdminSave } from "@/hooks/use-admin-save";
import { useListLoading } from "@/hooks/use-admin-list-load";
import { useDirtyState, useUnsavedChangesWarning } from "@/hooks/use-unsaved-changes";
import { ADMIN_DISCARD_CONFIRM, saveButtonState } from "@/lib/admin-feedback";
import { ADMIN_AREA_TAGS } from "@/lib/cache-tags";
import { focusFirstInvalidField, normalizeTextInput } from "@/lib/form-ux";
import type { PageContent } from "@/lib/site-content";
import { can } from "@vh/shared";
import { TranslationStatusBadges } from "@/components/admin/translation-status-badges";
import { useTranslationSummary } from "@/hooks/use-translation-summary";
import { useDeeplStatus } from "@/hooks/use-deepl-status";
import { useAdminEditQuery, scrollToTranslationsSection } from "@/hooks/use-admin-edit-query";
import { saveAndTranslate } from "@/lib/save-and-translate";
import { normalizeRole } from "@/lib/roles";

type PageForm = {
  title: string;
  intro: string;
  bodyMarkdown: string;
  seoTitle: string;
  seoDescription: string;
};

function pageToForm(page?: PageContent | null): PageForm {
  return {
    title: page?.title ?? "",
    intro: page?.intro ?? "",
    bodyMarkdown: page?.bodyMarkdown ?? "",
    seoTitle: page?.seoTitle ?? "",
    seoDescription: page?.seoDescription ?? "",
  };
}

const PAGE_KEYS = [
  { key: "home.team", label: "Início — equipa / lutadores" },
  { key: "home.events", label: "Início — eventos" },
  { key: "contactos", label: "Contactos" },
  { key: "privacidade", label: "Privacidade" },
  { key: "sobre", label: "Sobre" },
  { key: "associacao", label: "Associação" },
  { key: "patrocinadores", label: "Patrocinadores" },
] as const;

export default function AdminPaginasPage() {
  const { data: session } = authClient.useSession();
  const userId = session?.user?.id ?? null;
  const canTranslate = can(
    normalizeRole((session?.user as { role?: string } | undefined)?.role),
    "sistema.traducoes",
  );
  const { summary, refresh: refreshTranslationSummary } = useTranslationSummary(
    "page_content",
    canTranslate,
  );
  const { deeplConfigured } = useDeeplStatus(canTranslate);
  const { toast, dismiss, saving, run, showError, showSuccess } = useAdminSave();
  const [translating, setTranslating] = useState(false);
  const [pages, setPages] = useState<PageContent[]>([]);
  const [selectedKey, setSelectedKey] = useState<string>(PAGE_KEYS[0].key);
  const [form, setForm] = useState<PageForm>(() => pageToForm(null));
  const { loading, runLoad } = useListLoading();
  const { dirty, markClean } = useDirtyState(form);
  const [translationDirty, setTranslationDirty] = useState(false);
  useUnsavedChangesWarning(dirty || translationDirty, saving);
  const button = saveButtonState({
    saving: saving || translating,
    dirty,
    idleLabel: "Guardar página",
  });

  useAdminEditQuery({
    param: "page",
    ready: !loading && pages.length >= 0,
    onOpen: (id, focusTranslations) => {
      const page = pages.find((p) => p.id === id);
      if (!page) return;
      void (async () => {
        await selectPage(page.key);
        if (focusTranslations) scrollToTranslationsSection();
      })();
    },
  });

  useEffect(() => {
    if (loading || pages.length === 0) return;
    if (typeof window === "undefined") return;
    const url = new URL(window.location.href);
    if (url.searchParams.get("focus") === "translations") {
      scrollToTranslationsSection();
    }
  }, [loading, pages.length, selectedKey]);

  function buildPagePayload(formEl: HTMLFormElement | null): Record<string, unknown> | null {
    if (formEl && !formEl.checkValidity()) {
      requestAnimationFrame(() => focusFirstInvalidField(formEl));
      return null;
    }
    return {
      title: normalizeTextInput(form.title) || selectedKey,
      intro: form.intro || null,
      bodyMarkdown: form.bodyMarkdown || null,
      seoTitle: normalizeTextInput(form.seoTitle) || null,
      seoDescription: form.seoDescription || null,
    };
  }

  async function onSaveAndTranslate() {
    if (!dirty || saving || translating) return;
    const formEl = document.getElementById("page-editor-form") as HTMLFormElement | null;
    const payload = buildPagePayload(formEl);
    if (!payload) return;
    const entityId = pages.find((p) => p.key === selectedKey)?.id;
    if (!entityId) {
      showError("Não foi possível identificar a página.");
      return;
    }
    setTranslating(true);
    try {
      const outcome = await saveAndTranslate({
        entityType: "page_content",
        save: async () => {
          await adminFetch(`/api/admin/pages/${encodeURIComponent(selectedKey)}`, {
            method: "PUT",
            body: JSON.stringify(payload),
          });
          return entityId;
        },
      });
      showSuccess(outcome.message);
      await load().catch(console.error);
      void refreshTranslationSummary();
    } catch (err) {
      showError(err instanceof Error ? err.message : null);
    } finally {
      setTranslating(false);
    }
  }

  async function load() {
    await runLoad(async () => {
      setPages(await adminFetch<PageContent[]>("/api/admin/pages"));
    });
  }

  useEffect(() => {
    if (session) load().catch(console.error);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId]);

  useEffect(() => {
    const next = pageToForm(pages.find((p) => p.key === selectedKey));
    setForm(next);
    markClean(next);
  }, [selectedKey, pages, markClean]);

  async function selectPage(key: string) {
    if (key === selectedKey) return;
    if ((dirty || translationDirty) && !(await confirm({ text: ADMIN_DISCARD_CONFIRM }))) return;
    setSelectedKey(key);
  }

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!dirty || saving || translating) return;
    const formEl = e.currentTarget;
    const payload = buildPagePayload(formEl);
    if (!payload) return;
    const ok = await run(
      () =>
        adminFetch(`/api/admin/pages/${encodeURIComponent(selectedKey)}`, {
          method: "PUT",
          body: JSON.stringify(payload),
        }),
      { tags: ADMIN_AREA_TAGS.pages },
    );
    if (ok) {
      void refreshTranslationSummary();
      await load().catch(console.error);
    }
  }

  if (loading && pages.length === 0) {
    return (
      <div className="mx-auto max-w-3xl space-y-8">
        <TableSkeleton rows={8} cols={1} />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-3xl space-y-8">
      <div>
        <h1 className="font-display text-4xl sm:text-5xl">Páginas</h1>
        <p className="mt-2 text-sm text-muted">
          Textos editoriais e para motores de pesquisa das páginas públicas.
        </p>
      </div>

      <div className="flex flex-wrap gap-2">
        {PAGE_KEYS.map((p) => {
          const pageId = pages.find((row) => row.key === p.key)?.id;
          return (
            <button
              key={p.key}
              type="button"
              onClick={() => selectPage(p.key)}
              className={`min-h-11 rounded-md border px-3 py-1.5 text-xs uppercase tracking-widest transition sm:pointer-fine:min-h-0 ${
                selectedKey === p.key
                  ? "border-accent bg-accent text-white"
                  : "border-line-strong text-cream/70 hover:border-accent hover:text-cream"
              }`}
            >
              <span className="inline-flex flex-wrap items-center gap-1">
                {p.label}
                {canTranslate && pageId ? (
                  <TranslationStatusBadges
                    summary={summary?.items[pageId]}
                    onClick={() => {
                      void selectPage(p.key);
                      scrollToTranslationsSection();
                    }}
                  />
                ) : null}
              </span>
            </button>
          );
        })}
      </div>

      <form
        id="page-editor-form"
        onSubmit={onSubmit}
        noValidate
        className="space-y-3 border border-line bg-panel p-5 text-cream"
      >
        <p className="text-xs uppercase tracking-widest text-muted">Chave: {selectedKey}</p>
        <FieldLabel htmlFor="page-title" required>
          Título
        </FieldLabel>
        <Input
          id="page-title"
          value={form.title}
          onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
          required
        />
        <FieldLabel htmlFor="page-intro">Introdução</FieldLabel>
        <Textarea
          id="page-intro"
          value={form.intro}
          onChange={(e) => setForm((f) => ({ ...f, intro: e.target.value }))}
          rows={2}
        />
        <MarkdownEditor
          label="Texto"
          value={form.bodyMarkdown}
          onChange={(bodyMarkdown) => setForm((f) => ({ ...f, bodyMarkdown }))}
        />
        <FieldLabel htmlFor="page-seo-title">Título para motores de pesquisa</FieldLabel>
        <Input
          id="page-seo-title"
          value={form.seoTitle}
          onChange={(e) => setForm((f) => ({ ...f, seoTitle: e.target.value }))}
        />
        <FieldLabel htmlFor="page-seo-desc">Descrição para motores de pesquisa</FieldLabel>
        <Textarea
          id="page-seo-desc"
          value={form.seoDescription}
          onChange={(e) => setForm((f) => ({ ...f, seoDescription: e.target.value }))}
          rows={2}
        />
        <div className="flex flex-wrap items-center gap-3 pt-2">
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
      <EntityTranslationsPanel
        entityType="page_content"
        entityId={pages.find((p) => p.key === selectedKey)?.id}
        disabled={dirty}
        onDirtyChange={setTranslationDirty}
        disabledReason={UNSAVED_PT_REASON}
        fields={[
          { field: "title", ptValue: form.title },
          { field: "intro", ptValue: form.intro },
          { field: "bodyMarkdown", label: "Texto", ptValue: form.bodyMarkdown },
          { field: "seoTitle", ptValue: form.seoTitle },
          { field: "seoDescription", ptValue: form.seoDescription },
        ]}
      />
      <AdminToast toast={toast} onDismiss={dismiss} />
    </div>
  );
}