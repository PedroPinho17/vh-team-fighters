"use client";

import { AdminModal, ModalActions } from "@/components/admin/admin-modal";
import { Button } from "@/components/ui/button";
import { FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { SELECT_CLASS } from "./utils";
import type { GraduacoesState } from "./use-graduacoes-admin";

/** «Notificar convocados». */
export function NotifyModal({ screen }: { screen: GraduacoesState }) {
  const { notifySession, setNotifySession, notifyForm, setNotifyForm, notifyResult, sendNotify } = screen;
  if (!notifySession) return null;
  return (
    <AdminModal title="Notificar convocados" onClose={() => setNotifySession(null)} size="lg">
      <div className="space-y-4">
        <div>
          <FieldLabel htmlFor="notify-channel">Canal</FieldLabel>
          <select
            id="notify-channel"
            className={SELECT_CLASS}
            value={notifyForm.channel}
            onChange={(e) =>
              setNotifyForm((f) => ({
                ...f,
                channel: e.target.value as typeof f.channel,
              }))
            }
          >
            <option value="EMAIL">Email</option>
            <option value="WHATSAPP">WhatsApp</option>
            <option value="EMAIL_AND_WHATSAPP">Email e WhatsApp</option>
          </select>
        </div>
        <div>
          <FieldLabel htmlFor="notify-subject">Assunto</FieldLabel>
          <Input
            id="notify-subject"
            value={notifyForm.subject}
            onChange={(e) => setNotifyForm((f) => ({ ...f, subject: e.target.value }))}
          />
        </div>
        <div>
          <FieldLabel htmlFor="notify-message">Mensagem</FieldLabel>
          <Textarea
            id="notify-message"
            value={notifyForm.message}
            onChange={(e) => setNotifyForm((f) => ({ ...f, message: e.target.value }))}
            rows={8}
          />
        </div>
        {notifyResult && (
          <div className="rounded-md border border-line p-3 text-sm text-cream" role="status">
            <p>
              Enviados: {notifyResult.emailCount} email · {notifyResult.whatsappCount} WhatsApp ·{" "}
              {notifyResult.skippedCount} ignorados
            </p>
            {notifyResult.recipients.some((r) => r.whatsappLink) && (
              <ul className="mt-2 space-y-1">
                {notifyResult.recipients
                  .filter((r) => r.whatsappLink)
                  .map((r) => (
                    <li key={r.memberId}>
                      <a
                        href={r.whatsappLink!}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-accent-bright underline"
                      >
                        Abrir WhatsApp — {r.fullName}
                      </a>
                    </li>
                  ))}
              </ul>
            )}
          </div>
        )}
      </div>
      <ModalActions>
        <Button type="button" variant="secondary" onClick={() => setNotifySession(null)}>
          Fechar
        </Button>
        {!notifyResult && (
          <Button type="button" onClick={() => void sendNotify()}>
            Enviar
          </Button>
        )}
      </ModalActions>
    </AdminModal>
  );
}
