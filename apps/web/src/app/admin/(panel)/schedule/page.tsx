"use client";

import { AdminToast } from "@/components/admin/admin-toast";
import { useAdminSave } from "@/hooks/use-admin-save";
import { useDirtyState, useUnsavedChangesWarning } from "@/hooks/use-unsaved-changes";
import { ADMIN_DISCARD_CONFIRM, saveButtonState } from "@/lib/admin-feedback";
import { buildDeleteConfirm, scheduleSlotLabel } from "@/lib/admin-delete";
import { ADMIN_AREA_TAGS } from "@/lib/cache-tags";
import { FormEvent, useEffect, useState } from "react";
import { authClient } from "@/lib/auth-client";
import { adminFetch } from "@/lib/admin-api";
import { confirm, confirmDanger } from "@/lib/admin-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { dayLabels } from "@/lib/utils";
import type { Modality } from "@/lib/site-content";

type Slot = {
  id: string;
  day: string;
  startTime: string;
  endTime: string;
  modality: string;
  modalityId?: string | null;
  level?: string | null;
  note?: string | null;
  sortOrder?: number;
  published?: boolean;
};

const empty = {
  day: "MONDAY",
  startTime: "19:00",
  endTime: "20:30",
  modality: "",
  modalityId: "",
  level: "",
  sortOrder: "0",
  published: true,
};

export default function AdminSchedulePage() {
  const { data: session } = authClient.useSession();
  const [slots, setSlots] = useState<Slot[]>([]);
  const [modalities, setModalities] = useState<Modality[]>([]);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState(empty);
  const { toast, dismiss, saving, run } = useAdminSave();
  const { dirty, markClean } = useDirtyState(form);
  useUnsavedChangesWarning(dirty, saving);
  const button = saveButtonState({
    saving,
    dirty,
    idleLabel: editingId ? "Guardar alterações" : "Adicionar",
  });

  async function load() {
    const [nextSlots, nextModalities] = await Promise.all([
      adminFetch<Slot[]>("/api/admin/schedule"),
      adminFetch<Modality[]>("/api/admin/modalities"),
    ]);
    setSlots(nextSlots);
    setModalities(nextModalities);
  }

  useEffect(() => {
    if (session) load().catch(console.error);
  }, [session]);

  function resetForm() {
    setEditingId(null);
    setForm(empty);
    markClean(empty);
  }

  async function startEdit(s: Slot) {
    if (dirty && !(await confirm({ text: ADMIN_DISCARD_CONFIRM }))) return;
    const next = {
      day: s.day,
      startTime: s.startTime,
      endTime: s.endTime,
      modality: s.modality,
      modalityId: s.modalityId ?? "",
      level: s.level ?? "",
      sortOrder: String(s.sortOrder ?? 0),
      published: s.published ?? true,
    };
    setEditingId(s.id);
    setForm(next);
    markClean(next);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!dirty || saving) return;
    const payload = {
      day: form.day,
      startTime: form.startTime,
      endTime: form.endTime,
      modality: form.modality,
      modalityId: form.modalityId || null,
      level: form.level || null,
      sortOrder: Number(form.sortOrder) || 0,
      published: form.published,
    };
    const ok = await run(
      () =>
        editingId
          ? adminFetch(`/api/admin/schedule/${editingId}`, {
              method: "PUT",
              body: JSON.stringify(payload),
            })
          : adminFetch("/api/admin/schedule", {
              method: "POST",
              body: JSON.stringify(payload),
            }),
      { tags: ADMIN_AREA_TAGS.schedule },
    );
    if (ok) {
      resetForm();
      await load().catch(console.error);
    }
  }

  async function remove(id: string, label: string) {
    if (!(await confirmDanger({ text: buildDeleteConfirm(label, "este horário") }))) return;
    const ok = await run(() => adminFetch(`/api/admin/schedule/${id}`, { method: "DELETE" }), {
      tags: ADMIN_AREA_TAGS.schedule,
      kind: "delete",
    });
    if (ok) {
      if (editingId === id) resetForm();
      await load().catch(console.error);
    }
  }

  return (
    <div className="space-y-8">
      <div className="flex items-end justify-between gap-4">
        <h1 className="font-display text-5xl">Horários</h1>
        {editingId && (
          <Button type="button" variant="secondary" onClick={resetForm}>
            Novo horário
          </Button>
        )}
      </div>

      <form onSubmit={onSubmit} className="grid max-w-xl gap-3 border border-line bg-panel text-cream p-5">
        <p className="text-sm font-semibold text-muted">
          {editingId ? "A editar" : "Criar novo"}
        </p>
        <Label>Dia</Label>
        <select
          className="h-11 rounded-md border border-line-strong bg-field px-3 text-sm text-cream focus-visible:border-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/60"
          value={form.day}
          onChange={(e) => setForm((f) => ({ ...f, day: e.target.value }))}
        >
          {Object.entries(dayLabels).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
        <Label>Início</Label>
        <Input
          value={form.startTime}
          onChange={(e) => setForm((f) => ({ ...f, startTime: e.target.value }))}
          placeholder="19:00"
          required
        />
        <Label>Fim</Label>
        <Input
          value={form.endTime}
          onChange={(e) => setForm((f) => ({ ...f, endTime: e.target.value }))}
          placeholder="20:30"
          required
        />
        <Label>Modalidade</Label>
        <select
          className="h-11 rounded-md border border-line-strong bg-field px-3 text-sm text-cream focus-visible:border-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/60"
          value={form.modalityId}
          onChange={(e) => {
            const modalityId = e.target.value;
            const picked = modalities.find((m) => m.id === modalityId);
            setForm((f) => ({
              ...f,
              modalityId,
              modality: picked?.name ?? f.modality,
            }));
          }}
        >
          <option value="">Texto livre</option>
          {modalities.map((m) => (
            <option key={m.id} value={m.id}>
              {m.name}
            </option>
          ))}
        </select>
        <Input
          value={form.modality}
          onChange={(e) =>
            setForm((f) => ({ ...f, modality: e.target.value, modalityId: "" }))
          }
          placeholder="Nome apresentado no horário"
          required
        />
        <Label>Nível</Label>
        <Input
          value={form.level}
          onChange={(e) => setForm((f) => ({ ...f, level: e.target.value }))}
        />
        <Label>Ordem</Label>
        <Input
          type="number"
          value={form.sortOrder}
          onChange={(e) => setForm((f) => ({ ...f, sortOrder: e.target.value }))}
        />
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={form.published}
            onChange={(e) => setForm((f) => ({ ...f, published: e.target.checked }))}
          />
          Publicado no site
        </label>
        <div className="flex gap-2">
          <Button type="submit" disabled={button.disabled}>
            {button.label}
          </Button>
          {editingId && (
            <Button type="button" variant="outline" onClick={resetForm}>
              Cancelar
            </Button>
          )}
        </div>
      </form>

      <ul className="space-y-2">
        {slots.map((s) => (
          <li
            key={s.id}
            className="flex items-center justify-between gap-4 border border-line bg-panel text-cream p-4"
          >
            <span>
              {dayLabels[s.day] ?? s.day} · {s.startTime}-{s.endTime} · {s.modality}
              {s.level ? ` · ${s.level}` : ""}
              {s.published === false && <span className="ml-2 text-xs text-muted">rascunho</span>}
            </span>
            <div className="flex shrink-0 gap-2">
              <Button size="sm" variant="outline" onClick={() => startEdit(s)}>
                Editar
              </Button>
              <Button size="sm" variant="destructive" onClick={() => remove(s.id, scheduleSlotLabel(s, dayLabels))}>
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
