import type { KeyboardEvent } from "react";

/** Enter submits; Shift+Enter keeps a newline. Ignores IME composition, empty text, and busy. */
export function handleAssistantQuestionKeyDown(
  event: KeyboardEvent<HTMLTextAreaElement>,
  opts: { busy: boolean; value: string; onSubmit: () => void },
): void {
  if (event.key !== "Enter" || event.shiftKey) return;
  if (event.nativeEvent.isComposing) return;
  if (opts.busy) return;
  if (!opts.value.trim()) return;
  event.preventDefault();
  opts.onSubmit();
}
