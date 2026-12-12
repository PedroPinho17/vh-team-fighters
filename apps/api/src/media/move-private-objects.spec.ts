import { describe, expect, it } from "vitest";
import { movePrivateObjects } from "./move-private-objects";

/** Minimal in-memory S3: buckets of key → bytes, answering the commands the mover uses. */
function fakeS3(initial: Record<string, Record<string, string>>, opts: { failCopyOf?: string; pageSize?: number } = {}) {
  const buckets: Record<string, Map<string, string>> = {};
  for (const [name, objects] of Object.entries(initial)) buckets[name] = new Map(Object.entries(objects));
  const calls: string[] = [];
  const client = {
    async send(command: { constructor: { name: string }; input: Record<string, unknown> }) {
      const kind = command.constructor.name;
      const input = command.input;
      calls.push(kind);
      const bucket = buckets[input.Bucket as string];
      if (!bucket) throw new Error(`NoSuchBucket ${input.Bucket}`);
      switch (kind) {
        case "ListObjectsV2Command": {
          const prefix = input.Prefix as string;
          const keys = [...bucket.keys()].filter((k) => k.startsWith(prefix)).sort();
          const start = input.ContinuationToken ? Number(input.ContinuationToken) : 0;
          const size = opts.pageSize ?? 1000;
          const page = keys.slice(start, start + size);
          const more = start + size < keys.length;
          return {
            Contents: page.map((Key) => ({ Key, Size: bucket.get(Key)!.length })),
            IsTruncated: more,
            NextContinuationToken: more ? String(start + size) : undefined,
          };
        }
        case "HeadObjectCommand": {
          const v = bucket.get(input.Key as string);
          if (v === undefined) throw new Error("NotFound");
          return { ContentLength: v.length };
        }
        case "CopyObjectCommand": {
          const source = decodeURIComponent(input.CopySource as string);
          const [srcBucket, ...rest] = source.split("/");
          const srcKey = rest.join("/");
          if (srcKey === opts.failCopyOf) throw new Error("copy refused");
          bucket.set(input.Key as string, buckets[srcBucket].get(srcKey)!);
          return {};
        }
        case "DeleteObjectCommand":
          bucket.delete(input.Key as string);
          return {};
        default:
          throw new Error(`unexpected ${kind}`);
      }
    },
  };
  return { client, buckets, calls };
}

const PUBLIC = {
  "gallery/a.png": "gallery",
  "members/m1.png": "photo-1",
  "members/m2.webp": "photo-22",
  "cvs/p1_x.pdf": "%PDF-cv",
  "assistant-docs/d1.pdf": "%PDF-doc",
  "avatars/u1.png": "avatar",
};

describe("movePrivateObjects", () => {
  it("moves members/, cvs/ and assistant-docs/ and leaves public media alone", async () => {
    const s3 = fakeS3({ "vh-media": PUBLIC, "vh-private": {} });
    const summary = await movePrivateObjects({ client: s3.client, publicBucket: "vh-media", privateBucket: "vh-private" });
    expect(summary).toEqual({ found: 4, copied: 4, alreadyPrivate: 0, deletedFromPublic: 4, failed: [] });
    expect([...s3.buckets["vh-media"].keys()].sort()).toEqual(["avatars/u1.png", "gallery/a.png"]);
    expect(Object.fromEntries(s3.buckets["vh-private"])).toEqual({
      "members/m1.png": "photo-1",
      "members/m2.webp": "photo-22",
      "cvs/p1_x.pdf": "%PDF-cv",
      "assistant-docs/d1.pdf": "%PDF-doc",
    });
  });

  it("is idempotent: a second run finds nothing to move", async () => {
    const s3 = fakeS3({ "vh-media": PUBLIC, "vh-private": {} });
    await movePrivateObjects({ client: s3.client, publicBucket: "vh-media", privateBucket: "vh-private" });
    const again = await movePrivateObjects({ client: s3.client, publicBucket: "vh-media", privateBucket: "vh-private" });
    expect(again).toEqual({ found: 0, copied: 0, alreadyPrivate: 0, deletedFromPublic: 0, failed: [] });
  });

  it("does not copy again an object already in the private bucket (interrupted run)", async () => {
    const s3 = fakeS3({ "vh-media": { "members/m1.png": "photo-1" }, "vh-private": { "members/m1.png": "photo-1" } });
    const summary = await movePrivateObjects({ client: s3.client, publicBucket: "vh-media", privateBucket: "vh-private" });
    expect(summary).toMatchObject({ copied: 0, alreadyPrivate: 1, deletedFromPublic: 1 });
    expect(s3.calls).not.toContain("CopyObjectCommand");
  });

  it("keeps the public copy when the copy fails, and reports it", async () => {
    const s3 = fakeS3({ "vh-media": PUBLIC, "vh-private": {} }, { failCopyOf: "cvs/p1_x.pdf" });
    const lines: string[] = [];
    const summary = await movePrivateObjects({
      client: s3.client,
      publicBucket: "vh-media",
      privateBucket: "vh-private",
      log: (l) => lines.push(l),
    });
    expect(summary.failed).toEqual(["cvs/p1_x.pdf"]);
    expect(s3.buckets["vh-media"].has("cvs/p1_x.pdf")).toBe(true);
    expect(lines.some((l) => l.startsWith("FALHOU: cvs/p1_x.pdf"))).toBe(true);
  });

  it("changes nothing in a dry run", async () => {
    const s3 = fakeS3({ "vh-media": PUBLIC, "vh-private": {} });
    const lines: string[] = [];
    const summary = await movePrivateObjects({
      client: s3.client,
      publicBucket: "vh-media",
      privateBucket: "vh-private",
      dryRun: true,
      log: (l) => lines.push(l),
    });
    expect(summary).toMatchObject({ found: 4, copied: 0, deletedFromPublic: 0 });
    expect(s3.buckets["vh-media"].size).toBe(6);
    expect(s3.buckets["vh-private"].size).toBe(0);
    expect(lines).toContain("a copiar: members/m1.png");
  });

  it("follows paginated listings", async () => {
    const s3 = fakeS3({ "vh-media": PUBLIC, "vh-private": {} }, { pageSize: 1 });
    const summary = await movePrivateObjects({ client: s3.client, publicBucket: "vh-media", privateBucket: "vh-private" });
    expect(summary.found).toBe(4);
  });

  it("refuses the same bucket on both sides", async () => {
    const s3 = fakeS3({ "vh-media": PUBLIC });
    await expect(
      movePrivateObjects({ client: s3.client, publicBucket: "vh-media", privateBucket: "vh-media" }),
    ).rejects.toThrow(/diferente/);
  });
});
