"use client";

import { useEffect, useState } from "react";
import { authClient } from "@/lib/auth-client";
import { adminFetch } from "@/lib/admin-api";
import { notifyModulesChanged, PLANS_MODULE_DESCRIPTION, PLANS_REDIRECT_NOTICE } from "@/lib/modules";
import { can } from "@vh/shared";
import { normalizeRole } from "@/lib/roles";
import { TableSkeleton } from "@/components/admin/table-skeleton";
import { cn } from "@/lib/utils";
import { publishSite } from "@/hooks/use-admin-save";
import { ADMIN_AREA_TAGS } from "@/lib/cache-tags";

type ModuleFlagRow = {
  key: string;
  enabled: boolean;
  updatedBy?: string | null;
  updatedAt?: string;
};

const MODULE_COPY: Record<string, { title: string; description: string }> = {
  payments: {
    title: "Pagamentos",
    description: "Atletas, cobranças, mensalidades pelas modalidades e histórico de pagamentos.",
  },
  membership: {
    title: "Mensalidades",
    description: "Gestão de sócios e mensalidades.",
  },
  plans: {
    title: "Planos",
    description: PLANS_MODULE_DESCRIPTION,
  },
  email_reminders: {
    title: "Lembretes por email",
    description: "Avisos automáticos de cobranças e vencimentos.",
  },
  payment_receipts: {
    title: "Comprovativos de pagamento em PDF",
    description:
      "Gera um comprovativo interno em PDF (sem validade fiscal) anexado automaticamente aos emails de confirmação de pagamento e disponível para descarregar em Pagamentos.",
  },
  public_chat: {
    title: "Chat público",
    description: "Assistente no site que responde só com base no conteúdo público.",
  },
  admin_assistant: {
    title: "Assistente admin",
    description: "Perguntas em português sobre atletas, sócios e pagamentos (só leitura).",
  },
  enrollments: {
    title: "Pedidos de inscrição",
    description: "Formulário público e caixa de entrada de pedidos no backoffice.",
  },
  events: {
    title: "Eventos",
    description: "Combates, open days e agenda pública.",
  },
  news: {
    title: "Notícias",
    description: "Publicações e artigos no site.",
  },
  gallery: {
    title: "Galeria",
    description: "Álbuns e fotos públicas.",
  },
  faq: {
    title: "Perguntas frequentes",
    description: "Perguntas frequentes no site e na página inicial.",
  },
  association: {
    title: "Associação",
    description: "Página pública /associacao — noites, ementas e actividades.",
  },
  association_menu: {
    title: "Ementa da Associação",
    description:
      "Ementa digital do bar em /associacao/ementa, com pratos do dia, preços, esgotados e um código QR para imprimir e pôr nas mesas.",
  },
  sponsors: {
    title: "Patrocinadores",
    description: "Logótipos e página /patrocinadores.",
  },
  history: {
    title: "História",
    description: "Página pública /historia — intro e linha temporal do clube.",
  },
};

