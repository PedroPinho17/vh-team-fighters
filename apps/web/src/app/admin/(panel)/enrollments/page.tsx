"use client";

import { FormEvent, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { authClient } from "@/lib/auth-client";
import { adminFetch, ApiError } from "@/lib/admin-api";
import { confirmDanger } from "@/lib/admin-dialog";
import { getPublicModules, PUBLIC_MODULE_DEFAULTS, type PublicModules } from "@/lib/modules";
import { isAdminOrAbove, normalizeRole } from "@/lib/roles";
import { type AdminPlan } from "@/lib/billing";
import { ALREADY_CONVERTED_MESSAGE, isAlreadyConvertedConflict } from "@/lib/billing-ui";
import { AdminListBody } from "@/components/admin/admin-list-body";
import { AdminModal, ModalActions } from "@/components/admin/admin-modal";
import { ResponsiveTable } from "@/components/admin/responsive-table";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { FieldLabel } from "@/components/ui/field";
import { Textarea } from "@/components/ui/textarea";
import { useListLoading } from "@/hooks/use-admin-list-load";
import { focusFirstInvalidField, normalizeTextInput } from "@/lib/form-ux";
import { ANTI_AUTOFILL_FORM, ANTI_AUTOFILL_INPUT } from "@/lib/anti-autofill";

type Enrollment = {
  id: string;
  name: string;
  email: string;
  phone?: string | null;
  message?: string | null;
  status: string;
  createdAt: string;
  erasedAt?: string | null;
  /** Member created from this enrollment by convert-to-athlete, or null. */
  convertedMemberId?: string | null;
};

const EMPTY_CREATE = { name: "", email: "", phone: "", message: "", privacyConsent: false };

const statusLabel: Record<string, string> = {
  NEW: "Nova",
  SENT: "Email enviado",
  FAILED: "Falha no email",
  HANDLED: "Tratada",
};

export default function AdminEnrollmentsPage() {
  const { data: session } = authClient.useSession();
  const [items, setItems] = useState<Enrollment[]>([]);
  const { loading: listLoading, runLoad } = useListLoading();
  const [selected, setSelected] = useState<Enrollment | null>(null);
  const detailRef = useRef<HTMLElement>(null);

  /** Select a row; on narrow screens the detail panel sits below the list, so bring it into view. */
  function selectEnrollment(item: Enrollment) {
    setSelected(item);
    if (typeof window !== "undefined" && !window.matchMedia?.("(min-width: 1024px)").matches) {
      requestAnimationFrame(() => detailRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }));
    }
  }
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");

  const [modules, setModules] = useState<PublicModules>(PUBLIC_MODULE_DEFAULTS);

  const [convertOpen, setConvertOpen] = useState(false);
  const [convertError, setConvertError] = useState("");
  const [trainingPlans, setTrainingPlans] = useState<AdminPlan[]>([]);
  const [membershipPlans, setMembershipPlans] = useState<AdminPlan[]>([]);
  const [convertPlanId, setConvertPlanId] = useState("");
  const [convertNotes, setConvertNotes] = useState("");
  const [convertIsMember, setConvertIsMember] = useState(false);
  const [convertMemberNumber, setConvertMemberNumber] = useState("");
  const [convertMembershipPlanId, setConvertMembershipPlanId] = useState("");

  const [createOpen, setCreateOpen] = useState(false);
  const [createError, setCreateError] = useState("");
  const [createForm, setCreateForm] = useState(EMPTY_CREATE);

  const [editOpen, setEditOpen] = useState(false);
  const [editError, setEditError] = useState("");
  const [editForm, setEditForm] = useState({ name: "", email: "", phone: "", message: "" });

  const role = normalizeRole((session?.user as { role?: string } | undefined)?.role);
  const canConvert = isAdminOrAbove(role) && modules.payments;

  async function load() {
    const rows = await adminFetch<Enrollment[]>("/api/admin/enrollments");
    setItems(rows);
    // Keep the side panel in sync (e.g. convertedMemberId after a conversion).
    setSelected((s) => (s ? (rows.find((r) => r.id === s.id) ?? null) : s));
  }

  useEffect(() => {
    if (!session) return;
    void runLoad(() => load());
    getPublicModules()
      .then(setModules)
      .catch(() => setModules(PUBLIC_MODULE_DEFAULTS));
  }, [session]);

  const selectedConverted = Boolean(selected?.convertedMemberId);

  const selectedErased = Boolean(selected?.erasedAt);

  async function setStatus(id: string, status: string) {
    setBusy(true);
    setMsg("");
    try {
      const updated = await adminFetch<Enrollment>(`/api/admin/enrollments/${id}/status`, {
        method: "PATCH",
        body: JSON.stringify({ status }),
      });
      // PATCH returns the bare entity: keep the convertedMemberId from the list row.
      const merge = (i: Enrollment) => ({ ...i, ...updated, convertedMemberId: i.convertedMemberId });
      setItems((prev) => prev.map((i) => (i.id === id ? merge(i) : i)));
      setSelected((s) => (s?.id === id ? merge(s) : s));
      setMsg("Estado atualizado.");
    } catch (err) {
      setMsg(err instanceof Error ? err.message : "Erro");
    } finally {
      setBusy(false);
    }
  }

  async function retry(id: string) {
    setBusy(true);
    setMsg("");
    try {
      await adminFetch(`/api/admin/enrollments/${id}/retry`, { method: "POST" });
      await load();
      setMsg("Email reencaminhado para a fila.");
    } catch (err) {
      setMsg(err instanceof Error ? err.message : "Erro");
    } finally {
      setBusy(false);
    }
  }

  async function exportGdpr(id: string) {
    setBusy(true);
    setMsg("");
    try {
      const data = await adminFetch<unknown>(`/api/admin/enrollments/${id}/gdpr-export`);
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `gdpr-export-enrollment-${id}.json`;
      a.click();
      URL.revokeObjectURL(url);
      setMsg("Export RGPD descarregado.");
    } catch (err) {
      setMsg(err instanceof Error ? err.message : "Erro");
    } finally {
      setBusy(false);
    }
  }

  async function eraseGdpr(id: string) {
    if (
      !(await confirmDanger({
        text: "Apagar dados pessoais desta inscrição (RGPD)? Nome/email/telefone/mensagem serão anonimizados. Irreversível.",
      }))
    ) {
      return;
    }
    setBusy(true);
    setMsg("");
    try {
      await adminFetch(`/api/admin/enrollments/${id}/gdpr-erase`, {
        method: "POST",
        body: JSON.stringify({ confirm: true }),
      });
      setSelected(null);
      await load();
      setMsg("Dados pessoais apagados (RGPD).");
    } catch (err) {
      setMsg(err instanceof Error ? err.message : "Erro");
    } finally {
      setBusy(false);
    }
  }

  function openCreate() {
    setCreateForm(EMPTY_CREATE);
    setCreateError("");
    setCreateOpen(true);
  }

  async function submitCreate(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const formEl = e.currentTarget;
    if (!formEl.checkValidity()) {
      formEl.reportValidity();
      requestAnimationFrame(() => focusFirstInvalidField(formEl));
      return;
    }
    if (!createForm.privacyConsent) {
      setCreateError("É necessário confirmar o consentimento de privacidade.");
      return;
    }
    setBusy(true);
    setMsg("");
    setCreateError("");
    try {
      const created = await adminFetch<Enrollment>("/api/admin/enrollments", {
        method: "POST",
        body: JSON.stringify({
          name: normalizeTextInput(createForm.name),
          email: normalizeTextInput(createForm.email, "email"),
          phone: createForm.phone.trim() || undefined,
          message: createForm.message.trim() || undefined,
          privacyConsent: true,
        }),
      });
      setCreateOpen(false);
      await load().catch(console.error);
      setSelected(created);
      setMsg("Inscrição criada.");
    } catch (err) {
      setCreateError(err instanceof Error ? err.message : "Erro ao criar inscrição.");
    } finally {
      setBusy(false);
    }
  }

  function openEdit() {
    if (!selected) return;
    setEditForm({
      name: selected.name,
      email: selected.email,
      phone: selected.phone ?? "",
      message: selected.message ?? "",
    });
    setEditError("");
    setEditOpen(true);
  }

  async function submitEdit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!selected) return;
    const formEl = e.currentTarget;
    if (!formEl.checkValidity()) {
      formEl.reportValidity();
      requestAnimationFrame(() => focusFirstInvalidField(formEl));
      return;
    }
    setBusy(true);
    setMsg("");
    setEditError("");
    try {
      const updated = await adminFetch<Enrollment>(`/api/admin/enrollments/${selected.id}`, {
        method: "PATCH",
        body: JSON.stringify({
          name: normalizeTextInput(editForm.name),
          email: normalizeTextInput(editForm.email, "email"),
          phone: editForm.phone.trim(),
          message: editForm.message.trim(),
        }),
      });
      setEditOpen(false);
      setItems((prev) => prev.map((i) => (i.id === updated.id ? { ...i, ...updated } : i)));
      setSelected((s) => (s?.id === updated.id ? { ...s, ...updated } : s));
      setMsg("Inscrição atualizada.");
    } catch (err) {
      setEditError(err instanceof Error ? err.message : "Erro ao guardar.");
    } finally {
      setBusy(false);
    }
  }

  async function deleteEnrollment(target: Enrollment) {
    if (
      !(await confirmDanger({
        text: `Eliminar definitivamente a inscrição de ${target.name}? Esta ação não pode ser desfeita.`,
      }))
    ) {
      return;
    }
    setBusy(true);
    setMsg("");
    try {
      await adminFetch(`/api/admin/enrollments/${target.id}`, { method: "DELETE" });
      setSelected((s) => (s?.id === target.id ? null : s));
      await load().catch(console.error);
      setMsg("Inscrição eliminada.");
    } catch (err) {
      // 409 (already converted): show the API message verbatim.
      setMsg(err instanceof Error ? err.message : "Erro ao eliminar.");
      if (err instanceof ApiError && err.status === 409) {
        await load().catch(console.error);
      }
    } finally {
      setBusy(false);
    }
  }

  async function openConvert() {
    if (!selected) return;
    setConvertOpen(true);
    setConvertError("");
    setConvertPlanId("");
    setConvertNotes("");
    setConvertIsMember(false);
    setConvertMemberNumber("");
    setConvertMembershipPlanId("");
    try {
      const plans = await adminFetch<AdminPlan[]>(
        "/api/admin/plans?kind=TRAINING&active=true",
      );
      setTrainingPlans(plans);
      if (modules.membership) {
        const mPlans = await adminFetch<AdminPlan[]>(
          "/api/admin/plans?kind=MEMBERSHIP&active=true",
        );
        setMembershipPlans(mPlans);
      }
    } catch (err) {
      setConvertError(err instanceof Error ? err.message : "Erro ao carregar planos.");
    }
  }

  async function submitConvert(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!selected) return;
    const formEl = e.currentTarget;
    if (!formEl.checkValidity()) {
      formEl.reportValidity();
      requestAnimationFrame(() => focusFirstInvalidField(formEl));
      return;
    }
    setBusy(true);
    setMsg("");
    setConvertError("");
    try {
      await adminFetch(`/api/admin/enrollments/${selected.id}/convert-to-athlete`, {
        method: "POST",
        body: JSON.stringify({
          trainingPlanId: convertPlanId || null,
          notes: convertNotes.trim() || null,
          isMember: convertIsMember || undefined,
          memberNumber: convertIsMember ? convertMemberNumber.trim() || null : null,
          membershipPlanId:
            convertIsMember && convertMembershipPlanId ? convertMembershipPlanId : null,
        }),
      });
      setConvertOpen(false);
      setMsg("__convert_ok__");
      await load().catch(console.error);
    } catch (err) {
      if (
        err instanceof ApiError &&
        isAlreadyConvertedConflict(err.status, err.message)
      ) {
        // Someone else converted it meanwhile: close and refresh so the panel shows it.
        setConvertOpen(false);
        setMsg(ALREADY_CONVERTED_MESSAGE);
        await load().catch(console.error);
      } else {
        // Any other error (incl. a duplicate member number 409): keep the modal open so
        // the admin can fix the form and retry.
        setConvertError(err instanceof Error ? err.message : "Erro ao converter.");
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="font-display text-4xl sm:text-5xl">Inscrições</h1>
          <p className="mt-2 text-sm text-muted">
            Pedidos recebidos pelo formulário público. Marca como tratada quando contactares a pessoa.
          </p>
        </div>
        <Button disabled={busy} onClick={openCreate}>
          Nova inscrição
        </Button>
      </div>

      {msg && (
        <p className="text-sm text-cream/70">
          {msg === "__convert_ok__" ? (
            <>
              Atleta criado com sucesso.{" "}
              <Link href="/admin/atletas" className="text-accent-bright underline">
                Ver atletas
              </Link>
              .
            </>
          ) : (
            msg
          )}
        </p>
      )}

      <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
        <AdminListBody
          loading={listLoading}
          empty={!listLoading && !items.length}
          emptyTitle="Sem inscrições de momento."
          actionLabel="Nova inscrição"
          onAction={openCreate}
          skeletonRows={6}
          skeletonCols={4}
        >
        <ResponsiveTable
          label="Inscrições"
          rows={items}
          rowKey={(i) => i.id}
          breakpoint="lg"
          onSelect={selectEnrollment}
          isSelected={(i) => selected?.id === i.id}
          selectLabel="Ver inscrição"
          columns={[
            {
              key: "date",
              header: "Data",
              className: "whitespace-nowrap",
              cell: (i) => new Date(i.createdAt).toLocaleString("pt-PT"),
            },
            {
              key: "name",
              header: "Nome",
              card: "title",
              className: "font-medium",
              cell: (i) => (
                <>
                  {i.name}
                  {canConvert && i.convertedMemberId && (
                    <span className="ml-2 inline-block rounded-sm border border-line bg-white/5 px-1.5 py-0.5 text-[11px] font-semibold uppercase tracking-wider text-cream/80">
                      Convertida em atleta
                    </span>
                  )}
                </>
              ),
            },
            { key: "email", header: "Email", cell: (i) => i.email },
            { key: "status", header: "Estado", card: "badge", cell: (i) => statusLabel[i.status] ?? i.status },
          ]}
        />
        </AdminListBody>

        <aside ref={detailRef} className="min-w-0 scroll-mt-20 border border-line bg-panel p-5">
          {selected ? (
            <div className="space-y-3 text-sm">
              <h2 className="font-display text-3xl text-cream">{selected.name}</h2>
              <p>
                <a className="text-accent-bright underline" href={`mailto:${selected.email}`}>
                  {selected.email}
                </a>
              </p>
              {selected.phone && (
                <p>
                  <a className="text-accent-bright underline" href={`tel:${selected.phone.replace(/\s/g, "")}`}>
                    {selected.phone}
                  </a>
                </p>
              )}
              <p className="text-muted">
                {new Date(selected.createdAt).toLocaleString("pt-PT")} ·{" "}
                {statusLabel[selected.status] ?? selected.status}
              </p>
              {selected.message && (
                <p className="whitespace-pre-wrap rounded-md border border-line bg-ink/40 p-3 text-cream/80">
                  {selected.message}
                </p>
              )}
              <div className="flex flex-col gap-2 pt-2">
                <Button variant="outline" disabled={busy} onClick={openEdit}>
                  Editar contacto
                </Button>
                {canConvert && !selectedConverted && !selectedErased && (
                  <Button disabled={busy} onClick={openConvert}>
                    Converter em atleta
                  </Button>
                )}
                {selectedConverted && (
                  <p className="text-xs text-muted">Esta inscrição já foi convertida em atleta.</p>
                )}
                {selected.status !== "HANDLED" && (
                  <Button disabled={busy} onClick={() => setStatus(selected.id, "HANDLED")}>
                    Marcar como tratada
                  </Button>
                )}
                {selected.status === "HANDLED" && (
                  <Button
                    variant="outline"
                    disabled={busy}
                    onClick={() => setStatus(selected.id, "NEW")}
                  >
                    Reabrir
                  </Button>
                )}
                {(selected.status === "FAILED" || selected.status === "NEW") && (
                  <Button variant="secondary" disabled={busy} onClick={() => retry(selected.id)}>
                    Reenviar email
                  </Button>
                )}
                <Button variant="outline" disabled={busy} onClick={() => exportGdpr(selected.id)}>
                  Exportar RGPD (JSON)
                </Button>
                <Button variant="secondary" disabled={busy} onClick={() => eraseGdpr(selected.id)}>
                  Apagar dados RGPD
                </Button>
                <Button
                  variant="outline"
                  disabled={busy}
                  onClick={() => deleteEnrollment(selected)}
                >
                  Eliminar inscrição
                </Button>
              </div>
            </div>
          ) : (
            <p className="text-sm text-muted">Seleciona uma inscrição para ver detalhes.</p>
          )}
        </aside>
      </div>

      {createOpen && (
        <AdminModal title="Nova inscrição" error={createError} onClose={() => setCreateOpen(false)} size="lg">
            <form onSubmit={submitCreate} className="space-y-3 text-cream" {...ANTI_AUTOFILL_FORM}>
              <FieldLabel htmlFor="enr-create-name" required>
                Nome
              </FieldLabel>
              <Input
                id="enr-create-name"
                value={createForm.name}
                onChange={(e) => setCreateForm({ ...createForm, name: e.target.value })}
                required
                minLength={2}
                maxLength={120}
                {...ANTI_AUTOFILL_INPUT}
              />
              <FieldLabel htmlFor="enr-create-email" required>
                Email
              </FieldLabel>
              <Input
                id="enr-create-email"
                type="email"
                value={createForm.email}
                onChange={(e) => setCreateForm({ ...createForm, email: e.target.value })}
                required
                maxLength={254}
                {...ANTI_AUTOFILL_INPUT}
              />
              <FieldLabel htmlFor="enr-create-phone">Telefone (opcional)</FieldLabel>
              <Input
                id="enr-create-phone"
                value={createForm.phone}
                onChange={(e) => setCreateForm({ ...createForm, phone: e.target.value })}
                maxLength={40}
                {...ANTI_AUTOFILL_INPUT}
              />
              <FieldLabel htmlFor="enr-create-message">Mensagem / notas (opcional)</FieldLabel>
              <Textarea
                id="enr-create-message"
                value={createForm.message}
                onChange={(e) => setCreateForm({ ...createForm, message: e.target.value })}
                rows={4}
                maxLength={2000}
              />
              <label className="flex items-start gap-2 text-sm">
                <input
                  type="checkbox"
                  className="mt-1"
                  checked={createForm.privacyConsent}
                  onChange={(e) =>
                    setCreateForm({ ...createForm, privacyConsent: e.target.checked })
                  }
                  required
                />
                <span>
                  Confirmo que a pessoa deu consentimento para o tratamento dos seus dados
                  (política de privacidade).
                </span>
              </label>
              <ModalActions>
                <Button type="submit" disabled={busy}>
                  {busy ? "A criar..." : "Criar inscrição"}
                </Button>
                <Button type="button" variant="outline" onClick={() => setCreateOpen(false)}>
                  Cancelar
                </Button>
              </ModalActions>
            </form>
        </AdminModal>
      )}

      {editOpen && selected && (
        <AdminModal title="Editar contacto" error={editError} onClose={() => setEditOpen(false)} size="lg">
            <form onSubmit={submitEdit} className="space-y-3 text-cream" {...ANTI_AUTOFILL_FORM}>
              <FieldLabel htmlFor="enr-edit-name" required>
                Nome
              </FieldLabel>
              <Input
                id="enr-edit-name"
                value={editForm.name}
                onChange={(e) => setEditForm({ ...editForm, name: e.target.value })}
                required
                minLength={2}
                maxLength={120}
                {...ANTI_AUTOFILL_INPUT}
              />
              <FieldLabel htmlFor="enr-edit-email" required>
                Email
              </FieldLabel>
              <Input
                id="enr-edit-email"
                type="email"
                value={editForm.email}
                onChange={(e) => setEditForm({ ...editForm, email: e.target.value })}
                required
                maxLength={254}
                {...ANTI_AUTOFILL_INPUT}
              />
              <FieldLabel htmlFor="enr-edit-phone">Telefone</FieldLabel>
              <Input
                id="enr-edit-phone"
                value={editForm.phone}
                onChange={(e) => setEditForm({ ...editForm, phone: e.target.value })}
                maxLength={40}
                {...ANTI_AUTOFILL_INPUT}
              />
              <FieldLabel htmlFor="enr-edit-message">Mensagem / notas</FieldLabel>
              <Textarea
                id="enr-edit-message"
                value={editForm.message}
                onChange={(e) => setEditForm({ ...editForm, message: e.target.value })}
                rows={4}
                maxLength={2000}
              />
              <ModalActions>
                <Button type="submit" disabled={busy}>
                  {busy ? "A guardar..." : "Guardar"}
                </Button>
                <Button type="button" variant="outline" onClick={() => setEditOpen(false)}>
                  Cancelar
                </Button>
              </ModalActions>
            </form>
        </AdminModal>
      )}

      {convertOpen && selected && (
        <AdminModal title="Converter em atleta" error={convertError} onClose={() => setConvertOpen(false)} size="lg">
            <form onSubmit={submitConvert} className="space-y-3 text-cream">
              <p className="text-sm text-muted">{selected.name}</p>
              <FieldLabel htmlFor="enr-convert-plan">Plano de treino</FieldLabel>
              <select
                id="enr-convert-plan"
                className="h-11 w-full rounded-md border border-line-strong bg-field px-3 text-sm text-cream focus-visible:border-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/60"
                value={convertPlanId}
                onChange={(e) => setConvertPlanId(e.target.value)}
              >
                <option value="">Nenhum (definir mais tarde)</option>
                {trainingPlans.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
              <FieldLabel htmlFor="enr-convert-notes">Notas (opcional)</FieldLabel>
              <Textarea
                id="enr-convert-notes"
                value={convertNotes}
                onChange={(e) => setConvertNotes(e.target.value)}
                rows={3}
              />
              {modules.membership && (
                <div className="space-y-2 rounded-md border border-line p-3">
                  <label className="flex items-center gap-2 text-sm">
                    <input
                      type="checkbox"
                      checked={convertIsMember}
                      onChange={(e) => setConvertIsMember(e.target.checked)}
                    />
                    Também é sócio do clube
                  </label>
                  {convertIsMember && (
                    <>
                      <FieldLabel htmlFor="enr-convert-member-num" required>
                        Número de sócio
                      </FieldLabel>
                      <Input
                        id="enr-convert-member-num"
                        value={convertMemberNumber}
                        onChange={(e) => setConvertMemberNumber(e.target.value)}
                        required
                      />
                      <FieldLabel htmlFor="enr-convert-membership-plan">Plano de quota</FieldLabel>
                      <select
                        id="enr-convert-membership-plan"
                        className="h-11 w-full rounded-md border border-line-strong bg-field px-3 text-sm text-cream focus-visible:border-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/60"
                        value={convertMembershipPlanId}
                        onChange={(e) => setConvertMembershipPlanId(e.target.value)}
                      >
                        <option value="">Selecionar</option>
                        {membershipPlans.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.name}
                          </option>
                        ))}
                      </select>
                    </>
                  )}
                </div>
              )}
              <ModalActions>
                <Button type="submit" disabled={busy}>
                  {busy ? "A converter..." : "Converter"}
                </Button>
                <Button type="button" variant="outline" onClick={() => setConvertOpen(false)}>
                  Cancelar
                </Button>
              </ModalActions>
            </form>
        </AdminModal>
      )}
    </div>
  );
}