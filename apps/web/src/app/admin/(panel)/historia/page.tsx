"use client";

import { FormEvent, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { authClient } from "@/lib/auth-client";
import { adminFetch } from "@/lib/admin-api";
import { confirm, confirmDanger } from "@/lib/admin-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { FieldError, FieldLabel } from "@/components/ui/field";
import { Textarea } from "@/components/ui/textarea";
import { KrajeeFileInput } from "@/components/krajee-file-input";
import { AdminToast } from "@/components/admin/admin-toast";
import { AdminListBody } from "@/components/admin/admin-list-body";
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
import { getPublicModules } from "@/lib/modules";
import { mediaUrl } from "@/lib/utils";
import { focusFirstInvalidField, normalizeTextInput } from "@/lib/form-ux";
import { TableSkeleton } from "@/components/admin/table-skeleton";
import { can } from "@vh/shared";
import { TranslationStatusBadges } from "@/components/admin/translation-status-badges";
import { useTranslationSummary } from "@/hooks/use-translation-summary";
import { useDeeplStatus } from "@/hooks/use-deepl-status";
import { useAdminEditQuery, scrollToTranslationsSection } from "@/hooks/use-admin-edit-query";
import { saveAndTranslate } from "@/lib/save-and-translate";
import { normalizeRole } from "@/lib/roles";
import { LeadershipCard, type LeadershipAdmin } from "./_historia/leadership-card";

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
  founderPersonId: string | null;
  founderName: string | null;
  founder?: {
    id: string;
    name: string;
    photoKey?: string | null;
    published?: boolean;
    publicationConsent?: boolean;
  } | null;
  milestones: Milestone[];
  leadership?: LeadershipAdmin | null;
};

type CoachOption = {
  id: string;
  name: string;
  role: string;
  photoKey?: string | null;
  published: boolean;
  modality?: { name: string } | null;
  modalities?: Array<{ name: string }>;
};

