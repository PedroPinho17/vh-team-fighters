// @vitest-environment jsdom
import { act, cleanup, renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

const showError = vi.fn();
const showSuccess = vi.fn();

vi.mock("@/components/admin/admin-toast", () => ({
  useAdminToast: () => ({ toast: null, dismiss: vi.fn(), showError, showSuccess }),
}));
vi.mock("@/lib/revalidate-site", () => ({ revalidateSite: vi.fn(async () => ({ ok: true })) }));

import { useAdminSave } from "./use-admin-save";

afterEach(() => {
  cleanup();
  showError.mockReset();
  showSuccess.mockReset();
});

describe("useAdminSave onError", () => {
  it("lets the page route the failure and replace the toast text", async () => {
    const onError = vi.fn(() => "Corrige os campos assinalados.");
    const { result } = renderHook(() => useAdminSave());
    let ok = true;
    await act(async () => {
      ok = await result.current.run(
        async () => {
          throw new Error("O link do botão principal é inválido.");
        },
        { tags: [], onError },
      );
    });
    expect(ok).toBe(false);
    expect(onError).toHaveBeenCalledWith(expect.objectContaining({ message: "O link do botão principal é inválido." }));
    expect(showError).toHaveBeenCalledWith("Corrige os campos assinalados.");
  });

  it("keeps the error message when there is no onError (or it returns undefined)", async () => {
    const { result } = renderHook(() => useAdminSave());
    await act(async () => {
      await result.current.run(
        async () => {
          throw new Error("Falhou.");
        },
        { tags: [], onError: () => undefined },
      );
    });
    expect(showError).toHaveBeenCalledWith("Falhou.");
  });
});
