"use client";

import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { FieldError, FieldHint, FieldLabel } from "@/components/ui/field";
import { SelectAllNone } from "@/components/admin/select-all-none";
import { allOptionsSelected, selectAllKeepingUnlisted } from "@/lib/bulk-select";
import { ANTI_AUTOFILL_INPUT } from "@/lib/anti-autofill";
import type { PersonRole } from "./types";
import { SELECT_CLASS } from "./utils";
import type { PeopleState } from "./use-people";

/** Role, name, biography and modalities. */
export function PersonBasicFields({ screen }: { screen: PeopleState }) {
  const {
    modalities,
    form,
    setForm,
    fieldErrors,
    setFieldErrors,
    selectedModalities,
    applyModalityIds,
    toggleModality,
  } = screen;
  return (
    <>
      <FieldLabel htmlFor="people-role" required>
        Função
      </FieldLabel>
      <select
        id="people-role"
        className={SELECT_CLASS}
        value={form.role}
        onChange={(e) => setForm((f) => ({ ...f, role: e.target.value as PersonRole }))}
      >
        <option value="FIGHTER">Lutador</option>
        <option value="COACH">Treinador</option>
      </select>
      <FieldLabel htmlFor="people-name" required>
        Nome
      </FieldLabel>
      <Input
        id="people-name"
        value={form.name}
        onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
        required
        {...ANTI_AUTOFILL_INPUT}
        aria-invalid={fieldErrors.name ? true : undefined}
        aria-describedby={fieldErrors.name ? "people-name-err" : undefined}
      />
      <FieldError id="people-name-err">{fieldErrors.name}</FieldError>
      <FieldLabel htmlFor="people-bio" required>
        Biografia
      </FieldLabel>
      <Textarea
        id="people-bio"
        value={form.bio}
        onChange={(e) => setForm((f) => ({ ...f, bio: e.target.value }))}
        required
        aria-invalid={fieldErrors.bio ? true : undefined}
        aria-describedby={fieldErrors.bio ? "people-bio-err" : undefined}
      />
      <FieldError id="people-bio-err">{fieldErrors.bio}</FieldError>

      <fieldset className="space-y-2">
        <legend className="text-sm font-medium text-cream">Modalidades</legend>
        <p id="people-modalities-hint" className="text-xs text-muted">
          A principal aparece em destaque no cartão.
        </p>
        {modalities.length > 0 ? (
          <SelectAllNone
            noun="modalidades"
            allSelected={allOptionsSelected(modalities, form.modalityIds)}
            noneSelected={form.modalityIds.length === 0}
            onSelectAll={() =>
              applyModalityIds((current) => selectAllKeepingUnlisted(modalities, current))
            }
            onSelectNone={() => applyModalityIds(() => [])}
          />
        ) : null}
        <div className="flex flex-wrap gap-2" role="group" aria-describedby="people-modalities-hint">
          {modalities.map((m) => {
            const checked = form.modalityIds.includes(m.id);
            return (
              <label
                key={m.id}
                className={`flex min-h-11 cursor-pointer items-center gap-2 border px-3 py-1.5 text-sm sm:pointer-fine:min-h-0 ${
                  checked
                    ? "border-accent bg-accent/20 text-cream"
                    : "border-line-strong text-cream/75"
                }`}
              >
                <input
                  type="checkbox"
                  className="accent-accent"
                  checked={checked}
                  onChange={() => toggleModality(m.id)}
                />
                {m.name}
              </label>
            );
          })}
          {!modalities.length && (
            <p className="text-xs text-muted">Sem modalidades publicadas.</p>
          )}
        </div>
      </fieldset>

      {form.modalityIds.length > 0 ? (
        <>
          <FieldLabel htmlFor="people-primary-modality">Modalidade principal</FieldLabel>
          {form.modalityIds.length === 1 ? (
            <p id="people-primary-modality" className="text-sm text-cream/85">
              {selectedModalities[0]?.name ?? "Selecionada"}
            </p>
          ) : (
            <select
              id="people-primary-modality"
              className={SELECT_CLASS}
              value={form.primaryModalityId}
              onChange={(e) => {
                setForm((f) => ({ ...f, primaryModalityId: e.target.value }));
                setFieldErrors((prev) => {
                  const { primaryModalityId: _p, ...rest } = prev;
                  return rest;
                });
              }}
              required
              aria-invalid={fieldErrors.primaryModalityId ? true : undefined}
              aria-describedby={
                fieldErrors.primaryModalityId
                  ? "people-primary-err people-primary-hint"
                  : "people-primary-hint"
              }
            >
              <option value="">Escolhe a principal</option>
              {selectedModalities.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name}
                </option>
              ))}
            </select>
          )}
          <FieldError id="people-primary-err">{fieldErrors.primaryModalityId}</FieldError>
          <FieldHint id="people-primary-hint">
            A principal aparece em destaque no cartão.
          </FieldHint>
        </>
      ) : null}
    </>
  );
}
