"use client";

import { useEffect } from "react";

/**
 * Last-resort fallback when the root layout itself fails: it replaces the whole document,
 * so it brings its own <html> and inline styles (no layout, fonts or Tailwind classes).
 */
export default function RootGlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <html lang="pt">
      <body
        style={{
          margin: 0,
          minHeight: "100vh",
          background: "#0d0e11",
          color: "#f3efe6",
          fontFamily: "system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif",
        }}
      >
        <style>{`
          .vh-retry { min-height: 44px; padding: 0 20px; border-radius: 6px; border: 1px solid rgba(225, 29, 46, 0.55);
            background: rgba(225, 29, 46, 0.12); color: #f3efe6; font: inherit; font-size: 14px; font-weight: 600; cursor: pointer; }
          .vh-retry:hover { background: rgba(225, 29, 46, 0.22); }
          .vh-retry:focus-visible { outline: 2px solid #e11d2e; outline-offset: 3px; }
        `}</style>
        <main
          style={{
            minHeight: "100vh",
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "center",
            gap: 16,
            padding: "0 16px",
            textAlign: "center",
          }}
        >
          <p style={{ margin: 0, fontSize: 12, letterSpacing: "0.2em", textTransform: "uppercase", opacity: 0.6 }}>
            Erro
          </p>
          <h1 style={{ margin: 0, fontSize: 40, fontWeight: 700, letterSpacing: "0.02em" }}>Algo correu mal</h1>
          <p style={{ margin: 0, maxWidth: 420, fontSize: 14, lineHeight: 1.5, opacity: 0.7 }}>
            Não foi possível carregar o site. Tenta outra vez dentro de momentos.
          </p>
          <button type="button" className="vh-retry" onClick={reset}>
            Tentar novamente
          </button>
        </main>
      </body>
    </html>
  );
}
