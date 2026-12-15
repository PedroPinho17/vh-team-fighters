"use client";

import { MemberDetailDrawer } from "./members-grid/member-detail-drawer";
import { MemberDialogs } from "./members-grid/member-dialogs";
import { MemberFormModal } from "./members-grid/member-form-modal";
import { MembersFilters } from "./members-grid/members-filters";
import { MembersHeader } from "./members-grid/members-header";
import { MembersTable } from "./members-grid/members-table";
import type { MembersGridProps } from "./members-grid/types";
import { useMembersGrid } from "./members-grid/use-members-grid";

export { MemberDetailRecentPayments } from "./members-grid/member-detail-parts";
export { statusChangeConfirmText, validateMemberForm } from "./members-grid/utils";

/** Atletas / Sócios screen. The state lives in useMembersGrid; each part is in ./members-grid. */
export function MembersGrid(props: MembersGridProps) {
  const grid = useMembersGrid(props);
  return (
    <div className="space-y-6">
      <MembersHeader grid={grid} />
      <MembersFilters grid={grid} />
      <MembersTable grid={grid} />
      {grid.formOpen && <MemberFormModal grid={grid} />}
      {grid.detailId && grid.detail && <MemberDetailDrawer grid={grid} detail={grid.detail} />}
      <MemberDialogs grid={grid} />
    </div>
  );
}
