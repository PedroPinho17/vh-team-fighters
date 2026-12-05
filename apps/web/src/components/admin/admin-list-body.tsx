"use client";

import type { ReactNode } from "react";
import { AdminEmptyState } from "@/components/admin/admin-empty-state";
import { TableSkeleton } from "@/components/admin/table-skeleton";

type AdminListBodyProps = {
  loading: boolean;
  empty: boolean;
  emptyTitle: string;
  emptyDescription?: string;
  actionLabel?: string;
  onAction?: () => void;
  skeletonRows?: number;
  skeletonCols?: number;
  children: ReactNode;
};

/** Loading skeleton → empty CTA → list content. */
export function AdminListBody({
  loading,
  empty,
  emptyTitle,
  emptyDescription,
  actionLabel,
  onAction,
  skeletonRows = 5,
  skeletonCols = 3,
  children,
}: AdminListBodyProps) {
  if (loading) {
    return <TableSkeleton rows={skeletonRows} cols={skeletonCols} />;
  }
  if (empty) {
    return (
      <AdminEmptyState
        title={emptyTitle}
        description={emptyDescription}
        actionLabel={actionLabel}
        onAction={onAction}
      />
    );
  }
  return <>{children}</>;
}
