"use client";

import { AdminToast } from "@/components/admin/admin-toast";
import { AdminListBody } from "@/components/admin/admin-list-body";
import { Pager } from "@/components/admin/pager";
import { ADMIN_LIST_PAGE_SIZE, fetchAdminPage } from "@/lib/admin-page";
import { AdminModal, ModalActions } from "@/components/admin/admin-modal";
import { clearAdminFormDraft, useAdminFormDraft } from "@/hooks/use-admin-form-draft";
import { shouldHandleRowDoubleClick } from "@/lib/admin-row-dblclick";
import {
  EntityTranslationsPanel,
  UNSAVED_PT_REASON,
} from "@/components/admin/entity-translations-panel";
import { useAdminSave } from "@/hooks/use-admin-save";
import { useListLoading } from "@/hooks/use-admin-list-load";
import { useDirtyState, useUnsavedChangesWarning } from "@/hooks/use-unsaved-changes";
import { ADMIN_DISCARD_CONFIRM, saveButtonState } from "@/lib/admin-feedback";
import { buildDeleteConfirm } from "@/lib/admin-delete";
import { ADMIN_AREA_TAGS } from "@/lib/cache-tags";
import { FormEvent, useEffect, useState } from "react";
import { authClient } from "@/lib/auth-client";
import { adminFetch } from "@/lib/admin-api";
import { confirm, confirmDanger } from "@/lib/admin-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { FieldError, FieldLabel } from "@/components/ui/field";
import { KrajeeFileInput } from "@/components/krajee-file-input";
import { MarkdownEditor } from "@/components/markdown-editor";
import { mediaUrl } from "@/lib/utils";
import { focusFirstInvalidField, normalizeTextInput } from "@/lib/form-ux";
import { can } from "@vh/shared";
import { TranslationStatusBadges } from "@/components/admin/translation-status-badges";
import { useTranslationSummary } from "@/hooks/use-translation-summary";
import { useDeeplStatus } from "@/hooks/use-deepl-status";
import { useAdminEditQuery, scrollToTranslationsSection } from "@/hooks/use-admin-edit-query";
import { saveAndTranslate } from "@/lib/save-and-translate";
import { normalizeRole } from "@/lib/roles";

type Post = {
  id: string;
  title: string;
  slug: string;
  excerpt?: string | null;
  body: string;
  published: boolean;
  coverKey?: string | null;
};

function slugify(value: string) {
  return value
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");
}

const empty = {
  title: "",
  slug: "",
  excerpt: "",
  body: "",
  published: true,
};

