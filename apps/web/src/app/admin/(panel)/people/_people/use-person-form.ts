"use client";

import { FormEvent, useEffect, useState } from "react";
import { adminFetch } from "@/lib/admin-api";
import { confirm } from "@/lib/admin-dialog";
import { nextListOrder } from "@/lib/next-list-order";
import { useAdminEditQuery, scrollToTranslationsSection } from "@/hooks/use-admin-edit-query";
import { saveAndTranslate } from "@/lib/save-and-translate";
import { useDirtyState, useUnsavedChangesWarning } from "@/hooks/use-unsaved-changes";
import { clearAdminFormDraft, useAdminFormDraft } from "@/hooks/use-admin-form-draft";
import { readAdminFormDraft } from "@/lib/admin-form-draft";
import { ADMIN_DISCARD_CONFIRM, saveButtonState } from "@/lib/admin-feedback";
import { ADMIN_AREA_TAGS } from "@/lib/cache-tags";
import { focusFirstInvalidField, normalizeTextInput } from "@/lib/form-ux";
import {
  isPeopleCoachRole,
  maxCareerYear,
  parseOptionalNumber,
  parsePersonTitles,
  resolvePrimaryModalityId,
  togglePersonModalityId,
  type PersonCredential,
  type PersonMilestone,
} from "@/lib/people-form";
import type { Person } from "./types";
import { CONSENT_REQUIRED, PRIMARY_REQUIRED, emptyForm, personFormFrom } from "./utils";
import type { PeopleData } from "./use-people-data";

/** Create / edit form of a person: fields, career lists, draft, save and «Guardar e traduzir». */
export function usePersonForm(base: PeopleData) {
  const {
    userId,
    refreshTranslationSummary,
    people,
    setPeople,
    modalities,
    saving,
    run,
    showError,
    showSuccess,
    loading,
    runLoad,
    load,
  } = base;
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState(() => emptyForm());
  const [photoKey, setPhotoKey] = useState<string | null>(null);
  const [cvPdfKey, setCvPdfKey] = useState<string | null>(null);
  const [milestones, setMilestones] = useState<PersonMilestone[]>([]);
  const [credentials, setCredentials] = useState<PersonCredential[]>([]);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [translating, setTranslating] = useState(false);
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

  return {
    modalOpen,
    setModalOpen,
    editingId,
    setEditingId,
    form,
    setForm,
    photoKey,
    setPhotoKey,
    cvPdfKey,
    setCvPdfKey,
    milestones,
    setMilestones,
    credentials,
    setCredentials,
    fieldErrors,
    setFieldErrors,
    translating,
    setTranslating,
    dirty,
    markClean,
    translationDirty,
    setTranslationDirty,
    button,
    selectedModalities,
    buildPersonPayload,
    onSaveAndTranslate,
    resetForm,
    openNew,
    closeModal,
    startEdit,
    syncCareerLists,
    applyModalityIds,
    toggleModality,
    onSubmit,
  };
}
