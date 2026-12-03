"use client";

import { FormEvent, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { authClient } from "@/lib/auth-client";
import { adminFetch, ApiError } from "@/lib/admin-api";
import { getPublicModules, PUBLIC_MODULE_DEFAULTS, type PublicModules } from "@/lib/modules";
import { isAdminOrAbove, normalizeRole } from "@/lib/roles";
import { type AdminPlan } from "@/lib/billing";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

type Enrollment = {
  id: string;
  name: string;
  email: string;
  phone?: string | null;
  message?: string | null;
  status: string;
  createdAt: string;
  erasedAt?: string | null;
};

type MemberListItem = {
  id: string;
  enrollmentId?: string | null;
};

type MembersListResponse = {
  items: MemberListItem[];
  total: number;
};

const statusLabel: Record<string, string> = {
  NEW: "Nova",
  SENT: "Email enviado",
  FAILED: "Falha no email",
  HANDLED: "Tratada",
};

export default function AdminEnrollmentsPage() {
  const { data: session } = authClient.useSession();
  const [items, setItems] = useState<Enrollment[]>([]);
  const [selected, setSelected] = useState<Enrollment | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");

  const [modules, setModules] = useState<PublicModules>(PUBLIC_MODULE_DEFAULTS);
  const [convertedIds, setConvertedIds] = useState<Set<string>>(new Set());

  const [convertOpen, setConvertOpen] = useState(false);
  const [trainingPlans, setTrainingPlans] = useState<AdminPlan[]>([]);
  const [membershipPlans, setMembershipPlans] = useState<AdminPlan[]>([]);
  const [convertPlanId, setConvertPlanId] = useState("");
  const [convertNotes, setConvertNotes] = useState("");
  const [convertIsMember, setConvertIsMember] = useState(false);
  const [convertMemberNumber, setConvertMemberNumber] = useState("");
  const [convertMembershipPlanId, setConvertMembershipPlanId] = useState("");

  const role = normalizeRole((session?.user as { role?: string } | undefined)?.role);
  const canConvert = isAdminOrAbove(role) && modules.payments;

  async function load() {
    setItems(await adminFetch<Enrollment[]>("/api/admin/enrollments"));
  }

  useEffect(() => {
    if (!session) return;
    load().catch(console.error);
    getPublicModules()
      .then(setModules)
      .catch(() => setModules(PUBLIC_MODULE_DEFAULTS));
  }, [session]);

  useEffect(() => {
    if (!session || !canConvert) return;
    let cancelled = false;
    (async () => {
      try {
        const data = await adminFetch<MembersListResponse>(
          "/api/admin/members?type=athlete&limit=500",
        );
        if (cancelled) return;
        const ids = new Set<string>();
        for (const m of data.items) {
          if (m.enrollmentId) ids.add(m.enrollmentId);
        }
        setConvertedIds(ids);
      } catch {
        if (!cancelled) setConvertedIds(new Set());
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [session, canConvert]);

  const selectedConverted = useMemo(
    () => (selected ? convertedIds.has(selected.id) : false),
    [selected, convertedIds],
  );

  const selectedErased = Boolean(selected?.erasedAt);

  async function setStatus(id: string, status: string) {
    setBusy(true);
    setMsg("");
    try {
      const updated = await adminFetch<Enrollment>(`/api/admin/enrollments/${id}/status`, {
        method: "PATCH",
        body: JSON.stringify({ status }),
      });
      setItems((prev) => prev.map((i) => (i.id === id ? updated : i)));
      setSelected((s) => (s?.id === id ? updated : s));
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
      !confirm(
        "Apagar dados pessoais desta inscrição (RGPD)? Nome/email/telefone/mensagem serão anonimizados. Irreversível.",
      )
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

  async function openConvert() {
    if (!selected) return;
    setConvertOpen(true);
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
      setMsg(err instanceof Error ? err.message : "Erro ao carregar planos.");
      setConvertOpen(false);
    }
  }

  async function submitConvert(e: FormEvent) {
    e.preventDefault();
    if (!selected) return;
    setBusy(true);
    setMsg("");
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
      setConvertedIds((prev) => new Set(prev).add(selected.id));
      setConvertOpen(false);
      setMsg("__convert_ok__");
      await load();
    } catch (err) {
      if (err instanceof ApiError && err.status === 409) {
        setMsg(
          err.message ||
            "Esta inscrição já foi convertida em atleta (ou existe um conflito de dados).",
        );
        setConvertedIds((prev) => new Set(prev).add(selected.id));
      } else {
        setMsg(err instanceof Error ? err.message : "Erro ao converter.");
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-5xl">Inscrições</h1>
        <p className="mt-2 text-sm text-cream/50">
          Pedidos recebidos pelo formulário público. Marca como tratada quando contactares a pessoa.
        </p>
      </div>

      {msg && (
        <p className="text-sm text-cream/70">
          {msg === "__convert_ok__" ? (
            <>
              Atleta criado com sucesso.{" "}
              <Link href="/admin/atletas" className="text-accent underline">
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
        <div className="overflow-x-auto border border-ink/10 bg-white text-ink">
          <table className="w-full text-left text-sm">
            <thead className="bg-ink text-cream">
              <tr>
                <th className="px-3 py-2">Data</th>
                <th className="px-3 py-2">Nome</th>
                <th className="px-3 py-2">Email</th>
                <th className="px-3 py-2">Estado</th>
              </tr>
            </thead>
            <tbody>
              {items.map((i) => (
                <tr
                  key={i.id}
                  className={`cursor-pointer border-t border-ink/10 hover:bg-cream/40 ${
                    selected?.id === i.id ? "bg-cream/60" : ""
                  }`}
                  onClick={() => setSelected(i)}
                >
                  <td className="px-3 py-3 whitespace-nowrap">
                    {new Date(i.createdAt).toLocaleString("pt-PT")}
                  </td>
                  <td className="px-3 py-3 font-medium">
                    {i.name}
                    {canConvert && convertedIds.has(i.id) && (
                      <span className="ml-2 text-xs text-ink/50">(convertida)</span>
                    )}
                  </td>
                  <td className="px-3 py-3">{i.email}</td>
                  <td className="px-3 py-3">{statusLabel[i.status] ?? i.status}</td>
                </tr>
              ))}
              {!items.length && (
                <tr>
                  <td colSpan={4} className="px-3 py-8 text-center text-ink/50">
                    Sem inscrições de momento.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        <aside className="border border-white/10 bg-[#171b21] p-5">
          {selected ? (
            <div className="space-y-3 text-sm">
              <h2 className="font-display text-3xl text-cream">{selected.name}</h2>
              <p>
                <a className="text-accent underline" href={`mailto:${selected.email}`}>
                  {selected.email}
                </a>
              </p>
              {selected.phone && (
                <p>
                  <a className="text-accent underline" href={`tel:${selected.phone.replace(/\s/g, "")}`}>
                    {selected.phone}
                  </a>
                </p>
              )}
              <p className="text-cream/45">
                {new Date(selected.createdAt).toLocaleString("pt-PT")} ·{" "}
                {statusLabel[selected.status] ?? selected.status}
              </p>
              {selected.message && (
                <p className="whitespace-pre-wrap rounded-md border border-white/10 bg-ink/40 p-3 text-cream/80">
                  {selected.message}
                </p>
              )}
              <div className="flex flex-col gap-2 pt-2">
                {canConvert && !selectedConverted && !selectedErased && (
                  <Button disabled={busy} onClick={openConvert}>
                    Converter em atleta
                  </Button>
                )}
                {selectedConverted && (
                  <p className="text-xs text-cream/50">Esta inscrição já foi convertida em atleta.</p>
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
              </div>
            </div>
          ) : (
            <p className="text-sm text-cream/45">Seleciona uma inscrição para ver detalhes.</p>
          )}
        </aside>
      </div>

      {convertOpen && selected && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/60 p-4">
          <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto border border-ink/10 bg-white p-5 shadow-lg">
            <form onSubmit={submitConvert} className="space-y-3 text-ink">
              <h2 className="font-display text-2xl">Converter em atleta</h2>
              <p className="text-sm text-ink/60">{selected.name}</p>
              <Label>Plano de treino</Label>
              <select
                className="h-11 w-full rounded-md border border-ink/20 px-3 text-sm"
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
              <Label>Notas (opcional)</Label>
              <Textarea
                value={convertNotes}
                onChange={(e) => setConvertNotes(e.target.value)}
                rows={3}
              />
              {modules.membership && (
                <div className="space-y-2 rounded-md border border-ink/10 p-3">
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
                      <Label>Número de sócio</Label>
                      <Input
                        value={convertMemberNumber}
                        onChange={(e) => setConvertMemberNumber(e.target.value)}
                        required
                      />
                      <Label>Plano de quota</Label>
                      <select
                        className="h-11 w-full rounded-md border border-ink/20 px-3 text-sm"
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
              <div className="flex gap-2">
                <Button type="submit" disabled={busy}>
                  {busy ? "A converter..." : "Converter"}
                </Button>
                <Button type="button" variant="outline" onClick={() => setConvertOpen(false)}>
                  Fechar
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}