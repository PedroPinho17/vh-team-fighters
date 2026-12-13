"use client";

import { FormEvent, useEffect, useState } from "react";
import { authClient } from "@/lib/auth-client";
import { adminFetch } from "@/lib/admin-api";
import { confirm, confirmDanger } from "@/lib/admin-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { FieldError, FieldHint, FieldLabel } from "@/components/ui/field";
import { nextListOrder, ORDER_FIELD_HINT } from "@/lib/next-list-order";
import { KrajeeFileInput } from "@/components/krajee-file-input";
import { can, formatDate } from "@vh/shared";
import { useSiteLimits } from "@/hooks/use-site-limits";
import { TranslationStatusBadges } from "@/components/admin/translation-status-badges";
import { useTranslationSummary } from "@/hooks/use-translation-summary";
import { useDeeplStatus } from "@/hooks/use-deepl-status";
import { useAdminEditQuery, scrollToTranslationsSection } from "@/hooks/use-admin-edit-query";
import { saveAndTranslate } from "@/lib/save-and-translate";
import { normalizeRole } from "@/lib/roles";
import { HomeFeaturedToggle } from "@/components/admin/home-featured-toggle";
import { PeopleCareerGate } from "@/components/admin/people-career-gate";
import { PersonMilestonesEditor } from "@/components/admin/person-milestones-editor";
import { SelectAllNone } from "@/components/admin/select-all-none";
import { allOptionsSelected, selectAllKeepingUnlisted } from "@/lib/bulk-select";
import { PersonCredentialsEditor } from "@/components/admin/person-credentials-editor";
import { PersonCvEditor } from "@/components/admin/person-cv-editor";
import { mediaUrl } from "@/lib/utils";
import { AdminToast } from "@/components/admin/admin-toast";
import { AdminListBody } from "@/components/admin/admin-list-body";
import { AdminModal, ModalActions } from "@/components/admin/admin-modal";
import { shouldHandleRowDoubleClick } from "@/lib/admin-row-dblclick";
import {
  EntityTranslationsPanel,
  UNSAVED_PT_REASON,
} from "@/components/admin/entity-translations-panel";
import { useAdminSave } from "@/hooks/use-admin-save";
import { useListLoading } from "@/hooks/use-admin-list-load";
import { useDirtyState, useUnsavedChangesWarning } from "@/hooks/use-unsaved-changes";
import { clearAdminFormDraft, useAdminFormDraft } from "@/hooks/use-admin-form-draft";
import { readAdminFormDraft } from "@/lib/admin-form-draft";
import { ADMIN_DISCARD_CONFIRM, saveButtonState } from "@/lib/admin-feedback";
import { buildDeleteConfirm } from "@/lib/admin-delete";
import { ADMIN_AREA_TAGS } from "@/lib/cache-tags";
import { focusFirstInvalidField, normalizeTextInput } from "@/lib/form-ux";
import { ANTI_AUTOFILL_FORM, ANTI_AUTOFILL_INPUT } from "@/lib/anti-autofill";
import type { Modality } from "@/lib/site-content";
import {
  formatPersonTitles,
  isPeopleCoachRole,
  maxCareerYear,
  parseOptionalNumber,
  parsePersonTitles,
  personModalityChips,
  resolvePrimaryModalityId,
  togglePersonModalityId,
  type PersonCredential,
  type PersonMilestone,
} from "@/lib/people-form";

type PersonRole = "FIGHTER" | "COACH";

type PersonModality = { id: string; name: string; slug: string };

type Person = {
  id: string;
  role: PersonRole;
  name: string;
  bio: string;
  weightKg?: number | null;
  titles: string[];
  photoKey?: string | null;
  published: boolean;
  publicationConsent: boolean;
  publicationConsentAt?: string | null;
  publicationConsentBy?: string | null;
  publicationConsentRole?: "SELF" | "GUARDIAN" | null;
  featuredOnHome: boolean;
  modalityId?: string | null;
  primaryModalityId?: string | null;
  modalityIds?: string[];
  modalities?: PersonModality[];
  sortOrder?: number;
  yearsExperience?: number | null;
  rank?: string | null;
  foundedYear?: number | null;
  championsSinceYear?: number | null;
  cvPdfKey?: string | null;
  milestones?: PersonMilestone[];
  credentials?: PersonCredential[];
};

const CONSENT_BY_REQUIRED = "Indica quem deu a autorização de publicação.";
const CONSENT_REQUIRED =
  "Para publicar este perfil, marca «Autorização para publicação»: só se publicam o nome, a fotografia e a biografia de quem o autorizou.";

const PRIMARY_REQUIRED = "Indica a modalidade principal.";

