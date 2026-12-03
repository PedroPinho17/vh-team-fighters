"use client";

import {
  type FormEvent,
  type ReactNode,
  useCallback,
  useEffect,
  useMemo,
  useState,
} from "react";
import { formatCentsAsEuros } from "@vh/shared";
import { adminFetch } from "@/lib/admin-api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  ChargeStatusBadge,
  MemberStatusBadge,
  OverdueBadge,
} from "@/components/admin/billing-access";
import {
  type AdminPlan,
  type ChargeRow,
  type MemberListItem,
  type MemberStatus,
  type PaymentMethod,
  type PlanKind,
  MEMBER_STATUS_LABEL,
  PAYMENT_METHOD_LABEL,
  currentPeriodMonth,
  currentPeriodYear,
  formatDatePt,
} from "@/lib/billing";
import { formatEuroDisplay, planSelectOptions } from "@/lib/billing-ui";
import { Pager } from "@/components/admin/pager";

const PAGE_SIZE = 50;
/** Charges shown in the detail drawer (newest due date first). */
const DRAWER_CHARGES_LIMIT = 12;

type MembersGridMode = "athlete" | "member";

type MembersListResponse = {
  items: MemberListItem[];
  total: number;
  page: number;
  limit: number;
};

type ChargesListResponse = { items: ChargeRow[]; total: number };

type RawPayment = {
  id: string;
  amountCents: number;
  method: PaymentMethod;
  paidAt: string;
  reference?: string | null;
};

type MemberDetail = MemberListItem & {
  nif?: string | null;
  birthDate?: string | null;
  guardianName?: string | null;
  guardianPhone?: string | null;
  guardianEmail?: string | null;
  notes?: string | null;
  joinedAt?: string | null;
  recentPayments?: RawPayment[];
};

type GenerateResult = {
  period: string;
  kind: PlanKind;
  created: number;
  skipped: number;
};

type MemberForm = {
  fullName: string;
  email: string;
  phone: string;
  nif: string;
  birthDate: string;
  status: MemberStatus;
  joinedAt: string;
  notes: string;
  trainingPlanId: string;
  membershipPlanId: string;
  memberNumber: string;
  isAthlete: boolean;
  isMember: boolean;
  guardianName: string;
  guardianPhone: string;
  guardianEmail: string;
  showGuardian: boolean;
};

function todayUtc(): string {
  return new Date().toISOString().slice(0, 10);
}

function emptyForm(mode: MembersGridMode): MemberForm {
  const today = todayUtc();
  return {
    fullName: "",
    email: "",
    phone: "",
    nif: "",
    birthDate: "",
    status: "ACTIVE",
    joinedAt: today,
    notes: "",
    trainingPlanId: "",
    membershipPlanId: "",
    memberNumber: "",
    isAthlete: mode === "athlete",
    isMember: mode === "member",
    guardianName: "",
    guardianPhone: "",
    guardianEmail: "",
    showGuardian: false,
  };
}

function memberToForm(m: MemberDetail): MemberForm {
  return {
    fullName: m.fullName,
    email: m.email ?? "",
    phone: m.phone ?? "",
    nif: m.nif ?? "",
    birthDate: m.birthDate?.slice(0, 10) ?? "",
    status: m.status,
    joinedAt: m.joinedAt?.slice(0, 10) ?? todayUtc(),
    notes: m.notes ?? "",
    trainingPlanId: m.trainingPlanId ?? "",
    membershipPlanId: m.membershipPlanId ?? "",
    memberNumber: m.memberNumber ?? "",
    isAthlete: m.isAthlete,
    isMember: m.isMember,
    guardianName: m.guardianName ?? "",
    guardianPhone: m.guardianPhone ?? "",
    guardianEmail: m.guardianEmail ?? "",
    showGuardian: Boolean(m.guardianName || m.guardianPhone || m.guardianEmail),
  };
}

function contactCell(m: MemberListItem) {
  const parts = [m.phone, m.email].filter(Boolean);
  if (!parts.length) return <span className="text-ink/40">—</span>;
  return (
    <div className="space-y-0.5 text-xs">
      {m.phone && <p>{m.phone}</p>}
      {m.email && (
        <p>
          <a className="text-accent underline" href={`mailto:${m.email}`}>
            {m.email}
          </a>
        </p>
      )}
    </div>
  );
}

