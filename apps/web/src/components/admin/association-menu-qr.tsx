"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import QRCode from "qrcode";
import { AdminModal, ModalActions } from "@/components/admin/admin-modal";
import { Button } from "@/components/ui/button";
import { menuDisplayUrl } from "@/lib/association-menu";
import { cn } from "@/lib/utils";

export type MenuCardVariant = "dark" | "light";

export const MENU_CARD_VARIANTS: ReadonlyArray<{ key: MenuCardVariant; caption: string }> = [
  { key: "dark", caption: "Fundo escuro" },
  { key: "light", caption: "Papel claro · gasta pouca tinta" },
];

/** Vector QR code (no margin; the card gives it room). Ink colour, white modules. */
export function menuQrSvg(url: string): Promise<string> {
  return QRCode.toString(url, {
    type: "svg",
    margin: 0,
    errorCorrectionLevel: "M",
    color: { dark: "#0d0f12", light: "#ffffff" },
  });
}

/** Saves the QR code as an SVG file. */
export function downloadSvg(svg: string, fileName: string): void {
  const blob = new Blob([svg], { type: "image/svg+xml" });
  const href = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = href;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(href), 1000);
}

/**
 * Print rules: only the chosen card, on A6 with no margins, background colours kept.
 * Everything else on the page is hidden while printing.
 */
const PRINT_CSS = `
.vh-menu-print-root { display: none; }
@media print {
  @page { size: A6; margin: 0; }
  html, body { background: #fff !important; margin: 0 !important; padding: 0 !important; }
  body > *:not(.vh-menu-print-root) { display: none !important; }
  .vh-menu-print-root { display: block !important; }
  .vh-menu-print-root * { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
}
`;

type CardProps = {
  variant: MenuCardVariant;
  svg: string;
  url: string;
  logoUrl: string;
};

/** Table card, A6 (105 × 148 mm): logo, «Ementa digital», QR code, short line and address. */
export function MenuTableCard({ variant, svg, url, logoUrl }: CardProps) {
  const dark = variant === "dark";
  return (
    <article
      data-menu-card={variant}
      className={cn(
        "relative flex shrink-0 flex-col items-center overflow-hidden text-center font-sans",
        dark ? "bg-[#0d0f12] text-[#f3efe6]" : "bg-[#fbfaf6] text-[#15171c]",
      )}
      style={{ width: "105mm", height: "148mm", padding: "11mm 11mm 9mm" }}
    >
      <span
        aria-hidden
        className={cn("absolute w-px", dark ? "bg-[rgba(243,239,230,0.22)]" : "bg-[rgba(21,23,28,0.25)]")}
        style={{ top: "4.5mm", bottom: "4.5mm", left: "4.5mm" }}
      />
      <span
        aria-hidden
        className={cn("absolute w-px", dark ? "bg-[rgba(243,239,230,0.22)]" : "bg-[rgba(21,23,28,0.25)]")}
        style={{ top: "4.5mm", bottom: "4.5mm", right: "4.5mm" }}
      />
      {/* eslint-disable-next-line @next/next/no-img-element -- printed card, plain image */}
      <img src={logoUrl} alt="VH Team Fighters" className="block h-auto" style={{ width: "14mm" }} />
      <p
        className={cn("m-0 text-[10.5px] font-semibold uppercase tracking-[0.24em]", dark ? "text-[#9aa0a8]" : "text-[#5b616d]")}
        style={{ marginTop: "3.5mm" }}
      >
        Associação VH Team Fighters
      </p>
      <h2 className="m-0 mt-1.5 font-display text-[46px] font-normal leading-none tracking-[0.06em]">Ementa digital</h2>
      <div aria-hidden className="h-0.5 w-8 bg-[#e11d2e]" style={{ margin: "3.5mm auto 5.5mm" }} />
      <div
        className={cn("leading-[0] [&_svg]:block [&_svg]:h-full [&_svg]:w-full", dark ? "bg-white" : "")}
        style={{ width: dark ? "51mm" : "45mm", height: dark ? "51mm" : "45mm", padding: dark ? "3mm" : 0 }}
        role="img"
        aria-label={`Código QR da ementa: ${url}`}
        // Output of the qrcode library (an <svg> with one <path>); no user text inside.
        dangerouslySetInnerHTML={{ __html: svg }}
      />
      <p className="m-0 max-w-[62mm] text-[13px] leading-relaxed" style={{ marginTop: "5mm" }}>
        Aponte a câmara para ver os pratos do dia, petiscos e bebidas.
      </p>
      <p className="m-0 mt-auto text-[10.5px] tracking-[0.04em] opacity-55">{menuDisplayUrl(url)}</p>
    </article>
  );
}