function emptyForm(nextOrder = 1) {
  return {
    role: "FIGHTER" as PersonRole,
    name: "",
    bio: "",
    weightKg: "",
    titles: "",
    sortOrder: String(nextOrder),
    published: false,
    publicationConsent: false,
    publicationConsentBy: "",
    publicationConsentRole: "SELF" as "SELF" | "GUARDIAN",
    consentRecordedAt: null as string | null,
    consentHadAuthor: false,
    featuredOnHome: false,
    modalityIds: [] as string[],
    primaryModalityId: "",
    yearsExperience: "",
    rank: "",
    foundedYear: "",
    championsSinceYear: "",
  };
}

const SELECT_CLASS =
  "h-11 rounded-md border border-line-strong bg-field px-3 text-sm text-cream focus-visible:border-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/60";

function roleLabel(role: PersonRole) {
  return role === "COACH" ? "Treinador" : "Lutador";
}

function personFormFrom(p: Person) {
  const modalityIds =
    p.modalityIds?.length
      ? [...p.modalityIds]
      : p.modalities?.length
        ? p.modalities.map((m) => m.id)
        : p.modalityId || p.primaryModalityId
          ? [p.primaryModalityId ?? p.modalityId!]
          : [];
  const primaryModalityId = resolvePrimaryModalityId(
    modalityIds,
    p.primaryModalityId ?? p.modalityId ?? "",
  );
  return {
    role: p.role,
    name: p.name,
    bio: p.bio,
    weightKg: p.weightKg != null ? String(p.weightKg) : "",
    titles: formatPersonTitles(p.titles),
    sortOrder: String(p.sortOrder ?? 0),
    published: p.published,
    publicationConsent: p.publicationConsent === true,
    publicationConsentBy: p.publicationConsentBy ?? "",
    publicationConsentRole: (p.publicationConsentRole ?? "SELF") as "SELF" | "GUARDIAN",
    consentRecordedAt: p.publicationConsent ? (p.publicationConsentAt ?? null) : null,
    consentHadAuthor: Boolean(p.publicationConsentBy),
    featuredOnHome: p.featuredOnHome === true,
    modalityIds,
    primaryModalityId,
    yearsExperience: p.yearsExperience != null ? String(p.yearsExperience) : "",
    rank: p.rank ?? "",
    foundedYear: p.foundedYear != null ? String(p.foundedYear) : "",
    championsSinceYear: p.championsSinceYear != null ? String(p.championsSinceYear) : "",
  };
}

