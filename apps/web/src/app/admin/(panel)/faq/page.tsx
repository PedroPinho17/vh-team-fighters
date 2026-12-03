"use client";

import { FormEvent, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { authClient } from "@/lib/auth-client";
import { adminFetch } from "@/lib/admin-api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { parseNonNegativeInt } from "@vh/shared";
import { getPublicModules } from "@/lib/modules";
import type { FaqItem } from "@/lib/site-content";

const empty = {
  question: "",
  answer: "",
  category: "",
  order: "0",
  published: true,
};

export default function AdminFaqPage() {
  const router = useRouter();
  const { data: session } = authClient.useSession();
  const [enabled, setEnabled] = useState<boolean | null>(null);
  const [items, setItems] = useState<FaqItem[]>([]);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState(empty);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");

  useEffect(() => {
    getPublicModules()
      .then((m) => setEnabled(m.faq))
      .catch(() => setEnabled(false));
  }, []);

  async function load() {
    setItems(await adminFetch<FaqItem[]>("/api/admin/faq"));
  }

  useEffect(() => {
    if (session && enabled) load().catch(console.error);
  }, [session, enabled]);

  function resetForm() {
    setEditingId(null);
    setForm(empty);
    setMsg("");
  }

  function startEdit(item: FaqItem) {
    setEditingId(item.id);
    setForm({
      question: item.question,
      answer: item.answer,
      category: item.category ?? "",
      order: String(item.order ?? 0),
      published: item.published,
    });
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
      question: form.question.trim(),
      answer: form.answer.trim(),
      category: form.category || null,
      order: order.value,
      published: form.published,
    };
    try {
      if (editingId) {
        await adminFetch(`/api/admin/faq/${editingId}`, {
          method: "PUT",
          body: JSON.stringify(payload),
        });
        setMsg("Atualizado.");
      } else {
        await adminFetch("/api/admin/faq", {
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
    if (!confirm("Apagar esta pergunta?")) return;
    try {
      await adminFetch(`/api/admin/faq/${id}`, { method: "DELETE" });
      if (editingId === id) resetForm();
      setMsg("Apagado.");
      await load();
    } catch (err) {
      setMsg(err instanceof Error ? `Erro ao apagar: ${err.message}` : "Erro ao apagar.");
    }
  }

  if (enabled === null) {
    return <p className="text-cream/60">A carregar...</p>;
  }

  if (!enabled) {
    return (
      <div className="mx-auto max-w-xl space-y-4">
        <h1 className="font-display text-5xl">FAQ</h1>
        <p className="text-cream/60">
          O módulo FAQ está desactivado. Active-o em Módulos (Super Admin) para gerir perguntas.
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
        <h1 className="font-display text-5xl">FAQ</h1>
        {editingId && (
          <Button type="button" variant="secondary" onClick={resetForm}>
            Nova pergunta
          </Button>
        )}
      </div>

      <form
        onSubmit={onSubmit}
        className="grid max-w-xl gap-3 border border-ink/10 bg-white p-5 text-ink"
      >
        <p className="text-sm font-semibold text-ink/60">
          {editingId ? "A editar" : "Criar nova"}
        </p>
        <Label>Pergunta</Label>
        <Input
          value={form.question}
          onChange={(e) => setForm((f) => ({ ...f, question: e.target.value }))}
          required
        />
        <Label>Resposta</Label>
        <Textarea
          value={form.answer}
          onChange={(e) => setForm((f) => ({ ...f, answer: e.target.value }))}
          rows={4}
          required
        />
        <Label>Categoria</Label>
        <Input
          value={form.category}
          onChange={(e) => setForm((f) => ({ ...f, category: e.target.value }))}
          placeholder="Treinos, Inscrições…"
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
        {msg && <p className="text-sm text-ink/70">{msg}</p>}
      </form>

      <ul className="space-y-2">
        {items.map((item) => (
          <li
            key={item.id}
            className="flex items-start justify-between gap-4 border border-ink/10 bg-white p-4 text-sm text-ink"
          >
            <div className="min-w-0">
              <p className="font-medium">{item.question}</p>
              <p className="mt-1 line-clamp-2 text-ink/55">{item.answer}</p>
              <p className="mt-1 text-xs text-ink/40">
                {item.category || "Sem categoria"} · ordem {item.order}
                {!item.published ? " · rascunho" : ""}
              </p>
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
