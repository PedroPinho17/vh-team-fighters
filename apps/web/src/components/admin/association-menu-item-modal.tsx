"use client";

import { FormEvent, useMemo, useRef, useState } from "react";
import { formatCentsAsEuros } from "@vh/shared";
import { AdminModal, ModalActions } from "@/components/admin/admin-modal";
import { Button } from "@/components/ui/button";
import { EuroInput } from "@/components/ui/euro-input";
import { FieldError, FieldHint, FieldLabel } from "@/components/ui/field";
import { FileUpload } from "@/components/ui/file-upload";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { useFieldErrors } from "@/hooks/use-field-errors";
import { ADMIN_DISCARD_CONFIRM, formSnapshot } from "@/lib/admin-feedback";
import { buildDeleteConfirm } from "@/lib/admin-delete";
import { confirm, confirmDanger } from "@/lib/admin-dialog";
import type { AdminMenuCategory, AdminMenuItem } from "@/lib/association-menu";
import { eurosInputToCents } from "@/lib/billing";
import { normalizeTextInput } from "@/lib/form-ux";

/** Same ceiling as the API (9 999,99 €). */
export const MENU_PRICE_MAX_CENTS = 999_999;
export const MENU_DESCRIPTION_MAX = 500;

export type MenuItemPayload = {
  name: string;
  categoryId: string;
  priceCents: number;
  description: string | null;
  imageUrl: string | null;
  featured: boolean;
  available: boolean;
};

export type MenuItemForm = {
  name: string;
  categoryId: string;
  price: string;
  description: string;
  imageUrl: string | null;
  featured: boolean;
  available: boolean;
};

export function menuItemForm(item: AdminMenuItem | null, defaultCategoryId: string): MenuItemForm {
  if (!item) {
    return {
      name: "",
      categoryId: defaultCategoryId,
      price: "",
      description: "",
      imageUrl: null,
      featured: false,
      available: true,
    };
  }
  return {
    name: item.name,
    categoryId: item.categoryId,
    price: formatCentsAsEuros(item.priceCents, "pt"),
    description: item.description ?? "",
    imageUrl: item.imageUrl,
    featured: item.featured,
    available: item.available,
  };
}

/** Checks the form and builds the API body; field errors otherwise. */
export function validateMenuItemForm(
  form: MenuItemForm,
): { ok: true; payload: MenuItemPayload } | { ok: false; errors: Record<string, string> } {
  const errors: Record<string, string> = {};
  const name = normalizeTextInput(form.name);
  if (!name) errors.name = "Escreve o nome do prato.";
  if (!form.categoryId) errors.categoryId = "Escolhe a categoria.";
  const cents = form.price.trim() ? eurosInputToCents(form.price) : null;
  if (cents == null) errors.price = "Indica o preço, por exemplo 11,50.";
  else if (cents > MENU_PRICE_MAX_CENTS) errors.price = "O preço máximo é 9999,99 €.";
  const description = form.description.trim();
  if (description.length > MENU_DESCRIPTION_MAX) {
    errors.description = `A descrição tem no máximo ${MENU_DESCRIPTION_MAX} caracteres.`;
  }
  if (Object.keys(errors).length > 0) return { ok: false, errors };
  return {
    ok: true,
    payload: {
      name,
      categoryId: form.categoryId,
      priceCents: cents ?? 0,
      description: description || null,
      imageUrl: form.imageUrl || null,
      featured: form.featured,
      available: form.available,
    },
  };
}

type Props = {
  item: AdminMenuItem | null;
  categories: AdminMenuCategory[];
  defaultCategoryId: string;
  saving: boolean;
  onSave: (payload: MenuItemPayload) => Promise<boolean>;
  onDelete: (item: AdminMenuItem) => Promise<boolean>;
  onClose: () => void;
};

const CHECK_CLASS = "flex min-h-11 items-center gap-3 text-sm text-cream";

