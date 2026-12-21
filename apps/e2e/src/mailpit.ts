import { expect } from "@playwright/test";
import { MAILPIT_URL } from "./env";

type Summary = { ID: string; Subject: string; To: { Address: string }[]; Snippet: string };
type Message = Summary & { Text: string; ReplyTo: { Address: string }[] };

async function json<T>(path: string): Promise<T> {
  const res = await fetch(`${MAILPIT_URL}${path}`);
  if (!res.ok) throw new Error(`Mailpit ${path}: HTTP ${res.status}`);
  return (await res.json()) as T;
}

/**
 * Waits until Mailpit has an email whose text contains `needle` (the latest 50 messages of
 * GET /api/v1/messages are checked) and returns it.
 */
export async function waitForEmail(needle: string, timeout = 30_000): Promise<Message> {
  let found: Message | undefined;
  await expect
    .poll(
      async () => {
        const { messages } = await json<{ messages: Summary[] }>("/api/v1/messages?limit=50");
        for (const summary of messages) {
          const message = await json<Message>(`/api/v1/message/${summary.ID}`);
          if (message.Text.includes(needle)) {
            found = message;
            return true;
          }
        }
        return false;
      },
      { timeout, intervals: [500, 1000, 2000] },
    )
    .toBe(true);
  return found!;
}
