import { describe, expect, it, vi } from "vitest";
import { bindBeforeUnload } from "./use-unsaved-changes";
import { formSnapshot, serializeFormData } from "@/lib/admin-feedback";

function target() {
  const listeners = new Set<EventListenerOrEventListenerObject>();
  return {
    listeners,
    addEventListener: vi.fn((_type: string, fn: EventListenerOrEventListenerObject) => listeners.add(fn)),
    removeEventListener: vi.fn((_type: string, fn: EventListenerOrEventListenerObject) => listeners.delete(fn)),
  };
}

describe("beforeunload warning", () => {
  it("adds a listener only while dirty and not saving", () => {
    const clean = target();
    expect(bindBeforeUnload(clean, false, false)).toBeNull();
    expect(clean.addEventListener).not.toHaveBeenCalled();

    const saving = target();
    expect(bindBeforeUnload(saving, true, true)).toBeNull();
    expect(saving.addEventListener).not.toHaveBeenCalled();

    const dirty = target();
    const cleanup = bindBeforeUnload(dirty, true, false);
    expect(dirty.addEventListener).toHaveBeenCalledWith("beforeunload", expect.any(Function));
    expect(dirty.listeners.size).toBe(1);

    cleanup?.();
    expect(dirty.removeEventListener).toHaveBeenCalledWith(
      "beforeunload",
      dirty.addEventListener.mock.calls[0][1],
    );
    expect(dirty.listeners.size).toBe(0);
  });

  it("the listener asks the browser to confirm leaving", () => {
    const t = target();
    bindBeforeUnload(t, true, false);
    const listener = t.addEventListener.mock.calls[0][1] as (e: Event) => void;
    const event = { preventDefault: vi.fn(), returnValue: undefined as unknown };
    listener(event as unknown as Event);
    expect(event.preventDefault).toHaveBeenCalled();
    expect(event.returnValue).toBe("");
  });

  it("re-binding after a save (dirty -> clean) leaves no listener behind", () => {
    const t = target();
    const cleanup = bindBeforeUnload(t, true, false);
    cleanup?.(); // effect cleanup when `dirty` changes
    expect(bindBeforeUnload(t, false, false)).toBeNull();
    expect(t.listeners.size).toBe(0);
  });
});

describe("dirty baseline", () => {
  it("is clean again once the baseline is reset to the saved values", () => {
    const loaded = { form: { title: "Treino" }, imageKey: "home/a.jpg" };
    let baseline = formSnapshot(loaded);
    const edited = { form: { title: "Treino livre" }, imageKey: "home/a.jpg" };
    expect(formSnapshot(edited)).not.toBe(baseline);

    // Successful save: the stored values become the new baseline.
    baseline = formSnapshot(edited);
    expect(formSnapshot({ form: { title: "Treino livre" }, imageKey: "home/a.jpg" })).toBe(baseline);
  });

  it("tracks file keys (uploads) and treats undefined like null", () => {
    const base = formSnapshot({ form: { a: "" }, imageKey: null });
    expect(formSnapshot({ form: { a: "" }, imageKey: "gallery/new.png" })).not.toBe(base);
    expect(formSnapshot({ form: { a: "" }, imageKey: undefined })).toBe(base);
  });

  it("reverting an edit makes the form clean again", () => {
    const base = formSnapshot({ title: "A" });
    expect(formSnapshot({ title: "AB" })).not.toBe(base);
    expect(formSnapshot({ title: "A" })).toBe(base);
  });

  it("serializes uncontrolled form fields and skips files", () => {
    const file = new File(["x"], "x.png");
    const entries: Array<[string, FormDataEntryValue]> = [
      ["address", "Rua 1"],
      ["logo", file],
      ["phone", ""],
    ];
    expect(serializeFormData(entries)).toBe(JSON.stringify([["address", "Rua 1"], ["phone", ""]]));
  });
});