/** «Novo prato» / «Editar prato»: fields in the modal, Eliminar · Cancelar · Guardar in the footer. */
export function MenuItemModal({
  item,
  categories,
  defaultCategoryId,
  saving,
  onSave,
  onDelete,
  onClose,
}: Props) {
  const initial = useMemo(() => menuItemForm(item, defaultCategoryId), [item, defaultCategoryId]);
  const [form, setForm] = useState(initial);
  const formRef = useRef<HTMLFormElement>(null);
  const fe = useFieldErrors("ementa-prato");
  const dirty = formSnapshot(form) !== formSnapshot(initial);

  function patch<K extends keyof MenuItemForm>(key: K, value: MenuItemForm[K]) {
    fe.clear(key);
    setForm((f) => ({ ...f, [key]: value }));
  }

  async function close() {
    if (dirty && !(await confirm({ text: ADMIN_DISCARD_CONFIRM }))) return;
    onClose();
  }

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (saving) return;
    const result = validateMenuItemForm(form);
    if (!result.ok) {
      fe.show(result.errors, formRef.current);
      return;
    }
    fe.reset();
    if (await onSave(result.payload)) onClose();
  }

  async function remove() {
    if (!item) return;
    if (!(await confirmDanger({ text: buildDeleteConfirm(item.name, "este prato") }))) return;
    if (await onDelete(item)) onClose();
  }

  return (
    <AdminModal
      title={item ? "Editar prato" : "Novo prato"}
      description="Aparece na ementa digital logo que guardares."
      onClose={() => void close()}
      size="lg"
    >
      <form
        ref={formRef}
        id="ementa-prato-form"
        onSubmit={onSubmit}
        noValidate
        className="grid gap-4"
      >
        <div>
          <FieldLabel htmlFor="ementa-prato-name" required>
            Nome
          </FieldLabel>
          <Input
            id="ementa-prato-name"
            value={form.name}
            maxLength={140}
            required
            onChange={(e) => patch("name", e.target.value)}
            placeholder="Ex.: Bitoque da casa"
            {...fe.field("name")}
          />
          <FieldError id={fe.errorId("name")}>{fe.errors.name}</FieldError>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <FieldLabel htmlFor="ementa-prato-categoryId" required>
              Categoria
            </FieldLabel>
            <select
              id="ementa-prato-categoryId"
              value={form.categoryId}
              required
              onChange={(e) => patch("categoryId", e.target.value)}
              className="h-11 w-full rounded-md border border-line-strong bg-field px-3 text-sm text-cream"
              {...fe.field("categoryId")}
            >
              {categories.length === 0 ? <option value="">Cria primeiro uma categoria</option> : null}
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
            <FieldError id={fe.errorId("categoryId")}>{fe.errors.categoryId}</FieldError>
          </div>
          <div>
            <FieldLabel htmlFor="ementa-prato-price" required>
              Preço
            </FieldLabel>
            <EuroInput
              id="ementa-prato-price"
              value={form.price}
              required
              placeholder="0,00"
              onChange={(euros) => patch("price", euros)}
              {...fe.field("price")}
            />
            <FieldError id={fe.errorId("price")}>{fe.errors.price}</FieldError>
          </div>
        </div>

        <div>
          <FieldLabel htmlFor="ementa-prato-description">Descrição (opcional)</FieldLabel>
          <Textarea
            id="ementa-prato-description"
            value={form.description}
            rows={3}
            maxLength={MENU_DESCRIPTION_MAX}
            onChange={(e) => patch("description", e.target.value)}
            placeholder="Ex.: Com ovo estrelado, batata frita e arroz."
            {...fe.field("description", "ementa-prato-description-hint")}
          />
          <FieldError id={fe.errorId("description")}>{fe.errors.description}</FieldError>
          <FieldHint id="ementa-prato-description-hint">
            Uma linha curta chega. Os acompanhamentos são o mais útil.
          </FieldHint>
        </div>

        <FileUpload
          key={item?.id ?? "novo"}
          label="Fotografia (opcional)"
          folder="associacao"
          value={form.imageUrl}
          onChange={(key) => patch("imageUrl", key)}
          preview="square"
          hint="Sem fotografia o prato aparece só com o nome e o preço."
        />

        <div className="grid gap-1 border-t border-line pt-3">
          <label className={CHECK_CLASS}>
            <input
              type="checkbox"
              className="h-5 w-5"
              checked={form.featured}
              onChange={(e) => patch("featured", e.target.checked)}
            />
            Destacar como prato do dia
          </label>
          <label className={CHECK_CLASS}>
            <input
              type="checkbox"
              className="h-5 w-5"
              checked={form.available}
              onChange={(e) => patch("available", e.target.checked)}
            />
            Disponível (desmarca quando esgotar)
          </label>
        </div>
      </form>
      <ModalActions>
        {item ? (
          <Button
            type="button"
            variant="destructive"
            className="sm:mr-auto"
            disabled={saving}
            onClick={() => void remove()}
          >
            Eliminar
          </Button>
        ) : null}
        <Button type="button" variant="outline" onClick={() => void close()}>
          Cancelar
        </Button>
        <Button type="submit" form="ementa-prato-form" disabled={saving || (!!item && !dirty)}>
          {saving ? "A guardar…" : "Guardar"}
        </Button>
      </ModalActions>
    </AdminModal>
  );
}
