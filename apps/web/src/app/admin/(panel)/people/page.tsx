"use client";

import { AdminToast } from "@/components/admin/admin-toast";
import { PeopleList } from "./_people/people-list";
import { PersonModal } from "./_people/person-modal";
import { usePeople } from "./_people/use-people";

/** Lutadores / Treinadores. The state lives in usePeople; each part is in ./_people. */
export default function AdminPeoplePage() {
  const screen = usePeople();
  const { modalOpen, toast, dismiss } = screen;

  return (
    <div className="space-y-8">
      <PeopleList screen={screen} />

      {modalOpen ? <PersonModal screen={screen} /> : null}

      <AdminToast toast={toast} onDismiss={dismiss} />
    </div>
  );
}
