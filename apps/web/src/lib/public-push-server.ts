import { publicGet } from "@/lib/api";
import { NO_TOPICS, PUBLIC_PUSH_TOPICS, type PublicPushStatus } from "@/lib/public-push";

export const PUBLIC_PUSH_DISABLED: PublicPushStatus = {
  enabled: false,
  publicKey: null,
  topics: NO_TOPICS,
};

/** Server: whether visitor notifications are on, and for which topics. Off on any error. */
export async function getPublicPushStatus(): Promise<PublicPushStatus> {
  const remote = await publicGet<Partial<PublicPushStatus>>("/api/public/push").catch(() => null);
  if (!remote || remote.enabled !== true || typeof remote.publicKey !== "string") {
    return PUBLIC_PUSH_DISABLED;
  }
  const topics = { ...NO_TOPICS };
  for (const topic of PUBLIC_PUSH_TOPICS) topics[topic] = remote.topics?.[topic] === true;
  if (!PUBLIC_PUSH_TOPICS.some((topic) => topics[topic])) return PUBLIC_PUSH_DISABLED;
  return { enabled: true, publicKey: remote.publicKey, topics };
}
