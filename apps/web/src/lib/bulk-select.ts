/** Ids of every option, in the order shown (for «Selecionar todas»). */
export function allOptionIds(options: ReadonlyArray<{ id: string }>): string[] {
  return options.map((option) => option.id);
}

/** True when there is at least one option and every one of them is selected. */
export function allOptionsSelected(
  options: ReadonlyArray<{ id: string }>,
  selected: ReadonlyArray<string>,
): boolean {
  return options.length > 0 && options.every((option) => selected.includes(option.id));
}

/**
 * Selection after «Selecionar todas» on a group that may hold ids not listed (for example a
 * modality that was unpublished later): the listed options are added, anything else is kept.
 */
export function selectAllKeepingUnlisted(
  options: ReadonlyArray<{ id: string }>,
  selected: ReadonlyArray<string>,
): string[] {
  const listed = new Set(options.map((option) => option.id));
  return [...selected.filter((id) => !listed.has(id)), ...allOptionIds(options)];
}