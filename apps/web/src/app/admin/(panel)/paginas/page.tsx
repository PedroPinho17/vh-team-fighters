"use client";

import { FormEvent, useEffect, useState } from "react";
import { authClient } from "@/lib/auth-client";
import { adminFetch } from "@/lib/admin-api";
import { confirm, confirmDanger } from "@/lib/admin-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { FieldError, FieldLabel } from "@/components/ui/field";
import { Textarea } from "@/components/ui/textarea";
import { MarkdownEditor } from "@/components/markdown-editor";
import { AdminToast } from "@/components/admin/admin-toast";
import { TableSkeleton } from "@/components/admin/table-skeleton";
import {
  EntityTranslationsPanel,
  UNSAVED_PT_REASON,
} from "@/components/admin/entity-translations-panel";
import {
  CustomPageEditorModal,
  EMPTY_CUSTOM_PAGE_FORM,
  buildCustomPagePayload,
  discardCustomPageDraft,
  formFromCustomPage,
  type CustomPageDetail,
  type CustomPageForm,
} from "@/components/admin/custom-page-editor-modal";
import { useAdminSave } from "@/hooks/use-admin-save";
import { useListLoading } from "@/hooks/use-admin-list-load";
import { useDirtyState, useUnsavedChangesWarning } from "@/hooks/use-unsaved-changes";
import { ADMIN_DISCARD_CONFIRM, saveButtonState } from "@/lib/admin-feedback";
import { buildDeleteConfirm } from "@/lib/admin-delete";
import { ADMIN_AREA_TAGS, type SiteTag } from "@/lib/cache-tags";
import { focusFirstInvalidField, normalizeTextInput } from "@/lib/form-ux";
import { useFieldErrors } from "@/hooks/use-field-errors";
import { pageContentErrors } from "@/lib/admin-form-errors";
import type { PageContent } from "@/lib/site-content";
import { can, plural } from "@vh/shared";
import { TranslationStatusBadges } from "@/components/admin/translation-status-badges";
import { useTranslationSummary } from "@/hooks/use-translation-summary";
import { useDeeplStatus } from "@/hooks/use-deepl-status";
import { useAdminEditQuery, scrollToTranslationsSection } from "@/hooks/use-admin-edit-query";
import { saveAndTranslate } from "@/lib/save-and-translate";
import { normalizeRole } from "@/lib/roles";
import { shouldHandleRowDoubleClick } from "@/lib/admin-row-dblclick";

type PageForm = {
  title: string;
  intro: string;
  bodyMarkdown: string;
  seoTitle: string;
  seoDescription: string;
};

type CustomPageListItem = {
  id: string;
  slug: string;
  title: string;
  status: "DRAFT" | "PUBLISHED";
  blockCount: number;
  updatedAt: string;
};

type TopTab = "fixed" | "custom";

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

const CUSTOM_PAGE_TAGS = [...ADMIN_AREA_TAGS.pages, ...ADMIN_AREA_TAGS.menu] as SiteTag[];

