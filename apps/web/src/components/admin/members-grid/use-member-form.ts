"use client";

import { type FormEvent, useRef, useState } from "react";
import { adminFetch } from "@/lib/admin-api";
import { confirm } from "@/lib/admin-dialog";
import { useDirtyState, useUnsavedChangesWarning } from "@/hooks/use-unsaved-changes";
import { clearAdminFormDraft, useAdminFormDraft } from "@/hooks/use-admin-form-draft";
import { ADMIN_DISCARD_CONFIRM } from "@/lib/admin-feedback";
import { focusFirstInvalidField } from "@/lib/form-ux";
import { routeApiErrors } from "@/hooks/use-field-errors";
import type { MemberListItem } from "@/lib/billing";
import { type MembersGridMode, savedMessage } from "@/lib/members-list";
import type { MemberDetail, MemberForm } from "./types";
import {
  statusChangeConfirmText,
  validateMemberForm,
  MEMBER_API_FIELDS,
  emptyForm,
  memberToForm,
  buildMemberBody,
} from "./utils";
import type { FieldErrors } from "./use-members-grid";

/** Create / edit form of an athlete / member (new athletes use NewAthleteModal). */
export function useMemberForm({
  mode,
  membershipEnabled,
  paymentsEnabled,
  withPlans,
  busy,
  setBusy,
  setMsg,
  setNotice,
  setNewAthleteOpen,
  memberErrors,
  refreshList,
  highlightMember,
  detailId,
  reloadDrawer,
  showError,
}: {
  mode: MembersGridMode;
  membershipEnabled: boolean;
  paymentsEnabled: boolean;
  withPlans: boolean;
  busy: boolean;
  setBusy: (busy: boolean) => void;
  setMsg: (msg: string) => void;
  setNotice: (notice: string) => void;
  setNewAthleteOpen: (open: boolean) => void;
  memberErrors: FieldErrors;
  refreshList: (targetPage?: number) => Promise<void>;
  highlightMember: (id: string, created: boolean) => Promise<void>;
  detailId: string | null;
  reloadDrawer: (id: string) => Promise<void>;
  showError: (message: string) => void;
}) {
  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<MemberForm>(() => emptyForm(mode));
  const formRef = useRef<HTMLFormElement>(null);
  /** Change one field and drop its error. */
  const setField = (name: string, patch: Partial<MemberForm>) => {
    memberErrors.clear(name);
    setForm((f) => ({ ...f, ...patch }));
  };
  /** Member being edited (for its current plans, which may since have been deactivated). */
  const [editingDetail, setEditingDetail] = useState<MemberDetail | null>(null);
  const { dirty: memberFormDirty, markClean: markMemberFormClean } = useDirtyState(form);
  useUnsavedChangesWarning(memberFormDirty && formOpen, busy);
  useAdminFormDraft({
    screen: mode === "athlete" ? "members-athlete" : "members-member",
    draftId: formOpen ? (editingId ?? "new") : null,
    value: form,
    dirty: memberFormDirty,
    onRestore: (draft) => setForm(draft),
  });

  async function closeMemberForm() {
    if (memberFormDirty && !(await confirm({ text: ADMIN_DISCARD_CONFIRM }))) return;
    const screen = mode === "athlete" ? "members-athlete" : "members-member";
    clearAdminFormDraft(screen, editingId ?? "new");
    setFormOpen(false);
    setEditingId(null);
    setEditingDetail(null);
  }

  function openCreate() {
    if (mode === "athlete") {
      setMsg("");
      setNewAthleteOpen(true);
      return;
    }
    const next = emptyForm(mode);
    setEditingId(null);
    setEditingDetail(null);
    setForm(next);
    markMemberFormClean(next);
    memberErrors.reset();
    setFormOpen(true);
    setMsg("");
  }

  async function openEdit(m: MemberListItem) {
    if (formOpen && memberFormDirty && !(await confirm({ text: ADMIN_DISCARD_CONFIRM }))) return;
    setEditingId(m.id);
    adminFetch<MemberDetail>(`/api/admin/members/${m.id}`)
      .then((d) => {
        const next = memberToForm(d);
        setEditingDetail(d);
        setForm(next);
        markMemberFormClean(next);
        memberErrors.reset();
        setFormOpen(true);
        setMsg("");
      })
      .catch((err) => showError(err instanceof Error ? err.message : "Erro"));
  }

  async function submitForm(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const formEl = e.currentTarget;
    setMsg("");
    if (memberErrors.show(validateMemberForm(form, { mode, membershipEnabled }), formEl)) return;
    if (!formEl.checkValidity()) {
      requestAnimationFrame(() => focusFirstInvalidField(formEl));
      return;
    }
    if (editingId && editingDetail) {
      const warning = statusChangeConfirmText(editingDetail.status, form.status, form.isAthlete);
      if (warning && !(await confirm({ title: "Alterar o estado?", text: warning, confirmText: "Confirmar" }))) {
        return;
      }
    }
    setBusy(true);
    setMsg("");
    setNotice("");
    try {
      const body = buildMemberBody(form, { paymentsEnabled, withPlans });
      const fullName = String(body.fullName);
      const draftScreen = mode === "athlete" ? "members-athlete" : "members-member";
      if (editingId) {
        const id = editingId;
        await adminFetch(`/api/admin/members/${id}`, {
          method: "PATCH",
          body: JSON.stringify(body),
        });
        setNotice(savedMessage(mode, "updated", fullName));
        clearAdminFormDraft(draftScreen, id);
        markMemberFormClean(form);
        setFormOpen(false);
        setEditingId(null);
        setEditingDetail(null);
        await Promise.all([refreshList(), highlightMember(id, false)]);
      } else {
        const created = await adminFetch<{ id: string }>("/api/admin/members", {
          method: "POST",
          body: JSON.stringify(body),
        });
        setNotice(savedMessage(mode, "created", fullName));
        clearAdminFormDraft(draftScreen, "new");
        markMemberFormClean(form);
        setFormOpen(false);
        setEditingId(null);
        setEditingDetail(null);
        // Back to the first page; the new record is pinned there even if, sorted by
        // name or filtered, it would live elsewhere.
        await Promise.all([refreshList(1), highlightMember(created.id, true)]);
      }
      if (detailId) await reloadDrawer(detailId);
    } catch (err) {
      const routed = routeApiErrors(err, MEMBER_API_FIELDS, "Erro ao guardar.");
      memberErrors.show(routed.fields, formRef.current);
      setMsg(routed.form);
    } finally {
      setBusy(false);
    }
  }

  return {
    formOpen,
    editingId,
    form,
    setForm,
    formRef,
    setField,
    editingDetail,
    closeMemberForm,
    openCreate,
    openEdit,
    submitForm,
  };
}
