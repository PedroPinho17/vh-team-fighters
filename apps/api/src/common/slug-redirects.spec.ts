import { describe, expect, it } from "vitest";
import { fakeSlugRedirects } from "../testing/fake-slug-redirects";
import { findSlugRedirect, rememberSlugChange } from "./slug-redirects";

describe("slug redirects", () => {
  it("keeps the old slug pointing at the entity", async () => {
    const repo = fakeSlugRedirects();
    await rememberSlugChange(repo as never, "modality", "mod1", "muay-tay", "muay-thai");
    expect(await findSlugRedirect(repo as never, "modality", "muay-tay")).toBe("mod1");
    expect(await findSlugRedirect(repo as never, "post", "muay-tay")).toBeNull();
  });

  it("does nothing when the slug did not change (or is empty)", async () => {
    const repo = fakeSlugRedirects();
    await rememberSlugChange(repo as never, "post", "p1", "a", "a");
    await rememberSlugChange(repo as never, "post", "p1", "", "a");
    await rememberSlugChange(repo as never, "post", "p1", "a", null);
    expect(repo.rows).toHaveLength(0);
  });

  it("follows chains a → b → c to the same entity", async () => {
    const repo = fakeSlugRedirects();
    await rememberSlugChange(repo as never, "post", "p1", "a", "b");
    await rememberSlugChange(repo as never, "post", "p1", "b", "c");
    expect(await findSlugRedirect(repo as never, "post", "a")).toBe("p1");
    expect(await findSlugRedirect(repo as never, "post", "b")).toBe("p1");
  });

  it("drops the redirect when a slug becomes live again, and lets another entity reuse an old slug", async () => {
    const repo = fakeSlugRedirects();
    await rememberSlugChange(repo as never, "modality", "mod1", "a", "b");
    // Back to «a»: the address is live again, no redirect for it.
    await rememberSlugChange(repo as never, "modality", "mod1", "b", "a");
    expect(await findSlugRedirect(repo as never, "modality", "a")).toBeNull();
    expect(await findSlugRedirect(repo as never, "modality", "b")).toBe("mod1");
    // Another modality gives up «b» later: the old row is replaced, not duplicated.
    await rememberSlugChange(repo as never, "modality", "mod2", "b", "z");
    expect(await findSlugRedirect(repo as never, "modality", "b")).toBe("mod2");
    expect(repo.rows.filter((r) => r.oldSlug === "b")).toHaveLength(1);
  });

  it("keeps modalities and posts apart", async () => {
    const repo = fakeSlugRedirects();
    await rememberSlugChange(repo as never, "modality", "mod1", "boxe", "boxe-olimpico");
    await rememberSlugChange(repo as never, "post", "p1", "boxe", "boxe-noticia");
    expect(await findSlugRedirect(repo as never, "modality", "boxe")).toBe("mod1");
    expect(await findSlugRedirect(repo as never, "post", "boxe")).toBe("p1");
  });
});
