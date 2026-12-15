"use client";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { AdminModal, ModalActions } from "@/components/admin/admin-modal";
import { FieldError, FieldLabel } from "@/components/ui/field";
import { DateField } from "@/components/ui/date-field";
import { Textarea } from "@/components/ui/textarea";
import { KrajeeFileInput } from "@/components/krajee-file-input";
import { type MemberStatus, MEMBER_STATUS_LABEL } from "@/lib/billing";
import { ANTI_AUTOFILL_FORM, ANTI_AUTOFILL_INPUT } from "@/lib/anti-autofill";
import type { MembersGridState } from "./use-members-grid";
import { MemberFormProfileFields } from "./member-form-profile-fields";

/** Create / edit form of an athlete or member. */
export function MemberFormModal({ grid }: { grid: MembersGridState }) {
  const {
    formOpen,
    editingId,
    form,
    setForm,
    formRef,
    setField,
    closeMemberForm,
    submitForm,
    busy,
    msg,
    memberErrors,
  } = grid;
  return (
    <AdminModal
      title={editingId ? "Editar registo" : "Novo registo"}
      onClose={() => void closeMemberForm()}
      size="lg"
    >
        <form
          ref={formRef}
          onSubmit={submitForm}
          className="space-y-3 text-cream"
          noValidate
          {...ANTI_AUTOFILL_FORM}
        >
          <FieldLabel htmlFor="member-full-name" required>
            Nome completo
          </FieldLabel>
          <Input
            id="member-full-name"
            value={form.fullName}
            onChange={(e) => setField("fullName", { fullName: e.target.value })}
            {...ANTI_AUTOFILL_INPUT}
            required
            {...memberErrors.field("fullName")}
          />
          <FieldError id={memberErrors.errorId("fullName")}>{memberErrors.errors.fullName}</FieldError>
          <div className="grid gap-3 md:grid-cols-2">
            <div>
              <FieldLabel htmlFor="member-email">Email</FieldLabel>
              <Input
                id="member-email"
                type="email"
                inputMode="email"
                {...ANTI_AUTOFILL_INPUT}
                value={form.email}
                onChange={(e) => setField("email", { email: e.target.value })}
                {...memberErrors.field("email")}
              />
              <FieldError id={memberErrors.errorId("email")}>{memberErrors.errors.email}</FieldError>
            </div>
            <div>
              <FieldLabel htmlFor="member-phone">Telefone</FieldLabel>
              <Input
                id="member-phone"
                type="tel"
                inputMode="tel"
                {...ANTI_AUTOFILL_INPUT}
                value={form.phone}
                onChange={(e) => setField("phone", { phone: e.target.value })}
                {...memberErrors.field("phone")}
              />
              <FieldError id={memberErrors.errorId("phone")}>{memberErrors.errors.phone}</FieldError>
            </div>
          </div>
          <div className="grid gap-3 md:grid-cols-2">
            <div>
              <FieldLabel htmlFor="member-nif">NIF</FieldLabel>
              <Input
                id="member-nif"
                inputMode="numeric"
                autoComplete="off"
                value={form.nif}
                onChange={(e) => setField("nif", { nif: e.target.value })}
                {...memberErrors.field("nif")}
              />
              <FieldError id={memberErrors.errorId("nif")}>{memberErrors.errors.nif}</FieldError>
            </div>
            <div>
              <FieldLabel htmlFor="member-birth">Data de nascimento</FieldLabel>
              <DateField
                id="member-birth"
                value={form.birthDate || null}
                onChange={(iso) => setForm((f) => ({ ...f, birthDate: iso ?? "" }))}
                birthDate
                clearable
              />
            </div>
          </div>
          <div className="grid gap-3 md:grid-cols-2">
            <div>
              <FieldLabel htmlFor="member-status">Estado</FieldLabel>
              <select
                id="member-status"
                className="h-11 w-full rounded-md border border-line-strong bg-field px-3 text-sm text-cream focus-visible:border-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/60"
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
              <FieldLabel htmlFor="member-joined">Data de entrada</FieldLabel>
              <DateField
                id="member-joined"
                value={form.joinedAt || null}
                onChange={(iso) => setForm((f) => ({ ...f, joinedAt: iso ?? "" }))}
                clearable
              />
            </div>
          </div>

          <KrajeeFileInput
            label="Foto"
            folder="members"
            value={form.photoKey || null}
            onChange={(key) => setForm((f) => ({ ...f, photoKey: key ?? "" }))}
            preview="square"
            hint="JPEG, PNG, WebP ou AVIF. Máximo 10 MB."
          />
          <FieldLabel htmlFor="member-address">Morada</FieldLabel>
          <Textarea
            id="member-address"
            value={form.address}
            onChange={(e) => setForm((f) => ({ ...f, address: e.target.value }))}
            rows={2}
          />
          <div>
            <FieldLabel htmlFor="member-cc">N.º Cartão de Cidadão</FieldLabel>
            <p className="mb-1 text-xs text-muted">Opcional</p>
            <Input
              id="member-cc"
              value={form.citizenCardNumber}
              onChange={(e) => setForm((f) => ({ ...f, citizenCardNumber: e.target.value }))}
              autoComplete="off"
            />
          </div>
          <MemberFormProfileFields grid={grid} />

          {msg && formOpen && (
            <p role="alert" className="text-sm text-cream/85">
              {msg}
            </p>
          )}
          <FormFooter busy={busy} editing={Boolean(editingId)} onCancel={() => void closeMemberForm()} />
        </form>
    </AdminModal>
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
    <ModalActions>
      <Button type="button" variant="outline" onClick={onCancel}>
        Cancelar
      </Button>
      <Button type="submit" disabled={busy}>
        {busy ? "A guardar..." : editing ? "Guardar" : "Criar"}
      </Button>
    </ModalActions>
  );
}
