import { describe, expect, it } from "vitest";
import { emailAppBase, emailMediaUrl, toEmailLink } from "./email-urls";

const DEV = {
  NODE_ENV: "development",
  NEXT_PUBLIC_APP_URL: "http://localhost:3000",
  S3_PUBLIC_URL: "http://vh-media.web.garage.localhost:3902",
};
const PROD = { NODE_ENV: "production", NEXT_PUBLIC_APP_URL: "https://vhteamfighters.pt", S3_PUBLIC_URL: "https://pub-x.r2.dev" };

describe("email URLs", () => {
  it("never put localhost in an email", () => {
    expect(emailAppBase(DEV)).toBe("http://127.0.0.1:3000");
    expect(emailAppBase({})).toBe("http://127.0.0.1:3000");
    expect(toEmailLink("http://localhost:3000/admin/reset-password?token=a", DEV)).toBe(
      "http://127.0.0.1:3000/admin/reset-password?token=a",
    );
  });

  it("dev images go through the site's /media proxy on 127.0.0.1 (Mailpit can show them)", () => {
    expect(emailMediaUrl("branding/logo.png", DEV)).toBe("http://127.0.0.1:3000/media/branding/logo.png");
  });

  it("production images are absolute https URLs from S3_PUBLIC_URL", () => {
    expect(emailMediaUrl("branding/logo.png", PROD)).toBe("https://pub-x.r2.dev/branding/logo.png");
    expect(emailMediaUrl("branding/logo.png", { ...PROD, S3_PUBLIC_INCLUDE_BUCKET: "true", S3_BUCKET: "b" })).toBe(
      "https://pub-x.r2.dev/b/branding/logo.png",
    );
    expect(emailMediaUrl("branding/logo.png", { ...PROD, S3_PUBLIC_URL: "http://insecure.example" })).toBeNull();
    expect(emailMediaUrl("branding/logo.png", { ...PROD, S3_PUBLIC_URL: "https://x.localhost" })).toBeNull();
  });

  it("refuses keys that are not media keys", () => {
    expect(emailMediaUrl("../secret", PROD)).toBeNull();
    expect(emailMediaUrl("https://evil.example/x.png", PROD)).toBeNull();
    expect(emailMediaUrl(null, PROD)).toBeNull();
  });

  it("app links: absolute http(s) only, paths resolved against the site, https in production", () => {
    expect(toEmailLink("/admin/login", PROD)).toBe("https://vhteamfighters.pt/admin/login");
    expect(toEmailLink("javascript:alert(1)", PROD)).toBeNull();
    expect(toEmailLink("//evil.example", PROD)).toBeNull();
    expect(toEmailLink("http://vhteamfighters.pt/x", PROD)).toBeNull();
    expect(toEmailLink("", PROD)).toBeNull();
  });
});
