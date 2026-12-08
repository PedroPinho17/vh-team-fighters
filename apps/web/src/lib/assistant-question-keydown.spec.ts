import { describe, expect, it, vi } from "vitest";
import { handleAssistantQuestionKeyDown } from "./assistant-question-keydown";
import type { KeyboardEvent } from "react";

function keyEvent(
  partial: Partial<KeyboardEvent<HTMLTextAreaElement>> & {
    key: string;
    shiftKey?: boolean;
    isComposing?: boolean;
  },
): KeyboardEvent<HTMLTextAreaElement> {
  return {
    key: partial.key,
    shiftKey: partial.shiftKey ?? false,
    preventDefault: partial.preventDefault ?? vi.fn(),
    nativeEvent: { isComposing: partial.isComposing ?? false },
  } as unknown as KeyboardEvent<HTMLTextAreaElement>;
}

describe("handleAssistantQuestionKeyDown", () => {
  it("submits on Enter when there is text", () => {
    const onSubmit = vi.fn();
    const preventDefault = vi.fn();
    handleAssistantQuestionKeyDown(keyEvent({ key: "Enter", preventDefault }), {
      busy: false,
      value: "quantos atletas?",
      onSubmit,
    });
    expect(preventDefault).toHaveBeenCalled();
    expect(onSubmit).toHaveBeenCalledTimes(1);
  });

  it("does nothing on Shift+Enter", () => {
    const onSubmit = vi.fn();
    const preventDefault = vi.fn();
    handleAssistantQuestionKeyDown(keyEvent({ key: "Enter", shiftKey: true, preventDefault }), {
      busy: false,
      value: "linha",
      onSubmit,
    });
    expect(preventDefault).not.toHaveBeenCalled();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("ignores composing, empty, and busy", () => {
    const onSubmit = vi.fn();
    handleAssistantQuestionKeyDown(keyEvent({ key: "Enter", isComposing: true }), {
      busy: false,
      value: "ok",
      onSubmit,
    });
    handleAssistantQuestionKeyDown(keyEvent({ key: "Enter" }), {
      busy: false,
      value: "   ",
      onSubmit,
    });
    handleAssistantQuestionKeyDown(keyEvent({ key: "Enter" }), {
      busy: true,
      value: "ok",
      onSubmit,
    });
    expect(onSubmit).not.toHaveBeenCalled();
  });
});