export default function AdminPaginasPage() {
  const { data: session } = authClient.useSession();
  const userId = session?.user?.id ?? null;
  const canTranslate = can(
    normalizeRole((session?.user as { role?: string } | undefined)?.role),
    "sistema.traducoes",
  );
  const { summary: fixedSummary, refresh: refreshFixedSummary } = useTranslationSummary(
    "page_content",
    canTranslate,
  );
  const { summary: customSummary, refresh: refreshCustomSummary } = useTranslationSummary(
    "custom_page",
    canTranslate,
  );
  const { deeplConfigured } = useDeeplStatus(canTranslate);
  const { toast, dismiss, saving, run, showError, showSuccess } = useAdminSave();
  const [translating, setTranslating] = useState(false);
  const [topTab, setTopTab] = useState<TopTab>("fixed");

  const [pages, setPages] = useState<PageContent[]>([]);
  const [selectedKey, setSelectedKey] = useState<string>(PAGE_KEYS[0].key);
  const [form, setForm] = useState<PageForm>(() => pageToForm(null));
  const { loading, runLoad } = useListLoading();
  const { dirty, markClean } = useDirtyState(form);
  const [translationDirty, setTranslationDirty] = useState(false);
  const pageErrors = useFieldErrors("page");
  const resetPageErrors = pageErrors.reset;

  /** Change one field of the fixed page and drop its error. */
  function setPageField(name: keyof PageForm, value: string) {
    setForm((f) => ({ ...f, [name]: value }));
    pageErrors.clear(name);
  }

  const [customPages, setCustomPages] = useState<CustomPageListItem[]>([]);
  const [customLoading, setCustomLoading] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [customForm, setCustomForm] = useState<CustomPageForm>(EMPTY_CUSTOM_PAGE_FORM);
  const [slugTouched, setSlugTouched] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const { dirty: customDirty, markClean: markCustomClean } = useDirtyState(customForm);
  const [customTranslationDirty, setCustomTranslationDirty] = useState(false);

  useUnsavedChangesWarning(
    dirty || translationDirty || customDirty || customTranslationDirty,
    saving,
  );

  const button = saveButtonState({
    saving: saving || translating,
    dirty,
    idleLabel: "Guardar página",
  });
  const customButton = saveButtonState({
    saving: saving || translating,
    dirty: customDirty,
    idleLabel: editingId ? "Guardar" : "Criar página",
  });

  useAdminEditQuery({
    param: "page",
    ready: !loading && pages.length >= 0,
    onOpen: (id, focusTranslations) => {
      const page = pages.find((p) => p.id === id);
      if (!page) return;
      setTopTab("fixed");
      void (async () => {
        await selectPage(page.key);
        if (focusTranslations) scrollToTranslationsSection();
      })();
    },
  });

  useAdminEditQuery({
    param: "edit",
    ready: !customLoading,
    onOpen: (id, focusTranslations) => {
      setTopTab("custom");
      void (async () => {
        await openCustomEdit(id);
        if (focusTranslations) scrollToTranslationsSection();
      })();
    },
  });

  useEffect(() => {
    if (loading || pages.length === 0) return;
    if (typeof window === "undefined") return;
    const url = new URL(window.location.href);
    if (url.searchParams.get("focus") === "translations" && topTab === "fixed") {
      scrollToTranslationsSection();
    }
  }, [loading, pages.length, selectedKey, topTab]);

  function buildPagePayload(formEl: HTMLFormElement | null): Record<string, unknown> | null {
    if (pageErrors.show(pageContentErrors(form), formEl)) return null;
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
      await loadFixed().catch(console.error);
      void refreshFixedSummary();
    } catch (err) {
      showError(err instanceof Error ? err.message : null);
    } finally {
      setTranslating(false);
    }
  }

  async function loadFixed() {
    await runLoad(async () => {
      setPages(await adminFetch<PageContent[]>("/api/admin/pages"));
    });
  }

  async function loadCustom() {
    setCustomLoading(true);
    try {
      setCustomPages(await adminFetch<CustomPageListItem[]>("/api/admin/custom-pages"));
    } finally {
      setCustomLoading(false);
    }
  }

  useEffect(() => {
    if (session) {
      loadFixed().catch(console.error);
      loadCustom().catch(console.error);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId]);

  useEffect(() => {
    const next = pageToForm(pages.find((p) => p.key === selectedKey));
    setForm(next);
    markClean(next);
    resetPageErrors();
  }, [selectedKey, pages, markClean, resetPageErrors]);

  async function selectPage(key: string) {
    if (key === selectedKey) return;
    if ((dirty || translationDirty) && !(await confirm({ text: ADMIN_DISCARD_CONFIRM }))) return;
    setSelectedKey(key);
  }

  async function switchTab(next: TopTab) {
    if (next === topTab) return;
    if (
      (dirty || translationDirty || customDirty || customTranslationDirty) &&
      !(await confirm({ text: ADMIN_DISCARD_CONFIRM }))
    ) {
      return;
    }
    if (modalOpen) {
      discardCustomPageDraft(editingId);
      setModalOpen(false);
      setEditingId(null);
    }
    setTopTab(next);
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
      void refreshFixedSummary();
      await loadFixed().catch(console.error);
    }
  }

  function openNewCustom() {
    setEditingId(null);
    setSlugTouched(false);
    setFieldErrors({});
    setCustomForm(EMPTY_CUSTOM_PAGE_FORM);
    markCustomClean(EMPTY_CUSTOM_PAGE_FORM);
    setModalOpen(true);
  }

  async function closeCustomModal() {
    if (
      (customDirty || customTranslationDirty) &&
      !(await confirm({ text: ADMIN_DISCARD_CONFIRM }))
    ) {
      return;
    }
    discardCustomPageDraft(editingId);
    setModalOpen(false);
    setEditingId(null);
    setFieldErrors({});
  }

  async function openCustomEdit(id: string) {
    if (
      (customDirty || customTranslationDirty) &&
      modalOpen &&
      !(await confirm({ text: ADMIN_DISCARD_CONFIRM }))
    ) {
      return;
    }
    const detail = await adminFetch<CustomPageDetail>(`/api/admin/custom-pages/${id}`);
    const next = formFromCustomPage(detail);
    setEditingId(detail.id);
    setSlugTouched(true);
    setFieldErrors({});
    setCustomForm(next);
    markCustomClean(next);
    setModalOpen(true);
  }

  /** Show the custom page errors under their fields and focus the first one. */
  function showCustomErrors(errors: Record<string, string>, formEl: HTMLFormElement | null) {
    setFieldErrors(errors);
    if (formEl) requestAnimationFrame(() => focusFirstInvalidField(formEl));
  }

  async function onCustomSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!customDirty || saving || translating) return;
    const built = buildCustomPagePayload(customForm, e.currentTarget, {
      creating: !editingId,
      slugTouched,
    });
    if (!built.ok) {
      showCustomErrors(built.errors, e.currentTarget);
      return;
    }
    setFieldErrors({});
    const ok = await run(
      () =>
        editingId
          ? adminFetch(`/api/admin/custom-pages/${editingId}`, {
              method: "PATCH",
              body: JSON.stringify(built.value),
            })
          : adminFetch("/api/admin/custom-pages", {
              method: "POST",
              body: JSON.stringify(built.value),
            }),
      { tags: CUSTOM_PAGE_TAGS },
    );
    if (ok) {
      void refreshCustomSummary();
      discardCustomPageDraft(editingId);
      setModalOpen(false);
      setEditingId(null);
      await loadCustom().catch(console.error);
    }
  }

  async function onCustomSaveAndTranslate() {
    if (saving || translating) return;
    if (editingId && !customDirty) return;
    const formEl = document.getElementById("custom-page-form") as HTMLFormElement | null;
    const built = buildCustomPagePayload(customForm, formEl, {
      creating: !editingId,
      slugTouched,
    });
    if (!built.ok) {
      showCustomErrors(built.errors, formEl);
      return;
    }
    setFieldErrors({});
    setTranslating(true);
    try {
      const outcome = await saveAndTranslate({
        entityType: "custom_page",
        save: async () => {
          if (editingId) {
            await adminFetch(`/api/admin/custom-pages/${editingId}`, {
              method: "PATCH",
              body: JSON.stringify(built.value),
            });
            return editingId;
          }
          const created = await adminFetch<CustomPageDetail>("/api/admin/custom-pages", {
            method: "POST",
            body: JSON.stringify(built.value),
          });
          return created.id;
        },
      });
      showSuccess(outcome.message);
      discardCustomPageDraft(editingId);
      setModalOpen(false);
      setEditingId(null);
      await loadCustom().catch(console.error);
      void refreshCustomSummary();
    } catch (err) {
      showError(err instanceof Error ? err.message : null);
    } finally {
      setTranslating(false);
    }
  }

  async function removeCustom(id: string, title: string) {
    if (!(await confirmDanger({ text: buildDeleteConfirm(title, "esta página") }))) return;
    const ok = await run(() => adminFetch(`/api/admin/custom-pages/${id}`, { method: "DELETE" }), {
      tags: CUSTOM_PAGE_TAGS,
      kind: "delete",
    });
    if (ok) {
      void refreshCustomSummary();
      if (editingId === id) {
        discardCustomPageDraft(editingId);
        setModalOpen(false);
        setEditingId(null);
      }
      await loadCustom().catch(console.error);
    }
  }

  if (loading && pages.length === 0 && customPages.length === 0) {
    return (
      <div className="mx-auto max-w-4xl space-y-8">
        <TableSkeleton rows={8} cols={1} />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-4xl space-y-8">
      <div>
        <h1 className="font-display text-4xl sm:text-5xl">Páginas</h1>
        <p className="mt-2 text-sm text-muted">
          Páginas fixas do site e páginas personalizadas montadas por blocos.
        </p>
      </div>

      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => void switchTab("fixed")}
          className={`min-h-11 rounded-md border px-3 py-1.5 text-xs uppercase tracking-widest transition sm:pointer-fine:min-h-0 ${
            topTab === "fixed"
              ? "border-accent bg-accent text-white"
              : "border-line-strong text-cream/70 hover:border-accent hover:text-cream"
          }`}
        >
          Páginas fixas
        </button>
        <button
          type="button"
          onClick={() => void switchTab("custom")}
          className={`min-h-11 rounded-md border px-3 py-1.5 text-xs uppercase tracking-widest transition sm:pointer-fine:min-h-0 ${
            topTab === "custom"
              ? "border-accent bg-accent text-white"
              : "border-line-strong text-cream/70 hover:border-accent hover:text-cream"
          }`}
        >
          Páginas personalizadas
        </button>
      </div>

      {topTab === "fixed" ? (
        <>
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
                        placement="bare"
                        summary={fixedSummary?.items[pageId]}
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
              onChange={(e) => setPageField("title", e.target.value)}
              required
              maxLength={200}
              {...pageErrors.field("title")}
            />
            <FieldError id={pageErrors.errorId("title")}>{pageErrors.errors.title}</FieldError>
            <FieldLabel htmlFor="page-intro">Introdução</FieldLabel>
            <Textarea
              id="page-intro"
              value={form.intro}
              onChange={(e) => setPageField("intro", e.target.value)}
              rows={2}
              maxLength={2000}
              {...pageErrors.field("intro")}
            />
            <FieldError id={pageErrors.errorId("intro")}>{pageErrors.errors.intro}</FieldError>
            <MarkdownEditor
              label="Texto"
              value={form.bodyMarkdown}
              onChange={(bodyMarkdown) => setForm((f) => ({ ...f, bodyMarkdown }))}
            />
            <FieldLabel htmlFor="page-seo-title">Título para motores de pesquisa</FieldLabel>
            <Input
              id="page-seo-title"
              value={form.seoTitle}
              onChange={(e) => setPageField("seoTitle", e.target.value)}
              maxLength={200}
              {...pageErrors.field("seoTitle")}
            />
            <FieldError id={pageErrors.errorId("seoTitle")}>{pageErrors.errors.seoTitle}</FieldError>
            <FieldLabel htmlFor="page-seo-desc">Descrição para motores de pesquisa</FieldLabel>
            <Textarea
              id="page-seo-desc"
              value={form.seoDescription}
              onChange={(e) => setPageField("seoDescription", e.target.value)}
              rows={2}
              maxLength={500}
              {...pageErrors.field("seoDescription")}
            />
            <FieldError id={pageErrors.errorId("seoDescription")}>
              {pageErrors.errors.seoDescription}
            </FieldError>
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
        </>
      ) : (
        <>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-muted">
              {customLoading
                ? "A carregar..."
                : plural(customPages.length, "página personalizada", "páginas personalizadas")}
            </p>
            <Button type="button" onClick={openNewCustom}>
              Nova página
            </Button>
          </div>

          {customLoading && customPages.length === 0 ? (
            <TableSkeleton rows={5} cols={1} />
          ) : customPages.length === 0 ? (
            <p className="border border-dashed border-line-strong px-4 py-10 text-center text-sm text-muted">
              Ainda não há páginas personalizadas.
            </p>
          ) : (
            <ul className="divide-y divide-line border border-line">
              {customPages.map((page) => (
                <li
                  key={page.id}
                  className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 hover:bg-panel/40"
                  onDoubleClick={(e) => {
                    if (shouldHandleRowDoubleClick(e)) void openCustomEdit(page.id);
                  }}
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="font-medium text-cream">{page.title}</p>
                      <span
                        className={`rounded-sm px-2 py-0.5 text-[10px] uppercase tracking-widest ${
                          page.status === "PUBLISHED"
                            ? "bg-accent/20 text-accent-bright"
                            : "bg-line text-muted"
                        }`}
                      >
                        {page.status === "PUBLISHED" ? "Publicado" : "Rascunho"}
                      </span>
                      {canTranslate ? (
                        <TranslationStatusBadges placement="bare" summary={customSummary?.items[page.id]} />
                      ) : null}
                    </div>
                    <p className="text-xs text-muted">
                      /{page.slug} · {plural(page.blockCount, "bloco", "blocos")}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {page.status === "PUBLISHED" ? (
                      <a
                        href={`/${page.slug}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex h-11 items-center justify-center rounded-md border border-line-strong px-3 text-sm font-semibold text-cream hover:bg-white/5 sm:pointer-fine:h-9"
                      >
                        Ver no site
                      </a>
                    ) : null}
                    <Button size="sm" variant="outline" onClick={() => void openCustomEdit(page.id)}>
                      Editar
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => void removeCustom(page.id, page.title)}
                    >
                      Apagar
                    </Button>
                  </div>
                </li>
              ))}
            </ul>
          )}

          <CustomPageEditorModal
            open={modalOpen}
            editingId={editingId}
            form={customForm}
            slugTouched={slugTouched}
            fieldErrors={fieldErrors}
            canTranslate={canTranslate}
            deeplConfigured={deeplConfigured}
            saving={saving}
            translating={translating}
            dirty={customDirty}
            submitLabel={customButton.label}
            submitDisabled={customButton.disabled}
            onFormChange={setCustomForm}
            onSlugTouched={() => setSlugTouched(true)}
            onClose={() => void closeCustomModal()}
            onSubmit={(e) => void onCustomSubmit(e)}
            onSaveAndTranslate={() => void onCustomSaveAndTranslate()}
            onTranslationDirtyChange={setCustomTranslationDirty}
            onFieldErrorsChange={setFieldErrors}
          />
        </>
      )}

      <AdminToast toast={toast} onDismiss={dismiss} />
    </div>
  );
}
