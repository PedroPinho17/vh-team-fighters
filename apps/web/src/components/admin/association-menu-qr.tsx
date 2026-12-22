"use client";

import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import QRCode from "qrcode";
import { AdminModal, ModalActions } from "@/components/admin/admin-modal";
import { Button } from "@/components/ui/button";
import { FieldLabel } from "@/components/ui/field";
import {
  DEFAULT_MENU_PRINT_FORMAT,
  isMenuSlug,
  MENU_PATH,
  MENU_PRINT_FORMATS,
  menuCardCount,
  menuCardScale,
  menuCategoryPath,
  menuDisplayUrl,
  menuPrintCss,
  menuPrintFormat,
  menuQrFileName,
  type MenuPrintFormat,
  type MenuPrintFormatSpec,
} from "@/lib/association-menu";
import { cn } from "@/lib/utils";
import { useBrand } from "@/components/brand-provider";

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

/** CSS px per mm (96 dpi). */
const MM_TO_PX = 96 / 25.4;

/** Width of each on-screen preview, in CSS px: fits a 320 px phone inside the modal. */
const PREVIEW_WIDTH = 248;

type CardProps = {
  variant: MenuCardVariant;
  svg: string;
  url: string;
  logoUrl: string;
  /** Size of the card; A6 when left out. */
  format?: MenuPrintFormatSpec;
  /** Category the QR code opens, shown under the title. */
  categoryName?: string | null;
};

/** CSS number rounded to 1 / `step`. */
function round(value: number, step: number): number {
  return Math.round(value * step) / step;
}

/** mm on the card, from the A6 design value. */
function mm(value: number, scale: number): string {
  return `${round(value * scale, 100)}mm`;
}

/** px on the card, from the A6 design value. */
function px(value: number, scale: number): string {
  return `${round(value * scale, 100)}px`;
}

/**
 * Table card: logo, «Ementa digital», optional category, QR code, short line and address.
 * Designed on A6 (105 × 148 mm) and scaled as a whole for the other sizes.
 */
export function MenuTableCard({ variant, svg, url, logoUrl, format = menuPrintFormat("a6"), categoryName }: CardProps) {
  const brand = useBrand();
  const dark = variant === "dark";
  const s = menuCardScale(format);
  const qr = dark ? 51 : 45;
  const line = dark ? "bg-[rgba(243,239,230,0.22)]" : "bg-[rgba(21,23,28,0.25)]";
  return (
    <article
      data-menu-card={variant}
      className={cn(
        "relative flex shrink-0 flex-col items-center overflow-hidden text-center font-sans",
        dark ? "bg-[#0d0f12] text-[#f3efe6]" : "bg-[#fbfaf6] text-[#15171c]",
      )}
      style={{
        width: `${format.card.width}mm`,
        height: `${format.card.height}mm`,
        padding: `${mm(11, s)} ${mm(11, s)} ${mm(9, s)}`,
      }}
    >
      <span aria-hidden className={cn("absolute w-px", line)} style={{ top: mm(4.5, s), bottom: mm(4.5, s), left: mm(4.5, s) }} />
      <span aria-hidden className={cn("absolute w-px", line)} style={{ top: mm(4.5, s), bottom: mm(4.5, s), right: mm(4.5, s) }} />
      {dark ? (
        // eslint-disable-next-line @next/next/no-img-element -- printed card, plain image
        <img src={logoUrl} alt={brand.clubName} className="block h-auto" style={{ width: mm(14, s) }} />
      ) : (
        // White lettering on the logo: on light paper it prints inside a dark seal.
        <span
          data-logo-medallion="card"
          className="inline-flex aspect-square shrink-0 items-center justify-center rounded-full bg-[#121216] shadow-sm ring-1 ring-black/15"
          style={{ width: mm(17, s), height: mm(17, s), padding: mm(2.5, s), boxSizing: "border-box", WebkitPrintColorAdjust: "exact", printColorAdjust: "exact" }}
        >
          {/* eslint-disable-next-line @next/next/no-img-element -- printed card, plain image */}
          <img src={logoUrl} alt={brand.clubName} className="block h-full w-full object-contain" />
        </span>
      )}
      <p
        className={cn("m-0 font-semibold uppercase tracking-[0.24em]", dark ? "text-[#9aa0a8]" : "text-[#5b616d]")}
        style={{ marginTop: mm(3.5, s), fontSize: px(10.5, s) }}
      >
        {brand.associationName}
      </p>
      <h2
        className="m-0 font-display font-normal leading-none tracking-[0.06em]"
        style={{ marginTop: px(6, s), fontSize: px(46, s) }}
      >
        Ementa digital
      </h2>
      {categoryName ? (
        <p
          data-menu-card-category
          className={cn(
            "m-0 max-w-full truncate rounded-full border font-bold uppercase tracking-[0.2em]",
            dark ? "border-[rgba(243,239,230,0.35)] text-[#f3efe6]" : "border-[rgba(21,23,28,0.35)] text-[#15171c]",
          )}
          style={{ marginTop: mm(2.5, s), fontSize: px(10, s), padding: `${mm(0.8, s)} ${mm(3, s)}` }}
        >
          {categoryName}
        </p>
      ) : null}
      <div
        aria-hidden
        className="bg-[#e11d2e]"
        style={{ height: px(2, s), width: px(32, s), margin: `${mm(categoryName ? 2.5 : 3.5, s)} auto ${mm(categoryName ? 4 : 5.5, s)}` }}
      />
      <div
        className={cn("shrink-0 leading-[0] [&_svg]:block [&_svg]:h-full [&_svg]:w-full", dark ? "bg-white" : "")}
        style={{ width: mm(qr, s), height: mm(qr, s), padding: dark ? mm(3, s) : 0 }}
        role="img"
        aria-label={`Código QR da ementa: ${url}`}
        // Output of the qrcode library (an <svg> with one <path>); no user text inside.
        dangerouslySetInnerHTML={{ __html: svg }}
      />
      <p className="m-0 leading-relaxed" style={{ marginTop: mm(5, s), maxWidth: mm(62, s), fontSize: px(13, s) }}>
        {categoryName
          ? "Aponte a câmara para abrir esta secção da ementa."
          : "Aponte a câmara para ver os pratos do dia, petiscos e bebidas."}
      </p>
      <p className="m-0 mt-auto max-w-full break-all tracking-[0.04em] opacity-55" style={{ fontSize: px(10.5, s) }}>
        {menuDisplayUrl(url)}
      </p>
    </article>
  );
}

