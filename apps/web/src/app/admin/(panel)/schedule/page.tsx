"use client";

import { FormEvent, useEffect, useState } from "react";
import { authClient } from "@/lib/auth-client";
import { adminFetch } from "@/lib/admin-api";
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
  const [msg, setMsg] = useState("");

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
    setMsg("");
  }

  function startEdit(s: Slot) {
    setEditingId(s.id);
    setForm({
      day: s.day,
      startTime: s.startTime,
      endTime: s.endTime,
      modality: s.modality,
      modalityId: s.modalityId ?? "",
      level: s.level ?? "",
      sortOrder: String(s.sortOrder ?? 0),
      published: s.published ?? true,
    });
    setMsg("");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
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
    try {
      if (editingId) {
        await adminFetch(`/api/admin/schedule/${editingId}`, {
          method: "PUT",
          body: JSON.stringify(payload),
        });
        setMsg("Atualizado.");
      } else {
        await adminFetch("/api/admin/schedule", {
          method: "POST",
          body: JSON.stringify(payload),
        });
        setMsg("Criado.");
      }
      resetForm();
      await load();
    } catch (err) {
      setMsg(err instanceof Error ? `Erro: ${err.message}` : "Erro");
    }
  }

  async function remove(id: string) {
    if (!confirm("Apagar este horário?")) return;
    await adminFetch(`/api/admin/schedule/${id}`, { method: "DELETE" });
    if (editingId === id) resetForm();
    await load();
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
          <Button type="submit">{editingId ? "Guardar alterações" : "Adicionar"}</Button>
          {editingId && (
            <Button type="button" variant="outline" onClick={resetForm}>
              Cancelar
            </Button>
          )}
        </div>
        {msg && <p className="text-sm text-cream/85">{msg}</p>}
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
            </span>
            <div className="flex shrink-0 gap-2">
              <Button size="sm" variant="outline" onClick={() => startEdit(s)}>
                Editar
              </Button>
              <Button size="sm" variant="destructive" onClick={() => remove(s.id)}>
                Apagar
              </Button>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
