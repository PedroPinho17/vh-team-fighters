"use client";

import { FieldHint, FieldLabel } from "@/components/ui/field";
import { KrajeeFileInput } from "@/components/krajee-file-input";
import { heroImageResolutionWarning } from "@/lib/hero-image-resolution";
import { mediaUrl } from "@/lib/utils";
import { normalizeHeroImageMode, type HeroImageMode } from "@vh/shared";
import { useEffect, useState } from "react";

const HERO_POSITION_OPTIONS: { value: string; label: string }[] = [
  { value: "center", label: "Centro" },
  { value: "top", label: "Topo" },
  { value: "bottom", label: "Fundo" },
  { value: "left", label: "Esquerda" },
  { value: "right", label: "Direita" },
  { value: "top left", label: "Canto superior esquerdo" },
  { value: "top right", label: "Canto superior direito" },
  { value: "bottom left", label: "Canto inferior esquerdo" },
  { value: "bottom right", label: "Canto inferior direito" },
  { value: "50% 20%", label: "Rosto / topo (50% 20%)" },
  { value: "50% 30%", label: "Peito / meio-alto (50% 30%)" },
];

type Props = {
  heroImageKey: string | null;
  onHeroImageKeyChange: (key: string | null) => void;
  heroImageMode: HeroImageMode;
  onHeroImageModeChange: (mode: HeroImageMode) => void;
  heroImagePosition: string;
  onHeroImagePositionChange: (position: string) => void;
  /** Cache-bust token for the media URL preview. */
  mediaVersion?: string | null;
};

export function HomeHeroImageFields({
  heroImageKey,
  onHeroImageKeyChange,
  heroImageMode,
  onHeroImageModeChange,
  heroImagePosition,
  onHeroImagePositionChange,
  mediaVersion,
}: Props) {
  const mode = normalizeHeroImageMode(heroImageMode);
  const previewUrl = heroImageKey ? mediaUrl(heroImageKey, mediaVersion) : null;
  const [naturalSize, setNaturalSize] = useState<{ w: number; h: number } | null>(null);

  useEffect(() => {
    setNaturalSize(null);
    if (!previewUrl) return;
    let cancelled = false;
    const img = new window.Image();
    img.onload = () => {
      if (cancelled) return;
      setNaturalSize({ w: img.naturalWidth, h: img.naturalHeight });
    };
    img.onerror = () => {
      if (!cancelled) setNaturalSize(null);
    };
    img.src = previewUrl;
    return () => {
      cancelled = true;
    };
  }, [previewUrl]);

  const warning =
    naturalSize != null
      ? heroImageResolutionWarning(mode, naturalSize.w, naturalSize.h)
      : null;

  return (
    <div className="space-y-5">
      <KrajeeFileInput
        label="Imagem de fundo"
        folder="home"
        value={heroImageKey}
        onChange={onHeroImageKeyChange}
        preview="wide"
        optional
        hint="Imagem full-bleed atrás do título. Sem upload, usa o gradiente escuro."
      />

      <fieldset className="space-y-3">
        <legend className="text-sm font-medium text-cream">Como mostrar a imagem</legend>
        <div className="space-y-3">
          <label className="flex cursor-pointer items-start gap-3 text-sm">
            <input
              type="radio"
              name="heroImageMode"
              className="mt-1 size-4 accent-[var(--accent)]"
              checked={mode === "BACKGROUND"}
              onChange={() => onHeroImageModeChange("BACKGROUND")}
            />
            <span>
              <span className="block text-cream">Foto de fundo a toda a largura</span>
              <span className="mt-0.5 block text-xs text-muted">
                Para fotografias horizontais de treinos ou do ginásio.
              </span>
            </span>
          </label>
          <label className="flex cursor-pointer items-start gap-3 text-sm">
            <input
              type="radio"
              name="heroImageMode"
              className="mt-1 size-4 accent-[var(--accent)]"
              checked={mode === "FEATURE"}
              onChange={() => onHeroImageModeChange("FEATURE")}
            />
            <span>
              <span className="block text-cream">Imagem ao lado do texto</span>
              <span className="mt-0.5 block text-xs text-muted">
                Para emblemas, logótipos ou imagens com fundo transparente. A imagem aparece
                inteira, sem cortes.
              </span>
            </span>
          </label>
        </div>
      </fieldset>

      {warning && (
        <p className="rounded-md border border-line bg-ink/50 px-3 py-2 text-sm text-cream/85" role="status">
          {warning}
        </p>
      )}

      {mode === "BACKGROUND" ? (
        <div className="space-y-2">
          <FieldLabel htmlFor="heroImagePosition">Zona da imagem a mostrar</FieldLabel>
          <p className="text-xs text-muted">
            Define o ponto focal do recorte (`background-position`). Útil quando o herói corta
            a cara ou mostra só o tronco.
          </p>
          <select
            id="heroImagePosition"
            className="flex h-10 w-full rounded-md border border-line bg-ink px-3 text-sm text-cream"
            value={heroImagePosition}
            onChange={(e) => onHeroImagePositionChange(e.target.value)}
          >
            {HERO_POSITION_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
            {!HERO_POSITION_OPTIONS.some((o) => o.value === heroImagePosition) && (
              <option value={heroImagePosition}>{heroImagePosition}</option>
            )}
          </select>
          <div
            className="mt-2 h-28 overflow-hidden rounded-md border border-line bg-ink bg-cover"
            style={{
              backgroundImage: previewUrl ? `url(${previewUrl})` : undefined,
              backgroundPosition: heroImagePosition,
            }}
            aria-hidden
          />
          <p className="text-xs text-muted">Pré-visualização do recorte (proporção ilustrativa).</p>
        </div>
      ) : (
        <div className="space-y-2">
          <FieldLabel htmlFor="heroFeaturePreview">Pré-visualização da imagem</FieldLabel>
          <FieldHint id="heroFeaturePreviewHint">
            A imagem aparece inteira, sem cortes, ao lado do texto no site.
          </FieldHint>
          <div
            id="heroFeaturePreview"
            className="flex min-h-28 items-center justify-center rounded-md border border-line bg-cream/5 p-4"
            aria-describedby="heroFeaturePreviewHint"
          >
            {previewUrl ? (
              // eslint-disable-next-line @next/next/no-img-element -- admin preview of the full emblem
              <img
                src={previewUrl}
                alt=""
                className="max-h-48 w-auto max-w-full object-contain"
              />
            ) : (
              <p className="text-xs text-muted">Sem imagem carregada.</p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