/** What gets printed: one card, or a sheet of cards with dashed lines to cut along. */
export function MenuPrintSheet(props: CardProps & { format: MenuPrintFormatSpec }) {
  const { format, variant } = props;
  const count = menuCardCount(format);
  if (count === 1) return <MenuTableCard {...props} />;
  return (
    <div
      data-menu-sheet={format.key}
      className="flex items-start justify-center bg-white"
      style={{ width: `${format.page.width}mm`, height: `${format.page.height}mm` }}
    >
      <div
        className="grid"
        style={{
          gridTemplateColumns: `repeat(${format.grid.cols}, ${format.card.width}mm)`,
          gridTemplateRows: `repeat(${format.grid.rows}, ${format.card.height}mm)`,
        }}
      >
        {Array.from({ length: count }, (_, i) => (
          <div
            key={i}
            data-menu-cut
            aria-hidden={i > 0 ? true : undefined}
            style={{ outline: `0.25mm dashed ${variant === "dark" ? "rgba(140,140,140,0.75)" : "rgba(110,110,110,0.55)"}`, outlineOffset: "-0.125mm" }}
          >
            <MenuTableCard {...props} />
          </div>
        ))}
      </div>
    </div>
  );
}

/** The print sheet shrunk to PREVIEW_WIDTH, so every size fits the modal without overflow. */
function MenuPreview(props: CardProps & { format: MenuPrintFormatSpec }) {
  const { page } = props.format;
  const scale = PREVIEW_WIDTH / (page.width * MM_TO_PX);
  return (
    <div
      data-menu-preview={props.format.key}
      className="relative max-w-full overflow-hidden shadow-[0_20px_50px_rgba(0,0,0,0.45)]"
      style={{ width: PREVIEW_WIDTH, height: Math.round((PREVIEW_WIDTH * page.height) / page.width) }}
    >
      <div className="absolute left-0 top-0 origin-top-left" style={{ transform: `scale(${round(scale, 10000)})` }}>
        <MenuPrintSheet {...props} />
      </div>
    </div>
  );
}

export type MenuQrCategory = { slug: string; name: string };

