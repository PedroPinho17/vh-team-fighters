"use client";

import { useCallback, useEffect, useState } from "react";
import { adminFetch } from "@/lib/admin-api";
import { AdminModal, ModalActions } from "@/components/admin/admin-modal";
import { NotificationQueue } from "@/components/admin/notification-queue";
import { Pager } from "@/components/admin/pager";
import { Button } from "@/components/ui/button";
import {
  CHANNEL_LABEL,
  formatDateTimePt,
  historyAudienceLabel,
  historyTotalsLabel,
  type NotificationDetail,
  type NotificationSummary,
} from "@/lib/notifications";

const PAGE_SIZE = 10;

/**
 * «Histórico de notificações» in Pagamentos: what was sent, by whom, and the WhatsApp
 * lists still open («Continuar» reopens the list where it stopped).
 */
export function NotificationHistory({ refreshKey = 0 }: { refreshKey?: number }) {
  const [items, setItems] = useState<NotificationSummary[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [open, setOpen] = useState<NotificationDetail | null>(null);
  const [openError, setOpenError] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const data = await adminFetch<{ items: NotificationSummary[]; total: number }>(
        `/api/admin/notifications?page=${page}&limit=${PAGE_SIZE}`,
      );
      setItems(data.items);
      setTotal(data.total);
      setError("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Não foi possível carregar o histórico.");
    } finally {
      setLoading(false);
    }
  }, [page]);

  useEffect(() => {
    void load();
  }, [load, refreshKey]);

  async function openDetail(id: string) {
    setOpenError("");
    try {
      setOpen(await adminFetch<NotificationDetail>(`/api/admin/notifications/${id}`));
    } catch (err) {
      setOpenError(err instanceof Error ? err.message : "Não foi possível abrir a notificação.");
    }
  }

  return (
    <section aria-labelledby="notification-history-title" className="space-y-3">
      <h2 id="notification-history-title" className="font-display text-3xl">
        Histórico de notificações
      </h2>
      {(error || openError) && (
        <p role="alert" className="text-sm text-red-300">
          {error || openError}
        </p>
      )}
      {loading && !items.length ? (
        <p className="text-sm text-muted">A carregar...</p>
      ) : !items.length ? (
        <p className="rounded-md border border-line p-4 text-sm text-muted">
          Ainda não foram enviadas notificações. Usa «Enviar notificação» para avisar atletas por email ou WhatsApp.
        </p>
      ) : (
        <ul className="divide-y divide-line rounded-md border border-line">
          {items.map((n) => (
            <li key={n.id} className="flex flex-col gap-2 p-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0">
                <p className="text-sm font-medium">
                  {n.templateLabel} · {CHANNEL_LABEL[n.channel]}
                </p>
                <p className="text-xs text-muted">
                  {formatDateTimePt(n.createdAt)}
                  {n.createdBy ? ` · ${n.createdBy}` : ""} · {historyAudienceLabel(n)}
                </p>
                <p className="text-xs text-muted">{historyTotalsLabel(n)}</p>
              </div>
              <div className="flex items-center gap-2">
                {!!n.whatsappPending && (
                  <span className="rounded-md border border-amber-400/40 bg-amber-500/10 px-2 py-0.5 text-xs text-amber-100">
                    {n.whatsappPending} por enviar no WhatsApp
                  </span>
                )}
                <Button type="button" size="sm" variant="secondary" onClick={() => void openDetail(n.id)}>
                  {n.whatsappPending ? "Continuar" : "Ver"}
                </Button>
              </div>
            </li>
          ))}
        </ul>
      )}
      <Pager page={page} limit={PAGE_SIZE} total={total} shown={items.length} busy={loading} onPageChange={setPage} />

      {open && (
        <AdminModal
          title={`${open.templateLabel} · ${CHANNEL_LABEL[open.channel]}`}
          description={`${formatDateTimePt(open.createdAt)} · ${historyAudienceLabel(open)}`}
          onClose={() => {
            setOpen(null);
            void load();
          }}
          size="xl"
        >
          <NotificationQueue detail={open} onChange={setOpen} />
          <ModalActions>
            <Button
              type="button"
              onClick={() => {
                setOpen(null);
                void load();
              }}
            >
              Fechar
            </Button>
          </ModalActions>
        </AdminModal>
      )}
    </section>
  );
}
