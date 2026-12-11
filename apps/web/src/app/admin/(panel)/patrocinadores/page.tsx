"use client";

import { AdminToast } from "@/components/admin/admin-toast";
import { SITE_LIMITS_COPY, SiteLimitsCard } from "@/components/admin/site-limits-card";
import { AdminListBody } from "@/components/admin/admin-list-body";
import { AdminModal, ModalActions } from "@/components/admin/admin-modal";
import { clearAdminFormDraft, useAdminFormDraft } from "@/hooks/use-admin-form-draft";
import { shouldHandleRowDoubleClick } from "@/lib/admin-row-dblclick";
import { useAdminSave } from "@/hooks/use-admin-save";
import { useListLoading } from "@/hooks/use-admin-list-load";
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
import { EuroInput } from "@/components/ui/euro-input";
import { DateField } from "@/components/ui/date-field";
import { FieldError, FieldHint, FieldLabel } from "@/components/ui/field";
import { Textarea } from "@/components/ui/textarea";
import { KrajeeFileInput } from "@/components/krajee-file-input";
import { getPublicModules } from "@/lib/modules";
import { isAdminOrAbove, normalizeRole } from "@/lib/roles";
import { SPONSOR_TIER_LABEL, type PublicSponsor } from "@/lib/site-content";
import { mediaUrl } from "@/lib/utils";
import { focusFirstInvalidField, normalizeTextInput } from "@/lib/form-ux";
import { formatCentsAsEuros, parseEurosToCents, parseNonNegativeInt } from "@vh/shared";
import { TableSkeleton } from "@/components/admin/table-skeleton";
import { nextListOrder, ORDER_FIELD_HINT } from "@/lib/next-list-order";

type SponsorAdmin = PublicSponsor & {
  active?: boolean;
  amountCents?: number | null;
  counterpartNotes?: string | null;
  startsAt?: string | null;
  endsAt?: string | null;
};

const TIERS: PublicSponsor["tier"][] = ["OURO", "PRATA", "BRONZE"];

function emptyForm(nextOrder = 1) {
  return {
    name: "",
    websiteUrl: "",
    tier: "OURO" as PublicSponsor["tier"],
    order: String(nextOrder),
    active: true,
    amountEuros: "",
    counterpartNotes: "",
    startsAt: "",
    endsAt: "",
  };
}

const SELECT_CLASS =
  "h-11 sm:pointer-fine:h-9 rounded-md border border-line-strong bg-field px-3 text-sm text-cream focus-visible:border-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/60";

const centsToEuros = formatCentsAsEuros;