export function MembersGrid({
  mode,
  title,
  subtitle,
  paymentsEnabled,
  membershipEnabled,
}: {
  mode: MembersGridMode;
  title: string;
  subtitle: string;
  paymentsEnabled: boolean;
  membershipEnabled: boolean;
}) {
  const planKind: PlanKind = mode === "athlete" ? "TRAINING" : "MEMBERSHIP";
  const listType = mode;

  const [plans, setPlans] = useState<AdminPlan[]>([]);
  const [items, setItems] = useState<MemberListItem[]>([]);
  const [total, setTotal] = useState(0);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<"" | MemberStatus>("");
  const [planFilter, setPlanFilter] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const [page, setPage] = useState(1);

  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<MemberForm>(() => emptyForm(mode));
  /** Member being edited (for its current plans, which may since have been deactivated). */
  const [editingDetail, setEditingDetail] = useState<MemberDetail | null>(null);

  const [detailId, setDetailId] = useState<string | null>(null);
  const [detail, setDetail] = useState<MemberDetail | null>(null);
  const [detailCharges, setDetailCharges] = useState<ChargeRow[]>([]);
  /** Error for the detail drawer, rendered inside it (the page message sits behind it). */
  const [drawerError, setDrawerError] = useState("");
  const [payMethod, setPayMethod] = useState<PaymentMethod>("CASH");

  const [genOpen, setGenOpen] = useState(false);
  const [genPeriod, setGenPeriod] = useState(
    mode === "athlete" ? currentPeriodMonth() : currentPeriodYear(),
  );
  const [genResult, setGenResult] = useState<string>("");

  const activePlans = useMemo(
    () => plans.filter((p) => p.active && p.kind === planKind),
    [plans, planKind],
  );

  /** Active plans of a kind, plus the edited member's current plan if it is now inactive. */
  function planOptions(kind: PlanKind) {
    const current =
      kind === "TRAINING" ? editingDetail?.trainingPlan : editingDetail?.membershipPlan;
    return planSelectOptions(
      plans.filter((p) => p.kind === kind && p.active),
      current,
    ).map((o) => (
      <option key={o.id} value={o.id} disabled={o.disabled}>
        {o.label}
      </option>
    ));
  }

  const loadPlans = useCallback(async () => {
    const primary = await adminFetch<AdminPlan[]>(
      `/api/admin/plans?kind=${planKind}&active=true`,
    );
    const merged = new Map(primary.map((p) => [p.id, p]));
    if (mode === "athlete" && membershipEnabled) {
      const extra = await adminFetch<AdminPlan[]>(`/api/admin/plans?kind=MEMBERSHIP&active=true`);
      for (const p of extra) merged.set(p.id, p);
    }
    if (mode === "member" && paymentsEnabled) {
      const extra = await adminFetch<AdminPlan[]>(`/api/admin/plans?kind=TRAINING&active=true`);
      for (const p of extra) merged.set(p.id, p);
    }
    setPlans([...merged.values()]);
  }, [planKind, mode, membershipEnabled, paymentsEnabled]);

  const loadMembers = useCallback(async () => {
    const params = new URLSearchParams({
      type: listType,
      page: String(page),
      limit: String(PAGE_SIZE),
    });
    if (statusFilter) params.set("status", statusFilter);
    if (planFilter) params.set("planId", planFilter);
    if (search.trim()) params.set("search", search.trim());
    const data = await adminFetch<MembersListResponse>(`/api/admin/members?${params}`);
    setItems(data.items);
    setTotal(data.total);
  }, [listType, statusFilter, planFilter, search, page]);

  // Back to the first page whenever the filters change.
  useEffect(() => {
    setPage(1);
  }, [listType, statusFilter, planFilter, search]);

  useEffect(() => {
    loadPlans().catch(console.error);
  }, [loadPlans]);

  useEffect(() => {
    loadMembers().catch(console.error);
  }, [loadMembers]);

  async function loadDetail(id: string) {
    // Charges come from the charges API so each row has paid / remaining amounts.
    const [data, charges] = await Promise.all([
      adminFetch<MemberDetail>(`/api/admin/members/${id}`),
      adminFetch<ChargesListResponse>(
        `/api/admin/charges?memberId=${encodeURIComponent(id)}&limit=${DRAWER_CHARGES_LIMIT}`,
      ),
    ]);
    setDetail(data);
    setDetailCharges(charges.items);
    setDetailId(id);
  }

  function openDetail(id: string) {
    setDrawerError("");
    loadDetail(id).catch((err) =>
      setMsg(err instanceof Error ? err.message : "Erro ao carregar o detalhe."),
    );
  }

  function closeDetail() {
    setDetailId(null);
    setDetail(null);
    setDetailCharges([]);
    setDrawerError("");
  }

  /** Errors go inside the drawer while it is open, otherwise to the page message. */
  function showError(message: string) {
    if (detailId) setDrawerError(message);
    else setMsg(message);
  }

  function openCreate() {
    setEditingId(null);
    setEditingDetail(null);
    setForm(emptyForm(mode));
    setFormOpen(true);
    setMsg("");
  }

  function openEdit(m: MemberListItem) {
    setEditingId(m.id);
    adminFetch<MemberDetail>(`/api/admin/members/${m.id}`)
      .then((d) => {
        setEditingDetail(d);
        setForm(memberToForm(d));
        setFormOpen(true);
        setMsg("");
      })
      .catch((err) => showError(err instanceof Error ? err.message : "Erro"));
  }

  function buildMemberBody() {
    const body: Record<string, unknown> = {
      fullName: form.fullName.trim(),
      email: form.email.trim() || null,
      phone: form.phone.trim() || null,
      nif: form.nif.trim() || null,
      birthDate: form.birthDate || null,
      status: form.status,
      joinedAt: form.joinedAt || null,
      notes: form.notes.trim() || null,
      isAthlete: form.isAthlete,
      isMember: form.isMember,
      guardianName: form.showGuardian ? form.guardianName.trim() || null : null,
      guardianPhone: form.showGuardian ? form.guardianPhone.trim() || null : null,
      guardianEmail: form.showGuardian ? form.guardianEmail.trim() || null : null,
    };
    if (form.isAthlete) {
      body.trainingPlanId = form.trainingPlanId || null;
    } else {
      body.trainingPlanId = null;
    }
    if (form.isMember) {
      body.membershipPlanId = form.membershipPlanId || null;
      body.memberNumber = form.memberNumber.trim() || null;
    } else {
      body.membershipPlanId = null;
      body.memberNumber = null;
    }
    return body;
  }

  async function submitForm(e: FormEvent) {
    e.preventDefault();
    if (mode === "athlete" && form.isAthlete && !form.trainingPlanId) {
      setMsg("Selecciona um plano de treino.");
      return;
    }
    if (mode === "member" && form.isMember && !form.membershipPlanId) {
      setMsg("Selecciona um plano de quota.");
      return;
    }
    // Only required where the field is shown (the API itself accepts no number).
    const memberNumberShown = mode === "member" || membershipEnabled;
    if (form.isMember && memberNumberShown && !form.memberNumber.trim()) {
      setMsg("Indica o número de sócio.");
      return;
    }
    setBusy(true);
    setMsg("");
    try {
      const body = buildMemberBody();
      if (editingId) {
        await adminFetch(`/api/admin/members/${editingId}`, {
          method: "PATCH",
          body: JSON.stringify(body),
        });
        setMsg("Registo atualizado.");
      } else {
        await adminFetch("/api/admin/members", {
          method: "POST",
          body: JSON.stringify(body),
        });
        setMsg("Registo criado.");
      }
      setFormOpen(false);
      setEditingId(null);
      setEditingDetail(null);
      await loadMembers();
      if (detailId) await loadDetail(detailId);
    } catch (err) {
      setMsg(err instanceof Error ? err.message : "Erro ao guardar.");
    } finally {
      setBusy(false);
    }
  }

  async function archiveMember(m: MemberListItem) {
    if (
      !confirm(
        `Arquivar ou remover «${m.fullName}»? Se houver histórico financeiro, o estado passará a «Saiu».`,
      )
    ) {
      return;
    }
    setBusy(true);
    try {
      await adminFetch(`/api/admin/members/${m.id}`, { method: "DELETE" });
      if (detailId === m.id) closeDetail();
      setMsg("Operação concluída.");
      await loadMembers();
    } catch (err) {
      showError(err instanceof Error ? err.message : "Erro.");
    } finally {
      setBusy(false);
    }
  }

  async function quickPay(c: ChargeRow) {
    const amountCents = c.remainingCents;
    if (amountCents < 1) return;
    if (
      !confirm(
        `Registar pagamento de ${formatEuroDisplay(amountCents)} (${PAYMENT_METHOD_LABEL[payMethod]}) para ${c.period}?`,
      )
    ) {
      return;
    }
    setBusy(true);
    setDrawerError("");
    try {
      // Send the exact amount confirmed above, never an implicit "whatever is left".
      await adminFetch(`/api/admin/charges/${c.id}/payments`, {
        method: "POST",
        body: JSON.stringify({ method: payMethod, amountCents }),
      });
      if (detailId) await loadDetail(detailId);
      await loadMembers();
      setMsg("Pagamento registado.");
    } catch (err) {
      setDrawerError(err instanceof Error ? err.message : "Erro no pagamento.");
    } finally {
      setBusy(false);
    }
  }

  async function runGenerate(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setGenResult("");
    try {
      const result = await adminFetch<GenerateResult>("/api/admin/charges/generate", {
        method: "POST",
        body: JSON.stringify({ period: genPeriod.trim(), kind: planKind }),
      });
      setGenResult(
        `Período ${result.period}: ${result.created} criada(s), ${result.skipped} ignorada(s) (já existentes ou sem plano compatível).`,
      );
      await loadMembers();
      if (detailId) await loadDetail(detailId);
    } catch (err) {
      setGenResult(err instanceof Error ? err.message : "Erro ao gerar.");
    } finally {
      setBusy(false);
    }
  }

  const genLabel =
    mode === "athlete" ? "Gerar mensalidades do mês" : "Gerar quotas do período";
  const genHint =
    mode === "athlete"
      ? "Formato YYYY-MM (ex.: 2026-03)"
      : "YYYY-MM para planos mensais ou YYYY para anuais";

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-5xl">{title}</h1>
          <p className="mt-2 text-sm text-cream/50">{subtitle}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button type="button" variant="secondary" onClick={() => setGenOpen(true)}>
            {genLabel}
          </Button>
          <Button type="button" onClick={openCreate}>
            Novo
          </Button>
        </div>
      </div>

      {msg && <p className="text-sm text-cream/70">{msg}</p>}

      <div className="grid gap-3 rounded-md border border-white/10 bg-[#171b21] p-4 md:grid-cols-2 lg:grid-cols-4">
        <div>
          <Label className="text-cream/70">Pesquisar</Label>
          <Input
            className="mt-1 border-white/15 bg-[#0d0f12] text-cream"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Nome, email, telefone…"
          />
        </div>
        <div>
          <Label className="text-cream/70">Estado</Label>
          <select
            className="mt-1 h-11 w-full rounded-md border border-white/15 bg-[#0d0f12] px-3 text-sm text-cream"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as "" | MemberStatus)}
          >
            <option value="">Todos</option>
            {(Object.keys(MEMBER_STATUS_LABEL) as MemberStatus[]).map((s) => (
              <option key={s} value={s}>
                {MEMBER_STATUS_LABEL[s]}
              </option>
            ))}
          </select>
        </div>
        <div>
          <Label className="text-cream/70">Plano</Label>
          <select
            className="mt-1 h-11 w-full rounded-md border border-white/15 bg-[#0d0f12] px-3 text-sm text-cream"
            value={planFilter}
            onChange={(e) => setPlanFilter(e.target.value)}
          >
            <option value="">Todos</option>
            {activePlans.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </div>
        <div className="flex items-end">
          <Button type="button" variant="outline" className="w-full border-white/20 text-cream" onClick={() => loadMembers()}>
            Actualizar lista
          </Button>
        </div>
      </div>

      <div className="overflow-x-auto border border-ink/10 bg-white text-ink">
        <table className="w-full min-w-[720px] text-left text-sm">
          <thead className="bg-ink text-cream">
            <tr>
              {mode === "member" && <th className="px-3 py-2">N.º Sócio</th>}
              <th className="px-3 py-2">Nome</th>
              <th className="px-3 py-2">Estado</th>
              <th className="px-3 py-2">
                {mode === "athlete" ? "Plano de treino" : "Plano de quota"}
              </th>
              <th className="px-3 py-2">Em atraso</th>
              <th className="px-3 py-2">Contacto</th>
              <th className="px-3 py-2 text-right">Acções</th>
            </tr>
          </thead>
          <tbody>
            {items.map((m) => (
              <tr key={m.id} className="border-t border-ink/10 hover:bg-cream/30">
                {mode === "member" && (
                  <td className="px-3 py-3 font-mono text-xs">{m.memberNumber ?? "—"}</td>
                )}
                <td className="px-3 py-3 font-medium">{m.fullName}</td>
                <td className="px-3 py-3">
                  <MemberStatusBadge status={m.status} />
                </td>
                <td className="px-3 py-3">
                  {mode === "athlete"
                    ? (m.trainingPlan?.name ?? "—")
                    : (m.membershipPlan?.name ?? "—")}
                </td>
                <td className="px-3 py-3">
                  <OverdueBadge count={m.overdueCount} />
                </td>
                <td className="px-3 py-3">{contactCell(m)}</td>
                <td className="px-3 py-3">
                  <div className="flex flex-wrap justify-end gap-1">
                    <Button size="sm" variant="outline" onClick={() => openDetail(m.id)}>
                      Detalhe
                    </Button>
                    <Button size="sm" variant="outline" onClick={() => openEdit(m)}>
                      Editar
                    </Button>
                    <Button size="sm" variant="destructive" onClick={() => archiveMember(m)}>
                      Arquivar
                    </Button>
                  </div>
                </td>
              </tr>
            ))}
            {!items.length && (
              <tr>
                <td
                  colSpan={mode === "member" ? 7 : 6}
                  className="px-3 py-8 text-center text-ink/50"
                >
                  Sem registos.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <Pager
        page={page}
        limit={PAGE_SIZE}
        total={total}
        shown={items.length}
        busy={busy}
        onPageChange={setPage}
      />

      {formOpen && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 p-4 sm:items-center">
          <ModalPanel className="max-h-[90vh] w-full max-w-lg overflow-y-auto">
            <form onSubmit={submitForm} className="space-y-3 text-ink">
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-display text-2xl">
                  {editingId ? "Editar registo" : "Novo registo"}
                </h2>
                <Button type="button" variant="ghost" size="sm" onClick={() => setFormOpen(false)}>
                  Fechar
                </Button>
              </div>
              <Label>Nome completo</Label>
              <Input
                value={form.fullName}
                onChange={(e) => setForm((f) => ({ ...f, fullName: e.target.value }))}
                required
              />
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <Label>Email</Label>
                  <Input
                    type="email"
                    value={form.email}
                    onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))}
                  />
                </div>
                <div>
                  <Label>Telefone</Label>
                  <Input
                    value={form.phone}
                    onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))}
                  />
                </div>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <Label>NIF</Label>
                  <Input
                    value={form.nif}
                    onChange={(e) => setForm((f) => ({ ...f, nif: e.target.value }))}
                  />
                </div>
                <div>
                  <Label>Data de nascimento</Label>
                  <Input
                    type="date"
                    value={form.birthDate}
                    onChange={(e) => setForm((f) => ({ ...f, birthDate: e.target.value }))}
                  />
                </div>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <Label>Estado</Label>
                  <select
                    className="h-11 w-full rounded-md border border-ink/20 px-3 text-sm"
                    value={form.status}
                    onChange={(e) =>
                      setForm((f) => ({ ...f, status: e.target.value as MemberStatus }))
                    }
                  >
                    {(Object.keys(MEMBER_STATUS_LABEL) as MemberStatus[]).map((s) => (
                      <option key={s} value={s}>
                        {MEMBER_STATUS_LABEL[s]}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <Label>Data de entrada</Label>
                  <Input
                    type="date"
                    value={form.joinedAt}
                    onChange={(e) => setForm((f) => ({ ...f, joinedAt: e.target.value }))}
                  />
                </div>
              </div>

              {mode === "athlete" && (
                <>
                  <Label>Plano de treino</Label>
                  <select
                    className="h-11 w-full rounded-md border border-ink/20 px-3 text-sm"
                    value={form.trainingPlanId}
                    onChange={(e) => setForm((f) => ({ ...f, trainingPlanId: e.target.value }))}
                    required={form.isAthlete}
                  >
                    <option value="">Selecionar</option>
                    {planOptions("TRAINING")}
                  </select>
                  {membershipEnabled && (
                    <div className="space-y-2 rounded-md border border-ink/10 p-3">
                      <label className="flex items-center gap-2 text-sm">
                        <input
                          type="checkbox"
                          checked={form.isMember}
                          onChange={(e) =>
                            setForm((f) => ({ ...f, isMember: e.target.checked }))
                          }
                        />
                        Também é sócio do clube
                      </label>
                      {form.isMember && (
                        <>
                          <Label>Número de sócio</Label>
                          <Input
                            value={form.memberNumber}
                            onChange={(e) =>
                              setForm((f) => ({ ...f, memberNumber: e.target.value }))
                            }
                            required
                          />
                          <Label>Plano de quota</Label>
                          <select
                            className="h-11 w-full rounded-md border border-ink/20 px-3 text-sm"
                            value={form.membershipPlanId}
                            onChange={(e) =>
                              setForm((f) => ({ ...f, membershipPlanId: e.target.value }))
                            }
                          >
                            <option value="">Selecionar</option>
                            {planOptions("MEMBERSHIP")}
                          </select>
                        </>
                      )}
                    </div>
                  )}
                </>
              )}

              {mode === "member" && (
                <>
                  <Label>Número de sócio</Label>
                  <Input
                    value={form.memberNumber}
                    onChange={(e) => setForm((f) => ({ ...f, memberNumber: e.target.value }))}
                    required
                  />
                  <Label>Plano de quota</Label>
                  <select
                    className="h-11 w-full rounded-md border border-ink/20 px-3 text-sm"
                    value={form.membershipPlanId}
                    onChange={(e) =>
                      setForm((f) => ({ ...f, membershipPlanId: e.target.value }))
                    }
                    required
                  >
                    <option value="">Selecionar</option>
                    {planOptions("MEMBERSHIP")}
                  </select>
                  {paymentsEnabled && (
                    <div className="space-y-2 rounded-md border border-ink/10 p-3">
                      <label className="flex items-center gap-2 text-sm">
                        <input
                          type="checkbox"
                          checked={form.isAthlete}
                          onChange={(e) =>
                            setForm((f) => ({ ...f, isAthlete: e.target.checked }))
                          }
                        />
                        Também é atleta (mensalidades)
                      </label>
                      {form.isAthlete && (
                        <>
                          <Label>Plano de treino</Label>
                          <select
                            className="h-11 w-full rounded-md border border-ink/20 px-3 text-sm"
                            value={form.trainingPlanId}
                            onChange={(e) =>
                              setForm((f) => ({ ...f, trainingPlanId: e.target.value }))
                            }
                          >
                            <option value="">Selecionar</option>
                            {planOptions("TRAINING")}
                          </select>
                        </>
                      )}
                    </div>
                  )}
                </>
              )}

              <Label>Notas internas</Label>
              <Textarea
                value={form.notes}
                onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))}
                rows={2}
              />

              <div className="rounded-md border border-ink/10">
                <button
                  type="button"
                  className="flex w-full items-center justify-between px-3 py-2 text-left text-sm font-medium"
                  onClick={() => setForm((f) => ({ ...f, showGuardian: !f.showGuardian }))}
                >
                  Encarregado de educação
                  <span className="text-ink/50">{form.showGuardian ? "−" : "+"}</span>
                </button>
                {form.showGuardian && (
                  <div className="space-y-2 border-t border-ink/10 p-3">
                    <Label>Nome</Label>
                    <Input
                      value={form.guardianName}
                      onChange={(e) => setForm((f) => ({ ...f, guardianName: e.target.value }))}
                    />
                    <Label>Telefone</Label>
                    <Input
                      value={form.guardianPhone}
                      onChange={(e) => setForm((f) => ({ ...f, guardianPhone: e.target.value }))}
                    />
                    <Label>Email</Label>
                    <Input
                      type="email"
                      value={form.guardianEmail}
                      onChange={(e) => setForm((f) => ({ ...f, guardianEmail: e.target.value }))}
                    />
                  </div>
                )}
              </div>

              <FormFooter busy={busy} editing={Boolean(editingId)} onCancel={() => setFormOpen(false)} />
              {msg && formOpen && (
                <p role="alert" className="text-sm text-ink/70">
                  {msg}
                </p>
              )}
            </form>
          </ModalPanel>
        </div>
      )}

      {detailId && detail && (
        <div className="fixed inset-0 z-40 flex justify-end bg-black/50">
          <aside className="flex h-full w-full max-w-md flex-col border-l border-white/10 bg-[#171b21] text-cream shadow-xl">
            <div className="flex items-center justify-between border-b border-white/10 p-4">
              <h2 className="font-display text-2xl">{detail.fullName}</h2>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="text-cream"
                onClick={closeDetail}
              >
                Fechar
              </Button>
            </div>
            <div className="flex-1 space-y-4 overflow-y-auto p-4 text-sm">
              {drawerError && (
                <p
                  role="alert"
                  className="rounded-md border border-red-400/40 bg-red-500/10 p-2 text-sm text-red-200"
                >
                  {drawerError}
                </p>
              )}
              <DetailMeta detail={detail} mode={mode} />
              <div>
                <p className="mb-2 text-xs font-semibold uppercase tracking-widest text-cream/45">
                  Cobranças
                </p>
                <ul className="space-y-2">
                  {detailCharges.map((c) => (
                    <li
                      key={c.id}
                      className="rounded-md border border-white/10 bg-[#0d0f12] p-3"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-medium">
                          {c.period} · {formatCentsAsEuros(c.amountCents)} €
                        </span>
                        <ChargeStatusBadge status={c.status} isOverdue={c.isOverdue} />
                      </div>
                      <p className="text-xs text-cream/45">
                        Vence a {formatDatePt(c.dueDate)}
                        {c.remainingCents > 0 && c.status !== "WAIVED" && (
                          <>
                            {" · em falta "}
                            <strong className="text-cream/80">
                              {formatEuroDisplay(c.remainingCents)}
                            </strong>
                          </>
                        )}
                      </p>
                      {(c.status === "PENDING" || c.status === "PARTIAL") && c.remainingCents > 0 && (
                        <div className="mt-2 flex flex-wrap items-center gap-2">
                          <select
                            className="h-9 rounded-md border border-white/15 bg-[#161a20] px-2 text-xs"
                            value={payMethod}
                            onChange={(e) => setPayMethod(e.target.value as PaymentMethod)}
                          >
                            {(Object.keys(PAYMENT_METHOD_LABEL) as PaymentMethod[]).map((m) => (
                              <option key={m} value={m}>
                                {PAYMENT_METHOD_LABEL[m]}
                              </option>
                            ))}
                          </select>
                          <Button
                            size="sm"
                            disabled={busy}
                            onClick={() => quickPay(c)}
                          >
                            Registar {formatEuroDisplay(c.remainingCents)}
                          </Button>
                        </div>
                      )}
                    </li>
                  ))}
                  {!detailCharges.length && (
                    <li className="text-cream/45">Sem cobranças.</li>
                  )}
                </ul>
              </div>
              <div>
                <p className="mb-2 text-xs font-semibold uppercase tracking-widest text-cream/45">
                  Pagamentos recentes
                </p>
                <ul className="space-y-2">
                  {(detail.recentPayments ?? []).map((p) => (
                    <li
                      key={p.id}
                      className="rounded-md border border-white/10 bg-[#0d0f12] p-3"
                    >
                      <p className="font-medium">
                        {formatCentsAsEuros(p.amountCents)} € · {PAYMENT_METHOD_LABEL[p.method]}
                      </p>
                      <p className="text-xs text-cream/45">
                        {formatDatePt(p.paidAt.slice(0, 10))}
                        {p.reference ? ` · ref. ${p.reference}` : ""}
                      </p>
                    </li>
                  ))}
                  {!(detail.recentPayments ?? []).length && (
                    <li className="text-cream/45">Sem pagamentos.</li>
                  )}
                </ul>
              </div>
              <div className="flex flex-wrap gap-2 pt-2">
                <Button size="sm" variant="secondary" onClick={() => openEdit(detail)}>
                  Editar
                </Button>
                <Button size="sm" variant="destructive" onClick={() => archiveMember(detail)}>
                  Arquivar
                </Button>
              </div>
            </div>
          </aside>
        </div>
      )}

      {genOpen && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/60 p-4">
          <ModalPanel className="w-full max-w-md">
            <form onSubmit={runGenerate} className="space-y-3 text-ink">
              <h2 className="font-display text-2xl">{genLabel}</h2>
              <p className="text-sm text-ink/55">{genHint}</p>
              <Label>Período</Label>
              <Input
                value={genPeriod}
                onChange={(e) => setGenPeriod(e.target.value)}
                required
                placeholder={mode === "athlete" ? "2026-03" : "2026 ou 2026-03"}
              />
              <div className="flex gap-2">
                <Button type="submit" disabled={busy}>
                  {busy ? "A gerar..." : "Gerar"}
                </Button>
                <Button type="button" variant="outline" onClick={() => setGenOpen(false)}>
                  Fechar
                </Button>
              </div>
              {genResult && <p className="text-sm text-ink/70">{genResult}</p>}
            </form>
          </ModalPanel>
        </div>
      )}
    </div>
  );
}

