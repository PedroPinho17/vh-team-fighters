"use client";

import { FormEvent, useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { authClient } from "@/lib/auth-client";
import { adminFetch, ApiError } from "@/lib/admin-api";
import { confirmDanger } from "@/lib/admin-dialog";
import { getPublicModules, PUBLIC_MODULE_DEFAULTS, type PublicModules } from "@/lib/modules";
import { isAdminOrAbove, normalizeRole } from "@/lib/roles";
import {
  NewAthleteModal,
  type NewAthleteModality,
  type NewAthleteOutcome,
} from "@/components/admin/new-athlete-modal";
import { AdminListBody } from "@/components/admin/admin-list-body";
import { Pager } from "@/components/admin/pager";
import { ADMIN_LIST_PAGE_SIZE, fetchAdminPage } from "@/lib/admin-page";
import { AdminModal, ModalActions } from "@/components/admin/admin-modal";
import { ResponsiveTable } from "@/components/admin/responsive-table";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { FieldError, FieldLabel } from "@/components/ui/field";
import { Textarea } from "@/components/ui/textarea";
import { useAdminAutoRefresh } from "@/hooks/use-admin-auto-refresh";
import { useListLoading } from "@/hooks/use-admin-list-load";
import { normalizePhone } from "@vh/shared";
import { normalizeTextInput } from "@/lib/form-ux";
import { routeApiErrors, useFieldErrors } from "@/hooks/use-field-errors";
import { ENROLLMENT_API_FIELDS, enrollmentEditErrors } from "@/lib/admin-form-errors";
import { ANTI_AUTOFILL_FORM, ANTI_AUTOFILL_INPUT } from "@/lib/anti-autofill";
import { formatDateTime } from "@/lib/format";

type Enrollment = {
  id: string;
  name: string;
  email: string;
  phone?: string | null;
  message?: string | null;
  status: string;
  createdAt: string;
  erasedAt?: string | null;
  /** Athlete created from (or reopened for) this request, or null. */
  convertedMemberId?: string | null;
};


const statusLabel: Record<string, string> = {
  NEW: "Nova",
  SENT: "Email enviado",
  FAILED: "Falha no email",
  HANDLED: "Tratada",
};

export default function AdminEnrollmentsPage() {
  const { data: session } = authClient.useSession();
  const userId = session?.user?.id ?? null;
  const [items, setItems] = useState<Enrollment[]>([]);
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const pageRef = useRef(1);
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
  const [modalities, setModalities] = useState<NewAthleteModality[]>([]);

  const [editOpen, setEditOpen] = useState(false);
  const [editError, setEditError] = useState("");
  const [editForm, setEditForm] = useState({ name: "", email: "", phone: "", message: "" });
  const editErrors = useFieldErrors("enr-edit");
  const editFormRef = useRef<HTMLFormElement>(null);

  /** Change one field of «Editar contacto» and drop its error. */
  function setEditField(name: keyof typeof editForm, value: string) {
    setEditForm((prev) => ({ ...prev, [name]: value }));
    editErrors.clear(name);
  }

  const role = normalizeRole((session?.user as { role?: string } | undefined)?.role);
  const canConvert = isAdminOrAbove(role) && modules.payments;

  const load = useCallback(async (target = pageRef.current) => {
    const data = await fetchAdminPage<Enrollment>("/api/admin/enrollments", target);
    const rows = data.items;
    pageRef.current = data.page;
    setPage(data.page);
    setTotal(data.total);
    setItems(rows);
    // Keep the side panel in sync ( e.g. convertedMemberId after a conversion).
    setSelected((s) => (s ? (rows.find((r) => r.id === s.id) ?? null) : s));
  }, []);

  const refreshList = useCallback(async () => {
    await runLoad(() => load()).catch(console.error);
  }, [load, runLoad]);

  const goToPage = useCallback(
    async (next: number) => {
      await runLoad(() => load(next)).catch(console.error);
    },
    [load, runLoad],
  );

  useEffect(() => {
    if (!session) return;
    void refreshList();
    getPublicModules()
      .then(setModules)
      .catch(() => setModules(PUBLIC_MODULE_DEFAULTS));
  }, [userId, session, refreshList]);

  useAdminAutoRefresh(refreshList);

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
        text: "Apagar dados pessoais deste pedido (RGPD)? Nome/email/telefone/mensagem serão anonimizados. Irreversível.",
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

  function openEdit() {
    if (!selected) return;
    setEditForm({
      name: selected.name,
      email: selected.email,
      phone: selected.phone ?? "",
      message: selected.message ?? "",
    });
    setEditError("");
    editErrors.reset();
    setEditOpen(true);
  }

  async function submitEdit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!selected) return;
    setEditError("");
    if (editErrors.show(enrollmentEditErrors(editForm), e.currentTarget)) return;
    setBusy(true);
    setMsg("");
    setEditError("");
    try {
      const updated = await adminFetch<Enrollment>(`/api/admin/enrollments/${selected.id}`, {
        method: "PATCH",
        body: JSON.stringify({
          name: normalizeTextInput(editForm.name),
          email: normalizeTextInput(editForm.email, "email"),
          phone: normalizePhone(editForm.phone) ?? editForm.phone.trim(),
          message: editForm.message.trim(),
        }),
      });
      setEditOpen(false);
      setItems((prev) => prev.map((i) => (i.id === updated.id ? { ...i, ...updated } : i)));
      setSelected((s) => (s?.id === updated.id ? { ...s, ...updated } : s));
      setMsg("Pedido atualizado.");
    } catch (err) {
      const routed = routeApiErrors(err, ENROLLMENT_API_FIELDS, "Erro ao guardar.");
      editErrors.show(routed.fields, editFormRef.current);
      setEditError(routed.form);
    } finally {
      setBusy(false);
    }
  }

  async function deleteEnrollment(target: Enrollment) {
    if (
      !(await confirmDanger({
        text: `Eliminar definitivamente o pedido de ${target.name}? Esta ação não pode ser desfeita.`,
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
      setMsg("Pedido eliminado.");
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
    setMsg("");
    try {
      setModalities(await adminFetch<NewAthleteModality[]>("/api/admin/modalities"));
      setConvertOpen(true);
    } catch (err) {
      setMsg(err instanceof Error ? err.message : "Não foi possível carregar as modalidades.");
    }
  }

  async function onConverted(outcome: NewAthleteOutcome) {
    setConvertOpen(false);
    setMsg(
      outcome.kind === "reactivated"
        ? `${outcome.fullName} voltou a estar ativo e o pedido ficou ligado ao atleta. Foi cobrada apenas a mensalidade deste mês.`
        : `Atleta ${outcome.fullName} criado a partir do pedido.`,
    );
    await load().catch(console.error);
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="font-display text-4xl sm:text-5xl">Pedidos de inscrição</h1>
          <p className="mt-2 text-sm text-muted">
            Pedidos recebidos pelo formulário do site. Contacta a pessoa e, quando começar a treinar,
            converte o pedido em atleta. Para registar um atleta sem pedido, usa «Novo» em Atletas.
          </p>
        </div>
        <Button
          type="button"
          variant="outline"
          className="border-line-strong text-cream"
          disabled={listLoading || busy}
          onClick={() => void refreshList()}
        >
          Atualizar
        </Button>
      </div>

      {msg && (
        <p role="status" className="text-sm text-cream/70">
          {msg}
        </p>
      )}

      <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
        <div className="min-w-0 space-y-3">
        <AdminListBody
          loading={listLoading}
          empty={!listLoading && !items.length}
          emptyTitle="Sem pedidos de inscrição de momento."
          skeletonRows={6}
          skeletonCols={4}
        >
        <ResponsiveTable
          label="Pedidos de inscrição"
          rows={items}
          rowKey={(i) => i.id}
          breakpoint="lg"
          onSelect={selectEnrollment}
          isSelected={(i) => selected?.id === i.id}
          selectLabel="Ver pedido"
          columns={[
            {
              key: "date",
              header: "Data",
              className: "whitespace-nowrap",
              cell: (i) => formatDateTime(i.createdAt),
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
        {total > 0 && (
          <Pager
            page={page}
            limit={ADMIN_LIST_PAGE_SIZE}
            total={total}
            shown={items.length}
            busy={listLoading}
            onPageChange={(next) => void goToPage(next)}
          />
        )}
        </div>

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
                {formatDateTime(selected.createdAt)} ·{" "}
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
                {selectedConverted && selected.convertedMemberId && (
                  <p className="text-xs text-muted">
                    Convertido em atleta.{" "}
                    <Link
                      href={`/admin/atletas?registo=${encodeURIComponent(selected.convertedMemberId)}`}
                      className="text-accent-bright underline"
                    >
                      Ver atleta
                    </Link>
                  </p>
                )}
                {selected.status !== "HANDLED" && (
                  <Button variant="outline" disabled={busy} onClick={() => setStatus(selected.id, "HANDLED")}>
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
                  Eliminar pedido
                </Button>
              </div>
            </div>
          ) : (
            <p className="text-sm text-muted">Seleciona um pedido para ver os detalhes.</p>
          )}
        </aside>
      </div>

      {editOpen && selected && (
        <AdminModal title="Editar contacto" error={editError} onClose={() => setEditOpen(false)} size="lg">
            <form
              ref={editFormRef}
              onSubmit={submitEdit}
              className="space-y-3 text-cream"
              noValidate
              {...ANTI_AUTOFILL_FORM}
            >
              <FieldLabel htmlFor="enr-edit-name" required>
                Nome
              </FieldLabel>
              <Input
                id="enr-edit-name"
                value={editForm.name}
                onChange={(e) => setEditField("name", e.target.value)}
                required
                minLength={2}
                maxLength={120}
                {...ANTI_AUTOFILL_INPUT}
                {...editErrors.field("name")}
              />
              <FieldError id={editErrors.errorId("name")}>{editErrors.errors.name}</FieldError>
              <FieldLabel htmlFor="enr-edit-email" required>
                Email
              </FieldLabel>
              <Input
                id="enr-edit-email"
                type="email"
                value={editForm.email}
                onChange={(e) => setEditField("email", e.target.value)}
                required
                maxLength={254}
                {...ANTI_AUTOFILL_INPUT}
                {...editErrors.field("email")}
              />
              <FieldError id={editErrors.errorId("email")}>{editErrors.errors.email}</FieldError>
              <FieldLabel htmlFor="enr-edit-phone">Telefone</FieldLabel>
              <Input
                id="enr-edit-phone"
                value={editForm.phone}
                type="tel"
                onChange={(e) => setEditField("phone", e.target.value)}
                maxLength={40}
                {...ANTI_AUTOFILL_INPUT}
                {...editErrors.field("phone")}
              />
              <FieldError id={editErrors.errorId("phone")}>{editErrors.errors.phone}</FieldError>
              <FieldLabel htmlFor="enr-edit-message">Mensagem / notas</FieldLabel>
              <Textarea
                id="enr-edit-message"
                value={editForm.message}
                onChange={(e) => setEditField("message", e.target.value)}
                rows={4}
                maxLength={2000}
                {...editErrors.field("message")}
              />
              <FieldError id={editErrors.errorId("message")}>{editErrors.errors.message}</FieldError>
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
        <NewAthleteModal
          title="Converter em atleta"
          prefill={{
            fullName: selected.name,
            email: selected.email,
            phone: selected.phone ?? "",
            notes: selected.message ?? "",
            enrollmentId: selected.id,
          }}
          modalities={modalities}
          paymentsEnabled={modules.payments}
          plansEnabled={modules.plans}
          onClose={() => {
            setConvertOpen(false);
            void load().catch(console.error);
          }}
          onDone={onConverted}
        />
      )}
    </div>
  );
}