/** @vitest-environment jsdom */

import { act, render, waitFor } from "@testing-library/react";
import { useState } from "react";
import { afterEach, describe, expect, it } from "vitest";
import { readAdminFormDraft } from "@/lib/admin-form-draft";
import { useAdminFormDraft } from "./use-admin-form-draft";

afterEach(() => {
  sessionStorage.clear();
});

function DraftHost({
  open,
  id,
  initial,
}: {
  open: boolean;
  id: string | "new";
  initial: { name: string };
}) {
  const [value, setValue] = useState(initial);
  const [dirty, setDirty] = useState(false);
  useAdminFormDraft({
    screen: "test-screen",
    draftId: open ? id : null,
    value,
    dirty,
    onRestore: (draft) => {
      setValue(draft);
      setDirty(true);
    },
  });
  return (
    <div>
      <span data-testid="name">{value.name}</span>
      <button type="button" onClick={() => { setValue({ name: "Escrito" }); setDirty(true); }}>
        type
      </button>
      <button type="button" onClick={() => setDirty(false)}>
        save
      </button>
    </div>
  );
}

describe("useAdminFormDraft", () => {
  it("persists dirty values and restores them when reopening the same draft id", async () => {
    const { getByText, unmount } = render(
      <DraftHost open id="new" initial={{ name: "" }} />,
    );
    act(() => {
      getByText("type").click();
    });
    await waitFor(() => {
      expect(readAdminFormDraft<{ name: string }>("test-screen", "new")?.name).toBe("Escrito");
    });
    unmount();

    const again = render(<DraftHost open id="new" initial={{ name: "" }} />);
    await waitFor(() => expect(again.getByTestId("name").textContent).toBe("Escrito"));
    act(() => {
      again.getByText("save").click();
    });
    await waitFor(() => expect(readAdminFormDraft("test-screen", "new")).toBeNull());
    again.unmount();
  });
});
