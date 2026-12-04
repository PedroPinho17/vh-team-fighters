import { beforeEach, describe, expect, it } from "vitest";
import {
  ADMIN_DELETE_DELAYED_MESSAGE,
  ADMIN_DELETE_SUCCESS_MESSAGE,
  ADMIN_SAVE_DELAYED_MESSAGE,
  publishedMessage,
  ADMIN_SAVE_ERROR_MESSAGE,
  ADMIN_SAVE_SUCCESS_MESSAGE,
  ADMIN_TOAST_SUCCESS_MS,
  ADMIN_VIEW_SITE_LINK,
  buildErrorToast,
  buildSuccessToast,
  resetToastIdSequence,
  saveButtonState,
  shouldWarnBeforeLeave,
} from "./admin-feedback";

describe("admin feedback helpers", () => {
  beforeEach(() => {
    resetToastIdSequence();
  });

  it("buildSuccessToast uses pt-PT published copy and Ver site link", () => {
    const toast = buildSuccessToast();
    expect(toast.message).toBe(ADMIN_SAVE_SUCCESS_MESSAGE);
    expect(toast.tone).toBe("success");
    expect(toast.dismissMs).toBe(ADMIN_TOAST_SUCCESS_MS);
    expect(toast.link).toEqual(ADMIN_VIEW_SITE_LINK);
  });

  it("buildErrorToast is persistent and falls back to default pt-PT reason", () => {
    expect(buildErrorToast(null).message).toBe(ADMIN_SAVE_ERROR_MESSAGE);
    expect(buildErrorToast("  ").dismissMs).toBeNull();
    expect(buildErrorToast("Falha na API").message).toBe("Falha na API");
    expect(buildErrorToast("Falha na API").tone).toBe("error");
  });

  it("saveButtonState disables when clean or saving and shows A guardar…", () => {
    expect(saveButtonState({ saving: false, dirty: false })).toEqual({
      disabled: true,
      label: "Guardar",
    });
    expect(saveButtonState({ saving: false, dirty: true })).toEqual({
      disabled: false,
      label: "Guardar",
    });
    expect(saveButtonState({ saving: true, dirty: true })).toEqual({
      disabled: true,
      label: "A guardar…",
    });
  });

  it("only claims 'publicadas' when the site refresh succeeded", () => {
    expect(publishedMessage("save", true)).toBe(ADMIN_SAVE_SUCCESS_MESSAGE);
    expect(publishedMessage("save", false)).toBe(
      "Guardado. O site pode demorar até 5 minutos a atualizar.",
    );
    expect(publishedMessage("save", false, "Plano desativado e retirado do site.")).toBe(
      ADMIN_SAVE_DELAYED_MESSAGE,
    );
    expect(publishedMessage("delete", true)).toBe(ADMIN_DELETE_SUCCESS_MESSAGE);
    expect(publishedMessage("delete", false)).toBe(ADMIN_DELETE_DELAYED_MESSAGE);
    expect(ADMIN_SAVE_DELAYED_MESSAGE).not.toMatch(/publicad/);
  });

  it("shouldWarnBeforeLeave only when dirty and not saving", () => {
    expect(shouldWarnBeforeLeave(true, false)).toBe(true);
    expect(shouldWarnBeforeLeave(true, true)).toBe(false);
    expect(shouldWarnBeforeLeave(false, false)).toBe(false);
  });
});
