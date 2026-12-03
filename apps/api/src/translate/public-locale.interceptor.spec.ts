import { lastValueFrom, of } from "rxjs";
import { describe, expect, it, vi } from "vitest";
import { PublicLocaleInterceptor } from "./public-locale.interceptor";

function context(path: string, lang?: string) {
  return {
    switchToHttp: () => ({
      getRequest: () => ({ path, query: lang === undefined ? {} : { lang } }),
    }),
  } as never;
}

describe("PublicLocaleInterceptor", () => {
  const translate = { localize: vi.fn(async (data: unknown) => data) };
  const interceptor = new PublicLocaleInterceptor(translate as never);

  it("passes Portuguese and non-CMS routes through", async () => {
    const home = { handle: () => of({ heroTitle: "Boxe" }) };
    await expect(lastValueFrom(interceptor.intercept(context("/api/public/home", "pt"), home))).resolves.toEqual({
      heroTitle: "Boxe",
    });
    await expect(
      lastValueFrom(interceptor.intercept(context("/api/public/contact", "en"), { handle: () => of({ phone: "1" }) })),
    ).resolves.toEqual({ phone: "1" });
    expect(translate.localize).not.toHaveBeenCalled();
  });

  it("localizes a public CMS payload for a valid lang and ignores an invalid one", async () => {
    translate.localize.mockResolvedValueOnce({ heroTitle: "Boxing" });
    const result = await lastValueFrom(
      interceptor.intercept(context("/api/public/home", "en"), { handle: () => of({ heroTitle: "Boxe" }) }),
    );
    expect(result).toEqual({ heroTitle: "Boxing" });
    expect(translate.localize).toHaveBeenCalledWith(
      { heroTitle: "Boxe" },
      "en",
      expect.arrayContaining(["heroTitle"]),
    );

    translate.localize.mockClear();
    await lastValueFrom(
      interceptor.intercept(context("/api/public/plans", "de"), { handle: () => of([{ name: "Mensal" }]) }),
    );
    expect(translate.localize).not.toHaveBeenCalled();
  });

  it("returns the original payload when localization throws", async () => {
    translate.localize.mockRejectedValueOnce(new Error("down"));
    await expect(
      lastValueFrom(
        interceptor.intercept(context("/api/public/posts/treino", "fr"), {
          handle: () => of({ slug: "treino", title: "Treino" }),
        }),
      ),
    ).resolves.toEqual({ slug: "treino", title: "Treino" });
  });
});
