"use client";

import { useId, useRef, useState } from "react";
import { Film, Trash2, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { FieldHint } from "@/components/ui/field";
import { uploadImage, uploadVideo } from "@/lib/admin-api";
import { VIDEO_ACCEPT, videoUploadError } from "@/lib/upload";
import { mediaUrl } from "@/lib/utils";
import { captureVideoPoster } from "@/lib/video-poster";

type Props = {
  videoKey: string | null;
  /** New video stored; `posterKey` is the frame made in the browser, or null if it failed. */
  onUploaded: (result: { videoKey: string; posterKey: string | null }) => void;
  onRemove: () => void;
  invalid?: boolean;
  describedBy?: string;
};

type Stage = "idle" | "video" | "poster";

/**
 * Gallery video: pick an mp4/webm (up to 100 MB), upload it straight to storage with a
 * progress bar and make its cover from a frame of the video. Nothing is saved until the form is.
 */
export function GalleryVideoField({ videoKey, onUploaded, onRemove, invalid, describedBy }: Props) {
  const inputId = useId();
  const input = useRef<HTMLInputElement>(null);
  const [stage, setStage] = useState<Stage>("idle");
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const busy = stage !== "idle";
  const src = mediaUrl(videoKey);

  async function onPicked(file: File | undefined) {
    if (input.current) input.current.value = "";
    if (!file) return;
    setError(null);
    setNotice(null);
    const invalidFile = videoUploadError(file);
    if (invalidFile) {
      setError(invalidFile);
      return;
    }
    setStage("video");
    setProgress(0);
    try {
      const { key } = await uploadVideo(file, setProgress);
      setStage("poster");
      let posterKey: string | null = null;
      try {
        posterKey = (await uploadImage(await captureVideoPoster(file), "gallery")).key;
      } catch {
        setNotice("Não foi possível criar a capa a partir do vídeo: escolhe uma imagem de capa abaixo.");
      }
      onUploaded({ videoKey: key, posterKey });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Não foi possível enviar o vídeo.");
    } finally {
      setStage("idle");
    }
  }

  return (
    <div className="grid gap-2" data-testid="gallery-video-field">
      <span className="text-sm font-medium text-cream" id={`${inputId}-label`}>
        Vídeo
      </span>
      {src ? (
        <video
          src={src}
          controls
          preload="metadata"
          playsInline
          className="max-h-72 w-full rounded-md border border-line bg-black"
          aria-labelledby={`${inputId}-label`}
          data-testid="gallery-video-preview"
        />
      ) : null}
      <input
        ref={input}
        id={inputId}
        type="file"
        accept={VIDEO_ACCEPT}
        className="sr-only"
        onChange={(e) => void onPicked(e.target.files?.[0])}
        disabled={busy}
        aria-invalid={invalid ? true : undefined}
        aria-describedby={[describedBy, `${inputId}-hint`].filter(Boolean).join(" ")}
        data-testid="gallery-video-input"
      />
      <div className="flex flex-wrap gap-2">
        <Button type="button" variant="outline" disabled={busy} onClick={() => input.current?.click()}>
          {videoKey ? <Film className="h-4 w-4" aria-hidden /> : <Upload className="h-4 w-4" aria-hidden />}
          {videoKey ? "Substituir vídeo" : "Escolher vídeo"}
        </Button>
        {videoKey && !busy ? (
          <Button type="button" variant="ghost" onClick={onRemove}>
            <Trash2 className="h-4 w-4" aria-hidden />
            Remover vídeo
          </Button>
        ) : null}
      </div>
      {stage === "video" ? (
        <div role="status" className="grid gap-1 text-sm text-cream/85">
          <progress
            className="h-2 w-full accent-[var(--accent)]"
            max={100}
            value={Math.round(progress * 100)}
            aria-label="Envio do vídeo"
          />
          A enviar o vídeo… {Math.round(progress * 100)}%
        </div>
      ) : null}
      {stage === "poster" ? (
        <p role="status" className="text-sm text-cream/85">
          A criar a imagem de capa…
        </p>
      ) : null}
      {error ? (
        <p role="alert" className="text-sm text-red-300">
          {error}
        </p>
      ) : null}
      {notice ? <p className="text-sm text-amber-200">{notice}</p> : null}
      <FieldHint id={`${inputId}-hint`}>
        MP4 ou WebM, até 100 MB. Para um ficheiro mais leve, exporta em 1080p ou 720p. A capa é
        criada a partir do vídeo e podes trocá-la.
      </FieldHint>
    </div>
  );
}
