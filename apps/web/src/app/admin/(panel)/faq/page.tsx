"use client";

import { AdminToast } from "@/components/admin/admin-toast";
import {
  EntityTranslationsPanel,
  UNSAVED_PT_REASON,
} from "@/components/admin/entity-translations-panel";
import { useAdminSave } from "@/hooks/use-admin-save";
import { useDirtyState, useUnsavedChangesWarning } from "@/hooks/use-unsaved-changes";
import { ADMIN_DISCARD_CONFIRM, saveButtonState } from "@/lib/admin-feedback";
import { buildDeleteConfirm } from "@/lib/admin-delete";
import { ADMIN_AREA_TAGS } from "@/lib/cache-tags";
import { FormEvent, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { authClient } from "@/lib/auth-client";
import { adminFetch } from "@/lib/admin-api";
import { confirm, confirmDanger } from "@/lib/admin-dialog";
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
  const { toast, dismiss, showError, saving, run } = useAdminSave();
  const { dirty, markClean } = useDirtyState(form);
  // Unsaved text in a translation tab counts as unsaved work too.
  const [translationDirty, setTranslationDirty] = useState(false);
  useUnsavedChangesWarning(dirty || translationDirty, saving);
  const button = saveButtonState({
    saving,
    dirty,
    idleLabel: editingId ? "Guardar alterações" : "Adicionar",
  });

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
    markClean(empty);
  }

  async function startEdit(item: FaqItem) {
    if ((dirty || translationDirty) && !(await confirm({ text: ADMIN_DISCARD_CONFIRM }))) return;
    const next = {
      question: item.question,
      answer: item.answer,
      category: item.category ?? "",
      order: String(item.order ?? 0),
      published: item.published,
    };
    setEditingId(item.id);
    setForm(next);
    markClean(next);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (!dirty || saving) return;
    const order = parseNonNegativeInt(form.order);
    if (!order.ok) {
      showError("Ordem inválida — usa um número inteiro igual ou superior a 0.");
      return;
    }
    const payload = {
      question: form.question.trim(),
      answer: form.answer.trim(),
      category: form.category || null,
      order: order.value,
      published: form.published,
    };
    const ok = await run(
      () =>
        editingId
          ? adminFetch(`/api/admin/faq/${editingId}`, {
              method: "PUT",
              body: JSON.stringify(payload),
            })
          : adminFetch("/api/admin/faq", {
              method: "POST",
              body: JSON.stringify(payload),
            }),
      { tags: ADMIN_AREA_TAGS.faq },
    );
    if (ok) {
      resetForm();
      await load().catch(console.error);
    }
  }

  async function remove(id: string, label: string) {
    if (!(await confirmDanger({ text: buildDeleteConfirm(label, "esta pergunta") }))) return;
    const ok = await run(() => adminFetch(`/api/admin/faq/${id}`, { method: "DELETE" }), {
      tags: ADMIN_AREA_TAGS.faq,
      kind: "delete",
    });
    if (ok) {
      if (editingId === id) resetForm();
      await load().catch(console.error);
    }
  }

  if (enabled === null) {
    return <p className="text-muted">A carregar...</p>;
  }

  if (!enabled) {
    return (
      <div className="mx-auto max-w-xl space-y-4">
        <h1 className="font-display text-5xl">FAQ</h1>
        <p className="text-muted">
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
        className="grid max-w-xl gap-3 border border-line bg-panel p-5 text-cream"
      >
        <p className="text-sm font-semibold text-muted">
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
      {editingId && (
        <EntityTranslationsPanel
          entityType="faq_item"
          entityId={editingId}
          disabled={dirty}
          onDirtyChange={setTranslationDirty}
          disabledReason={UNSAVED_PT_REASON}
          fields={[
            { field: "question", ptValue: form.question },
            { field: "answer", ptValue: form.answer },
            { field: "category", ptValue: form.category },
          ]}
        />
      )}

      <ul className="space-y-2">
        {items.map((item) => (
          <li
            key={item.id}
            className="flex items-start justify-between gap-4 border border-line bg-panel p-4 text-sm text-cream"
          >
            <div className="min-w-0">
              <p className="font-medium">{item.question}</p>
              <p className="mt-1 line-clamp-2 text-muted">{item.answer}</p>
              <p className="mt-1 text-xs text-muted">
                {item.category || "Sem categoria"} · ordem {item.order}
                {!item.published ? " · rascunho" : ""}
              </p>
            </div>
            <div className="flex shrink-0 gap-2">
              <Button size="sm" variant="outline" onClick={() => startEdit(item)}>
                Editar
              </Button>
              <Button size="sm" variant="destructive" onClick={() => remove(item.id, item.question)}>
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
