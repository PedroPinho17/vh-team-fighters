"use client";

import { MarkdownEditor } from "@/components/markdown-editor";
import { FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { FileUpload } from "@/components/ui/file-upload";
import { cn } from "@/lib/utils";
import type { BlockOf } from "./types";
import type { CustomPageEditorState } from "./use-custom-page-editor";

/** Fields of a «split» block. */
export function SplitBlockEditor({ block, editor }: { block: BlockOf<"split">; editor: CustomPageEditorState }) {
  const { updateBlock } = editor;
  return (
    <div className="grid gap-3">
      <div
        className="flex gap-1 border border-line bg-panel/30 p-1"
        role="group"
        aria-label="Posição da imagem"
      >
        <button
          type="button"
          className={cn(
            "min-h-11 flex-1 px-3 text-sm",
            block.imagePosition === "left"
              ? "bg-accent text-white"
              : "text-muted hover:text-cream",
          )}
          aria-pressed={block.imagePosition === "left"}
          onClick={() => updateBlock(block.id, { imagePosition: "left" })}
        >
          Imagem à esquerda
        </button>
        <button
          type="button"
          className={cn(
            "min-h-11 flex-1 px-3 text-sm",
            block.imagePosition === "right"
              ? "bg-accent text-white"
              : "text-muted hover:text-cream",
          )}
          aria-pressed={block.imagePosition === "right"}
          onClick={() => updateBlock(block.id, { imagePosition: "right" })}
        >
          Imagem à direita
        </button>
      </div>
      <FileUpload
        label="Carregar imagem"
        folder="pages"
        value={block.imageUrl || null}
        onChange={(key) => updateBlock(block.id, { imageUrl: key ?? "" })}
        preview="wide"
      />
      <FieldLabel htmlFor={`split-alt-${block.id}`} required>
        Descrição da imagem
      </FieldLabel>
      <Input
        id={`split-alt-${block.id}`}
        value={block.alt}
        maxLength={200}
        onChange={(e) => updateBlock(block.id, { alt: e.target.value })}
        required
      />
      <FieldLabel htmlFor={`split-title-${block.id}`}>Título</FieldLabel>
      <Input
        id={`split-title-${block.id}`}
        value={block.title ?? ""}
        maxLength={160}
        onChange={(e) =>
          updateBlock(block.id, {
            title: e.target.value.trim() ? e.target.value : undefined,
          })
        }
      />
      <MarkdownEditor
        label="Texto"
        value={block.content}
        onChange={(content) => updateBlock(block.id, { content })}
      />
      <FieldLabel htmlFor={`split-button-text-${block.id}`}>
        Texto do botão
      </FieldLabel>
      <Input
        id={`split-button-text-${block.id}`}
        value={block.buttonText ?? ""}
        maxLength={80}
        onChange={(e) =>
          updateBlock(block.id, {
            buttonText: e.target.value.trim() ? e.target.value : undefined,
          })
        }
      />
      <FieldLabel htmlFor={`split-button-href-${block.id}`}>
        Para onde leva
      </FieldLabel>
      <Input
        id={`split-button-href-${block.id}`}
        value={block.buttonHref ?? ""}
        maxLength={300}
        placeholder="/inscricao ou https://…"
        onChange={(e) =>
          updateBlock(block.id, {
            buttonHref: e.target.value.trim() ? e.target.value : undefined,
          })
        }
      />
    </div>
  );
}
