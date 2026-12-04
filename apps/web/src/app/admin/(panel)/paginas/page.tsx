"use client";

import { FormEvent, useEffect, useState } from "react";
import { authClient } from "@/lib/auth-client";
import { adminFetch } from "@/lib/admin-api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { MarkdownEditor } from "@/components/markdown-editor";
import { AdminToast, useAdminToast } from "@/components/admin/admin-toast";
import { revalidateSiteCache } from "@/lib/revalidate-site";
import { SITE_SETTINGS_TAG } from "@/lib/cache-tags";
import type { PageContent } from "@/lib/site-content";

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
  const { toast, showSuccess, showError, dismiss } = useAdminToast();
  const [pages, setPages] = useState<PageContent[]>([]);
  const [selectedKey, setSelectedKey] = useState<string>(PAGE_KEYS[0].key);
  const [form, setForm] = useState({
    title: "",
    intro: "",
    bodyMarkdown: "",
    seoTitle: "",
    seoDescription: "",
  });
  const [busy, setBusy] = useState(false);

  async function load() {
    const list = await adminFetch<PageContent[]>("/api/admin/pages");
    setPages(list);
    const current = list.find((p) => p.key === selectedKey);
    if (current) {
      setForm({
        title: current.title,
        intro: current.intro ?? "",
        bodyMarkdown: current.bodyMarkdown ?? "",
        seoTitle: current.seoTitle ?? "",
        seoDescription: current.seoDescription ?? "",
      });
    }
  }

  useEffect(() => {
    if (session) load().catch(console.error);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session]);

  useEffect(() => {
    const current = pages.find((p) => p.key === selectedKey);
    setForm({
      title: current?.title ?? "",
      intro: current?.intro ?? "",
      bodyMarkdown: current?.bodyMarkdown ?? "",
      seoTitle: current?.seoTitle ?? "",
      seoDescription: current?.seoDescription ?? "",
    });
  }, [selectedKey, pages]);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      await adminFetch(`/api/admin/pages/${encodeURIComponent(selectedKey)}`, {
        method: "PUT",
        body: JSON.stringify({
          title: form.title.trim() || selectedKey,
          intro: form.intro || null,
          bodyMarkdown: form.bodyMarkdown || null,
          seoTitle: form.seoTitle || null,
          seoDescription: form.seoDescription || null,
        }),
      });
      try {
        await revalidateSiteCache([SITE_SETTINGS_TAG]);
      } catch (revalidateErr) {
        console.error(revalidateErr);
      }
      showSuccess();
      await load();
    } catch (err) {
      showError(err instanceof Error ? err.message : null);
    } finally {
      setBusy(false);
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
            onClick={() => setSelectedKey(p.key)}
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
          <Button type="submit" disabled={busy}>
            {busy ? "A guardar…" : "Guardar página"}
          </Button>
        </div>
      </form>
      <AdminToast toast={toast} onDismiss={dismiss} />
    </div>
  );
}