function ModalPanel({
  className,
  children,
}: {
  className?: string;
  children: ReactNode;
}) {
  return (
    <div
      className={`border border-ink/10 bg-white p-5 shadow-lg ${className ?? ""}`}
    >
      {children}
    </div>
  );
}

function FormFooter({
  busy,
  editing,
  onCancel,
}: {
  busy: boolean;
  editing: boolean;
  onCancel: () => void;
}) {
  return (
    <div className="flex gap-2 pt-2">
      <Button type="submit" disabled={busy}>
        {busy ? "A guardar..." : editing ? "Guardar" : "Criar"}
      </Button>
      <Button type="button" variant="outline" onClick={onCancel}>
        Cancelar
      </Button>
    </div>
  );
}

function DetailMeta({
  detail,
  mode,
}: {
  detail: MemberDetail;
  mode: MembersGridMode;
}) {
  return (
    <DetailBlock>
      <MemberStatusBadge status={detail.status} />
      {mode === "member" && detail.memberNumber && (
        <p className="text-cream/70">N.º sócio: {detail.memberNumber}</p>
      )}
      <p className="text-cream/70">
        {mode === "athlete"
          ? `Plano: ${detail.trainingPlan?.name ?? "—"}`
          : `Quota: ${detail.membershipPlan?.name ?? "—"}`}
      </p>
      <OverdueBadge count={detail.overdueCount} />
      {detail.email && (
        <p>
          <a className="text-accent underline" href={`mailto:${detail.email}`}>
            {detail.email}
          </a>
        </p>
      )}
      {detail.phone && <p>{detail.phone}</p>}
      {detail.nif && <p className="text-cream/55">NIF: {detail.nif}</p>}
      {detail.joinedAt && (
        <p className="text-cream/45">Entrada: {formatDatePt(detail.joinedAt.slice(0, 10))}</p>
      )}
      {detail.notes && (
        <p className="whitespace-pre-wrap rounded-md border border-white/10 bg-[#0d0f12] p-2 text-cream/80">
          {detail.notes}
        </p>
      )}
    </DetailBlock>
  );
}

function DetailBlock({ children }: { children: ReactNode }) {
  return <div className="space-y-1">{children}</div>;
}