type ModalProps = {
  url: string;
  logoUrl: string;
  onClose: () => void;
};

/** «QR Code para imprimir»: both cards side by side, each printable on A6 or as an SVG. */
export function MenuQrModal({ url, logoUrl, onClose }: ModalProps) {
  const [svg, setSvg] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const [printing, setPrinting] = useState<MenuCardVariant | null>(null);

  useEffect(() => {
    let alive = true;
    menuQrSvg(url)
      .then((out) => {
        if (alive) setSvg(out);
      })
      .catch(() => {
        if (alive) setFailed(true);
      });
    return () => {
      alive = false;
    };
  }, [url]);

  // The print copy is mounted first, then the dialog opens; it goes away afterwards.
  useEffect(() => {
    if (!printing) return;
    const done = () => setPrinting(null);
    window.addEventListener("afterprint", done, { once: true });
    const timer = window.setTimeout(() => window.print(), 50);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("afterprint", done);
    };
  }, [printing]);

  return (
    <AdminModal
      title="Cartão de mesa"
      description="Imprime em A6 (105 × 148 mm) e põe nas mesas e no balcão. O código abre a ementa digital."
      onClose={onClose}
      size="xl"
    >
      {failed ? (
        <p role="alert" className="text-sm text-red-300">
          Não foi possível criar o código QR. Fecha e tenta outra vez.
        </p>
      ) : !svg ? (
        <p className="text-sm text-muted" aria-live="polite">
          A criar o código QR…
        </p>
      ) : (
        <div className="flex flex-col items-center gap-8 py-2 md:flex-row md:flex-wrap md:items-start md:justify-center">
          {MENU_CARD_VARIANTS.map(({ key, caption }) => (
            <div key={key} className="flex flex-col items-center gap-3">
              <div className="max-w-full overflow-x-auto shadow-[0_20px_50px_rgba(0,0,0,0.45)]">
                <MenuTableCard variant={key} svg={svg} url={url} logoUrl={logoUrl} />
              </div>
              <p className="m-0 text-xs text-muted">{caption}</p>
              <div className="flex flex-wrap justify-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="min-h-11 sm:min-h-9"
                  aria-label={`Imprimir em A6: ${caption}`}
                  onClick={() => setPrinting(key)}
                >
                  Imprimir em A6
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="min-h-11 sm:min-h-9"
                  aria-label={`Descarregar QR (SVG): ${caption}`}
                  onClick={() => downloadSvg(svg, "ementa-qr.svg")}
                >
                  Descarregar QR (SVG)
                </Button>
              </div>
            </div>
          ))}
        </div>
      )}
      <ModalActions>
        <Button type="button" variant="outline" onClick={onClose}>
          Fechar
        </Button>
      </ModalActions>
      {printing && svg
        ? createPortal(
            <div className="vh-menu-print-root" data-testid="menu-print-root">
              <style>{PRINT_CSS}</style>
              <MenuTableCard variant={printing} svg={svg} url={url} logoUrl={logoUrl} />
            </div>,
            document.body,
          )
        : null}
    </AdminModal>
  );
}
