"use client";

import { FormEvent, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { authClient } from "@/lib/auth-client";
import { adminFetch } from "@/lib/admin-api";
import { confirm, confirmDanger } from "@/lib/admin-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { KrajeeFileInput } from "@/components/krajee-file-input";
import { AdminToast } from "@/components/admin/admin-toast";
import {
  EntityTranslationsPanel,
  UNSAVED_PT_REASON,
} from "@/components/admin/entity-translations-panel";
import { useAdminSave } from "@/hooks/use-admin-save";
import { useDirtyState, useUnsavedChangesWarning } from "@/hooks/use-unsaved-changes";
import { ADMIN_DISCARD_CONFIRM, saveButtonState } from "@/lib/admin-feedback";
import { ADMIN_AREA_TAGS } from "@/lib/cache-tags";
import { getPublicModules } from "@/lib/modules";
import { mediaUrl } from "@/lib/utils";

type Milestone = {
  id: string;
  year: number;
  title: string;
  body: string;
  imageKey?: string | null;
  sortOrder: number;
};

type HistoryAdmin = {
  page: {
    title: string;
    intro?: string | null;
    bodyMarkdown?: string | null;
    seoTitle?: string | null;
    seoDescription?: string | null;
  } | null;
  foundedYear: number | null;
  founderName: string | null;
  milestones: Milestone[];
};

const emptyMeta = {
  title: "História",
  intro: "",
  bodyMarkdown: "",
  seoTitle: "",
  seoDescription: "",
  foundedYear: "",
  founderName: "",
};

const emptyMilestone = {
  year: "",
  title: "",
  body: "",
  imageKey: null as string | null,
};

export default function AdminHistoriaPage() {
  const router = useRouter();
  const { data: session } = authClient.useSession();
  const [enabled, setEnabled] = useState<boolean | null>(null);
  const [milestones, setMilestones] = useState<Milestone[]>([]);
  // The history page row only exists after the first save; translations need it.
  const [hasPage, setHasPage] = useState(false);
  const [meta, setMeta] = useState(emptyMeta);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState(emptyMilestone);
  const { toast, dismiss, showError, saving, run } = useAdminSave();
  const metaDirty = useDirtyState(meta);
  const milestoneDirty = useDirtyState(form);
  // Unsaved text in a translation tab counts as unsaved work too (intro and milestone panels).
  const [metaTranslationDirty, setMetaTranslationDirty] = useState(false);
  const [milestoneTranslationDirty, setMilestoneTranslationDirty] = useState(false);
  useUnsavedChangesWarning(
    metaDirty.dirty ||
      milestoneDirty.dirty ||
      metaTranslationDirty ||
      milestoneTranslationDirty,
    saving,
  );
  const metaButton = saveButtonState({ saving, dirty: metaDirty.dirty, idleLabel: "Guardar intro" });
  const milestoneButton = saveButtonState({
    saving,
    dirty: milestoneDirty.dirty,
    idleLabel: editingId ? "Guardar marco" : "Adicionar marco",
  });

  useEffect(() => {
    getPublicModules()
      .then((m) => setEnabled(m.history))
      .catch(() => setEnabled(false));
  }, []);

  async function load() {
    const data = await adminFetch<HistoryAdmin>("/api/admin/history");
    const nextMeta = {
      title: data.page?.title ?? "História",
      intro: data.page?.intro ?? "",
      bodyMarkdown: data.page?.bodyMarkdown ?? "",
      seoTitle: data.page?.seoTitle ?? "",
      seoDescription: data.page?.seoDescription ?? "",
      foundedYear: data.foundedYear != null ? String(data.foundedYear) : "",
      founderName: data.founderName ?? "",
    };
    setMeta(nextMeta);
    metaDirty.markClean(nextMeta);
    setHasPage(data.page != null);
    setMilestones(data.milestones);
  }

  useEffect(() => {
    if (session && enabled) load().catch(console.error);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session, enabled]);

  function resetMilestone() {
    setEditingId(null);
    setForm(emptyMilestone);
    milestoneDirty.markClean(emptyMilestone);
  }

  async function startEdit(item: Milestone) {
    if (
      (milestoneDirty.dirty || milestoneTranslationDirty) &&
      !(await confirm({ text: ADMIN_DISCARD_CONFIRM }))
    ) {
      return;
    }
    const next = {
      year: String(item.year),
      title: item.title,
      body: item.body,
      imageKey: item.imageKey ?? null,
    };
    setEditingId(item.id);
    setForm(next);
    milestoneDirty.markClean(next);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function saveMeta(e: FormEvent) {
    e.preventDefault();
    if (!metaDirty.dirty || saving) return;
    const year = meta.foundedYear.trim() ? Number(meta.foundedYear) : null;
    if (year != null && (!Number.isInteger(year) || year < 1800 || year > 2100)) {
      showError("Ano de fundação inválido.");
      return;
    }
    const ok = await run(
      () =>
        adminFetch("/api/admin/history", {
          method: "PUT",
          body: JSON.stringify({
            title: meta.title.trim() || "História",
            intro: meta.intro || null,
            bodyMarkdown: meta.bodyMarkdown || null,
            seoTitle: meta.seoTitle || null,
            seoDescription: meta.seoDescription || null,
            foundedYear: year,
            founderName: meta.founderName.trim() || null,
          }),
        }),
      { tags: ADMIN_AREA_TAGS.history },
    );
    if (ok) {
      metaDirty.markClean(meta);
      await load();
    }
  }

  async function saveMilestone(e: FormEvent) {
    e.preventDefault();
    if (!milestoneDirty.dirty || saving) return;
    const year = Number(form.year);
    if (!Number.isInteger(year) || year < 1800 || year > 2100) {
      showError("Ano do marco inválido.");
      return;
    }
    const payload = {
      year,
      title: form.title.trim(),
      body: form.body.trim(),
      imageKey: form.imageKey,
    };
    const ok = await run(
      () =>
        editingId
          ? adminFetch(`/api/admin/history/milestones/${editingId}`, {
              method: "PUT",
              body: JSON.stringify(payload),
            })
          : adminFetch("/api/admin/history/milestones", {
              method: "POST",
              body: JSON.stringify(payload),
            }),
      { tags: ADMIN_AREA_TAGS.history },
    );
    if (ok) {
      resetMilestone();
      await load();
    }
  }

  async function remove(id: string) {
    if (!(await confirmDanger({ text: "Apagar este marco?" }))) return;
    const ok = await run(
      () => adminFetch(`/api/admin/history/milestones/${id}`, { method: "DELETE" }),
      { tags: ADMIN_AREA_TAGS.history, kind: "delete" },
    );
    if (ok) {
      if (editingId === id) resetMilestone();
      await load();
    }
  }

  async function move(id: string, dir: -1 | 1) {
    const index = milestones.findIndex((m) => m.id === id);
    const target = index + dir;
    if (index < 0 || target < 0 || target >= milestones.length) return;
    const next = [...milestones];
    [next[index], next[target]] = [next[target], next[index]];
    const items = next.map((m, i) => ({ id: m.id, sortOrder: i }));
    const ok = await run(
      () =>
        adminFetch("/api/admin/history/milestones/reorder", {
          method: "PUT",
          body: JSON.stringify({ items }),
        }),
      { tags: ADMIN_AREA_TAGS.history },
    );
    if (ok) await load();
  }

  if (enabled === false) {
    return (
      <div className="space-y-4">
        <h1 className="font-display text-5xl">História</h1>
        <p className="text-muted">
          O módulo «História» está desactivado. Activa-o em Sistema → Módulos.
        </p>
        <Button type="button" variant="outline" onClick={() => router.push("/admin/modulos")}>
          Ir para Módulos
        </Button>
      </div>
    );
  }

  if (enabled === null) return <p className="text-muted">A carregar...</p>;

  return (
    <div className="mx-auto max-w-3xl space-y-10">
      <div>
        <h1 className="font-display text-5xl">História</h1>
        <p className="mt-2 text-sm text-muted">
          Intro, fundação e linha temporal da página pública /historia.
        </p>
      </div>

      <form onSubmit={saveMeta} className="space-y-3 border border-line bg-panel p-5 text-cream">
        <h2 className="font-semibold">Introdução</h2>
        <Label>Título</Label>
        <Input
          value={meta.title}
          onChange={(e) => setMeta((m) => ({ ...m, title: e.target.value }))}
          required
        />
        <Label>Introdução</Label>
        <Textarea
          value={meta.intro}
          onChange={(e) => setMeta((m) => ({ ...m, intro: e.target.value }))}
          rows={3}
        />
        <Label>Corpo (markdown)</Label>
        <Textarea
          value={meta.bodyMarkdown}
          onChange={(e) => setMeta((m) => ({ ...m, bodyMarkdown: e.target.value }))}
          rows={6}
        />
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <Label>Ano de fundação</Label>
            <Input
              value={meta.foundedYear}
              onChange={(e) => setMeta((m) => ({ ...m, foundedYear: e.target.value }))}
              inputMode="numeric"
              placeholder="ex.: 2010"
            />
          </div>
          <div>
            <Label>Fundador / head coach</Label>
            <Input
              value={meta.founderName}
              onChange={(e) => setMeta((m) => ({ ...m, founderName: e.target.value }))}
            />
          </div>
        </div>
        <Label>SEO — título</Label>
        <Input
          value={meta.seoTitle}
          onChange={(e) => setMeta((m) => ({ ...m, seoTitle: e.target.value }))}
        />
        <Label>SEO — descrição</Label>
        <Textarea
          value={meta.seoDescription}
          onChange={(e) => setMeta((m) => ({ ...m, seoDescription: e.target.value }))}
          rows={2}
        />
        <Button type="submit" disabled={metaButton.disabled}>
          {metaButton.label}
        </Button>
      </form>

      <EntityTranslationsPanel
        title="Traduções da introdução"
        entityType="history_page"
        entityId={hasPage ? "historia" : null}
        disabled={metaDirty.dirty}
        onDirtyChange={setMetaTranslationDirty}
        disabledReason={UNSAVED_PT_REASON}
        fields={[
          { field: "title", ptValue: meta.title },
          { field: "intro", ptValue: meta.intro },
          { field: "bodyMarkdown", label: "Corpo (markdown)", ptValue: meta.bodyMarkdown },
          { field: "seoTitle", ptValue: meta.seoTitle },
          { field: "seoDescription", ptValue: meta.seoDescription },
        ]}
      />

      <form
        onSubmit={saveMilestone}
        className="space-y-3 border border-line bg-panel p-5 text-cream"
      >
        <div className="flex items-center justify-between gap-3">
          <h2 className="font-semibold">{editingId ? "Editar marco" : "Novo marco"}</h2>
          {editingId && (
            <Button type="button" variant="outline" size="sm" onClick={resetMilestone}>
              Cancelar
            </Button>
          )}
        </div>
        <Label>Ano</Label>
        <Input
          value={form.year}
          onChange={(e) => setForm((f) => ({ ...f, year: e.target.value }))}
          inputMode="numeric"
          required
        />
        <Label>Título</Label>
        <Input
          value={form.title}
          onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
          required
        />
        <Label>Texto</Label>
        <Textarea
          value={form.body}
          onChange={(e) => setForm((f) => ({ ...f, body: e.target.value }))}
          rows={4}
          required
        />
        <KrajeeFileInput
          label="Imagem (opcional)"
          folder="history"
          value={form.imageKey}
          onChange={(imageKey) => setForm((f) => ({ ...f, imageKey }))}
          preview="wide"
          optional
        />
        <Button type="submit" disabled={milestoneButton.disabled}>
          {milestoneButton.label}
        </Button>
      </form>

      {editingId && (
        <EntityTranslationsPanel
          title="Traduções do marco"
          entityType="history_milestone"
          entityId={editingId}
          disabled={milestoneDirty.dirty}
          onDirtyChange={setMilestoneTranslationDirty}
          disabledReason={UNSAVED_PT_REASON}
          fields={[
            { field: "title", ptValue: form.title },
            { field: "body", label: "Texto", ptValue: form.body },
          ]}
        />
      )}

      <ul className="space-y-2">
        {milestones.map((item, index) => (
          <li
            key={item.id}
            className="flex items-center justify-between gap-4 border border-line bg-panel p-4 text-sm text-cream"
          >
            <div className="flex min-w-0 items-center gap-3">
              {mediaUrl(item.imageKey) ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={mediaUrl(item.imageKey)!}
                  alt=""
                  className="h-14 w-14 shrink-0 object-cover"
                />
              ) : null}
              <div className="min-w-0">
                <p className="font-medium">
                  {item.year} — {item.title}
                </p>
                <p className="truncate text-muted">{item.body}</p>
              </div>
            </div>
            <div className="flex shrink-0 gap-2">
              <Button
                size="sm"
                variant="outline"
                disabled={index === 0 || saving}
                onClick={() => move(item.id, -1)}
              >
                ↑
              </Button>
              <Button
                size="sm"
                variant="outline"
                disabled={index === milestones.length - 1 || saving}
                onClick={() => move(item.id, 1)}
              >
                ↓
              </Button>
              <Button size="sm" variant="outline" onClick={() => startEdit(item)}>
                Editar
              </Button>
              <Button size="sm" variant="destructive" onClick={() => remove(item.id)}>
                Apagar
              </Button>
            </div>
          </li>
        ))}
      </ul>

      <AdminToast toast={toast} onDismiss={dismiss} />
    </div>
  );
}