export default function AdminPeoplePage() {
  const { data: session } = authClient.useSession();
  // Página inicial › «Destaques por omissão»: how many people show when none is marked
  // (default 3 until loaded). Marked people are not capped.
  const featuredMax = useSiteLimits(Boolean(session)).limits.homeFeaturedMax;
  const userId = session?.user?.id ?? null;
  const canTranslate = can(
    normalizeRole((session?.user as { role?: string } | undefined)?.role),
    "sistema.traducoes",
  );
  const { summary, refresh: refreshTranslationSummary } = useTranslationSummary("person", canTranslate);
  const { deeplConfigured } = useDeeplStatus(canTranslate);
  const [people, setPeople] = useState<Person[]>([]);
  const [modalities, setModalities] = useState<Modality[]>([]);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState(() => emptyForm());
  const [photoKey, setPhotoKey] = useState<string | null>(null);
  const [cvPdfKey, setCvPdfKey] = useState<string | null>(null);
  const [milestones, setMilestones] = useState<PersonMilestone[]>([]);
  const [credentials, setCredentials] = useState<PersonCredential[]>([]);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const { toast, dismiss, saving, run, showError, showSuccess } = useAdminSave();
  const [translating, setTranslating] = useState(false);
  const { loading, runLoad } = useListLoading();
  const { dirty, markClean } = useDirtyState({ form, photoKey });
  const [translationDirty, setTranslationDirty] = useState(false);
  useUnsavedChangesWarning(dirty || translationDirty, saving);
  useAdminFormDraft({
    screen: "people",
    draftId: modalOpen ? (editingId ?? "new") : null,
    value: { form, photoKey },
    dirty,
    onRestore: (draft) => {
      setForm({ ...emptyForm(), ...draft.form });
      setPhotoKey(draft.photoKey);
    },
  });
  const button = saveButtonState({
    saving: saving || translating,
    dirty,
    idleLabel: editingId ? "Guardar alterações" : "Adicionar",
  });
  const selectedModalities = modalities.filter((m) => form.modalityIds.includes(m.id));

  useAdminEditQuery({
    ready: !loading,
    onOpen: (id, focusTranslations) => {
      const person = people.find((p) => p.id === id);
      if (!person) return;
      void (async () => {
        await startEdit(person);
        if (focusTranslations) scrollToTranslationsSection();
      })();
    },
  });

  function buildPersonPayload(formEl: HTMLFormElement | null): Record<string, unknown> | null {
    setFieldErrors({});
    if (formEl && !formEl.checkValidity()) {
      requestAnimationFrame(() => focusFirstInvalidField(formEl));
      return null;
    }
    const nextErrors: Record<string, string> = {};
    if (form.published && !form.publicationConsent) {
      nextErrors.publicationConsent = CONSENT_REQUIRED;
    }
    // A new consent (or one that already has an author) needs who gave it.
    if (
      form.publicationConsent &&
      !form.publicationConsentBy.trim() &&
      (!form.consentRecordedAt || form.consentHadAuthor)
    ) {
      nextErrors.publicationConsentBy = CONSENT_BY_REQUIRED;
    }

    if (form.modalityIds.length > 1 && !form.primaryModalityId) {
      nextErrors.primaryModalityId = PRIMARY_REQUIRED;
    }
    const isCoach = isPeopleCoachRole(form.role);
    let yearsExperience: number | null = null;
    let foundedYear: number | null = null;
    let championsSinceYear: number | null = null;
    let rank: string | null = null;
    if (isCoach) {
      yearsExperience = parseOptionalNumber(form.yearsExperience);
      if (
        yearsExperience != null &&
        (!Number.isInteger(yearsExperience) || yearsExperience < 0 || yearsExperience > 80)
      ) {
        nextErrors.yearsExperience = "Indica um número inteiro entre 0 e 80.";
      }
      const maxYear = maxCareerYear();
      foundedYear = parseOptionalNumber(form.foundedYear);
      if (
        foundedYear != null &&
        (!Number.isInteger(foundedYear) || foundedYear < 1950 || foundedYear > maxYear)
      ) {
        nextErrors.foundedYear = `Indica um ano entre 1950 e ${maxYear}.`;
      }
      championsSinceYear = parseOptionalNumber(form.championsSinceYear);
      if (
        championsSinceYear != null &&
        (!Number.isInteger(championsSinceYear) ||
          championsSinceYear < 1950 ||
          championsSinceYear > maxYear)
      ) {
        nextErrors.championsSinceYear = `Indica um ano entre 1950 e ${maxYear}.`;
      }
      rank = normalizeTextInput(form.rank) || null;
    }
    if (Object.keys(nextErrors).length) {
      setFieldErrors(nextErrors);
      if (formEl) requestAnimationFrame(() => focusFirstInvalidField(formEl));
      return null;
    }
    const primary =
      form.modalityIds.length === 1 ? form.modalityIds[0] : form.primaryModalityId || null;
    return {
      role: form.role,
      name: normalizeTextInput(form.name),
      bio: normalizeTextInput(form.bio),
      weightKg: form.weightKg ? Number(form.weightKg) : null,
      titles: parsePersonTitles(form.titles).map((t) => normalizeTextInput(t)),
      photoKey: photoKey,
      sortOrder: Number(form.sortOrder) || 0,
      published: form.published,
      publicationConsent: form.publicationConsent,
      ...(form.publicationConsent && form.publicationConsentBy.trim()
        ? {
            publicationConsentBy: normalizeTextInput(form.publicationConsentBy),
            publicationConsentRole: form.publicationConsentRole,
          }
        : {}),
      featuredOnHome: form.featuredOnHome,
      modalityIds: form.modalityIds,
      primaryModalityId: primary,
      yearsExperience,
      rank,
      foundedYear,
      championsSinceYear,
    };
  }

  async function onSaveAndTranslate() {
    if (saving || translating) return;
    if (editingId && !dirty) return;
    const formEl = document.getElementById("people-form") as HTMLFormElement | null;
    const payload = buildPersonPayload(formEl);
    if (!payload) return;
    setTranslating(true);
    try {
      const outcome = await saveAndTranslate({
        entityType: "person",
        save: async () => {
          if (editingId) {
            await adminFetch(`/api/admin/people/${editingId}`, {
              method: "PUT",
              body: JSON.stringify(payload),
            });
            return editingId;
          }
          const created = await adminFetch<Person>("/api/admin/people", {
            method: "POST",
            body: JSON.stringify(payload),
          });
          return created.id;
        },
      });
      showSuccess(outcome.message);
      await runLoad(async () => {
        const data = await load();
        resetForm(data);
      }).catch(console.error);
      void refreshTranslationSummary();
    } catch (err) {
      showError(err instanceof Error ? err.message : null);
    } finally {
      setTranslating(false);
    }
  }

  async function load() {
    const [data, mods] = await Promise.all([
      adminFetch<Person[]>("/api/admin/people"),
      adminFetch<Modality[]>("/api/admin/modalities"),
    ]);
    setPeople(data);
    setModalities(mods.filter((m) => m.published !== false));
    return data;
  }

  useEffect(() => {
    if (userId) {
      runLoad(async () => {
        const data = await load();
        // Keep a sessionStorage draft after refresh; otherwise prefill «Novo».
        if (readAdminFormDraft("people", "new")) {
          setModalOpen(true);
          return;
        }
        resetForm(data);
      }).catch(console.error);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- initial list + create prefill
  }, [userId]);

  function resetForm(list?: Person[]) {
    const source = Array.isArray(list) ? list : people;
    const next = emptyForm(nextListOrder(source.map((p) => p.sortOrder)));
    clearAdminFormDraft("people", editingId ?? "new");
    setModalOpen(false);
    setEditingId(null);
    setForm(next);
    setPhotoKey(null);
    setCvPdfKey(null);
    setMilestones([]);
    setCredentials([]);
    setFieldErrors({});
    markClean({ form: next, photoKey: null });
  }

  function openNew() {
    const next = emptyForm(nextListOrder(people.map((p) => p.sortOrder)));
    setEditingId(null);
    setForm(next);
    setPhotoKey(null);
    setCvPdfKey(null);
    setMilestones([]);
    setCredentials([]);
    setFieldErrors({});
    markClean({ form: next, photoKey: null });
    setModalOpen(true);
  }

  async function closeModal() {
    if ((dirty || translationDirty) && !(await confirm({ text: ADMIN_DISCARD_CONFIRM }))) return;
    clearAdminFormDraft("people", editingId ?? "new");
    setModalOpen(false);
    setEditingId(null);
    setCvPdfKey(null);
    setMilestones([]);
    setCredentials([]);
    setFieldErrors({});
  }

  async function startEdit(p: Person) {
    if (
      (dirty || translationDirty) &&
      modalOpen &&
      !(await confirm({ text: ADMIN_DISCARD_CONFIRM }))
    ) {
      return;
    }
    const next = personFormFrom(p);
    setEditingId(p.id);
    setForm(next);
    setPhotoKey(p.photoKey ?? null);
    setCvPdfKey(p.cvPdfKey ?? null);
    setMilestones(p.milestones ?? []);
    setCredentials(p.credentials ?? []);
    setFieldErrors({});
    markClean({ form: next, photoKey: p.photoKey ?? null });
    setModalOpen(true);
  }

  function syncCareerLists(personId: string, patch: Partial<Person>) {
    setPeople((prev) =>
      prev.map((person) => (person.id === personId ? { ...person, ...patch } : person)),
    );
  }

  /** New selection; the principal modality follows the same rule as a single tick (cleared when none, the only one when one, kept while still selected). */
  function applyModalityIds(next: (current: string[]) => string[]) {
    setForm((f) => {
      const modalityIds = next(f.modalityIds);
      const primaryModalityId = resolvePrimaryModalityId(modalityIds, f.primaryModalityId);
      return { ...f, modalityIds, primaryModalityId };
    });
    setFieldErrors((prev) => {
      const { primaryModalityId: _p, ...rest } = prev;
      return rest;
    });
  }

  function toggleModality(id: string) {
    applyModalityIds((current) => togglePersonModalityId(current, id));
  }

  /** Featured people of the same role. */
  function featuredCount(role: PersonRole) {
    return people.filter((p) => p.role === role && p.featuredOnHome).length;
  }

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!dirty || saving || translating) return;
    const formEl = e.currentTarget;
    const payload = buildPersonPayload(formEl);
    if (!payload) return;
    const ok = await run(
      () =>
        editingId
          ? adminFetch(`/api/admin/people/${editingId}`, {
              method: "PUT",
              body: JSON.stringify(payload),
            })
          : adminFetch("/api/admin/people", {
              method: "POST",
              body: JSON.stringify(payload),
            }),
      { tags: ADMIN_AREA_TAGS.people },
    );
    if (ok) {
      void refreshTranslationSummary();
      await runLoad(async () => {
        const data = await load();
        resetForm(data);
      }).catch(console.error);
    }
  }

  async function toggleHome(person: Person, next: boolean) {
    const ok = await run(
      () =>
        adminFetch(`/api/admin/people/${person.id}/home`, {
          method: "PATCH",
          body: JSON.stringify({ featuredOnHome: next }),
        }),
      {
        tags: ADMIN_AREA_TAGS.people,
        message: next
          ? `«${person.name}» passa a aparecer na página inicial.`
          : `«${person.name}» deixa de aparecer na página inicial.`,
      },
    );
    if (ok) await load().catch(console.error);
  }

  async function remove(id: string, label: string) {
    if (!(await confirmDanger({ text: buildDeleteConfirm(label, "esta pessoa") }))) return;
    const ok = await run(() => adminFetch(`/api/admin/people/${id}`, { method: "DELETE" }), {
      tags: ADMIN_AREA_TAGS.people,
      kind: "delete",
    });
    if (ok) {
      void refreshTranslationSummary();
      await runLoad(async () => {
        const data = await load();
        if (editingId === id) resetForm(data);
      }).catch(console.error);
    }
  }

  const featuredCoaches = featuredCount("COACH");
  const featuredFighters = featuredCount("FIGHTER");

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <h1 className="font-display text-4xl sm:text-5xl">Lutadores / Treinadores</h1>
        <Button type="button" onClick={openNew}>
          Novo registo
        </Button>
      </div>

      <AdminListBody
        loading={loading}
        empty={!loading && people.length === 0}
        emptyTitle="Ainda não há lutadores nem treinadores"
        emptyDescription="Cria o primeiro registo."
        actionLabel="Novo registo"
        onAction={openNew}
        skeletonRows={4}
        skeletonCols={3}
      >
        <p className="mb-3 text-sm text-muted" aria-live="polite">
          Na página inicial — treinadores em destaque: {featuredCoaches}
          {featuredCoaches === 0 ? ` (sem nenhum marcado, mostra os ${featuredMax} primeiros publicados)` : ""}
          {" · "}
          lutadores em destaque: {featuredFighters}
          {featuredFighters === 0 ? ` (sem nenhum marcado, mostra os ${featuredMax} primeiros publicados)` : ""}
        </p>
        <div className="space-y-3">
          {[...people]
            .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0))
            .map((p) => {
              const chips = personModalityChips(p, modalities);
              return (
                <div
                  key={p.id}
                  className="flex cursor-pointer flex-col gap-3 border border-line bg-panel p-4 text-cream hover:bg-panel-2/50 sm:flex-row sm:items-start sm:justify-between sm:gap-4"
                  onDoubleClick={(e) => {
                    if (shouldHandleRowDoubleClick(e)) void startEdit(p);
                  }}
                >
                  <div className="flex min-w-0 gap-4">
                    {mediaUrl(p.photoKey) ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={mediaUrl(p.photoKey)!}
                        alt={p.name}
                        className="h-16 w-16 shrink-0 object-cover"
                      />
                    ) : null}
                    <div className="min-w-0 break-words">
                      <p className="font-semibold">
                        {p.name} · {roleLabel(p.role)}
                        {!p.published && <span className="ml-2 text-xs text-muted">rascunho</span>}
                        {p.published && !p.publicationConsent && (
                          <span className="ml-2 text-xs text-muted">sem autorização</span>
                        )}
                      </p>
                      {canTranslate ? (
                        <TranslationStatusBadges
                          summary={summary?.items[p.id]}
                          onClick={() => {
                            void startEdit(p);
                            scrollToTranslationsSection();
                          }}
                        />
                      ) : null}
                      <p className="text-sm text-cream/85">{p.bio}</p>
                      {chips.length > 0 ? (
                        <ul className="mt-2 flex flex-wrap gap-1.5" aria-label="Modalidades">
                          {chips.map((m, index) => (
                            <li
                              key={m.id}
                              className={
                                index === 0
                                  ? "border border-accent bg-accent/15 px-2 py-0.5 text-xs uppercase tracking-wider text-accent-bright"
                                  : "border border-line-strong px-2 py-0.5 text-xs text-cream/75"
                              }
                            >
                              {m.name}
                            </li>
                          ))}
                        </ul>
                      ) : null}
                    </div>
                  </div>
                  <div className="flex shrink-0 flex-wrap gap-2 [&>*]:flex-1 sm:[&>*]:flex-none">
                    <HomeFeaturedToggle
                      name={p.name}
                      featured={p.featuredOnHome === true}
                      disabled={saving || (modalOpen && editingId === p.id)}
                      disabledReason={
                        modalOpen && editingId === p.id
                          ? "Altera na janela em edição e guarda."
                          : undefined
                      }
                      onToggle={(next) => toggleHome(p, next)}
                    />
                    <Button size="sm" variant="outline" onClick={() => startEdit(p)}>
                      Editar
                    </Button>
                    <Button size="sm" variant="destructive" onClick={() => remove(p.id, p.name)}>
                      Apagar
                    </Button>
                  </div>
                </div>
              );
            })}
        </div>
      </AdminListBody>

      {modalOpen ? (
        <AdminModal
          title={editingId ? "Editar registo" : "Novo registo"}
          onClose={() => {
            void closeModal();
          }}
          size="xl"
        >
          <form
            key={editingId ?? "new"}
            id="people-form"
            onSubmit={onSubmit}
            noValidate
            className="grid gap-3"
            {...ANTI_AUTOFILL_FORM}
          >
        <FieldLabel htmlFor="people-role" required>
          Função
        </FieldLabel>
        <select
          id="people-role"
          className={SELECT_CLASS}
          value={form.role}
          onChange={(e) => setForm((f) => ({ ...f, role: e.target.value as PersonRole }))}
        >
          <option value="FIGHTER">Lutador</option>
          <option value="COACH">Treinador</option>
        </select>
        <FieldLabel htmlFor="people-name" required>
          Nome
        </FieldLabel>
        <Input
          id="people-name"
          value={form.name}
          onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
          required
          {...ANTI_AUTOFILL_INPUT}
          aria-invalid={fieldErrors.name ? true : undefined}
          aria-describedby={fieldErrors.name ? "people-name-err" : undefined}
        />
        <FieldError id="people-name-err">{fieldErrors.name}</FieldError>
        <FieldLabel htmlFor="people-bio" required>
          Biografia
        </FieldLabel>
        <Textarea
          id="people-bio"
          value={form.bio}
          onChange={(e) => setForm((f) => ({ ...f, bio: e.target.value }))}
          required
          aria-invalid={fieldErrors.bio ? true : undefined}
          aria-describedby={fieldErrors.bio ? "people-bio-err" : undefined}
        />
        <FieldError id="people-bio-err">{fieldErrors.bio}</FieldError>

        <fieldset className="space-y-2">
          <legend className="text-sm font-medium text-cream">Modalidades</legend>
          <p id="people-modalities-hint" className="text-xs text-muted">
            A principal aparece em destaque no cartão.
          </p>
          {modalities.length > 0 ? (
            <SelectAllNone
              noun="modalidades"
              allSelected={allOptionsSelected(modalities, form.modalityIds)}
              noneSelected={form.modalityIds.length === 0}
              onSelectAll={() =>
                applyModalityIds((current) => selectAllKeepingUnlisted(modalities, current))
              }
              onSelectNone={() => applyModalityIds(() => [])}
            />
          ) : null}
          <div className="flex flex-wrap gap-2" role="group" aria-describedby="people-modalities-hint">
            {modalities.map((m) => {
              const checked = form.modalityIds.includes(m.id);
              return (
                <label
                  key={m.id}
                  className={`flex min-h-11 cursor-pointer items-center gap-2 border px-3 py-1.5 text-sm sm:pointer-fine:min-h-0 ${
                    checked
                      ? "border-accent bg-accent/20 text-cream"
                      : "border-line-strong text-cream/75"
                  }`}
                >
                  <input
                    type="checkbox"
                    className="accent-accent"
                    checked={checked}
                    onChange={() => toggleModality(m.id)}
                  />
                  {m.name}
                </label>
              );
            })}
            {!modalities.length && (
              <p className="text-xs text-muted">Sem modalidades publicadas.</p>
            )}
          </div>
        </fieldset>

        {form.modalityIds.length > 0 ? (
          <>
            <FieldLabel htmlFor="people-primary-modality">Modalidade principal</FieldLabel>
            {form.modalityIds.length === 1 ? (
              <p id="people-primary-modality" className="text-sm text-cream/85">
                {selectedModalities[0]?.name ?? "Selecionada"}
              </p>
            ) : (
              <select
                id="people-primary-modality"
                className={SELECT_CLASS}
                value={form.primaryModalityId}
                onChange={(e) => {
                  setForm((f) => ({ ...f, primaryModalityId: e.target.value }));
                  setFieldErrors((prev) => {
                    const { primaryModalityId: _p, ...rest } = prev;
                    return rest;
                  });
                }}
                required
                aria-invalid={fieldErrors.primaryModalityId ? true : undefined}
                aria-describedby={
                  fieldErrors.primaryModalityId
                    ? "people-primary-err people-primary-hint"
                    : "people-primary-hint"
                }
              >
                <option value="">Escolhe a principal</option>
                {selectedModalities.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name}
                  </option>
                ))}
              </select>
            )}
            <FieldError id="people-primary-err">{fieldErrors.primaryModalityId}</FieldError>
            <FieldHint id="people-primary-hint">
              A principal aparece em destaque no cartão.
            </FieldHint>
          </>
        ) : null}

        <FieldLabel htmlFor="people-weight">Peso (kg)</FieldLabel>
        <Input
          id="people-weight"
          type="number"
          step="0.1"
          inputMode="decimal"
          value={form.weightKg}
          onChange={(e) => setForm((f) => ({ ...f, weightKg: e.target.value }))}
        />
        <FieldLabel htmlFor="people-titles">Conquistas e títulos</FieldLabel>
        <Textarea
          id="people-titles"
          rows={4}
          value={form.titles}
          onChange={(e) => setForm((f) => ({ ...f, titles: e.target.value }))}
          aria-describedby="people-titles-hint people-titles-preview"
        />
        <FieldHint id="people-titles-hint">Uma conquista por linha.</FieldHint>
        {parsePersonTitles(form.titles).length > 0 ? (
          <ul
            id="people-titles-preview"
            className="flex flex-wrap gap-2"
            aria-label="Pré-visualização das conquistas"
          >
            {parsePersonTitles(form.titles).map((title) => (
              <li key={title} className="border border-line-strong px-2 py-1 text-xs text-cream/80">
                {title}
              </li>
            ))}
          </ul>
        ) : (
          <p id="people-titles-preview" className="text-xs text-muted">
            As conquistas aparecem aqui como etiquetas no cartão.
          </p>
        )}
        <KrajeeFileInput
          key={editingId ?? "new"}
          label="Foto"
          folder="people"
          value={photoKey}
          onChange={setPhotoKey}
          preview="portrait"
          optional
          hint="Recorte vertical 4:5 — o mesmo formato dos cartões no site."
        />
        <FieldLabel htmlFor="people-sort">Ordem</FieldLabel>
        <Input
          id="people-sort"
          type="number"
          min={0}
          step={1}
          inputMode="numeric"
          value={form.sortOrder}
          onChange={(e) => setForm((f) => ({ ...f, sortOrder: e.target.value }))}
          aria-describedby="people-sort-hint"
        />
        <FieldHint id="people-sort-hint">{ORDER_FIELD_HINT}</FieldHint>
        <label className="flex min-h-11 items-center gap-2 text-sm sm:pointer-fine:min-h-0">
          <input
            type="checkbox"
            name="publicationConsent"
            checked={form.publicationConsent}
            onChange={(e) => {
              const publicationConsent = e.target.checked;
              setFieldErrors((prev) => {
                const { publicationConsent: _c, ...rest } = prev;
                return rest;
              });
              setForm((f) => ({ ...f, publicationConsent }));
            }}
            aria-invalid={fieldErrors.publicationConsent ? true : undefined}
            aria-describedby={
              fieldErrors.publicationConsent
                ? "people-consent-err people-consent-hint"
                : "people-consent-hint"
            }
          />
          Autorização para publicação
        </label>
        <FieldError id="people-consent-err">{fieldErrors.publicationConsent}</FieldError>
        <FieldHint id="people-consent-hint">
          Obrigatória para publicar: só se mostram no site perfis de pessoas que autorizaram.
        </FieldHint>
        {form.publicationConsent && (
          <div className="grid gap-3 rounded-md border border-line bg-ink p-3 sm:grid-cols-2">
            <div>
              <FieldLabel htmlFor="people-consent-role">Quem autorizou</FieldLabel>
              <select
                id="people-consent-role"
                className="mt-1 h-11 w-full rounded-md border border-line bg-ink px-3 text-sm text-cream sm:pointer-fine:h-9"
                value={form.publicationConsentRole}
                onChange={(e) =>
                  setForm((f) => ({
                    ...f,
                    publicationConsentRole: e.target.value === "GUARDIAN" ? "GUARDIAN" : "SELF",
                  }))
                }
              >
                <option value="SELF">A própria pessoa</option>
                <option value="GUARDIAN">O encarregado de educação (menor)</option>
              </select>
            </div>
            <div>
              <FieldLabel
                htmlFor="people-consent-by"
                required={!form.consentRecordedAt || form.consentHadAuthor}
              >
                Nome de quem autorizou
              </FieldLabel>
              <Input
                id="people-consent-by"
                value={form.publicationConsentBy}
                maxLength={200}
                autoComplete="off"
                onChange={(e) => {
                  const publicationConsentBy = e.target.value;
                  setFieldErrors((prev) => {
                    const next = { ...prev };
                    delete next.publicationConsentBy;
                    return next;
                  });
                  setForm((f) => ({ ...f, publicationConsentBy }));
                }}
                aria-invalid={fieldErrors.publicationConsentBy ? true : undefined}
                aria-describedby={
                  fieldErrors.publicationConsentBy
                    ? "people-consent-by-err people-consent-by-hint"
                    : "people-consent-by-hint"
                }
              />
              <FieldError id="people-consent-by-err">{fieldErrors.publicationConsentBy}</FieldError>
            </div>
            <FieldHint id="people-consent-by-hint" className="sm:col-span-2">
              {form.consentRecordedAt
                ? `Autorização registada a ${formatDate(form.consentRecordedAt)}.`
                : "A data de hoje fica registada com a autorização."}
            </FieldHint>
          </div>
        )}
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={form.published}
            onChange={(e) => setForm((f) => ({ ...f, published: e.target.checked }))}
          />
          Publicado no site
        </label>
        <label className="flex min-h-11 items-center gap-2 text-sm sm:pointer-fine:min-h-0">
          <input
            type="checkbox"
            name="featuredOnHome"
            checked={form.featuredOnHome}
            onChange={(e) => {
              const featuredOnHome = e.target.checked;
              setFieldErrors((prev) => {
                const { featuredOnHome: _f, ...rest } = prev;
                return rest;
              });
              setForm((f) => ({ ...f, featuredOnHome }));
            }}
            aria-invalid={fieldErrors.featuredOnHome ? true : undefined}
            aria-describedby={
              fieldErrors.featuredOnHome
                ? "people-home-err people-home-hint"
                : "people-home-hint"
            }
          />
          Mostrar na página inicial
        </label>
        <FieldError id="people-home-err">{fieldErrors.featuredOnHome}</FieldError>
        <FieldHint id="people-home-hint">
          Todos os que marcares aparecem no carrossel da página inicial, pela ordem acima
          (treinadores primeiro, depois lutadores). Sem nenhuma escolha, a página inicial mostra
          os {featuredMax} primeiros publicados de cada função.
        </FieldHint>

        <PeopleCareerGate role={form.role}>
            <section
              className="mt-6 space-y-3 border-t border-line pt-6"
              aria-labelledby="people-career-title"
            >
              <h3 id="people-career-title" className="font-semibold text-cream">
                Dados de carreira
              </h3>
              <FieldLabel htmlFor="people-years">Anos de experiência</FieldLabel>
              <Input
                id="people-years"
                type="number"
                min={0}
                max={80}
                step={1}
                inputMode="numeric"
                value={form.yearsExperience}
                onChange={(e) => {
                  setFieldErrors((prev) => {
                    const { yearsExperience: _y, ...rest } = prev;
                    return rest;
                  });
                  setForm((f) => ({ ...f, yearsExperience: e.target.value }));
                }}
                aria-invalid={fieldErrors.yearsExperience ? true : undefined}
                aria-describedby={
                  fieldErrors.yearsExperience ? "people-years-err" : undefined
                }
              />
              <FieldError id="people-years-err">{fieldErrors.yearsExperience}</FieldError>
              <FieldLabel htmlFor="people-rank">Grau</FieldLabel>
              <Input
                id="people-rank"
                value={form.rank}
                onChange={(e) => setForm((f) => ({ ...f, rank: e.target.value }))}
                maxLength={120}
                aria-describedby="people-rank-hint"
                placeholder="ex.: cinto negro / dan"
              />
              <FieldHint id="people-rank-hint">Ex.: cinto negro / dan.</FieldHint>
              <FieldLabel htmlFor="people-founded">Ano de fundação</FieldLabel>
              <Input
                id="people-founded"
                type="number"
                min={1950}
                max={maxCareerYear()}
                step={1}
                inputMode="numeric"
                value={form.foundedYear}
                onChange={(e) => {
                  setFieldErrors((prev) => {
                    const { foundedYear: _f, ...rest } = prev;
                    return rest;
                  });
                  setForm((f) => ({ ...f, foundedYear: e.target.value }));
                }}
                aria-invalid={fieldErrors.foundedYear ? true : undefined}
                aria-describedby={
                  fieldErrors.foundedYear
                    ? "people-founded-err people-founded-hint"
                    : "people-founded-hint"
                }
              />
              <FieldError id="people-founded-err">{fieldErrors.foundedYear}</FieldError>
              <FieldHint id="people-founded-hint">
                Só para o fundador; mostrado no site quando preenchido.
              </FieldHint>
              <FieldLabel htmlFor="people-champions">Atletas campeões desde</FieldLabel>
              <Input
                id="people-champions"
                type="number"
                min={1950}
                max={maxCareerYear()}
                step={1}
                inputMode="numeric"
                value={form.championsSinceYear}
                onChange={(e) => {
                  setFieldErrors((prev) => {
                    const { championsSinceYear: _c, ...rest } = prev;
                    return rest;
                  });
                  setForm((f) => ({ ...f, championsSinceYear: e.target.value }));
                }}
                aria-invalid={fieldErrors.championsSinceYear ? true : undefined}
                aria-describedby={
                  fieldErrors.championsSinceYear ? "people-champions-err" : undefined
                }
              />
              <FieldError id="people-champions-err">{fieldErrors.championsSinceYear}</FieldError>
            </section>

            {editingId ? (
              <>
                <PersonMilestonesEditor
                  personId={editingId}
                  items={milestones}
                  onItemsChange={(next) => {
                    setMilestones(next);
                    syncCareerLists(editingId, { milestones: next });
                  }}
                  saving={saving}
                  run={run}
                />
                <PersonCredentialsEditor
                  personId={editingId}
                  items={credentials}
                  onItemsChange={(next) => {
                    setCredentials(next);
                    syncCareerLists(editingId, { credentials: next });
                  }}
                  saving={saving}
                  run={run}
                />
                <PersonCvEditor
                  personId={editingId}
                  cvPdfKey={cvPdfKey}
                  onCvKeyChange={(key) => {
                    setCvPdfKey(key);
                    syncCareerLists(editingId, { cvPdfKey: key });
                  }}
                  saving={saving}
                  run={run}
                  showError={showError}
                />
              </>
            ) : (
              <p className="mt-6 border-t border-line pt-6 text-sm text-muted">
                Guarda o perfil primeiro para adicionar o percurso.
              </p>
            )}
        </PeopleCareerGate>

            {editingId ? (
              <div className="mt-6">
                <EntityTranslationsPanel
                  entityType="person"
                  entityId={editingId}
                  disabled={dirty}
                  onDirtyChange={setTranslationDirty}
                  disabledReason={UNSAVED_PT_REASON}
                  fields={[
                    { field: "bio", ptValue: form.bio },
                    {
                      field: "titles",
                      ptValue: parsePersonTitles(form.titles).join("\n"),
                    },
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
              <Button type="submit" form="people-form" disabled={button.disabled}>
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