export default function AdminModulosPage() {
  const { data: session, isPending } = authClient.useSession();
  const userId = session?.user?.id ?? null;
  const role = normalizeRole((session?.user as { role?: string } | undefined)?.role);
  const [rows, setRows] = useState<ModuleFlagRow[]>([]);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [msg, setMsg] = useState("");
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [notice, setNotice] = useState("");

  // Read once on the client (no useSearchParams: keeps the page statically renderable).
  useEffect(() => {
    if (new URLSearchParams(window.location.search).get("aviso") === "planos") {
      setNotice(PLANS_REDIRECT_NOTICE);
    }
  }, []);

  async function load() {
    setLoading(true);
    setLoadError("");
    try {
      setRows(await adminFetch<ModuleFlagRow[]>("/api/admin/modules"));
    } catch (e) {
      setLoadError(e instanceof Error ? e.message : "Não foi possível carregar os módulos.");
    } finally {
      setLoading(false);
    }
  }

  const allowed = can(role, "sistema.modulos");

  useEffect(() => {
    if (userId && allowed) void load();
  }, [userId, allowed]);

  async function toggle(key: string, enabled: boolean) {
    setBusyKey(key);
    setError("");
    setMsg("");
    try {
      const updated = await adminFetch<ModuleFlagRow>(`/api/admin/modules/${key}`, {
        method: "PATCH",
        body: JSON.stringify({ enabled }),
      });
      setRows((prev) => prev.map((r) => (r.key === key ? updated : r)));
      // Let the admin sidebar show / hide the module right away (no reload needed).
      notifyModulesChanged({ key, enabled: updated.enabled });
      // Module flags show/hide whole sections of the public site: refresh every area.
      const published = await publishSite(ADMIN_AREA_TAGS.modules);
      const state = enabled ? "Módulo ativado" : "Módulo desativado";
      setMsg(
        published
          ? `${state} e publicado no site.`
          : `${state}. O site pode demorar até 5 minutos a atualizar.`,
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : "Não foi possível atualizar o módulo.");
    } finally {
      setBusyKey(null);
    }
  }

  if (isPending || !session) {
    return <p className="text-muted">A carregar...</p>;
  }

  if (!allowed) {
    return null;
  }

  return (
    <div className="mx-auto max-w-3xl">
      <h1 className="font-display text-4xl tracking-wide sm:text-5xl md:text-6xl">Módulos</h1>
      <p className="mt-2 max-w-2xl text-muted">
        Ativa ou desativa funcionalidades do site. Apenas Super Admin. Os módulos futuros
        começam desativados por omissão; conteúdo atual (inscrições, eventos, notícias, galeria)
        começa ativo.
      </p>

      {notice ? (
        <p role="status" className="mt-4 rounded-md border border-amber-400/40 bg-amber-500/10 px-3 py-2 text-sm text-amber-100">
          {notice}
        </p>
      ) : null}
      {error ? (
        <p className="mt-4 rounded-md border border-red-500/40 bg-red-950/40 px-3 py-2 text-sm text-red-200">
          {error}
        </p>
      ) : null}
      {msg ? <p className="mt-4 text-sm text-accent-bright">{msg}</p> : null}

      {loadError ? (
        <div
          role="alert"
          className="mt-8 rounded-lg border border-red-500/40 bg-red-950/40 px-4 py-4 text-sm text-red-200"
        >
          <p>Não foi possível carregar os módulos: {loadError}</p>
          <button
            type="button"
            onClick={() => void load()}
            disabled={loading}
            className="mt-3 inline-flex h-11 items-center rounded-md bg-accent px-4 font-semibold text-white transition hover:bg-accent-strong hover:text-cream disabled:opacity-60"
          >
            {loading ? "A carregar..." : "Tentar novamente"}
          </button>
        </div>
      ) : null}

      {loading && !rows.length && !loadError ? (
        <div className="mt-8">
          <TableSkeleton rows={6} cols={2} />
        </div>
      ) : null}

      {rows.length > 0 ? (
      <ul className="mt-8 divide-y divide-line rounded-lg border border-line bg-panel">
        {rows.map((row) => {
          const copy = MODULE_COPY[row.key] ?? {
            title: row.key,
            description: "Módulo do sistema.",
          };
          const on = row.enabled;
          return (
            <li key={row.key} className="flex items-start justify-between gap-4 px-4 py-4 sm:px-5">
              <div className="min-w-0">
                <p className="font-semibold text-cream">{copy.title}</p>
                <p className="mt-1 text-sm text-muted">{copy.description}</p>
                <p className="mt-2 text-[11px] uppercase tracking-widest text-muted">
                  {row.key}
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={on}
                aria-label={`${on ? "Desativar" : "Ativar"} ${copy.title}`}
                disabled={busyKey === row.key}
                onClick={() => toggle(row.key, !on)}
                className={cn(
                  "relative mt-1 h-7 w-12 shrink-0 rounded-full transition",
                  on ? "bg-accent" : "bg-white/15",
                  busyKey === row.key && "opacity-60",
                )}
              >
                <span
                  className={cn(
                    "absolute top-0.5 h-6 w-6 rounded-full bg-field shadow transition",
                    on ? "left-[1.35rem]" : "left-0.5",
                  )}
                />
              </button>
            </li>
          );
        })}
      </ul>
      ) : null}
    </div>
  );
}
