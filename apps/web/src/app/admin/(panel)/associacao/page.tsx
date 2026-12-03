"use client";

import { FormEvent, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { authClient } from "@/lib/auth-client";
import { adminFetch } from "@/lib/admin-api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { KrajeeFileInput } from "@/components/krajee-file-input";
import { parseNonNegativeInt } from "@vh/shared";
import { getPublicModules } from "@/lib/modules";
import {
  ASSOCIATION_CATEGORY_LABEL,
  type AssociationPost,
} from "@/lib/site-content";
import { mediaUrl } from "@/lib/utils";

const CATEGORIES = [
  "NOITE_TEMATICA",
  "EMENTA",
  "ATIVIDADE",
] as const;

const empty = {
  title: "",
  category: "NOITE_TEMATICA" as AssociationPost["category"],
  eventDate: "",
  eventTimeLabel: "",
  description: "",
  order: "0",
  published: true,
  whatsappReservationEnabled: false,
};

export default function AdminAssociacaoPage() {
  const router = useRouter();
  const { data: session } = authClient.useSession();
  const [enabled, setEnabled] = useState<boolean | null>(null);
  const [items, setItems] = useState<AssociationPost[]>([]);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState(empty);
  const [imageUrl, setImageUrl] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");

  useEffect(() => {
    getPublicModules()
      .then((m) => setEnabled(m.association))
      .catch(() => setEnabled(false));
  }, []);

  async function load() {
    setItems(await adminFetch<AssociationPost[]>("/api/admin/associacao"));
  }

  useEffect(() => {
    if (session && enabled) load().catch(console.error);
  }, [session, enabled]);

  function resetForm() {
    setEditingId(null);
    setForm(empty);
    setImageUrl(null);
    setMsg("");
  }

  function startEdit(item: AssociationPost) {
    setEditingId(item.id);
    setForm({
      title: item.title,
      category: item.category,
      eventDate: item.eventDate ? item.eventDate.slice(0, 10) : "",
      eventTimeLabel: item.eventTimeLabel ?? "",
      description: item.description ?? "",
      order: String(item.order ?? 0),
      published: item.published,
      whatsappReservationEnabled: item.whatsappReservationEnabled,
    });
    setImageUrl(item.imageUrl ?? null);
    setMsg("");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    const order = parseNonNegativeInt(form.order);
    if (!order.ok) {
      setMsg("Ordem inválida — usa um número inteiro igual ou superior a 0.");
      return;
    }
    setBusy(true);
    const payload = {
      title: form.title.trim(),
      category: form.category,
      eventDate: form.eventDate ? new Date(form.eventDate).toISOString() : null,
      eventTimeLabel: form.eventTimeLabel || null,
      description: form.description || null,
      imageUrl: imageUrl || null,
      order: order.value,
      published: form.published,
      whatsappReservationEnabled: form.whatsappReservationEnabled,
    };
    try {
      if (editingId) {
        await adminFetch(`/api/admin/associacao/${editingId}`, {
          method: "PUT",
          body: JSON.stringify(payload),
        });
        setMsg("Atualizado.");
      } else {
        await adminFetch("/api/admin/associacao", {
          method: "POST",
          body: JSON.stringify(payload),
        });
        setMsg("Criado.");
      }
      resetForm();
      await load();
    } catch (err) {
      setMsg(err instanceof Error ? `Erro: ${err.message}` : "Erro");
    } finally {
      setBusy(false);
    }
  }

  async function remove(id: string) {
    if (!confirm("Apagar esta publicação?")) return;
    try {
      await adminFetch(`/api/admin/associacao/${id}`, { method: "DELETE" });
      if (editingId === id) resetForm();
      setMsg("Apagado.");
      await load();
    } catch (err) {
      setMsg(err instanceof Error ? `Erro ao apagar: ${err.message}` : "Erro ao apagar.");
    }
  }

  if (enabled === null) {
    return <p className="text-muted">A carregar...</p>;
  }

  if (!enabled) {
    return (
      <div className="mx-auto max-w-xl space-y-4">
        <h1 className="font-display text-5xl">Associação</h1>
        <p className="text-muted">
          O módulo Associação está desactivado. Active-o em Módulos (Super Admin) para gerir
          noites e ementas.
        </p>
        <Button type="button" variant="secondary" onClick={() => router.push("/admin")}>
          Voltar ao painel
        </Button>
      </div>
    );
  }

  return (
    <div className="space-y-8">
      <div className="flex items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-5xl">Associação</h1>
          <p className="mt-2 text-sm text-muted">
            Noites temáticas, ementas e actividades. Horário e WhatsApp em Definições.
          </p>
        </div>
        {editingId && (
          <Button type="button" variant="secondary" onClick={resetForm}>
            Nova publicação
          </Button>
        )}
      </div>

      <form
        onSubmit={onSubmit}
        className="grid max-w-xl gap-3 border border-line bg-panel p-5 text-cream"
      >
        <p className="text-sm font-semibold text-muted">
          {editingId ? "A editar" : "Criar nova"}
        </p>
        <Label>Título</Label>
        <Input
          value={form.title}
          onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
          required
        />
        <Label>Categoria</Label>
        <select
          className="h-11 sm:h-9 rounded-md border border-line-strong bg-field px-3 text-sm text-cream focus-visible:border-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/60"
          value={form.category}
          onChange={(e) =>
            setForm((f) => ({
              ...f,
              category: e.target.value as AssociationPost["category"],
            }))
          }
        >
          {CATEGORIES.map((c) => (
            <option key={c} value={c}>
              {ASSOCIATION_CATEGORY_LABEL[c]}
            </option>
          ))}
        </select>
        <Label>Data (opcional)</Label>
        <Input
          type="date"
          value={form.eventDate}
          onChange={(e) => setForm((f) => ({ ...f, eventDate: e.target.value }))}
        />
        <Label>Hora (etiqueta, ex. 20h)</Label>
        <Input
          value={form.eventTimeLabel}
          onChange={(e) => setForm((f) => ({ ...f, eventTimeLabel: e.target.value }))}
          placeholder="20h"
        />
        <Label>Descrição</Label>
        <Textarea
          value={form.description}
          onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
          rows={4}
        />
        <KrajeeFileInput
          label="Cartaz / imagem"
          folder="associacao"
          value={imageUrl}
          onChange={setImageUrl}
          preview="wide"
        />
        <Label>Ordem</Label>
        <Input
          type="number"
          min={0}
          step={1}
          inputMode="numeric"
          value={form.order}
          onChange={(e) => setForm((f) => ({ ...f, order: e.target.value }))}
        />
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={form.whatsappReservationEnabled}
            onChange={(e) =>
              setForm((f) => ({ ...f, whatsappReservationEnabled: e.target.checked }))
            }
          />
          Mostrar botão Reservar / Confirmar no WhatsApp
        </label>
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={form.published}
            onChange={(e) => setForm((f) => ({ ...f, published: e.target.checked }))}
          />
          Publicado no site
        </label>
        <div className="flex gap-2">
          <Button type="submit" disabled={busy}>
            {busy ? "A guardar..." : editingId ? "Guardar alterações" : "Criar"}
          </Button>
          {editingId && (
            <Button type="button" variant="outline" onClick={resetForm}>
              Cancelar
            </Button>
          )}
        </div>
        {msg && <p className="text-sm text-cream/85">{msg}</p>}
      </form>

      <ul className="space-y-2">
        {items.map((item) => (
          <li
            key={item.id}
            className="flex items-center justify-between gap-4 border border-line bg-panel p-4 text-sm text-cream"
          >
            <div className="flex min-w-0 items-center gap-3">
              {mediaUrl(item.imageUrl) ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={mediaUrl(item.imageUrl)!}
                  alt=""
                  className="h-14 w-14 shrink-0 object-cover"
                />
              ) : null}
              <div className="min-w-0">
                <p className="font-medium">{item.title}</p>
                <p className="text-muted">
                  {ASSOCIATION_CATEGORY_LABEL[item.category]}
                  {item.eventTimeLabel ? ` · ${item.eventTimeLabel}` : ""}
                  {!item.published ? " · rascunho" : ""}
                </p>
              </div>
            </div>
            <div className="flex shrink-0 gap-2">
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
    </div>
  );
}
