"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { adminFetch } from "@/lib/admin-api";
import { groupTemplates, lastEditLabel, type EmailTemplateSummary } from "@/lib/emails";
import { EmailsHeader, useEmailsAccess } from "@/components/admin/emails-tabs";
import { Button } from "@/components/ui/button";

export default function AdminEmailsPage() {
  const access = useEmailsAccess();
  const [list, setList] = useState<EmailTemplateSummary[] | null>(null);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setError("");
    try {
      setList(await adminFetch<EmailTemplateSummary[]>("/api/admin/emails/templates"));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Não foi possível carregar os emails.");
    }
  }, []);

  useEffect(() => {
    if (access.ready) void load();
  }, [access.ready, load]);

  if (access.pending) return <p className="text-muted">A carregar...</p>;
  if (!access.ready) return null;

  return (
    <div className="space-y-8">
      <EmailsHeader active="templates" />

      {error && (
        <div role="alert" className="flex flex-wrap items-center gap-3 border border-red-400/40 bg-red-500/10 p-3 text-sm text-red-100">
          <span>{error}</span>
          <Button type="button" variant="secondary" size="sm" onClick={() => void load()}>
            Tentar outra vez
          </Button>
        </div>
      )}

      {!list && !error && (
        <div className="space-y-3" role="status" aria-label="A carregar os emails">
          {[0, 1, 2].map((i) => (
            <div key={i} className="h-20 animate-pulse rounded-md bg-panel-2" />
          ))}
        </div>
      )}

      {list && list.length === 0 && <p className="text-muted">Não há emails para editar.</p>}

      {list &&
        groupTemplates(list).map((group) => (
          <section key={group.key} aria-labelledby={`emails-${group.key}`} className="space-y-3">
            <h2 id={`emails-${group.key}`} className="text-xl font-semibold">
              {group.label}
            </h2>
            <ul className="divide-y divide-line border border-line bg-panel">
              {group.items.map((t) => (
                <li key={t.key}>
                  <Link
                    href={`/admin/emails/${t.key}`}
                    className="flex flex-col gap-2 p-4 hover:bg-row-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent/60 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <span className="space-y-1">
                      <span className="block font-semibold text-cream">{t.label}</span>
                      <span className="block text-sm text-muted">{t.description}</span>
                      <span className="block text-xs text-muted">{lastEditLabel(t)}</span>
                    </span>
                    <span className="flex shrink-0 flex-wrap gap-2">
                      {!t.enabled && (
                        <span className="rounded border border-line-strong px-2 py-0.5 text-xs text-muted">Desativado</span>
                      )}
                      <span
                        className={`rounded border px-2 py-0.5 text-xs ${
                          t.customised ? "border-accent/60 text-accent-bright" : "border-line-strong text-muted"
                        }`}
                      >
                        {t.customised ? "Personalizado" : "Original"}
                      </span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ))}
    </div>
  );
}