export default function AdminPostsPage() {
  const { data: session } = authClient.useSession();
  const userId = session?.user?.id ?? null;
  const canTranslate = can(
    normalizeRole((session?.user as { role?: string } | undefined)?.role),
    "sistema.traducoes",
  );
  const { summary, refresh: refreshTranslationSummary } = useTranslationSummary("post", canTranslate);
  const { deeplConfigured } = useDeeplStatus(canTranslate);
  const { loading, runLoad } = useListLoading();
  const [posts, setPosts] = useState<Post[]>([]);
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState(empty);
  const [coverKey, setCoverKey] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const { toast, dismiss, saving, run, showError, showSuccess } = useAdminSave();
  const [translating, setTranslating] = useState(false);
  const { dirty, markClean } = useDirtyState({ form, coverKey });
  // Unsaved text in a translation tab counts as unsaved work too.
  const [translationDirty, setTranslationDirty] = useState(false);
  useUnsavedChangesWarning(dirty || translationDirty, saving);
  useAdminFormDraft({
    screen: "posts",
    draftId: modalOpen ? (editingId ?? "new") : null,
    value: { form, coverKey },
    dirty,
    onRestore: (draft) => {
      setForm(draft.form);
      setCoverKey(draft.coverKey);
    },
  });
  const button = saveButtonState({
    saving: saving || translating,
    dirty,
    idleLabel: editingId ? "Guardar alterações" : form.published ? "Publicar" : "Guardar rascunho",
  });

  useAdminEditQuery({
    ready: !loading,
    onOpen: (id, focusTranslations) => {
      void (async () => {
        // The post may be on another page of the list: read it by id.
        const item =
          posts.find((p) => p.id === id) ??
          (await adminFetch<Post>(`/api/admin/posts/${encodeURIComponent(id)}`).catch(() => null));
        if (!item) return;
        await startEdit(item);
        if (focusTranslations) scrollToTranslationsSection();
      })();
    },
  });

  function buildPostPayload(formEl: HTMLFormElement | null): Record<string, unknown> | null {
    setFieldErrors({});
    if (formEl && !formEl.checkValidity()) {
      requestAnimationFrame(() => focusFirstInvalidField(formEl));
      return null;
    }
    return {
      title: normalizeTextInput(form.title),
      slug: normalizeTextInput(form.slug) || slugify(form.title),
      excerpt: normalizeTextInput(form.excerpt) || null,
      body: normalizeTextInput(form.body),
      coverKey: coverKey,
      published: form.published,
      publishedAt: form.published ? new Date().toISOString() : undefined,
    };
  }

  async function onSaveAndTranslate() {
    if (saving || translating) return;
    if (editingId && !dirty) return;
    const formEl = document.getElementById("post-form") as HTMLFormElement | null;
    const payload = buildPostPayload(formEl);
    if (!payload) return;
    setTranslating(true);
    try {
      const outcome = await saveAndTranslate({
        entityType: "post",
        save: async () => {
          if (editingId) {
            await adminFetch(`/api/admin/posts/${editingId}`, {
              method: "PUT",
              body: JSON.stringify(payload),
            });
            return editingId;
          }
          const created = await adminFetch<Post>("/api/admin/posts", {
            method: "POST",
            body: JSON.stringify(payload),
          });
          return created.id;
        },
      });
      showSuccess(outcome.message);
      resetForm();
      await runLoad(() => load()).catch(console.error);
      void refreshTranslationSummary();
    } catch (err) {
      showError(err instanceof Error ? err.message : null);
    } finally {
      setTranslating(false);
    }
  }

  async function load(target = page) {
    const data = await fetchAdminPage<Post>("/api/admin/posts", target);
    setPosts(data.items);
    setPage(data.page);
    setTotal(data.total);
  }

  useEffect(() => {
    if (userId) {
      runLoad(() => load(1)).catch(console.error);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- first page only; the pager loads the others
  }, [userId, runLoad]);

  function resetForm() {
    clearAdminFormDraft("posts", editingId ?? "new");
    setModalOpen(false);
    setEditingId(null);
    setForm(empty);
    setCoverKey(null);
    setFieldErrors({});
    markClean({ form: empty, coverKey: null });
  }

  function openNew() {
    setEditingId(null);
    setForm(empty);
    setCoverKey(null);
    setFieldErrors({});
    markClean({ form: empty, coverKey: null });
    setModalOpen(true);
  }

  async function closeModal() {
    if ((dirty || translationDirty) && !(await confirm({ text: ADMIN_DISCARD_CONFIRM }))) return;
    clearAdminFormDraft("posts", editingId ?? "new");
    setModalOpen(false);
    setEditingId(null);
    setFieldErrors({});
  }

  async function startEdit(p: Post) {
    if (
      (dirty || translationDirty) &&
      modalOpen &&
      !(await confirm({ text: ADMIN_DISCARD_CONFIRM }))
    ) {
      return;
    }
    const next = {
      title: p.title,
      slug: p.slug,
      excerpt: p.excerpt ?? "",
      body: p.body,
      published: p.published,
    };
    setEditingId(p.id);
    setForm(next);
    setCoverKey(p.coverKey ?? null);
    setFieldErrors({});
    markClean({ form: next, coverKey: p.coverKey ?? null });
    setModalOpen(true);
  }

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!dirty || saving || translating) return;
    const formEl = e.currentTarget;
    const payload = buildPostPayload(formEl);
    if (!payload) return;
    const ok = await run(
      () =>
        editingId
          ? adminFetch(`/api/admin/posts/${editingId}`, {
              method: "PUT",
              body: JSON.stringify(payload),
            })
          : adminFetch("/api/admin/posts", {
              method: "POST",
              body: JSON.stringify(payload),
            }),
      { tags: ADMIN_AREA_TAGS.posts },
    );
    if (ok) {
      void refreshTranslationSummary();
      resetForm();
      await runLoad(() => load()).catch(console.error);
    }
  }

  async function remove(id: string, label: string) {
    if (!(await confirmDanger({ text: buildDeleteConfirm(label, "esta notícia") }))) return;
    const ok = await run(() => adminFetch(`/api/admin/posts/${id}`, { method: "DELETE" }), {
      tags: ADMIN_AREA_TAGS.posts,
      kind: "delete",
    });
    if (ok) {
      void refreshTranslationSummary();
      if (editingId === id) resetForm();
      await runLoad(() => load()).catch(console.error);
    }
  }

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <h1 className="font-display text-4xl sm:text-5xl">Notícias</h1>
        <Button type="button" onClick={openNew}>
          Nova notícia
        </Button>
      </div>

      <AdminListBody
        loading={loading}
        empty={!loading && posts.length === 0}
        emptyTitle="Ainda sem notícias"
        emptyDescription="Cria a primeira notícia."
        actionLabel="Nova notícia"
        onAction={openNew}
        skeletonCols={4}
      >
        <ul className="space-y-2">
          {posts.map((p) => (
            <li
              key={p.id}
              className="flex cursor-pointer flex-col gap-3 border border-line bg-panel p-4 text-cream hover:bg-panel-2/50 sm:flex-row sm:items-center sm:justify-between sm:gap-4"
              onDoubleClick={(e) => {
                if (shouldHandleRowDoubleClick(e)) void startEdit(p);
              }}
            >
              <div className="flex min-w-0 items-center gap-3">
                {mediaUrl(p.coverKey) ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={mediaUrl(p.coverKey)!} alt="" className="h-12 w-12 shrink-0 object-cover" />
                ) : null}
                <div className="min-w-0 break-words">
                  <span>
                    {p.title}{" "}
                    <span className="text-muted">/{p.slug}</span>
                    {!p.published && <span className="ml-2 text-xs text-muted">rascunho</span>}
                  </span>
                  {canTranslate ? (
                    <TranslationStatusBadges
                      placement="inline"
                      summary={summary?.items[p.id]}
                      onClick={() => {
                        void startEdit(p);
                        scrollToTranslationsSection();
                      }}
                    />
                  ) : null}
                </div>
              </div>
              <div className="flex shrink-0 gap-2 [&>*]:flex-1 sm:[&>*]:flex-none">
                <Button size="sm" variant="outline" onClick={() => startEdit(p)}>
                  Editar
                </Button>
                <Button size="sm" variant="destructive" onClick={() => remove(p.id, p.title)}>
                  Apagar
                </Button>
              </div>
            </li>
          ))}
        </ul>
      </AdminListBody>
      {total > 0 && (
        <Pager
          page={page}
          limit={ADMIN_LIST_PAGE_SIZE}
          total={total}
          shown={posts.length}
          busy={loading}
          onPageChange={(next) => void runLoad(() => load(next)).catch(console.error)}
        />
      )}

      {modalOpen ? (
        <AdminModal
          title={editingId ? "Editar notícia" : "Nova notícia"}
          onClose={() => {
            void closeModal();
          }}
          size="xl"
        >
          <form
            key={editingId ?? "new"}
            id="post-form"
            onSubmit={onSubmit}
            className="grid gap-3"
            noValidate
          >
        <FieldLabel htmlFor="post-title" required>
          Título
        </FieldLabel>
        <Input
          id="post-title"
          value={form.title}
          onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
          required
          aria-invalid={fieldErrors.title ? true : undefined}
          aria-describedby={fieldErrors.title ? "post-title-err" : undefined}
        />
        <FieldError id="post-title-err">{fieldErrors.title}</FieldError>
        <FieldLabel htmlFor="post-slug">Endereço no site</FieldLabel>
        <Input
          id="post-slug"
          value={form.slug}
          onChange={(e) => setForm((f) => ({ ...f, slug: e.target.value }))}
          placeholder="opcional — gerado do título"
        />
        <FieldLabel htmlFor="post-excerpt">Resumo</FieldLabel>
        <Input
          id="post-excerpt"
          value={form.excerpt}
          onChange={(e) => setForm((f) => ({ ...f, excerpt: e.target.value }))}
        />
        <FieldLabel htmlFor="post-body" required>
          Texto do artigo
        </FieldLabel>
        <MarkdownEditor
          id="post-body"
          label=""
          value={form.body}
          onChange={(body) => setForm((f) => ({ ...f, body }))}
          required
          aria-invalid={fieldErrors.body ? true : undefined}
          aria-describedby={fieldErrors.body ? "post-body-err" : undefined}
        />
        <FieldError id="post-body-err">{fieldErrors.body}</FieldError>
        <KrajeeFileInput
          key={editingId ?? "new"}
          label="Imagem de capa"
          folder="posts"
          value={coverKey}
          onChange={setCoverKey}
          preview="wide"
          optional
        />
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={form.published}
            onChange={(e) => setForm((f) => ({ ...f, published: e.target.checked }))}
          />
          Publicado no site
        </label>
            {editingId ? (
              <div className="mt-6">
                <EntityTranslationsPanel
                  entityType="post"
                  entityId={editingId}
                  disabled={dirty}
                  onDirtyChange={setTranslationDirty}
                  disabledReason={UNSAVED_PT_REASON}
                  fields={[
                    { field: "title", ptValue: form.title },
                    { field: "excerpt", ptValue: form.excerpt },
                    { field: "body", ptValue: form.body },
                  ]}
                />
              </div>
            ) : null}
            <ModalActions>
              <Button type="button" variant="outline" onClick={() => void closeModal()}>
                Cancelar
              </Button>
              {canTranslate && deeplConfigured ? (
                <Button
                  type="button"
                  variant="secondary"
                  disabled={saving || translating || (!dirty && !!editingId)}
                  onClick={() => void onSaveAndTranslate()}
                >
                  Guardar e traduzir
                </Button>
              ) : null}
              <Button type="submit" form="post-form" disabled={button.disabled}>
                {button.label}
              </Button>
            </ModalActions>
          </form>
        </AdminModal>
      ) : null}

      <AdminToast toast={toast} onDismiss={dismiss} />
    </div>
  );
}