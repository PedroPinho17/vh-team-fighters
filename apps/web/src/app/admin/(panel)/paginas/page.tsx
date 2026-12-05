"use client";

import { FormEvent, useEffect, useState } from "react";
import { authClient } from "@/lib/auth-client";
import { adminFetch } from "@/lib/admin-api";
import { confirm } from "@/lib/admin-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { MarkdownEditor } from "@/components/markdown-editor";
import { AdminToast } from "@/components/admin/admin-toast";
import {
  EntityTranslationsPanel,
  UNSAVED_PT_REASON,
} from "@/components/admin/entity-translations-panel";
import { useAdminSave } from "@/hooks/use-admin-save";
import { useDirtyState, useUnsavedChangesWarning } from "@/hooks/use-unsaved-changes";
import { ADMIN_DISCARD_CONFIRM, saveButtonState } from "@/lib/admin-feedback";
import { ADMIN_AREA_TAGS } from "@/lib/cache-tags";
import type { PageContent } from "@/lib/site-content";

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
  const { toast, dismiss, saving, run } = useAdminSave();
  const [pages, setPages] = useState<PageContent[]>([]);
  const [selectedKey, setSelectedKey] = useState<string>(PAGE_KEYS[0].key);
  const [form, setForm] = useState<PageForm>(() => pageToForm(null));
  const { dirty, markClean } = useDirtyState(form);
  // Unsaved text in a translation tab counts as unsaved work too.
  const [translationDirty, setTranslationDirty] = useState(false);
  useUnsavedChangesWarning(dirty || translationDirty, saving);
  const button = saveButtonState({ saving, dirty, idleLabel: "Guardar página" });

  async function load() {
    setPages(await adminFetch<PageContent[]>("/api/admin/pages"));
  }

  useEffect(() => {
    if (session) load().catch(console.error);
  }, [session]);

  // Loaded or switched page: show it as the clean state.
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

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (!dirty || saving) return;
    const ok = await run(
      () =>
        adminFetch(`/api/admin/pages/${encodeURIComponent(selectedKey)}`, {
          method: "PUT",
          body: JSON.stringify({
            title: form.title.trim() || selectedKey,
            intro: form.intro || null,
            bodyMarkdown: form.bodyMarkdown || null,
            seoTitle: form.seoTitle || null,
            seoDescription: form.seoDescription || null,
          }),
        }),
      { tags: ADMIN_AREA_TAGS.pages },
    );
    if (ok) {
      // Reloading resets the form (and its clean baseline) to what is stored.
      await load().catch(console.error);
    }
  }

  return (
    <div className="mx-auto max-w-3xl space-y-8">
      <div>
        <h1 className="font-display text-5xl">Páginas</h1>
        <p className="mt-2 text-sm text-muted">
          Textos editoriais e SEO das páginas públicas (sem código).
        </p>
      </div>

      <div className="flex flex-wrap gap-2">
        {PAGE_KEYS.map((p) => (
          <button
            key={p.key}
            type="button"
            onClick={() => selectPage(p.key)}
            className={`rounded-md border px-3 py-1.5 text-xs uppercase tracking-widest transition ${
              selectedKey === p.key
                ? "border-accent bg-accent text-white"
                : "border-line-strong text-cream/70 hover:border-accent hover:text-cream"
            }`}
          >
            {p.label}
          </button>
        ))}
      </div>

      <form
        onSubmit={onSubmit}
        className="space-y-3 border border-line bg-panel p-5 text-cream"
      >
        <p className="text-xs uppercase tracking-widest text-muted">Chave: {selectedKey}</p>
        <Label>Título</Label>
        <Input
          value={form.title}
          onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
          required
        />
        <Label>Introdução</Label>
        <Textarea
          value={form.intro}
          onChange={(e) => setForm((f) => ({ ...f, intro: e.target.value }))}
          rows={2}
        />
        <MarkdownEditor
          label="Corpo (markdown)"
          value={form.bodyMarkdown}
          onChange={(bodyMarkdown) => setForm((f) => ({ ...f, bodyMarkdown }))}
        />
        <Label>SEO — título</Label>
        <Input
          value={form.seoTitle}
          onChange={(e) => setForm((f) => ({ ...f, seoTitle: e.target.value }))}
        />
        <Label>SEO — descrição</Label>
        <Textarea
          value={form.seoDescription}
          onChange={(e) => setForm((f) => ({ ...f, seoDescription: e.target.value }))}
          rows={2}
        />
        <div className="flex items-center gap-3 pt-2">
          <Button type="submit" disabled={button.disabled}>
            {button.label}
          </Button>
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
          { field: "bodyMarkdown", label: "Corpo (markdown)", ptValue: form.bodyMarkdown },
          { field: "seoTitle", ptValue: form.seoTitle },
          { field: "seoDescription", ptValue: form.seoDescription },
        ]}
      />
      <AdminToast toast={toast} onDismiss={dismiss} />
    </div>
  );
}