export default function AdminPatrocinadoresPage() {
  const router = useRouter();
  const { data: session } = authClient.useSession();
  const userId = session?.user?.id ?? null;
  const role = normalizeRole((session?.user as { role?: string } | undefined)?.role);
  const canManageInternal = isAdminOrAbove(role);
  const [enabled, setEnabled] = useState<boolean | null>(null);
  const [items, setItems] = useState<SponsorAdmin[]>([]);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState(() => emptyForm());
  const [logoUrl, setLogoUrl] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const { toast, dismiss, showError, saving, run } = useAdminSave();
  const { loading, runLoad } = useListLoading(false);
  const { dirty, markClean } = useDirtyState({ form, logoUrl });
  useUnsavedChangesWarning(dirty, saving);
  useAdminFormDraft({
    screen: "patrocinadores",
    draftId: modalOpen ? (editingId ?? "new") : null,
    value: { form, logoUrl },
    dirty,
    onRestore: (draft) => {
      setForm(draft.form);
      setLogoUrl(draft.logoUrl);
    },
  });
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
    const data = await adminFetch<SponsorAdmin[]>("/api/admin/sponsors");
    setItems(data);
    return data;
  }

  useEffect(() => {
    if (userId && enabled) {
      runLoad(async () => {
        const data = await load();
        resetForm(data);
      }).catch(console.error);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- initial list + create prefill
  }, [userId, enabled]);

  function resetForm(list?: SponsorAdmin[]) {
    const source = Array.isArray(list) ? list : items;
    const next = emptyForm(nextListOrder(source.map((i) => i.order)));
    clearAdminFormDraft("patrocinadores", editingId ?? "new");
    setModalOpen(false);
    setEditingId(null);
    setForm(next);
    setLogoUrl(null);
    setFieldErrors({});
    markClean({ form: next, logoUrl: null });
  }

  function openNew() {
    const next = emptyForm(nextListOrder(items.map((i) => i.order)));
    setEditingId(null);
    setForm(next);
    setLogoUrl(null);
    setFieldErrors({});
    markClean({ form: next, logoUrl: null });
    setModalOpen(true);
  }

  async function closeModal() {
    if (dirty && !(await confirm({ text: ADMIN_DISCARD_CONFIRM }))) return;
    clearAdminFormDraft("patrocinadores", editingId ?? "new");
    setModalOpen(false);
    setEditingId(null);
    setFieldErrors({});
  }

  async function startEdit(item: SponsorAdmin) {
    if (dirty && modalOpen && !(await confirm({ text: ADMIN_DISCARD_CONFIRM }))) return;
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
    setFieldErrors({});
    markClean({ form: next, logoUrl: item.logoUrl ?? null });
    setModalOpen(true);
  }

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!dirty || saving) return;
    setFieldErrors({});
    const formEl = e.currentTarget;
    if (!formEl.checkValidity()) {
      requestAnimationFrame(() => focusFirstInvalidField(formEl));
      return;
    }
    const errors: Record<string, string> = {};
    if (!logoUrl) {
      errors.logo = "Escolhe um logótipo.";
    }
    const order = parseNonNegativeInt(form.order);
    if (!order.ok) {
      errors.order = "Ordem inválida — usa um número inteiro igual ou superior a 0.";
    }
    const amount = canManageInternal ? parseEurosToCents(form.amountEuros) : null;
    if (amount && !amount.ok) {
      errors.amount = "Valor inválido.";
    }
    if (Object.keys(errors).length) {
      setFieldErrors(errors);
      if (errors.logo) showError(errors.logo);
      requestAnimationFrame(() => focusFirstInvalidField(formEl));
      return;
    }
    const payload: Record<string, unknown> = {
      name: normalizeTextInput(form.name),
      logoUrl,
      websiteUrl: normalizeTextInput(form.websiteUrl) || null,
      tier: form.tier,
      order: order.ok ? order.value : 0,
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
      await runLoad(async () => {
        const data = await load();
        resetForm(data);
      }).catch(console.error);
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
      await runLoad(async () => {
        const data = await load();
        if (editingId === id) resetForm(data);
      }).catch(console.error);
    }
  }

  if (enabled === null) {
    return <TableSkeleton rows={4} cols={3} />;
  }

  if (!enabled) {
    return (
      <div className="mx-auto max-w-xl space-y-4">
        <h1 className="font-display text-4xl sm:text-5xl">Patrocinadores</h1>
        <p className="text-muted">
          O módulo Patrocinadores está desativado. Active-o em Módulos (Super Admin) para gerir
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
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-4xl sm:text-5xl">Patrocinadores</h1>
          <p className="mt-2 text-sm text-muted">
            {canManageInternal
              ? "Campos públicos e internos (valor, contrapartidas, datas)."
              : "Editores só gerem campos públicos. Campos financeiros estão ocultos."}
          </p>
        </div>
        <Button type="button" className="shrink-0" onClick={openNew}>
          Novo patrocinador
        </Button>
      </div>

      <AdminListBody
        loading={loading}
        empty={!loading && items.length === 0}
        emptyTitle="Ainda não há patrocinadores"
        emptyDescription="Adiciona o primeiro parceiro."
        actionLabel="Novo patrocinador"
        onAction={openNew}
        skeletonRows={4}
        skeletonCols={3}
      >
        <ul className="space-y-2">
          {[...items]
            .sort((a, b) => (a.order ?? 0) - (b.order ?? 0))
            .map((item) => (
            <li
              key={item.id}
              className="flex cursor-pointer flex-col gap-3 border border-line bg-panel p-4 text-sm text-cream hover:bg-panel-2/50 sm:flex-row sm:items-center sm:justify-between sm:gap-4"
              onDoubleClick={(e) => {
                if (shouldHandleRowDoubleClick(e)) void startEdit(item);
              }}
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
                    {item.active === false ? " · inativo" : ""}
                    {canManageInternal && item.amountCents != null
                      ? ` · ${centsToEuros(item.amountCents)} €`
                      : ""}
                  </p>
                </div>
              </div>
              <div className="flex shrink-0 gap-2 [&>*]:flex-1 sm:[&>*]:flex-none">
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
      </AdminListBody>

      {modalOpen ? (
        <AdminModal
          title={editingId ? "Editar patrocinador" : "Novo patrocinador"}
          onClose={() => {
            void closeModal();
          }}
          size="lg"
        >
          <form
            key={editingId ?? "new"}
            id="sponsor-form"
            onSubmit={onSubmit}
            noValidate
            className="grid gap-3"
          >
        <FieldLabel htmlFor="sponsor-name" required>
          Nome
        </FieldLabel>
        <Input
          id="sponsor-name"
          value={form.name}
          onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
          required
        />
        <KrajeeFileInput
          key={editingId ?? "new"}
          label="Logótipo"
          folder="sponsors"
          value={logoUrl}
          onChange={(url) => {
            setLogoUrl(url);
            if (url) setFieldErrors((prev) => ({ ...prev, logo: "" }));
          }}
          optional={false}
          preview="square"
        />
        {fieldErrors.logo ? (
          <FieldError id="sponsor-logo-err">{fieldErrors.logo}</FieldError>
        ) : null}
        <FieldLabel htmlFor="sponsor-website">Website (opcional)</FieldLabel>
        <Input
          id="sponsor-website"
          type="url"
          value={form.websiteUrl}
          onChange={(e) => setForm((f) => ({ ...f, websiteUrl: e.target.value }))}
          placeholder="https://"
        />
        <FieldLabel htmlFor="sponsor-tier" required>
          Nível
        </FieldLabel>
        <select
          id="sponsor-tier"
          className={SELECT_CLASS}
          value={form.tier}
          onChange={(e) =>
            setForm((f) => ({ ...f, tier: e.target.value as PublicSponsor["tier"] }))
          }
          aria-describedby="sponsor-tier-hint"
        >
          {TIERS.map((t) => (
            <option key={t} value={t}>
              {SPONSOR_TIER_LABEL[t]}
            </option>
          ))}
        </select>
        <FieldHint id="sponsor-tier-hint">
          Define o destaque na página Patrocinadores: primeiro Ouro, depois Prata e Bronze.
        </FieldHint>
        <FieldLabel htmlFor="sponsor-order">Ordem</FieldLabel>
        <Input
          id="sponsor-order"
          type="number"
          min={0}
          step={1}
          inputMode="numeric"
          value={form.order}
          onChange={(e) => {
            setFieldErrors((prev) => ({ ...prev, order: "" }));
            setForm((f) => ({ ...f, order: e.target.value }));
          }}
          aria-invalid={fieldErrors.order ? true : undefined}
          aria-describedby={
            [fieldErrors.order ? "sponsor-order-err" : null, "sponsor-order-hint"]
              .filter(Boolean)
              .join(" ") || undefined
          }
        />
        <FieldError id="sponsor-order-err">{fieldErrors.order}</FieldError>
        <FieldHint id="sponsor-order-hint">{ORDER_FIELD_HINT}</FieldHint>
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={form.active}
            onChange={(e) => setForm((f) => ({ ...f, active: e.target.checked }))}
          />
          Ativo no site
        </label>

        {canManageInternal && (
          <div className="mt-2 space-y-3 border-t border-line pt-4">
            <p className="text-xs font-semibold uppercase tracking-widest text-muted">
              Interno (só Admin)
            </p>
            <FieldLabel htmlFor="sponsor-amount">Valor (€)</FieldLabel>
            <EuroInput
              id="sponsor-amount"
              value={form.amountEuros}
              onChange={(amountEuros) => {
                setFieldErrors((prev) => ({ ...prev, amount: "" }));
                setForm((f) => ({ ...f, amountEuros }));
              }}
              placeholder="1.234,56"
              aria-invalid={fieldErrors.amount ? true : undefined}
              aria-describedby={
                [fieldErrors.amount ? "sponsor-amount-err" : null, "sponsor-amount-hint"]
                  .filter(Boolean)
                  .join(" ") || undefined
              }
            />
            <FieldError id="sponsor-amount-err">{fieldErrors.amount}</FieldError>
            <FieldHint id="sponsor-amount-hint">
              Ex.: 250 ou 1.234,56. Deixa vazio para sem valor.
            </FieldHint>
            <FieldLabel htmlFor="sponsor-notes">Contrapartidas / Notas</FieldLabel>
            <Textarea
              id="sponsor-notes"
              value={form.counterpartNotes}
              onChange={(e) => setForm((f) => ({ ...f, counterpartNotes: e.target.value }))}
              rows={3}
            />
            <FieldLabel htmlFor="sponsor-starts">Data início</FieldLabel>
            <DateField
              id="sponsor-starts"
              value={form.startsAt || null}
              onChange={(iso) => setForm((f) => ({ ...f, startsAt: iso ?? "" }))}
              max={form.endsAt || null}
              clearable
            />
            <FieldLabel htmlFor="sponsor-ends">Data fim</FieldLabel>
            <DateField
              id="sponsor-ends"
              value={form.endsAt || null}
              onChange={(iso) => setForm((f) => ({ ...f, endsAt: iso ?? "" }))}
              min={form.startsAt || null}
              clearable
            />
          </div>
        )}

            <ModalActions>
              <Button type="button" variant="outline" onClick={() => void closeModal()}>
                Cancelar
              </Button>
              <Button type="submit" form="sponsor-form" disabled={button.disabled || !logoUrl}>
                {button.label}
              </Button>
            </ModalActions>
          </form>
        </AdminModal>
      ) : null}

      <div className="max-w-3xl">
        <SiteLimitsCard
          testId="sponsors-limits"
          title={SITE_LIMITS_COPY.sponsorsTitle}
          fields={[
            {
              key: "footerSponsorsMax",
              label: SITE_LIMITS_COPY.footerSponsorsMax,
              help: SITE_LIMITS_COPY.footerSponsorsMaxHelp,
            },
          ]}
        />
      </div>

      <AdminToast toast={toast} onDismiss={dismiss} />
    </div>
  );
}