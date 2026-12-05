"use client";

import { AdminToast } from "@/components/admin/admin-toast";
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
import { KrajeeFileInput } from "@/components/krajee-file-input";
import { getPublicModules } from "@/lib/modules";
import { isAdminOrAbove, normalizeRole } from "@/lib/roles";
import { SPONSOR_TIER_LABEL, type PublicSponsor } from "@/lib/site-content";
import { mediaUrl } from "@/lib/utils";
import { formatCentsAsEuros, parseEurosToCents, parseNonNegativeInt } from "@vh/shared";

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

const centsToEuros = formatCentsAsEuros;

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
  const [amountError, setAmountError] = useState("");
  const { toast, dismiss, showError, saving, run } = useAdminSave();
  const { dirty, markClean } = useDirtyState({ form, logoUrl });
  useUnsavedChangesWarning(dirty, saving);
  const button = saveButtonState({
    saving,
    dirty,
    idleLabel: editingId ? "Guardar alterações" : "Criar",
  });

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
    setAmountError("");
    markClean({ form: empty, logoUrl: null });
  }

  async function startEdit(item: SponsorAdmin) {
    if (dirty && !(await confirm({ text: ADMIN_DISCARD_CONFIRM }))) return;
    const next = {
      name: item.name,
      websiteUrl: item.websiteUrl ?? "",
      tier: item.tier,
      order: String(item.order ?? 0),
      active: item.active ?? true,
      amountEuros: centsToEuros(item.amountCents),
      counterpartNotes: item.counterpartNotes ?? "",
      startsAt: item.startsAt ? item.startsAt.slice(0, 10) : "",
      endsAt: item.endsAt ? item.endsAt.slice(0, 10) : "",
    };
    setEditingId(item.id);
    setForm(next);
    setLogoUrl(item.logoUrl ?? null);
    setAmountError("");
    markClean({ form: next, logoUrl: item.logoUrl ?? null });
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (!dirty || saving) return;
    if (!logoUrl) {
      showError("Escolhe um logótipo.");
      return;
    }
    const order = parseNonNegativeInt(form.order);
    if (!order.ok) {
      showError("Ordem inválida — usa um número inteiro igual ou superior a 0.");
      return;
    }
    // Only ADMIN / SUPER_ADMIN see or send the amount; an invalid value is never sent
    // (and never silently turned into "no amount").
    const amount = canManageInternal ? parseEurosToCents(form.amountEuros) : null;
    if (amount && !amount.ok) {
      setAmountError("Valor inválido.");
      return;
    }
    setAmountError("");
    const payload: Record<string, unknown> = {
      name: form.name.trim(),
      logoUrl,
      websiteUrl: form.websiteUrl.trim() || null,
      tier: form.tier,
      order: order.value,
      active: form.active,
    };
    if (canManageInternal && amount?.ok) {
      payload.amountCents = amount.value;
      payload.counterpartNotes = form.counterpartNotes || null;
      payload.startsAt = form.startsAt ? new Date(form.startsAt).toISOString() : null;
      payload.endsAt = form.endsAt ? new Date(form.endsAt).toISOString() : null;
    }
    const ok = await run(
      () =>
        editingId
          ? adminFetch(`/api/admin/sponsors/${editingId}`, {
              method: "PUT",
              body: JSON.stringify(payload),
            })
          : adminFetch("/api/admin/sponsors", {
              method: "POST",
              body: JSON.stringify(payload),
            }),
      { tags: ADMIN_AREA_TAGS.sponsors },
    );
    if (ok) {
      resetForm();
      await load().catch(console.error);
    }
  }

  async function remove(id: string, label: string) {
    if (!canManageInternal) return;
    if (!(await confirmDanger({ text: buildDeleteConfirm(label, "este patrocinador") }))) return;
    const ok = await run(() => adminFetch(`/api/admin/sponsors/${id}`, { method: "DELETE" }), {
      tags: ADMIN_AREA_TAGS.sponsors,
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
        <h1 className="font-display text-5xl">Patrocinadores</h1>
        <p className="text-muted">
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
          <p className="mt-2 text-sm text-muted">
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
        className="grid max-w-xl gap-3 border border-line bg-panel p-5 text-cream"
      >
        <p className="text-sm font-semibold text-muted">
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
          className="h-11 sm:h-9 rounded-md border border-line-strong bg-field px-3 text-sm text-cream focus-visible:border-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/60"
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
          min={0}
          step={1}
          inputMode="numeric"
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
          <div className="mt-2 space-y-3 border-t border-line pt-4">
            <p className="text-xs font-semibold uppercase tracking-widest text-muted">
              Interno (só Admin)
            </p>
            <Label htmlFor="sponsor-amount">Valor (€)</Label>
            <Input
              id="sponsor-amount"
              value={form.amountEuros}
              onChange={(e) => {
                setAmountError("");
                setForm((f) => ({ ...f, amountEuros: e.target.value }));
              }}
              placeholder="1.234,56"
              inputMode="decimal"
              aria-invalid={amountError ? true : undefined}
              aria-describedby="sponsor-amount-help"
            />
            <p
              id="sponsor-amount-help"
              className={amountError ? "text-xs text-red-300" : "text-xs text-muted"}
              role={amountError ? "alert" : undefined}
            >
              {amountError || "Ex.: 250 ou 1.234,56. Deixa vazio para sem valor."}
            </p>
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
          <Button type="submit" disabled={button.disabled || !logoUrl}>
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
        {items.map((item) => (
          <li
            key={item.id}
            className="flex items-center justify-between gap-4 border border-line bg-panel p-4 text-sm text-cream"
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
                <p className="text-muted">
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
                <Button size="sm" variant="destructive" onClick={() => remove(item.id, item.name)}>
                  Apagar
                </Button>
              )}
            </div>
          </li>
        ))}
      </ul>
      <AdminToast toast={toast} onDismiss={dismiss} />
    </div>
  );
}
