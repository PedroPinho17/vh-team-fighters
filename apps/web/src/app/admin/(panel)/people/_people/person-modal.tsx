"use client";

import { Button } from "@/components/ui/button";
import { AdminModal, ModalActions } from "@/components/admin/admin-modal";
import { EntityTranslationsPanel, UNSAVED_PT_REASON } from "@/components/admin/entity-translations-panel";
import { ANTI_AUTOFILL_FORM } from "@/lib/anti-autofill";
import { parsePersonTitles } from "@/lib/people-form";
import type { PeopleState } from "./use-people";
import { PersonBasicFields } from "./person-basic-fields";
import { PersonProfileFields } from "./person-profile-fields";
import { PersonCareerFields } from "./person-career-fields";

/** Create / edit a person. */
export function PersonModal({ screen }: { screen: PeopleState }) {
  const {
    canTranslate,
    deeplConfigured,
    saving,
    editingId,
    form,
    translating,
    dirty,
    setTranslationDirty,
    button,
    onSaveAndTranslate,
    closeModal,
    onSubmit,
  } = screen;
  return (
    <AdminModal
      title={editingId ? "Editar registo" : "Novo registo"}
      onClose={() => {
        void closeModal();
      }}
      size="xl"
    >
      <form
        key={editingId ?? "new"}
        id="people-form"
        onSubmit={onSubmit}
        noValidate
        className="grid gap-3"
        {...ANTI_AUTOFILL_FORM}
      >
      <PersonBasicFields screen={screen} />

      <PersonProfileFields screen={screen} />

      <PersonCareerFields screen={screen} />

        {editingId ? (
          <div className="mt-6">
            <EntityTranslationsPanel
              entityType="person"
              entityId={editingId}
              disabled={dirty}
              onDirtyChange={setTranslationDirty}
              disabledReason={UNSAVED_PT_REASON}
              fields={[
                { field: "bio", ptValue: form.bio },
                {
                  field: "titles",
                  ptValue: parsePersonTitles(form.titles).join("\n"),
                },
              ]}
            />
          </div>
        ) : null}
        <ModalActions>
          <Button type="button" variant="outline" onClick={() => void closeModal()}>
            Cancelar
          </Button>
          {canTranslate && deeplConfigured ? (
            <Button
              type="button"
              variant="secondary"
              disabled={saving || translating || (!dirty && !!editingId)}
              onClick={() => void onSaveAndTranslate()}
            >
              Guardar e traduzir
            </Button>
          ) : null}
          <Button type="submit" form="people-form" disabled={button.disabled}>
            {button.label}
          </Button>
        </ModalActions>
      </form>
    </AdminModal>
  );
}
