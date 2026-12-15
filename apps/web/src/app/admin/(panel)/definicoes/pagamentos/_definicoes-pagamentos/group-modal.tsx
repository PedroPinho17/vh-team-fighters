"use client";

import { AdminModal, ModalActions } from "@/components/admin/admin-modal";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { EuroInput } from "@/components/ui/euro-input";
import { FieldError, FieldHint, FieldLabel } from "@/components/ui/field";
import { ORDER_FIELD_HINT } from "@/lib/next-list-order";
import type { DefinicoesPagamentosState } from "./use-definicoes-pagamentos";

/** Create / edit a price group. */
export function GroupModal({ screen }: { screen: DefinicoesPagamentosState }) {
  const {
    settingsErrors,
    editingGroupId,
    groupForm,
    setGroupForm,
    busy,
    closeGroupEditor,
    saveGroup,
  } = screen;
  if (!editingGroupId) return null;
  return (
    <AdminModal
      title={editingGroupId === "new" ? "Novo grupo" : "Editar grupo"}
      onClose={closeGroupEditor}
      size="lg"
    >
        <form onSubmit={saveGroup} noValidate className="space-y-3">
          <div>
            <FieldLabel htmlFor="pg-name" required>
              Nome
            </FieldLabel>
            <Input
              id="pg-name"
              value={groupForm.name}
              onChange={(e) => {
                settingsErrors.clear("groupName");
                setGroupForm((f) => ({ ...f, name: e.target.value }));
              }}
              required
              {...settingsErrors.field("groupName")}
            />
            <FieldError id={settingsErrors.errorId("groupName")}>{settingsErrors.errors.groupName}</FieldError>
          </div>
          <div>
            <FieldLabel htmlFor="pg-monthly" required>
              Mensal
            </FieldLabel>
            <EuroInput
              id="pg-monthly"
              value={groupForm.monthlyEuros}
              onChange={(euros) => {
                settingsErrors.clear("groupMonthly");
                setGroupForm((f) => ({ ...f, monthlyEuros: euros }));
              }}
              required
              {...settingsErrors.field("groupMonthly")}
            />
            <FieldError id={settingsErrors.errorId("groupMonthly")}>{settingsErrors.errors.groupMonthly}</FieldError>
          </div>
          <div>
            <FieldLabel htmlFor="pg-addon">Adicional (opcional)</FieldLabel>
            <EuroInput
              id="pg-addon"
              value={groupForm.addOnEuros}
              onChange={(euros) => {
                settingsErrors.clear("groupAddOn");
                setGroupForm((f) => ({ ...f, addOnEuros: euros }));
              }}
              placeholder="Vazio = igual ao mensal"
              {...settingsErrors.field("groupAddOn")}
            />
            <FieldError id={settingsErrors.errorId("groupAddOn")}>{settingsErrors.errors.groupAddOn}</FieldError>
          </div>
          <div>
            <FieldLabel htmlFor="pg-sort">Ordem</FieldLabel>
            <Input
              id="pg-sort"
              type="number"
              min={0}
              step={1}
              inputMode="numeric"
              value={groupForm.sortOrder}
              onChange={(e) => setGroupForm((f) => ({ ...f, sortOrder: e.target.value }))}
              aria-describedby="pg-sort-hint"
            />
            <FieldHint id="pg-sort-hint">{ORDER_FIELD_HINT}</FieldHint>
          </div>
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={groupForm.active}
              onChange={(e) => setGroupForm((f) => ({ ...f, active: e.target.checked }))}
            />
            Ativo
          </label>
          <ModalActions>
            <Button type="submit" disabled={busy}>
              Guardar
            </Button>
            <Button type="button" variant="outline" onClick={closeGroupEditor}>
              Cancelar
            </Button>
          </ModalActions>
        </form>
    </AdminModal>
  );
}
