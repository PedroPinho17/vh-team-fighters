import { lastValueFrom, of } from "rxjs";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  PublicLocaleInterceptor,
  TRANSLATION_FALLBACK,
  TRANSLATION_STATUS_HEADER,
} from "./public-locale.interceptor";

function context(path: string, lang?: string, res = { setHeader: vi.fn() }) {
  return {
    switchToHttp: () => ({
      getRequest: () => ({ path, query: lang === undefined ? {} : { lang } }),
      getResponse: () => res,
    }),
  } as never;
}

describe("PublicLocaleInterceptor", () => {
  const translate = {
    localizeWithStatus: vi.fn(async (data: unknown) => ({ value: data, complete: true })),
  };
  const interceptor = new PublicLocaleInterceptor(translate as never);

  beforeEach(() => {
    translate.localizeWithStatus.mockClear();
  });

  it("passes Portuguese and non-CMS routes through", async () => {
    const home = { handle: () => of({ heroTitle: "Boxe" }) };
    await expect(lastValueFrom(interceptor.intercept(context("/api/public/home", "pt"), home))).resolves.toEqual({
      heroTitle: "Boxe",
    });
    await expect(
      lastValueFrom(interceptor.intercept(context("/api/public/contact", "en"), { handle: () => of({ phone: "1" }) })),
    ).resolves.toEqual({ phone: "1" });
    expect(translate.localizeWithStatus).not.toHaveBeenCalled();
  });

  it("localizes a public CMS payload for a valid lang and ignores an invalid one", async () => {
    translate.localizeWithStatus.mockResolvedValueOnce({ value: { heroTitle: "Boxing" }, complete: true });
    const res = { setHeader: vi.fn() };
    const result = await lastValueFrom(
      interceptor.intercept(context("/api/public/home", "en", res), { handle: () => of({ heroTitle: "Boxe" }) }),
    );
    expect(result).toEqual({ heroTitle: "Boxing" });
    expect(translate.localizeWithStatus).toHaveBeenCalledWith(
      { heroTitle: "Boxe" },
      "en",
      expect.arrayContaining(["heroTitle"]),
    );
    expect(res.setHeader).not.toHaveBeenCalled();

    translate.localizeWithStatus.mockClear();
    await lastValueFrom(
      interceptor.intercept(context("/api/public/plans", "de"), { handle: () => of([{ name: "Mensal" }]) }),
    );
    expect(translate.localizeWithStatus).not.toHaveBeenCalled();
  });

  it("marks an incomplete translation so the web app does not cache it", async () => {
    translate.localizeWithStatus.mockResolvedValueOnce({ value: { heroTitle: "Boxe" }, complete: false });
    const res = { setHeader: vi.fn() };
    await lastValueFrom(
      interceptor.intercept(context("/api/public/home", "fr", res), { handle: () => of({ heroTitle: "Boxe" }) }),
    );
    expect(res.setHeader).toHaveBeenCalledWith(TRANSLATION_STATUS_HEADER, TRANSLATION_FALLBACK);
  });

  it("returns the original payload (and marks it) when localization throws", async () => {
    translate.localizeWithStatus.mockRejectedValueOnce(new Error("down"));
    const res = { setHeader: vi.fn() };
    await expect(
      lastValueFrom(
        interceptor.intercept(context("/api/public/posts/treino", "fr", res), {
          handle: () => of({ slug: "treino", title: "Treino" }),
        }),
      ),
    ).resolves.toEqual({ slug: "treino", title: "Treino" });
    expect(res.setHeader).toHaveBeenCalledWith(TRANSLATION_STATUS_HEADER, TRANSLATION_FALLBACK);
  });
});
