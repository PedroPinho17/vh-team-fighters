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
import { getPublicModules } from "@/lib/modules";
import { isAdminOrAbove, normalizeRole } from "@/lib/roles";
import { SPONSOR_TIER_LABEL, type PublicSponsor } from "@/lib/site-content";
import { mediaUrl } from "@/lib/utils";

type SponsorAdmin = PublicSponsor & {
  active?: boolean;
  amountCents?: number | null;
  counterpartNotes?: string | null;
  startsAt?: string | null;
  endsAt?: string | null;
};

const TIERS: PublicSponsor["tier"][] = ["OURO", "PRATA", "BRONZE"];

const empty = {
  name: "",
  websiteUrl: "",
  tier: "OURO" as PublicSponsor["tier"],
  order: "0",
  active: true,
  amountEuros: "",
  counterpartNotes: "",
  startsAt: "",
  endsAt: "",
};

function eurosToCents(value: string): number | null {
  const trimmed = value.trim().replace(",", ".");
  if (!trimmed) return null;
  const n = Number(trimmed);
  if (!Number.isFinite(n)) return null;
  return Math.round(n * 100);
}

function centsToEuros(cents?: number | null): string {
  if (cents == null) return "";
  return (cents / 100).toFixed(2);
}

export default function AdminPatrocinadoresPage() {
  const router = useRouter();
  const { data: session } = authClient.useSession();
  const role = normalizeRole((session?.user as { role?: string } | undefined)?.role);
  const canManageInternal = isAdminOrAbove(role);
  const [enabled, setEnabled] = useState<boolean | null>(null);
  const [items, setItems] = useState<SponsorAdmin[]>([]);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState(empty);
  const [logoUrl, setLogoUrl] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");

  useEffect(() => {
    getPublicModules()
      .then((m) => setEnabled(m.sponsors))
      .catch(() => setEnabled(false));
  }, []);

  async function load() {
    setItems(await adminFetch<SponsorAdmin[]>("/api/admin/sponsors"));
  }

  useEffect(() => {
    if (session && enabled) load().catch(console.error);
  }, [session, enabled]);

  function resetForm() {
    setEditingId(null);
    setForm(empty);
    setLogoUrl(null);
    setMsg("");
  }

  function startEdit(item: SponsorAdmin) {
    setEditingId(item.id);
    setForm({
      name: item.name,
      websiteUrl: item.websiteUrl ?? "",
      tier: item.tier,
      order: String(item.order ?? 0),
      active: item.active ?? true,
      amountEuros: centsToEuros(item.amountCents),
      counterpartNotes: item.counterpartNotes ?? "",
      startsAt: item.startsAt ? item.startsAt.slice(0, 10) : "",
      endsAt: item.endsAt ? item.endsAt.slice(0, 10) : "",
    });
    setLogoUrl(item.logoUrl ?? null);
    setMsg("");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (!logoUrl) {
      setMsg("Escolhe um logótipo.");
      return;
    }
    setBusy(true);
    const payload: Record<string, unknown> = {
      name: form.name.trim(),
      logoUrl,
      websiteUrl: form.websiteUrl || null,
      tier: form.tier,
      order: Number(form.order) || 0,
      active: form.active,
    };
    if (canManageInternal) {
      payload.amountCents = eurosToCents(form.amountEuros);
      payload.counterpartNotes = form.counterpartNotes || null;
      payload.startsAt = form.startsAt ? new Date(form.startsAt).toISOString() : null;
      payload.endsAt = form.endsAt ? new Date(form.endsAt).toISOString() : null;
    }
    try {
      if (editingId) {
        await adminFetch(`/api/admin/sponsors/${editingId}`, {
          method: "PUT",
          body: JSON.stringify(payload),
        });
        setMsg("Atualizado.");
      } else {
        await adminFetch("/api/admin/sponsors", {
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
    if (!canManageInternal) return;
    if (!confirm("Apagar este patrocinador?")) return;
    await adminFetch(`/api/admin/sponsors/${id}`, { method: "DELETE" });
    if (editingId === id) resetForm();
    await load();
  }

  if (enabled === null) {
    return <p className="text-cream/60">A carregar...</p>;
  }

  if (!enabled) {
    return (
      <div className="mx-auto max-w-xl space-y-4">
        <h1 className="font-display text-5xl">Patrocinadores</h1>
        <p className="text-cream/60">
          O módulo Patrocinadores está desactivado. Active-o em Módulos (Super Admin) para gerir
          parceiros.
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
          <h1 className="font-display text-5xl">Patrocinadores</h1>
          <p className="mt-2 text-sm text-cream/50">
            {canManageInternal
              ? "Campos públicos e internos (valor, contrapartidas, datas)."
              : "Editores só gerem campos públicos. Campos financeiros estão ocultos."}
          </p>
        </div>
        {editingId && (
          <Button type="button" variant="secondary" onClick={resetForm}>
            Novo patrocinador
          </Button>
        )}
      </div>

      <form
        onSubmit={onSubmit}
        className="grid max-w-xl gap-3 border border-ink/10 bg-white p-5 text-ink"
      >
        <p className="text-sm font-semibold text-ink/60">
          {editingId ? "A editar" : "Criar novo"}
        </p>
        <Label>Nome</Label>
        <Input
          value={form.name}
          onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
          required
        />
        <KrajeeFileInput
          label="Logótipo"
          folder="sponsors"
          value={logoUrl}
          onChange={setLogoUrl}
          optional={false}
          preview="square"
        />
        <Label>Website (opcional)</Label>
        <Input
          value={form.websiteUrl}
          onChange={(e) => setForm((f) => ({ ...f, websiteUrl: e.target.value }))}
          placeholder="https://"
        />
        <Label>Nível</Label>
        <select
          className="h-10 rounded-md border border-ink/15 bg-white px-3 text-sm"
          value={form.tier}
          onChange={(e) =>
            setForm((f) => ({ ...f, tier: e.target.value as PublicSponsor["tier"] }))
          }
        >
          {TIERS.map((t) => (
            <option key={t} value={t}>
              {SPONSOR_TIER_LABEL[t]}
            </option>
          ))}
        </select>
        <Label>Ordem</Label>
        <Input
          type="number"
          value={form.order}
          onChange={(e) => setForm((f) => ({ ...f, order: e.target.value }))}
        />
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={form.active}
            onChange={(e) => setForm((f) => ({ ...f, active: e.target.checked }))}
          />
          Activo no site
        </label>

        {canManageInternal && (
          <div className="mt-2 space-y-3 border-t border-ink/10 pt-4">
            <p className="text-xs font-semibold uppercase tracking-widest text-ink/45">
              Interno (só Admin)
            </p>
            <Label>Valor (€)</Label>
            <Input
              value={form.amountEuros}
              onChange={(e) => setForm((f) => ({ ...f, amountEuros: e.target.value }))}
              placeholder="0.00"
              inputMode="decimal"
            />
            <Label>Contrapartidas / Notas</Label>
            <Textarea
              value={form.counterpartNotes}
              onChange={(e) => setForm((f) => ({ ...f, counterpartNotes: e.target.value }))}
              rows={3}
            />
            <Label>Data início</Label>
            <Input
              type="date"
              value={form.startsAt}
              onChange={(e) => setForm((f) => ({ ...f, startsAt: e.target.value }))}
            />
            <Label>Data fim</Label>
            <Input
              type="date"
              value={form.endsAt}
              onChange={(e) => setForm((f) => ({ ...f, endsAt: e.target.value }))}
            />
          </div>
        )}

        <div className="flex gap-2">
          <Button type="submit" disabled={busy || !logoUrl}>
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
              {mediaUrl(item.logoUrl) ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={mediaUrl(item.logoUrl)!}
                  alt=""
                  className="h-14 w-14 shrink-0 object-contain"
                />
              ) : null}
              <div className="min-w-0">
                <p className="font-medium">{item.name}</p>
                <p className="text-ink/50">
                  {SPONSOR_TIER_LABEL[item.tier]} · ordem {item.order}
                  {item.active === false ? " · inactivo" : ""}
                  {canManageInternal && item.amountCents != null
                    ? ` · ${centsToEuros(item.amountCents)} €`
                    : ""}
                </p>
              </div>
            </div>
            <div className="flex shrink-0 gap-2">
              <Button size="sm" variant="outline" onClick={() => startEdit(item)}>
                Editar
              </Button>
              {canManageInternal && (
                <Button size="sm" variant="destructive" onClick={() => remove(item.id)}>
                  Apagar
                </Button>
              )}
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
