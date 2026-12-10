"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { adminFetch } from "@/lib/admin-api";
import { confirm, confirmDanger } from "@/lib/admin-dialog";
import { authClient } from "@/lib/auth-client";
import { can } from "@vh/shared";
import { normalizeRole } from "@/lib/roles";
import { BillingAccessGate, MemberStatusBadge, useBillingAccess } from "@/components/admin/billing-access";
import { AdminFilters } from "@/components/admin/admin-filters";
import { AdminListBody } from "@/components/admin/admin-list-body";
import { Pager } from "@/components/admin/pager";
import {
  PermanentDeleteMemberDialog,
  type PermanentDeleteTarget,
} from "@/components/admin/permanent-delete-member-dialog";
import { MemberAvatar } from "@/components/admin/member-avatar";
import { RegistrationBadge } from "@/components/admin/registration-badge";
import { ResponsiveTable, type ResponsiveColumn } from "@/components/admin/responsive-table";
import { Button } from "@/components/ui/button";
import { FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { useListLoading } from "@/hooks/use-admin-list-load";
import { MEMBER_STATUS_LABEL, type MemberStatus, adminDownload, formatDatePt } from "@/lib/billing";
import {
  buildMemberPaymentBody,
  exportTruncatedMessage,
  formatEuroDisplay,
} from "@/lib/billing-ui";
import { AdminModal, ModalActions } from "@/components/admin/admin-modal";
import { EuroInput } from "@/components/ui/euro-input";
import { PAYMENT_METHOD_LABEL, type PaymentMethod } from "@/lib/billing";
import { formatCentsAsEuros } from "@vh/shared";
import {
  type BulkLegacyResult,
  type RegistrationFilter,
  type RegistrationListResponse,
  type RegistrationRow,
  REGISTRATION_TABS,
  bulkLegacyConfirmText,
  bulkLegacyResultText,
  canMarkLegacy,
  canUndoLegacy,
  lisbonToday,
  registrationCards,
  registrationExportFilename,
  registrationExportPath,
  registrationListQuery,
  toggleAllSelection,
  toggleSelection,
} from "@/lib/registrations";
import {
  initialMemberStatusFromUrl,
  memberEstadoEmptyTitle,
  savedMessage,
  syncMemberEstadoInUrl,
} from "@/lib/members-list";

const PAGE_SIZE = 50;

type ModalityOption = { id: string; name: string };

const SELECT_CLASS =
  "mt-1 h-11 w-full rounded-md border border-line-strong bg-field px-3 text-sm text-cream focus-visible:border-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/60";

export default function AdminInscritosPage() {
  const access = useBillingAccess({ requirePayments: true });
  return (
    <BillingAccessGate access={access} title="Inscritos">
      <InscritosView />
    </BillingAccessGate>
  );
}

function InscritosView() {
  const { data: session } = authClient.useSession();
  const role = normalizeRole((session?.user as { role?: string } | undefined)?.role);
  const canPermanentDelete = can(role, "clube.atletas.eliminar_definitivo");
  const [tab, setTab] = useState<RegistrationFilter>("all");
  const [search, setSearch] = useState("");
  const [modalityId, setModalityId] = useState("");
  const [memberStatus, setMemberStatus] = useState<"" | MemberStatus>(() => initialMemberStatusFromUrl());
  const [page, setPage] = useState(1);
  const [data, setData] = useState<RegistrationListResponse | null>(null);
  const [modalities, setModalities] = useState<ModalityOption[]>([]);
  const [selected, setSelected] = useState<Set<string>>(() => new Set());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [skippedLines, setSkippedLines] = useState<string[]>([]);
  const [permanentDelete, setPermanentDelete] = useState<PermanentDeleteTarget | null>(null);
  const [payRow, setPayRow] = useState<RegistrationRow | null>(null);
  const [payEuros, setPayEuros] = useState("");
  const [payMethod, setPayMethod] = useState<PaymentMethod>("CASH");
  const [payError, setPayError] = useState("");
  const { loading, runLoad } = useListLoading();
  const payMethods = Object.keys(PAYMENT_METHOD_LABEL) as PaymentMethod[];

  const filters = useMemo(
    () => ({ status: tab, modalityId, memberStatus, search }),
    [tab, modalityId, memberStatus, search],
  );

  const load = useCallback(async () => {
    const query = registrationListQuery({ ...filters, page, limit: PAGE_SIZE });
    setData(await adminFetch<RegistrationListResponse>(`/api/admin/registrations?${query}`));
  }, [filters, page]);

  useEffect(() => {
    setPage(1);
    setSelected(new Set());
  }, [filters]);

  useEffect(() => {
    syncMemberEstadoInUrl(memberStatus);
  }, [memberStatus]);

  useEffect(() => {
    void runLoad(() =>
      load().catch((err: unknown) => {
        setError(err instanceof Error ? err.message : "Não foi possível carregar os inscritos.");
      }),
    );
  }, [load, runLoad]);

  useEffect(() => {
    adminFetch<ModalityOption[]>("/api/admin/modalities")
      .then(setModalities)
      .catch(() => setModalities([]));
  }, []);

  const rows = data?.items ?? [];
  const pageIds = rows.map((r) => r.memberId);
  const allOnPage = pageIds.length > 0 && pageIds.every((id) => selected.has(id));

  async function mutate(run: () => Promise<void>, fallback: string) {
    setBusy(true);
    setError("");
    setNotice("");
    setSkippedLines([]);
    try {
      await run();
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : fallback);
    } finally {
      setBusy(false);
    }
  }

  async function markLegacy(row: RegistrationRow) {
    const ok = await confirm({
      title: "Marcar como anterior à app?",
      text: `A inscrição de ${row.fullName} passa a não ser cobrada. Não é registado nenhum pagamento.`,
      confirmText: "Marcar",
    });
    if (!ok) return;
    await mutate(async () => {
      await adminFetch(`/api/admin/registrations/${encodeURIComponent(row.memberId)}/legacy`, { method: "POST" });
      setNotice(`Inscrição de ${row.fullName} marcada como anterior à app.`);
    }, "Não foi possível marcar a inscrição.");
  }

  async function undoLegacy(row: RegistrationRow) {
    const ok = await confirmDanger({
      title: "Anular «anterior à app»?",
      text: `A inscrição de ${row.fullName} volta a ficar por pagar, com o valor definido nas Definições.`,
      confirmText: "Anular",
    });
    if (!ok) return;
    await mutate(async () => {
      await adminFetch(`/api/admin/registrations/${encodeURIComponent(row.memberId)}/legacy`, { method: "DELETE" });
      setNotice(`A inscrição de ${row.fullName} volta a estar por pagar.`);
    }, "Não foi possível anular.");
  }

  async function markSelected() {
    const ids = [...selected];
    if (!ids.length) return;
    if (!(await confirm({ title: "Marcar como anteriores à app?", text: bulkLegacyConfirmText(ids.length), confirmText: "Marcar" }))) {
      return;
    }
    await mutate(async () => {
      const result = await adminFetch<BulkLegacyResult>("/api/admin/registrations/legacy", {
        method: "POST",
        body: JSON.stringify({ memberIds: ids }),
      });
      const text = bulkLegacyResultText(result);
      setNotice(text.summary);
      setSkippedLines(text.skipped);
      setSelected(new Set());
    }, "Não foi possível marcar os atletas selecionados.");
  }

  async function onExport(format: "csv" | "pdf") {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const { truncated } = await adminDownload(
        registrationExportPath(format, filters),
        registrationExportFilename(tab, format, lisbonToday()),
      );
      setNotice(exportTruncatedMessage(truncated) ?? `Exportação ${format.toUpperCase()} descarregada.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro na exportação.");
    } finally {
      setBusy(false);
    }
  }

  const columns: ResponsiveColumn<RegistrationRow>[] = [
    {
      key: "select",
      header: (
        <input
          type="checkbox"
          className="h-5 w-5 accent-accent"
          aria-label="Selecionar todos os atletas desta página"
          checked={allOnPage}
          onChange={() => setSelected((s) => toggleAllSelection(s, pageIds))}
        />
      ),
      cardLabel: "Selecionar",
      headerClassName: "w-10",
      cell: (r) => (
        <label className="-m-2 inline-flex min-h-11 min-w-11 cursor-pointer items-center justify-center sm:pointer-fine:min-h-0 sm:pointer-fine:min-w-0 sm:pointer-fine:m-0">
          <input
            type="checkbox"
            className="h-5 w-5 accent-accent"
            aria-label={`Selecionar ${r.fullName}`}
            checked={selected.has(r.memberId)}
            onChange={() => setSelected((s) => toggleSelection(s, r.memberId))}
          />
        </label>
      ),
    },
    {
      key: "name",
      header: "Nome",
      card: "title",
      className: "font-medium",
      cell: (r) => (
        <div className="flex items-center gap-3">
          <MemberAvatar fullName={r.fullName} photoKey={r.photoKey} />
          <span className="min-w-0">{r.fullName}</span>
        </div>
      ),
    },
    {
      key: "registration",
      header: "Inscrição",
      card: "badge",
      cell: (r) => <RegistrationBadge status={r.registrationStatus} owedCents={r.owedCents} note={r.waiverNote} />,
    },
    { key: "status", header: "Estado do atleta", cell: (r) => <MemberStatusBadge status={r.memberStatus} /> },
    {
      key: "modalities",
      header: "Modalidades",
      className: "text-xs",
      cell: (r) => (r.modalities.length ? r.modalities.map((m) => m.name).join(", ") : "—"),
    },
    { key: "joined", header: "Data de entrada", className: "whitespace-nowrap", cell: (r) => formatDatePt(r.joinedAt) },
    {
      key: "owed",
      header: "Valor em falta",
      className: "whitespace-nowrap text-right font-mono text-xs",
      headerClassName: "text-right",
      cell: (r) => (r.owedCents > 0 ? formatEuroDisplay(r.owedCents) : "—"),
    },
  ];

  const cards = registrationCards(data?.summary ?? null);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-4xl sm:text-5xl">Inscritos</h1>
          <p className="mt-2 max-w-2xl text-sm text-muted">
            A taxa de inscrição de cada atleta. «Anterior à app» é para quem já pagou antes de o clube usar
            esta aplicação: não é cobrada nem conta como receita.
          </p>
        </div>
        <div className="flex w-full flex-wrap gap-2 sm:w-auto [&>*]:flex-1 sm:[&>*]:flex-none">
          <Button type="button" variant="secondary" disabled={busy} onClick={() => onExport("pdf")}>
            Exportar PDF
          </Button>
          <Button type="button" variant="secondary" disabled={busy} onClick={() => onExport("csv")}>
            Exportar CSV
          </Button>
        </div>
      </div>

      <ul aria-label="Resumo das inscrições" className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        {cards.map((card) => (
          <li key={card.key}>
            <button
              type="button"
              aria-pressed={tab === card.key}
              onClick={() => setTab(card.key)}
              className={`flex h-full min-h-11 w-full flex-col items-start rounded-md border p-3 text-left transition ${
                tab === card.key ? "border-accent bg-panel-2" : "border-line bg-panel hover:bg-white/5"
              }`}
            >
              <span className="text-xs font-semibold uppercase tracking-widest text-muted">{card.label}</span>
              <span className="mt-1 font-display text-3xl text-cream">{loading && !data ? "…" : card.value}</span>
              {card.detail && <span className="text-xs text-cream/70">{card.detail}</span>}
            </button>
          </li>
        ))}
      </ul>

      <div role="tablist" aria-label="Estado da inscrição" className="flex flex-wrap gap-1 rounded-md border border-line bg-ink p-1">
        {REGISTRATION_TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={tab === t.id}
            className={`min-h-11 flex-1 whitespace-nowrap rounded px-3 py-1.5 text-xs font-semibold uppercase tracking-wider transition sm:pointer-fine:min-h-0 ${
              tab === t.id ? "bg-accent text-white" : "text-muted hover:bg-white/5 hover:text-cream"
            }`}
            onClick={() => setTab(t.id)}
          >
            {t.label}
          </button>
        ))}
      </div>

      <AdminFilters
        className="md:grid-cols-3"
        activeCount={(modalityId ? 1 : 0) + (memberStatus ? 1 : 0)}
        primary={
          <div>
            <FieldLabel className="text-cream/70" htmlFor="inscritos-search">
              Pesquisar
            </FieldLabel>
            <Input
              id="inscritos-search"
              type="search"
              className="mt-1 border-line-strong bg-ink text-cream"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Nome, email, telefone…"
            />
          </div>
        }
      >
        <div>
          <FieldLabel className="text-cream/70" htmlFor="inscritos-modality">
            Modalidade
          </FieldLabel>
          <select id="inscritos-modality" className={SELECT_CLASS} value={modalityId} onChange={(e) => setModalityId(e.target.value)}>
            <option value="">Todas</option>
            {modalities.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name}
              </option>
            ))}
          </select>
        </div>
        <div>
          <FieldLabel className="text-cream/70" htmlFor="inscritos-member-status">
            Estado do atleta
          </FieldLabel>
          <select
            id="inscritos-member-status"
            className={SELECT_CLASS}
            value={memberStatus}
            onChange={(e) => setMemberStatus(e.target.value as "" | MemberStatus)}
          >
            <option value="">Todos</option>
            {(Object.keys(MEMBER_STATUS_LABEL) as MemberStatus[]).map((s) => (
              <option key={s} value={s}>
                {MEMBER_STATUS_LABEL[s]}
              </option>
            ))}
          </select>
        </div>
      </AdminFilters>

      {notice && (
        <div role="status" className="space-y-1 rounded-md border border-emerald-400/40 bg-emerald-500/10 px-3 py-2 text-sm text-emerald-100">
          <p>{notice}</p>
          {skippedLines.length > 0 && (
            <ul className="list-disc pl-5 text-xs text-emerald-100/80">
              {skippedLines.map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
          )}
        </div>
      )}
      {error && (
        <p role="alert" className="text-sm text-red-200">
          {error}
        </p>
      )}

      {selected.size > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-accent/50 bg-panel-2 p-3">
          <p className="text-sm text-cream" aria-live="polite">
            {selected.size === 1 ? "1 atleta selecionado" : `${selected.size} atletas selecionados`}
          </p>
          <div className="flex w-full flex-wrap gap-2 sm:w-auto [&>*]:flex-1 sm:[&>*]:flex-none">
            <Button type="button" size="sm" variant="outline" disabled={busy} onClick={() => setSelected(new Set())}>
              Limpar seleção
            </Button>
            <Button type="button" size="sm" disabled={busy} onClick={markSelected}>
              Marcar selecionados como anteriores à app
            </Button>
          </div>
        </div>
      )}

      <AdminListBody
        loading={loading}
        empty={!loading && !rows.length}
        emptyTitle={memberEstadoEmptyTitle(memberStatus, "inscritos")}
        skeletonRows={8}
        skeletonCols={7}
      >
        <ResponsiveTable
          label="Inscritos"
          rows={rows}
          rowKey={(r) => r.memberId}
          columns={columns}
          minTableWidth={860}
          rowClassName={(r) => (selected.has(r.memberId) ? "bg-panel-2" : undefined)}
          actions={(r) => (
            <>
              {r.owedCents > 0 && (
                <Button
                  size="sm"
                  variant="destructive"
                  disabled={busy}
                  onClick={() => {
                    setPayError("");
                    setPayRow(r);
                    setPayEuros(formatCentsAsEuros(r.owedCents));
                    setPayMethod("CASH");
                  }}
                >
                  Pagar
                </Button>
              )}
              {canMarkLegacy(r.registrationStatus, r.owedCents, r.amountCents) && (
                <Button size="sm" variant="secondary" disabled={busy} onClick={() => markLegacy(r)}>
                  Marcar como anterior à app
                </Button>
              )}
              {canUndoLegacy(r.registrationStatus) && (
                <Button size="sm" variant="outline" disabled={busy} onClick={() => undoLegacy(r)}>
                  Anular
                </Button>
              )}
              <Link
                href={`/admin/atletas?registo=${encodeURIComponent(r.memberId)}`}
                className="inline-flex min-h-11 items-center rounded-md border border-line-strong px-3 text-xs font-semibold text-cream hover:bg-white/5 sm:pointer-fine:min-h-9"
              >
                Ver atleta
              </Link>
              {canPermanentDelete && r.memberStatus === "LEFT" && (
                <Button
                  size="sm"
                  variant="destructive"
                  disabled={busy}
                  onClick={() => setPermanentDelete({ id: r.memberId, fullName: r.fullName })}
                >
                  Eliminar definitivamente
                </Button>
              )}
            </>
          )}
        />
      </AdminListBody>

      <Pager
        page={page}
        limit={PAGE_SIZE}
        total={data?.total ?? 0}
        shown={rows.length}
        busy={busy}
        onPageChange={(next) => {
          setSelected(new Set());
          setPage(next);
        }}
      />

      {payRow && (
        <AdminModal
          title="Registar pagamento — inscrição"
          error={payError}
          onClose={() => setPayRow(null)}
          size="md"
        >
          <form
            className="space-y-3"
            onSubmit={async (e) => {
              e.preventDefault();
              const body = buildMemberPaymentBody({
                memberId: payRow.memberId,
                euros: payEuros,
                method: payMethod,
              });
              if (!body) {
                setPayError("Indique um valor válido.");
                return;
              }
              setBusy(true);
              setPayError("");
              try {
                await adminFetch("/api/admin/charges/pay-member", {
                  method: "POST",
                  body: JSON.stringify(body),
                });
                setPayRow(null);
                setNotice("Pagamento registado.");
                await load();
              } catch (err) {
                setPayError(err instanceof Error ? err.message : "Erro ao registar pagamento.");
              } finally {
                setBusy(false);
              }
            }}
          >
            <p className="text-sm text-muted">
              {payRow.fullName} · em falta <strong>{formatEuroDisplay(payRow.owedCents)}</strong>
            </p>
            <EuroInput id="inscritos-pay" value={payEuros} onChange={setPayEuros} required />
            <select
              className={SELECT_CLASS}
              value={payMethod}
              onChange={(e) => setPayMethod(e.target.value as PaymentMethod)}
            >
              {payMethods.map((m) => (
                <option key={m} value={m}>
                  {PAYMENT_METHOD_LABEL[m]}
                </option>
              ))}
            </select>
            <ModalActions>
              <Button type="submit" disabled={busy}>
                Registar
              </Button>
              <Button type="button" variant="outline" onClick={() => setPayRow(null)}>
                Cancelar
              </Button>
            </ModalActions>
          </form>
        </AdminModal>
      )}

      {permanentDelete && (
        <PermanentDeleteMemberDialog
          target={permanentDelete}
          onClose={() => setPermanentDelete(null)}
          onDeleted={async (fullName) => {
            setPermanentDelete(null);
            setNotice(savedMessage("athlete", "permanentlyDeleted", fullName));
            setSelected((prev) => {
              const next = new Set(prev);
              next.delete(permanentDelete.id);
              return next;
            });
            await load();
          }}
        />
      )}
    </div>
  );
}
