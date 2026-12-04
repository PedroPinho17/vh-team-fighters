import { beforeEach, describe, expect, it } from "vitest";
import {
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

  it("shouldWarnBeforeLeave only when dirty and not saving", () => {
    expect(shouldWarnBeforeLeave(true, false)).toBe(true);
    expect(shouldWarnBeforeLeave(true, true)).toBe(false);
    expect(shouldWarnBeforeLeave(false, false)).toBe(false);
  });
});
