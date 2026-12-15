"use client";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { AdminModal, ModalActions } from "@/components/admin/admin-modal";
import { SendNotificationModal } from "@/components/admin/send-notification-modal";
import { PermanentDeleteMemberDialog } from "@/components/admin/permanent-delete-member-dialog";
import { AnonymiseMemberDialog } from "@/components/admin/anonymise-member-dialog";
import { EuroInput } from "@/components/ui/euro-input";
import { FieldError, FieldLabel } from "@/components/ui/field";
import { Textarea } from "@/components/ui/textarea";
import { chargeRowLabel } from "@/lib/billing";
import { formatEuroDisplay } from "@/lib/billing-ui";
import { ImportAthletesModal } from "@/components/admin/import-athletes-modal";
import { NewAthleteModal } from "@/components/admin/new-athlete-modal";
import type { MembersGridState } from "./use-members-grid";

/** Dialogs of the screen: new athlete, import, privacy, deletion, charges and notifications. */
export function MemberDialogs({ grid }: { grid: MembersGridState }) {
  const {
    modalityOptions,
    refreshList,
    drawerError,
    overrideCharge,
    setOverrideCharge,
    overrideEuros,
    setOverrideEuros,
    overrideReason,
    setOverrideReason,
    submitOverride,
    mode,
    paymentsEnabled,
    emailRemindersEnabled,
    withPlans,
    permanentDelete,
    setPermanentDelete,
    anonymise,
    setAnonymise,
    newAthleteOpen,
    setNewAthleteOpen,
    importAthletesOpen,
    setImportAthletesOpen,
    notify,
    setNotify,
    busy,
    memberErrors,
    genOpen,
    setGenOpen,
    genPeriod,
    setGenPeriod,
    genResult,
    onNewAthleteDone,
    onAnonymised,
    onPermanentDeleted,
    runGenerate,
    genLabel,
    genHint,
  } = grid;
  return (
    <>
      {newAthleteOpen && (
        <NewAthleteModal
          modalities={modalityOptions}
          paymentsEnabled={paymentsEnabled}
          plansEnabled={withPlans}
          onClose={() => setNewAthleteOpen(false)}
          onDone={onNewAthleteDone}
        />
      )}

      <ImportAthletesModal
        open={importAthletesOpen}
        modalities={modalityOptions}
        onClose={() => setImportAthletesOpen(false)}
        onCompleted={() => void refreshList(1)}
      />

      {anonymise && (
        <AnonymiseMemberDialog
          target={anonymise}
          onClose={() => setAnonymise(null)}
          onAnonymised={(name) => void onAnonymised(name)}
        />
      )}

      {permanentDelete && (
        <PermanentDeleteMemberDialog
          target={permanentDelete}
          onClose={() => setPermanentDelete(null)}
          onDeleted={onPermanentDeleted}
        />
      )}

      {overrideCharge && (
        <AdminModal
          title="Editar valor"
          error={drawerError || undefined}
          onClose={() => setOverrideCharge(null)}
          size="md"
        >
            <form onSubmit={submitOverride} noValidate className="space-y-3 text-cream">
              <p className="text-sm text-muted">
                {chargeRowLabel(overrideCharge.kind, overrideCharge.period)} · sugerido{" "}
                {formatEuroDisplay(overrideCharge.suggestedAmountCents)}
              </p>
              <FieldLabel htmlFor="override-amount" required>
                Novo valor
              </FieldLabel>
              <EuroInput
                id="override-amount"
                value={overrideEuros}
                onChange={(value) => {
                  memberErrors.clear("overrideAmount");
                  setOverrideEuros(value);
                }}
                required
                {...memberErrors.field("overrideAmount")}
              />
              <FieldError id={memberErrors.errorId("overrideAmount")}>{memberErrors.errors.overrideAmount}</FieldError>
              <FieldLabel htmlFor="override-reason" required>
                Motivo
              </FieldLabel>
              <Textarea
                id="override-reason"
                value={overrideReason}
                onChange={(e) => {
                  memberErrors.clear("overrideReason");
                  setOverrideReason(e.target.value);
                }}
                rows={3}
                required
                {...memberErrors.field("overrideReason")}
              />
              <FieldError id={memberErrors.errorId("overrideReason")}>{memberErrors.errors.overrideReason}</FieldError>
              <ModalActions>
                <Button type="button" variant="outline" onClick={() => setOverrideCharge(null)}>
                  Cancelar
                </Button>
                <Button type="submit" disabled={busy}>
                  Guardar
                </Button>
              </ModalActions>
            </form>
        </AdminModal>
      )}

      {notify && (
        <SendNotificationModal
          emailAvailable={emailRemindersEnabled}
          preselected={notify.preselected}
          onClose={() => setNotify(null)}
        />
      )}

      {genOpen && mode === "member" && (
        <AdminModal title={genLabel} onClose={() => setGenOpen(false)} size="md">
            <form onSubmit={runGenerate} noValidate className="space-y-3 text-cream">
              <p className="text-sm text-muted">{genHint}</p>
              <FieldLabel htmlFor="member-gen-period" required>
                Período
              </FieldLabel>
              <Input
                id="member-gen-period"
                value={genPeriod}
                onChange={(e) => {
                  memberErrors.clear("genPeriod");
                  setGenPeriod(e.target.value);
                }}
                required
                placeholder="2026 ou 2026-03"
                {...memberErrors.field("genPeriod")}
              />
              <FieldError id={memberErrors.errorId("genPeriod")}>{memberErrors.errors.genPeriod}</FieldError>
              {genResult && <p className="text-sm text-cream/85">{genResult}</p>}
              <ModalActions>
                <Button type="button" variant="outline" onClick={() => setGenOpen(false)}>
                  Cancelar
                </Button>
                <Button type="submit" disabled={busy}>
                  {busy ? "A gerar..." : "Gerar"}
                </Button>
              </ModalActions>
            </form>
        </AdminModal>
      )}
    </>
  );
}
