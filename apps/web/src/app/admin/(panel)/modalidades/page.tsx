"use client";

import { FormEvent, useEffect, useState } from "react";
import { authClient } from "@/lib/auth-client";
import { adminFetch } from "@/lib/admin-api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { KrajeeFileInput } from "@/components/krajee-file-input";
import { parseNonNegativeInt, SLUG_PATTERN, slugify } from "@vh/shared";
import { mediaUrl } from "@/lib/utils";
import type { Modality } from "@/lib/site-content";

/** HTML pattern attribute (anchored by the browser) mirroring SLUG_PATTERN / the API DTO. */
const SLUG_INPUT_PATTERN = SLUG_PATTERN.source.replace(/^\^/, "").replace(/\$$/, "");

const empty = {
  name: "",
  slug: "",
  shortDescription: "",
  description: "",
  order: "0",
  published: true,
};

export default function AdminModalidadesPage() {
  const { data: session } = authClient.useSession();
  const [items, setItems] = useState<Modality[]>([]);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState(empty);
  const [imageUrl, setImageUrl] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");

  async function load() {
    setItems(await adminFetch<Modality[]>("/api/admin/modalities"));
  }

  useEffect(() => {
    if (session) load().catch(console.error);
  }, [session]);

  function resetForm() {
    setEditingId(null);
    setForm(empty);
    setImageUrl(null);
    setMsg("");
  }

  function startEdit(item: Modality) {
    setEditingId(item.id);
    setForm({
      name: item.name,
      slug: item.slug,
      shortDescription: item.shortDescription ?? "",
      description: item.description ?? "",
      order: String(item.order ?? 0),
      published: item.published,
    });
    setImageUrl(item.imageUrl ?? null);
    setMsg("");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    const slug = form.slug.trim() || slugify(form.name);
    if (!SLUG_PATTERN.test(slug)) {
      setMsg(
        "Slug inválido — usa letras minúsculas, números e hífens (ex.: muay-thai), sem acentos nem espaços.",
      );
      return;
    }
    const order = parseNonNegativeInt(form.order);
    if (!order.ok) {
      setMsg("Ordem inválida — usa um número inteiro igual ou superior a 0.");
      return;
    }
    setBusy(true);
    const payload = {
      name: form.name.trim(),
      slug,
      shortDescription: form.shortDescription || null,
      description: form.description || null,
      imageUrl: imageUrl || null,
      order: order.value,
      published: form.published,
    };
    try {
      if (editingId) {
        await adminFetch(`/api/admin/modalities/${editingId}`, {
          method: "PUT",
          body: JSON.stringify(payload),
        });
        setMsg("Atualizado.");
      } else {
        await adminFetch("/api/admin/modalities", {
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
    if (!confirm("Apagar esta modalidade?")) return;
    try {
      await adminFetch(`/api/admin/modalities/${id}`, { method: "DELETE" });
      if (editingId === id) resetForm();
      setMsg("Apagado.");
      await load();
    } catch (err) {
      setMsg(err instanceof Error ? `Erro ao apagar: ${err.message}` : "Erro ao apagar.");
    }
  }

  return (
    <div className="space-y-8">
      <div className="flex items-end justify-between gap-4">
        <h1 className="font-display text-5xl">Modalidades</h1>
        {editingId && (
          <Button type="button" variant="secondary" onClick={resetForm}>
            Nova modalidade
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
        <Label>Nome</Label>
        <Input
          value={form.name}
          onChange={(e) => {
            const name = e.target.value;
            setForm((f) => ({
              ...f,
              name,
              slug: editingId ? f.slug : slugify(name),
            }));
          }}
          required
        />
        <Label>Slug (endereço)</Label>
        <Input
          value={form.slug}
          onChange={(e) => setForm((f) => ({ ...f, slug: e.target.value.toLowerCase() }))}
          pattern={SLUG_INPUT_PATTERN}
          title="Letras minúsculas, números e hífens (ex.: muay-thai)."
          maxLength={100}
          required
        />
        <p className="-mt-1 text-xs text-ink/50">
          Gerado a partir do nome. Só letras minúsculas, números e hífens (ex.: muay-thai).
        </p>
        <Label>Descrição curta</Label>
        <Input
          value={form.shortDescription}
          onChange={(e) => setForm((f) => ({ ...f, shortDescription: e.target.value }))}
        />
        <Label>Descrição</Label>
        <Textarea
          value={form.description}
          onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
          rows={4}
        />
        <KrajeeFileInput
          label="Imagem"
          folder="modalities"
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
            className="flex items-center justify-between gap-4 border border-ink/10 bg-white p-4 text-sm text-ink"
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
                <p className="font-medium">{item.name}</p>
                <p className="text-ink/50">
                  /{item.slug} · ordem {item.order}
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