type ModalProps = {
  /** Address of the full menu (/associacao/ementa on this site). */
  url: string;
  logoUrl: string;
  /** Categories the QR code can open directly (those with dishes). */
  categories?: readonly MenuQrCategory[];
  onClose: () => void;
};

const SELECT_CLASS = "h-11 w-full rounded-md border border-line-strong bg-field px-3 text-sm text-cream";

/**
 * «QR Code para imprimir»: both cards side by side, in the chosen print size (A4 to A7, or A4
 * sheets of A6 / A7 cards to cut), opening the whole menu or one category.
 */
export function MenuQrModal({ url, logoUrl, categories = [], onClose }: ModalProps) {
  const [svg, setSvg] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const [printing, setPrinting] = useState<MenuCardVariant | null>(null);
  const [formatKey, setFormatKey] = useState<MenuPrintFormat>(DEFAULT_MENU_PRINT_FORMAT);
  const [target, setTarget] = useState("");

  const format = menuPrintFormat(formatKey);
  const targets = useMemo(() => categories.filter((c) => isMenuSlug(c.slug)), [categories]);
  const category = targets.find((c) => c.slug === target) ?? null;
  const base = url.replace(/\/+$/, "");
  const qrUrl = category ? `${base}/${category.slug}` : base;

  useEffect(() => {
    let alive = true;
    setSvg(null);
    setFailed(false);
    menuQrSvg(qrUrl)
      .then((out) => {
        if (alive) setSvg(out);
      })
      .catch(() => {
        if (alive) setFailed(true);
      });
    return () => {
      alive = false;
    };
  }, [qrUrl]);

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

  const cardProps = { svg: svg ?? "", url: qrUrl, logoUrl, format, categoryName: category?.name ?? null };

  return (
    <AdminModal
      title="Cartão de mesa"
      description="Escolhe o tamanho e o destino, imprime e põe nas mesas, no balcão ou na parede. O código abre a ementa digital."
      onClose={onClose}
      size="xl"
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <FieldLabel htmlFor="ementa-qr-formato">Tamanho de impressão</FieldLabel>
          <select
            id="ementa-qr-formato"
            value={format.key}
            onChange={(e) => setFormatKey(menuPrintFormat(e.target.value).key)}
            className={SELECT_CLASS}
          >
            {MENU_PRINT_FORMATS.map((f) => (
              <option key={f.key} value={f.key}>
                {f.label} · {f.use}
              </option>
            ))}
          </select>
        </div>
        <div>
          <FieldLabel htmlFor="ementa-qr-destino">Destino do QR</FieldLabel>
          <select id="ementa-qr-destino" value={category?.slug ?? ""} onChange={(e) => setTarget(e.target.value)} className={SELECT_CLASS}>
            <option value="">Ementa completa ({MENU_PATH})</option>
            {targets.map((c) => (
              <option key={c.slug} value={c.slug}>
                {c.name} ({menuCategoryPath(c.slug)})
              </option>
            ))}
          </select>
        </div>
      </div>

      {failed ? (
        <p role="alert" className="mt-6 text-sm text-red-300">
          Não foi possível criar o código QR. Fecha e tenta outra vez.
        </p>
      ) : !svg ? (
        <p className="mt-6 text-sm text-muted" aria-live="polite">
          A criar o código QR…
        </p>
      ) : (
        <div className="mt-6 flex flex-col items-center gap-8 py-2 md:flex-row md:flex-wrap md:items-start md:justify-center">
          {MENU_CARD_VARIANTS.map(({ key, caption }) => (
            <div key={key} className="flex max-w-full flex-col items-center gap-3">
              <MenuPreview variant={key} {...cardProps} />
              <p className="m-0 text-xs text-muted">{caption}</p>
              <div className="flex flex-wrap justify-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="min-h-11 sm:min-h-9"
                  aria-label={`${format.printLabel}: ${caption}`}
                  onClick={() => setPrinting(key)}
                >
                  {format.printLabel}
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="min-h-11 sm:min-h-9"
                  aria-label={`Descarregar QR (SVG): ${caption}`}
                  onClick={() => downloadSvg(svg, menuQrFileName(category?.slug))}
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
            <div className="vh-menu-print-root" data-testid="menu-print-root" data-format={format.key}>
              <style>{menuPrintCss(format)}</style>
              <MenuPrintSheet variant={printing} {...cardProps} />
            </div>,
            document.body,
          )
        : null}
    </AdminModal>
  );
}
