export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    await import("../sentry.server.config");
    const { registerServerLocaleReader } = await import("./lib/api");
    const { cookies } = await import("next/headers");
    const { LOCALE_COOKIE, parseLocale } = await import("./lib/locale");
    registerServerLocaleReader(async () => {
      try {
        const jar = await cookies();
        return parseLocale(jar.get(LOCALE_COOKIE)?.value);
      } catch {
        return "pt";
      }
    });
  }
  if (process.env.NEXT_RUNTIME === "edge") {
    await import("../sentry.client.config");
  }
}
