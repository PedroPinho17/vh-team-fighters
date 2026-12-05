import { beforeEach, describe, expect, it, vi } from "vitest";

const fire = vi.fn();
const close = vi.fn();
const stopTimer = vi.fn();
const resumeTimer = vi.fn();
const getPopup = vi.fn();

vi.mock("sweetalert2", () => ({
  default: {
    fire,
    close,
    stopTimer,
    resumeTimer,
    getPopup,
  },
}));

vi.mock("sweetalert2/dist/sweetalert2.min.css", () => ({}));
vi.mock("./admin-dialog.css", () => ({}));

describe("admin-dialog", () => {
  beforeEach(() => {
    fire.mockReset();
    close.mockReset();
    getPopup.mockReset();
    vi.resetModules();
  });

  it("confirmDanger returns true when confirmed and focuses Cancel", async () => {
    fire.mockResolvedValue({ isConfirmed: true });
    const { confirmDanger } = await import("./admin-dialog");
    await expect(confirmDanger({ text: "Apagar «X»?" })).resolves.toBe(true);
    expect(fire).toHaveBeenCalledWith(
      expect.objectContaining({
        text: "Apagar «X»?",
        focusCancel: true,
        confirmButtonText: "Apagar",
        cancelButtonText: "Cancelar",
        showCancelButton: true,
        allowEscapeKey: true,
      }),
    );
    const arg = fire.mock.calls[0][0] as { customClass: { popup: string } };
    expect(arg.customClass.popup).toContain("admin-swal-danger");
  });

  it("confirmDanger returns false when cancelled / Esc", async () => {
    fire.mockResolvedValue({ isConfirmed: false, isDismissed: true });
    const { confirmDanger } = await import("./admin-dialog");
    await expect(confirmDanger({ text: "Apagar?" })).resolves.toBe(false);
  });

  it("confirm uses Continuar by default and does not focus Cancel", async () => {
    fire.mockResolvedValue({ isConfirmed: true });
    const { confirm } = await import("./admin-dialog");
    await expect(confirm({ text: "Continuar?" })).resolves.toBe(true);
    expect(fire).toHaveBeenCalledWith(
      expect.objectContaining({
        text: "Continuar?",
        focusCancel: false,
        confirmButtonText: "Continuar",
        cancelButtonText: "Cancelar",
      }),
    );
  });

  it("confirm respects custom confirmText", async () => {
    fire.mockResolvedValue({ isConfirmed: false });
    const { confirm } = await import("./admin-dialog");
    await expect(confirm({ text: "Ok?", confirmText: "Sim" })).resolves.toBe(false);
    expect(fire).toHaveBeenCalledWith(expect.objectContaining({ confirmButtonText: "Sim" }));
  });

  it("toastSuccess is top-end with timer; toastError has no timer", async () => {
    fire.mockResolvedValue({});
    const { toastSuccess, toastError } = await import("./admin-dialog");
    await toastSuccess("Guardado.");
    expect(fire).toHaveBeenCalledWith(
      expect.objectContaining({
        toast: true,
        position: "top-end",
        timer: 4000,
        timerProgressBar: true,
        showCloseButton: true,
      }),
    );
    fire.mockClear();
    await toastError("Falhou.");
    expect(fire).toHaveBeenCalledWith(
      expect.objectContaining({
        toast: true,
        position: "top-end",
        showCloseButton: true,
      }),
    );
    const errArg = fire.mock.calls[0][0] as { timer?: number };
    expect(errArg.timer).toBeUndefined();
  });

  it("alertError shows a blocking dialog", async () => {
    fire.mockResolvedValue({});
    const { alertError } = await import("./admin-dialog");
    await alertError("Erro.");
    expect(fire).toHaveBeenCalledWith(
      expect.objectContaining({
        text: "Erro.",
        confirmButtonText: "OK",
      }),
    );
    expect((fire.mock.calls[0][0] as { toast?: boolean }).toast).toBeUndefined();
  });

  it("dismissAdminToast closes only toast popups, not confirms", async () => {
    getPopup.mockReturnValue({ classList: { contains: (c: string) => c === "admin-swal-toast" } });
    const { dismissAdminToast } = await import("./admin-dialog");
    await dismissAdminToast();
    expect(close).toHaveBeenCalledTimes(1);

    close.mockClear();
    getPopup.mockReturnValue({ classList: { contains: () => false } });
    await dismissAdminToast();
    expect(close).not.toHaveBeenCalled();
  });
});
