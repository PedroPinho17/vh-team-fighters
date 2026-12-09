/** @vitest-environment jsdom */

import { render, waitFor } from "@testing-library/react";
import { useEffect, useRef, useState } from "react";
import { describe, expect, it, vi } from "vitest";

const useSession = vi.fn();

vi.mock("@/lib/auth-client", () => ({
  authClient: { useSession: () => useSession() },
}));

import { useSessionUserId } from "./use-session-user-id";

function Probe({ onLoad }: { onLoad: () => void }) {
  const userId = useSessionUserId();
  const loads = useRef(0);
  const [, setTick] = useState(0);
  useEffect(() => {
    if (!userId) return;
    loads.current += 1;
    onLoad();
  }, [userId, onLoad]);
  return (
    <button type="button" onClick={() => setTick((n) => n + 1)}>
      {loads.current}
    </button>
  );
}

describe("useSessionUserId", () => {
  it("does not re-run load when session object identity changes but user.id stays the same", async () => {
    const onLoad = vi.fn();
    useSession.mockReturnValue({
      data: { user: { id: "u1", email: "a@b.pt" } },
      isPending: false,
    });
    const { rerender } = render(<Probe onLoad={onLoad} />);
    await waitFor(() => expect(onLoad).toHaveBeenCalledTimes(1));

    // Better Auth revalidation on tab focus: new session object, same user id.
    useSession.mockReturnValue({
      data: { user: { id: "u1", email: "a@b.pt" } },
      isPending: false,
    });
    rerender(<Probe onLoad={onLoad} />);
    await waitFor(() => expect(onLoad).toHaveBeenCalledTimes(1));

    useSession.mockReturnValue({
      data: { user: { id: "u2", email: "c@d.pt" } },
      isPending: false,
    });
    rerender(<Probe onLoad={onLoad} />);
    await waitFor(() => expect(onLoad).toHaveBeenCalledTimes(2));
  });
});
