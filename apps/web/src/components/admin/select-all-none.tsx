"use client";

import { Button } from "@/components/ui/button";

type Props = {
  /** Plural noun for screen readers, e.g. "modalidades" (the group is announced as «Atalhos para modalidades»). */
  noun: string;
  onSelectAll: () => void;
  onSelectNone: () => void;
  /** Disable «Selecionar todas» when everything is already selected. */
  allSelected?: boolean;
  /** Disable «Nenhuma» when nothing is selected. */
  noneSelected?: boolean;
  /** Masculine groups (atletas) say «Selecionar todos» / «Nenhum». */
  gender?: "f" | "m";
  disabled?: boolean;
  className?: string;
};

/**
 * Two small buttons for a group of checkboxes: select every option or clear them all.
 * Put it right under the group legend; the checkboxes stay the source of truth (the parent owns
 * the list of ids and any rule that depends on it, such as the principal modality).
 */
export function SelectAllNone({
  noun,
  onSelectAll,
  onSelectNone,
  allSelected = false,
  noneSelected = false,
  gender = "f",
  disabled = false,
  className,
}: Props) {
  return (
    <div
      className={className ?? "flex flex-wrap gap-2"}
      role="group"
      aria-label={`Atalhos para ${noun}`}
    >
      <Button
        type="button"
        size="sm"
        variant="outline"
        onClick={onSelectAll}
        disabled={disabled || allSelected}
      >
        {gender === "m" ? "Selecionar todos" : "Selecionar todas"}
      </Button>
      <Button
        type="button"
        size="sm"
        variant="outline"
        onClick={onSelectNone}
        disabled={disabled || noneSelected}
      >
        {gender === "m" ? "Nenhum" : "Nenhuma"}
      </Button>
    </div>
  );
}