const emptyMeta = {
  title: "História",
  intro: "",
  bodyMarkdown: "",
  seoTitle: "",
  seoDescription: "",
  foundedYear: "",
  founderPersonId: "",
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
  const userId = session?.user?.id ?? null;
  const [enabled, setEnabled] = useState<boolean | null>(null);
  const [milestones, setMilestones] = useState<Milestone[]>([]);
  const [hasPage, setHasPage] = useState(false);
  const [coaches, setCoaches] = useState<CoachOption[]>([]);
  const [meta, setMeta] = useState(emptyMeta);
  const [leadership, setLeadership] = useState<LeadershipAdmin | null>(null);
  const [savedFounder, setSavedFounder] = useState<HistoryAdmin["founder"]>(null);
  const [leadershipDirty, setLeadershipDirty] = useState(false);
  const [milestoneModalOpen, setMilestoneModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState(emptyMilestone);
  const [metaFieldErrors, setMetaFieldErrors] = useState<Record<string, string>>({});
  const [milestoneFieldErrors, setMilestoneFieldErrors] = useState<Record<string, string>>({});
  const canTranslate = can(
    normalizeRole((session?.user as { role?: string } | undefined)?.role),
    "sistema.traducoes",
  );
  const { summary: milestoneSummary, refresh: refreshMilestoneSummary } = useTranslationSummary(
    "history_milestone",
    canTranslate,
  );
  const { deeplConfigured } = useDeeplStatus(canTranslate);
  const { toast, dismiss, saving, run, showError, showSuccess } = useAdminSave();
  const [translatingMeta, setTranslatingMeta] = useState(false);
  const [translatingMilestone, setTranslatingMilestone] = useState(false);
  const { loading, runLoad } = useListLoading(false);
  const metaDirty = useDirtyState(meta);
  const milestoneDirty = useDirtyState(form);
  const [metaTranslationDirty, setMetaTranslationDirty] = useState(false);
  const [milestoneTranslationDirty, setMilestoneTranslationDirty] = useState(false);
  useUnsavedChangesWarning(
    metaDirty.dirty ||
      milestoneDirty.dirty ||
      metaTranslationDirty ||
      milestoneTranslationDirty ||
      leadershipDirty,
    saving,
  );
  const metaButton = saveButtonState({
    saving: saving || translatingMeta,
    dirty: metaDirty.dirty,
    idleLabel: "Guardar intro",
  });
  const milestoneButton = saveButtonState({
    saving: saving || translatingMilestone,
    dirty: milestoneDirty.dirty,
    idleLabel: editingId ? "Guardar marco" : "Adicionar marco",
  });

  useAdminEditQuery({
    ready: !loading && enabled === true,
    onOpen: (id, focusTranslations) => {
      const item = milestones.find((m) => m.id === id);
      if (!item) return;
      void (async () => {
        await startEdit(item);
        if (focusTranslations) scrollToTranslationsSection();
      })();
    },
  });

  useEffect(() => {
    if (enabled !== true || loading) return;
    if (typeof window !== "undefined" && window.location.hash === "#traducoes") {
      scrollToTranslationsSection();
    }
  }, [enabled, loading]);

  function buildMetaPayload(formEl: HTMLFormElement | null): Record<string, unknown> | null {
    setMetaFieldErrors({});
    if (formEl && !formEl.checkValidity()) {
      requestAnimationFrame(() => focusFirstInvalidField(formEl));
      return null;
    }
    const year = meta.foundedYear.trim() ? Number(meta.foundedYear) : null;
    if (year != null && (!Number.isInteger(year) || year < 1800 || year > 2100)) {
      setMetaFieldErrors({ foundedYear: "Ano de fundação inválido." });
      if (formEl) requestAnimationFrame(() => focusFirstInvalidField(formEl));
      return null;
    }
    return {
      title: normalizeTextInput(meta.title) || "História",
      intro: meta.intro || null,
      bodyMarkdown: meta.bodyMarkdown || null,
      seoTitle: normalizeTextInput(meta.seoTitle) || null,
      seoDescription: meta.seoDescription || null,
      foundedYear: year,
      founderPersonId: meta.founderPersonId.trim() || null,
    };
  }

  async function onSaveMetaAndTranslate() {
    if (!metaDirty.dirty || saving || translatingMeta) return;
    const formEl = document.getElementById("historia-intro-form") as HTMLFormElement | null;
    const payload = buildMetaPayload(formEl);
    if (!payload) return;
    setTranslatingMeta(true);
    try {
      const outcome = await saveAndTranslate({
        entityType: "history_page",
        save: async () => {
          await adminFetch("/api/admin/history", {
            method: "PUT",
            body: JSON.stringify(payload),
          });
          return "historia";
        },
      });
      showSuccess(outcome.message);
      metaDirty.markClean(meta);
      await load();
    } catch (err) {
      showError(err instanceof Error ? err.message : null);
    } finally {
      setTranslatingMeta(false);
    }
  }

  function buildMilestonePayload(formEl: HTMLFormElement | null): Record<string, unknown> | null {
    setMilestoneFieldErrors({});
    if (formEl && !formEl.checkValidity()) {
      requestAnimationFrame(() => focusFirstInvalidField(formEl));
      return null;
    }
    const year = Number(form.year);
    if (!Number.isInteger(year) || year < 1800 || year > 2100) {
      setMilestoneFieldErrors({ year: "Ano do marco inválido." });
      if (formEl) requestAnimationFrame(() => focusFirstInvalidField(formEl));
      return null;
    }
    return {
      year,
      title: normalizeTextInput(form.title),
      body: normalizeTextInput(form.body),
      imageKey: form.imageKey,
    };
  }

  async function onSaveMilestoneAndTranslate() {
    if (saving || translatingMilestone) return;
    if (editingId && !milestoneDirty.dirty) return;
    const formEl = document.getElementById("historia-milestone-form") as HTMLFormElement | null;
    const payload = buildMilestonePayload(formEl);
    if (!payload) return;
    setTranslatingMilestone(true);
    try {
      const outcome = await saveAndTranslate({
        entityType: "history_milestone",
        save: async () => {
          if (editingId) {
            await adminFetch(`/api/admin/history/milestones/${editingId}`, {
              method: "PUT",
              body: JSON.stringify(payload),
            });
            return editingId;
          }
          const created = await adminFetch<Milestone>("/api/admin/history/milestones", {
            method: "POST",
            body: JSON.stringify(payload),
          });
          return created.id;
        },
      });
      showSuccess(outcome.message);
      resetMilestone();
      await load();
      void refreshMilestoneSummary();
    } catch (err) {
      showError(err instanceof Error ? err.message : null);
    } finally {
      setTranslatingMilestone(false);
    }
  }
  useAdminFormDraft({
    screen: "historia-milestone",
    draftId: milestoneModalOpen ? (editingId ?? "new") : null,
    value: form,
    dirty: milestoneDirty.dirty,
    onRestore: (draft) => setForm(draft),
  });

  useEffect(() => {
    getPublicModules()
      .then((m) => setEnabled(m.history))
      .catch(() => setEnabled(false));
  }, []);

  async function load() {
    await runLoad(async () => {
      const [data, people] = await Promise.all([
        adminFetch<HistoryAdmin>("/api/admin/history"),
        adminFetch<CoachOption[]>("/api/admin/people"),
      ]);
      const nextMeta = {
        title: data.page?.title ?? "História",
        intro: data.page?.intro ?? "",
        bodyMarkdown: data.page?.bodyMarkdown ?? "",
        seoTitle: data.page?.seoTitle ?? "",
        seoDescription: data.page?.seoDescription ?? "",
        foundedYear: data.foundedYear != null ? String(data.foundedYear) : "",
        founderPersonId: data.founderPersonId ?? "",
      };
      setMeta(nextMeta);
      metaDirty.markClean(nextMeta);
      setHasPage(data.page != null);
      setLeadership(data.leadership ?? null);
      setSavedFounder(data.founder ?? null);
      setMilestones(data.milestones);
      setCoaches(
        people
          .filter((p) => p.role === "COACH")
          .sort((a, b) => a.name.localeCompare(b.name, "pt")),
      );
    });
  }

  useEffect(() => {
    if (userId && enabled) load().catch(console.error);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId, enabled]);

  function resetMilestone() {
    clearAdminFormDraft("historia-milestone", editingId ?? "new");
    setMilestoneModalOpen(false);
    setEditingId(null);
    setForm(emptyMilestone);
    setMilestoneFieldErrors({});
    milestoneDirty.markClean(emptyMilestone);
  }

  function openNewMilestone() {
    setEditingId(null);
    setForm(emptyMilestone);
    setMilestoneFieldErrors({});
    milestoneDirty.markClean(emptyMilestone);
    setMilestoneModalOpen(true);
  }

  async function closeMilestoneModal() {
    if (
      (milestoneDirty.dirty || milestoneTranslationDirty) &&
      !(await confirm({ text: ADMIN_DISCARD_CONFIRM }))
    ) {
      return;
    }
    clearAdminFormDraft("historia-milestone", editingId ?? "new");
    setMilestoneModalOpen(false);
    setEditingId(null);
    setMilestoneFieldErrors({});
  }

  async function startEdit(item: Milestone) {
    if (
      (milestoneDirty.dirty || milestoneTranslationDirty) &&
      milestoneModalOpen &&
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
    setMilestoneFieldErrors({});
    milestoneDirty.markClean(next);
    setMilestoneModalOpen(true);
  }

  async function saveMeta(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!metaDirty.dirty || saving || translatingMeta) return;
    const formEl = e.currentTarget;
    const payload = buildMetaPayload(formEl);
    if (!payload) return;
    const ok = await run(
      () =>
        adminFetch("/api/admin/history", {
          method: "PUT",
          body: JSON.stringify(payload),
        }),
      { tags: ADMIN_AREA_TAGS.history },
    );
    if (ok) {
      metaDirty.markClean(meta);
      await load();
    }
  }

  async function saveMilestone(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!milestoneDirty.dirty || saving || translatingMilestone) return;
    const formEl = e.currentTarget;
    const payload = buildMilestonePayload(formEl);
    if (!payload) return;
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
      void refreshMilestoneSummary();
      resetMilestone();
      await load();
    }
  }

  async function remove(id: string, milestoneTitle: string) {
    if (!(await confirmDanger({ text: buildDeleteConfirm(milestoneTitle, "este marco") }))) return;
    const ok = await run(
      () => adminFetch(`/api/admin/history/milestones/${id}`, { method: "DELETE" }),
      { tags: ADMIN_AREA_TAGS.history, kind: "delete" },
    );
    if (ok) {
      void refreshMilestoneSummary();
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
        <h1 className="font-display text-4xl sm:text-5xl">História</h1>
        <p className="text-muted">
          O módulo «História» está desativado. Activa-o em Sistema → Módulos.
        </p>
        <Button type="button" variant="outline" onClick={() => router.push("/admin/modulos")}>
          Ir para Módulos
        </Button>
      </div>
    );
  }

  if (enabled === null) return <TableSkeleton rows={6} cols={2} />;

  return (
    <div className="mx-auto max-w-3xl space-y-10">
      <div>
        <h1 className="font-display text-4xl sm:text-5xl">História</h1>
        <p className="mt-2 text-sm text-muted">
          Intro, fundação e linha temporal da página pública /historia.
        </p>
      </div>

      <form
        id="historia-intro-form"
        onSubmit={saveMeta}
        noValidate
        className="space-y-3 border border-line bg-panel p-5 text-cream"
      >
        <h2 className="font-semibold">Introdução</h2>
        <FieldLabel htmlFor="hist-title" required>
          Título
        </FieldLabel>
        <Input
          id="hist-title"
          value={meta.title}
          onChange={(e) => setMeta((m) => ({ ...m, title: e.target.value }))}
          required
        />
        <FieldLabel htmlFor="hist-intro">Introdução</FieldLabel>
        <Textarea
          id="hist-intro"
          value={meta.intro}
          onChange={(e) => setMeta((m) => ({ ...m, intro: e.target.value }))}
          rows={3}
        />
        <FieldLabel htmlFor="hist-body">Texto</FieldLabel>
        <Textarea
          id="hist-body"
          value={meta.bodyMarkdown}
          onChange={(e) => setMeta((m) => ({ ...m, bodyMarkdown: e.target.value }))}
          rows={6}
        />
        <div className="grid gap-3 md:grid-cols-2">
          <div>
            <FieldLabel htmlFor="hist-founded">Ano de fundação</FieldLabel>
            <Input
              id="hist-founded"
              value={meta.foundedYear}
              onChange={(e) => {
                setMetaFieldErrors((prev) => ({ ...prev, foundedYear: "" }));
                setMeta((m) => ({ ...m, foundedYear: e.target.value }));
              }}
              inputMode="numeric"
              placeholder="ex.: 2010"
              aria-invalid={metaFieldErrors.foundedYear ? true : undefined}
              aria-describedby={metaFieldErrors.foundedYear ? "hist-founded-err" : undefined}
            />
            <FieldError id="hist-founded-err">{metaFieldErrors.foundedYear}</FieldError>
          </div>
          <div>
            <FieldLabel htmlFor="hist-founder">Fundador</FieldLabel>
            <select
              id="hist-founder"
              data-testid="hist-founder-select"
              className="flex h-11 w-full rounded-md border border-input bg-background px-3 text-sm"
              value={meta.founderPersonId}
              onChange={(e) => setMeta((m) => ({ ...m, founderPersonId: e.target.value }))}
              aria-describedby="hist-founder-help"
            >
              <option value="">Nenhum</option>
              {coaches.map((c) => {
                const modality =
                  c.modality?.name ??
                  c.modalities?.[0]?.name ??
                  null;
                const label = [
                  c.name,
                  modality,
                  c.published ? null : "não publicado",
                ]
                  .filter(Boolean)
                  .join(" · ");
                return (
                  <option key={c.id} value={c.id}>
                    {label}
                  </option>
                );
              })}
            </select>
            <p id="hist-founder-help" className="mt-1.5 text-sm text-muted-foreground">
              A foto e o nome vêm do perfil do treinador em Lutadores / Treinadores.
              {meta.founderPersonId ? (
                <>
                  {" "}
                  <a
                    href={`/admin/people?edit=${encodeURIComponent(meta.founderPersonId)}`}
                    className="text-accent underline-offset-2 hover:underline"
                  >
                    Editar perfil do treinador
                  </a>
                  .
                </>
              ) : null}
            </p>
          </div>
        </div>
        <FieldLabel htmlFor="hist-seo-title">Título para motores de pesquisa</FieldLabel>
        <Input
          id="hist-seo-title"
          value={meta.seoTitle}
          onChange={(e) => setMeta((m) => ({ ...m, seoTitle: e.target.value }))}
        />
        <FieldLabel htmlFor="hist-seo-desc">Descrição para motores de pesquisa</FieldLabel>
        <Textarea
          id="hist-seo-desc"
          value={meta.seoDescription}
          onChange={(e) => setMeta((m) => ({ ...m, seoDescription: e.target.value }))}
          rows={2}
        />
        <div className="flex flex-wrap gap-3">
          <Button type="submit" disabled={metaButton.disabled}>
            {metaButton.label}
          </Button>
          {canTranslate && deeplConfigured ? (
            <Button
              type="button"
              variant="secondary"
              disabled={saving || translatingMeta || !metaDirty.dirty}
              onClick={() => void onSaveMetaAndTranslate()}
            >
              Guardar e traduzir
            </Button>
          ) : null}
        </div>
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
          { field: "bodyMarkdown", label: "Texto", ptValue: meta.bodyMarkdown },
          { field: "seoTitle", ptValue: meta.seoTitle },
          { field: "seoDescription", ptValue: meta.seoDescription },
        ]}
      />

      <LeadershipCard
        data={leadership}
        founder={savedFounder ?? null}
        saving={saving}
        canTranslate={canTranslate}
        deeplConfigured={deeplConfigured}
        run={run}
        showSuccess={showSuccess}
        showError={showError}
        onSaved={load}
        onDirtyChange={setLeadershipDirty}
      />

      <div className="flex flex-wrap items-end justify-between gap-4">
        <h2 className="font-semibold text-cream">Marcos da linha temporal</h2>
        <Button type="button" onClick={openNewMilestone}>
          Novo marco
        </Button>
      </div>

      <AdminListBody
        loading={loading}
        empty={!loading && milestones.length === 0}
        emptyTitle="Ainda não há marcos na linha temporal"
        emptyDescription="Adiciona o primeiro marco."
        actionLabel="Novo marco"
        onAction={openNewMilestone}
        skeletonRows={4}
        skeletonCols={3}
      >
        <ul className="space-y-2">
          {milestones.map((item, index) => (
            <li
              key={item.id}
              className="flex cursor-pointer flex-col gap-3 border border-line bg-panel p-4 text-sm text-cream hover:bg-panel-2/50 sm:flex-row sm:items-center sm:justify-between sm:gap-4"
              onDoubleClick={(e) => {
                if (shouldHandleRowDoubleClick(e)) void startEdit(item);
              }}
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
                  {canTranslate ? (
                    <TranslationStatusBadges
                      summary={milestoneSummary?.items[item.id]}
                      onClick={() => {
                        void startEdit(item);
                        scrollToTranslationsSection();
                      }}
                    />
                  ) : null}
                  <p className="truncate text-muted">{item.body}</p>
                </div>
              </div>
              <div className="flex shrink-0 gap-2 [&>*]:flex-1 sm:[&>*]:flex-none">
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
                <Button
                  size="sm"
                  variant="destructive"
                  onClick={() => remove(item.id, item.title)}
                >
                  Apagar
                </Button>
              </div>
            </li>
          ))}
        </ul>
      </AdminListBody>

      {milestoneModalOpen ? (
        <AdminModal
          title={editingId ? "Editar marco" : "Novo marco"}
          onClose={() => {
            void closeMilestoneModal();
          }}
          size="lg"
        >
          <form
            key={editingId ?? "new"}
            id="historia-milestone-form"
            onSubmit={saveMilestone}
            noValidate
            className="grid gap-3"
          >
            <FieldLabel htmlFor="milestone-year" required>
              Ano
            </FieldLabel>
            <Input
              id="milestone-year"
              value={form.year}
              onChange={(e) => {
                setMilestoneFieldErrors((prev) => ({ ...prev, year: "" }));
                setForm((f) => ({ ...f, year: e.target.value }));
              }}
              inputMode="numeric"
              required
              aria-invalid={milestoneFieldErrors.year ? true : undefined}
              aria-describedby={milestoneFieldErrors.year ? "milestone-year-err" : undefined}
            />
            <FieldError id="milestone-year-err">{milestoneFieldErrors.year}</FieldError>
            <FieldLabel htmlFor="milestone-title" required>
              Título
            </FieldLabel>
            <Input
              id="milestone-title"
              value={form.title}
              onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
              required
            />
            <FieldLabel htmlFor="milestone-body" required>
              Texto
            </FieldLabel>
            <Textarea
              id="milestone-body"
              value={form.body}
              onChange={(e) => setForm((f) => ({ ...f, body: e.target.value }))}
              rows={4}
              required
            />
            <KrajeeFileInput
              key={editingId ?? "new"}
              label="Imagem (opcional)"
              folder="history"
              value={form.imageKey}
              onChange={(imageKey) => setForm((f) => ({ ...f, imageKey }))}
              preview="wide"
              optional
            />
            {editingId ? (
              <div className="mt-6">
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
              </div>
            ) : null}
            <ModalActions>
              <Button type="button" variant="outline" onClick={() => void closeMilestoneModal()}>
                Cancelar
              </Button>
              {canTranslate && deeplConfigured ? (
                <Button
                  type="button"
                  variant="secondary"
                  disabled={
                    saving || translatingMilestone || (!milestoneDirty.dirty && !!editingId)
                  }
                  onClick={() => void onSaveMilestoneAndTranslate()}
                >
                  Guardar e traduzir
                </Button>
              ) : null}
              <Button type="submit" form="historia-milestone-form" disabled={milestoneButton.disabled}>
                {milestoneButton.label}
              </Button>
            </ModalActions>
          </form>
        </AdminModal>
      ) : null}

      <AdminToast toast={toast} onDismiss={dismiss} />
    </div>
  );
}