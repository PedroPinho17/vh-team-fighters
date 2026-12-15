"use client";

import { DEFAULT_BELT_PRESET } from "@vh/shared";
import { AdminModal, ModalActions } from "@/components/admin/admin-modal";
import { Button } from "@/components/ui/button";
import { FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import type { GraduacoesState } from "./use-graduacoes-admin";

/** Add or edit a level of the scale. */
export function RankModal({ screen }: { screen: GraduacoesState }) {
  const { saving, rankModal, setRankModal, rankForm, setRankForm, rankErrors, saveRank } = screen;
  if (!rankModal) return null;
  return (
    <AdminModal
      title={rankModal === "create" ? "Adicionar nível" : "Editar nível"}
      onClose={() => setRankModal(null)}
      size="md"
    >
      <div className="space-y-4">
        <div>
          <FieldLabel htmlFor="rank-name">Nome</FieldLabel>
          <Input
            id="rank-name"
            value={rankForm.name}
            onChange={(e) => setRankForm((f) => ({ ...f, name: e.target.value }))}
            aria-invalid={Boolean(rankErrors.name)}
          />
          <FieldError id="rank-name-err">{rankErrors.name}</FieldError>
        </div>
        <div>
          <FieldLabel>Cores sugeridas</FieldLabel>
          <div className="mt-2 flex flex-wrap gap-2">
            {DEFAULT_BELT_PRESET.map((preset) => (
              <button
                key={preset.colorHex}
                type="button"
                title={preset.name}
                className={cn(
                  "size-8 rounded-full border",
                  rankForm.colorHex === preset.colorHex
                    ? "border-accent ring-2 ring-accent"
                    : "border-line",
                )}
                style={{ backgroundColor: preset.colorHex }}
                onClick={() =>
                  setRankForm((f) => ({
                    ...f,
                    colorHex: preset.colorHex,
                    name: f.name || preset.name,
                  }))
                }
              />
            ))}
          </div>
        </div>
        <div>
          <FieldLabel htmlFor="rank-color">Código de cor</FieldLabel>
          <Input
            id="rank-color"
            value={rankForm.colorHex}
            onChange={(e) => setRankForm((f) => ({ ...f, colorHex: e.target.value }))}
            aria-invalid={Boolean(rankErrors.colorHex)}
          />
          <FieldError id="rank-color-err">{rankErrors.colorHex}</FieldError>
        </div>
      </div>
      <ModalActions>
        <Button type="button" variant="secondary" onClick={() => setRankModal(null)}>
          Cancelar
        </Button>
        <Button type="button" disabled={saving} onClick={() => void saveRank()}>
          Guardar
        </Button>
      </ModalActions>
    </AdminModal>
  );
}
