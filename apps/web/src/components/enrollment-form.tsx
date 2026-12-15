"use client";

import { FormEvent, useState } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { FieldError, FieldLabel } from "@/components/ui/field";
import type { PublicLocale } from "@/lib/locale";
import { ENROLLMENT_COPY } from "@/lib/i18n/enrollment";
import { localize } from "@/lib/i18n/pack";
import { INVALID_PHONE_MESSAGE, isValidPhone, normalizePhone } from "@vh/shared";
import { focusFirstInvalidField, normalizeTextInput } from "@/lib/form-ux";

export function EnrollmentForm({ locale = "pt" }: { locale?: PublicLocale }) {
  const copy = localize(ENROLLMENT_COPY.enrollment, locale);
  const [status, setStatus] = useState<"idle" | "loading" | "ok" | "error">("idle");
  const [error, setError] = useState("");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [message, setMessage] = useState("");

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (status === "loading") return;
    setStatus("loading");
    setError("");
    const form = e.currentTarget;
    const privacyConsent = new FormData(form).get("privacyConsent") === "on";
    if (!privacyConsent) {
      setStatus("error");
      setError(copy.requiredConsent);
      requestAnimationFrame(() => {
        document.getElementById("privacyConsent")?.focus();
      });
      return;
    }
    if (phone.trim() && !isValidPhone(phone)) {
      setStatus("error");
      setError(locale === "pt" ? INVALID_PHONE_MESSAGE : copy.error);
      requestAnimationFrame(() => {
        document.getElementById("phone")?.focus();
      });
      return;
    }
    try {
      const res = await fetch("/api/public/enrollments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: normalizeTextInput(name),
          email: normalizeTextInput(email, "email"),
          phone: normalizePhone(phone) ?? undefined,
          message: message.trim() || undefined,
          privacyConsent: true,
          website: String(new FormData(form).get("website") || ""),
        }),
      });
      if (res.status === 404) {
        // «enrollments» module switched off (API answers 404 for disabled public modules).
        throw new Error(copy.closed);
      }
      if (!res.ok) {
        let messageText = copy.error;
        // API validation messages are written in Portuguese: only show them on the PT site.
        if (locale === "pt") {
          try {
            const data = await res.json();
            if (typeof data?.message === "string") messageText = data.message;
            else if (Array.isArray(data?.message)) messageText = data.message.join(", ");
          } catch {
            /* ignore */
          }
        }
        throw new Error(messageText);
      }
      setStatus("ok");
      setName("");
      setEmail("");
      setPhone("");
      setMessage("");
      form.reset();
    } catch (err) {
      setStatus("error");
      setError(err instanceof Error ? err.message : copy.error);
      requestAnimationFrame(() => focusFirstInvalidField(form));
    }
  }

  return (
    <form
      onSubmit={onSubmit}
      className="relative space-y-4 rounded-xl border border-line bg-panel p-5 sm:p-6"
      noValidate
      data-testid="enrollment-form"
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-2">
          <FieldLabel htmlFor="name" required>
            {copy.name}
          </FieldLabel>
          <Input
            id="name"
            name="name"
            required
            autoComplete="name"
            maxLength={120}
            value={name}
            onChange={(e) => setName(e.target.value)}
            aria-invalid={status === "error" && !name.trim() ? true : undefined}
          />
        </div>
        <div className="space-y-2">
          <FieldLabel htmlFor="phone">{copy.phone}</FieldLabel>
          <Input
            id="phone"
            name="phone"
            type="tel"
            autoComplete="tel"
            inputMode="tel"
            maxLength={40}
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
          />
        </div>
      </div>
      <div className="space-y-2">
        <FieldLabel htmlFor="email" required>
          {copy.email}
        </FieldLabel>
        <Input
          id="email"
          name="email"
          type="email"
          required
          autoComplete="email"
          inputMode="email"
          maxLength={254}
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          aria-invalid={status === "error" && !email.trim() ? true : undefined}
          aria-describedby={status === "error" ? "enrollment-error" : undefined}
        />
      </div>
      <div className="space-y-2">
        <FieldLabel htmlFor="message">{copy.message}</FieldLabel>
        <Textarea
          id="message"
          name="message"
          placeholder={copy.placeholder}
          maxLength={2000}
          value={message}
          onChange={(e) => setMessage(e.target.value)}
        />
      </div>
      <div className="flex items-start gap-3 text-sm text-cream/85">
        <input
          id="privacyConsent"
          name="privacyConsent"
          type="checkbox"
          required
          className="mt-0.5 h-5 w-5 shrink-0 accent-[var(--accent)]"
        />
        <FieldLabel htmlFor="privacyConsent" className="font-normal leading-snug" required>
          {copy.privacyBefore}{" "}
          <Link href="/privacidade" className="text-accent-bright underline hover:text-cream" target="_blank">
            {copy.privacyLink}
          </Link>
          {copy.privacyAfter}
        </FieldLabel>
      </div>
      <div className="absolute -left-[9999px] h-0 w-0 overflow-hidden" aria-hidden="true">
        <FieldLabel htmlFor="website">Website</FieldLabel>
        <Input id="website" name="website" tabIndex={-1} autoComplete="off" />
      </div>
      <Button type="submit" disabled={status === "loading"} className="min-h-12 w-full sm:w-auto">
        {status === "loading" ? copy.sending : copy.submit}
      </Button>
      {status === "ok" && (
        <p className="text-sm text-emerald-300" role="status">
          {copy.success}
        </p>
      )}
      <FieldError id="enrollment-error">{status === "error" ? error : null}</FieldError>
    </form>
  );
}
