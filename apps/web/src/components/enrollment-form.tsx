"use client";

import { FormEvent, useState } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import type { PublicLocale } from "@/lib/locale";
import { t } from "@/lib/i18n";

export function EnrollmentForm({ locale = "pt" }: { locale?: PublicLocale }) {
  const copy = t(locale).enrollment;
  const [status, setStatus] = useState<"idle" | "loading" | "ok" | "error">("idle");
  const [error, setError] = useState("");

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setStatus("loading");
    setError("");
    const form = new FormData(e.currentTarget);
    const privacyConsent = form.get("privacyConsent") === "on";
    if (!privacyConsent) {
      setStatus("error");
      setError(copy.requiredConsent);
      return;
    }
    try {
      const res = await fetch("/api/public/enrollments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: form.get("name"),
          email: form.get("email"),
          phone: form.get("phone") || undefined,
          message: form.get("message") || undefined,
          privacyConsent: true,
          website: form.get("website") || "",
        }),
      });
      if (res.status === 404) {
        // «enrollments» module switched off (API answers 404 for disabled public modules).
        throw new Error(copy.closed);
      }
      if (!res.ok) {
        let message = copy.error;
        // API validation messages are written in Portuguese: only show them on the PT site.
        if (locale === "pt") {
          try {
            const data = await res.json();
            if (typeof data?.message === "string") message = data.message;
            else if (Array.isArray(data?.message)) message = data.message.join(", ");
          } catch {
            /* ignore */
          }
        }
        throw new Error(message);
      }
      setStatus("ok");
      e.currentTarget.reset();
    } catch (err) {
      setStatus("error");
      setError(err instanceof Error ? err.message : copy.error);
    }
  }

  return (
    <form onSubmit={onSubmit} className="relative space-y-4 rounded-lg border border-line bg-panel p-5 sm:p-6">
      <div className="space-y-2">
        <Label htmlFor="name">{copy.name}</Label>
        <Input id="name" name="name" required autoComplete="name" maxLength={120} />
      </div>
      <div className="space-y-2">
        <Label htmlFor="email">{copy.email}</Label>
        <Input id="email" name="email" type="email" required autoComplete="email" maxLength={254} />
      </div>
      <div className="space-y-2">
        <Label htmlFor="phone">{copy.phone}</Label>
        <Input id="phone" name="phone" type="tel" autoComplete="tel" maxLength={40} />
      </div>
      <div className="space-y-2">
        <Label htmlFor="message">{copy.message}</Label>
        <Textarea
          id="message"
          name="message"
          placeholder={copy.placeholder}
          maxLength={2000}
        />
      </div>
      <div className="flex items-start gap-2 text-sm text-cream/85">
        <input
          id="privacyConsent"
          name="privacyConsent"
          type="checkbox"
          required
          className="mt-1"
        />
        <Label htmlFor="privacyConsent" className="font-normal leading-snug">
          {copy.privacyBefore}{" "}
          <Link href="/privacidade" className="underline hover:text-accent-bright" target="_blank">
            {copy.privacyLink}
          </Link>
          {copy.privacyAfter}
        </Label>
      </div>
      <div className="absolute -left-[9999px] h-0 w-0 overflow-hidden" aria-hidden="true">
        <Label htmlFor="website">Website</Label>
        <Input id="website" name="website" tabIndex={-1} autoComplete="off" />
      </div>
      <Button type="submit" disabled={status === "loading"}>
        {status === "loading" ? copy.sending : copy.submit}
      </Button>
      {status === "ok" && (
        <p className="text-sm text-emerald-300" role="status">
          {copy.success}
        </p>
      )}
      {status === "error" && (
        <p className="text-sm text-red-300" role="alert">
          {error}
        </p>
      )}
    </form>
  );
}
