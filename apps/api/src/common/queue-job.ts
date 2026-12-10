/** Minimal BullMQ queue surface used when re-queueing after failed/completed jobs. */
export type RequeueableQueue<TData = unknown> = {
  getJob: (jobId: string) => Promise<{
    getState: () => Promise<string>;
    remove: () => Promise<unknown>;
  } | null | undefined>;
  add: (
    name: string,
    data: TData,
    opts?: { jobId?: string } & Record<string, unknown>,
  ) => Promise<unknown>;
};

/**
 * Adds a job, first removing a prior failed/completed job with the same jobId
 * so a past failure never permanently blocks retries (BullMQ dedup).
 */
export async function addReplacingTerminalJob<TData>(
  queue: RequeueableQueue<TData>,
  name: string,
  data: TData,
  opts: { jobId?: string } & Record<string, unknown>,
): Promise<unknown> {
  const jobId = opts.jobId;
  if (jobId) {
    const existing = await queue.getJob(jobId);
    if (existing) {
      const state = await existing.getState();
      if (state === "failed" || state === "completed") {
        await existing.remove();
      }
    }
  }
  return queue.add(name, data, opts);
}
