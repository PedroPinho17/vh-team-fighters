"use client";

import { MarkdownEditor } from "@/components/markdown-editor";
import { FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { FileUpload } from "@/components/ui/file-upload";
import type { BlockOf } from "./types";
import { SELECT_CLASS } from "./utils";
import type { CustomPageEditorState } from "./use-custom-page-editor";

/** Fields of a «heading» block. */
export function HeadingBlockEditor({ block, editor }: { block: BlockOf<"heading">; editor: CustomPageEditorState }) {
  const { updateBlock } = editor;
  return (
    <div className="grid gap-3 sm:grid-cols-[8rem_1fr]">
      <div>
        <FieldLabel htmlFor={`heading-level-${block.id}`}>Nível</FieldLabel>
        <select
          id={`heading-level-${block.id}`}
          className={SELECT_CLASS}
          value={block.level}
          onChange={(e) =>
            updateBlock(block.id, {
              level: e.target.value === "3" ? 3 : 2,
            })
          }
        >
          <option value="2">2</option>
          <option value="3">3</option>
        </select>
      </div>
      <div>
        <FieldLabel htmlFor={`heading-text-${block.id}`} required>
          Texto do título
        </FieldLabel>
        <Input
          id={`heading-text-${block.id}`}
          value={block.text}
          maxLength={160}
          onChange={(e) => updateBlock(block.id, { text: e.target.value })}
          required
        />
      </div>
    </div>
  );
}

/** Fields of a «text» block. */
export function TextBlockEditor({ block, editor }: { block: BlockOf<"text">; editor: CustomPageEditorState }) {
  const { updateBlock } = editor;
  return (
    <MarkdownEditor
      label="Texto"
      value={block.content}
      onChange={(content) => updateBlock(block.id, { content })}
    />
  );
}

/** Fields of a «image» block. */
export function ImageBlockEditor({ block, editor }: { block: BlockOf<"image">; editor: CustomPageEditorState }) {
  const { updateBlock } = editor;
  return (
    <div className="grid gap-3">
      <FileUpload
        label="Carregar imagem"
        folder="pages"
        value={block.imageUrl || null}
        onChange={(key) => updateBlock(block.id, { imageUrl: key ?? "" })}
        preview="wide"
      />
      <FieldLabel htmlFor={`image-alt-${block.id}`} required>
        Descrição da imagem
      </FieldLabel>
      <Input
        id={`image-alt-${block.id}`}
        value={block.alt}
        maxLength={200}
        onChange={(e) => updateBlock(block.id, { alt: e.target.value })}
        required
      />
      <FieldLabel htmlFor={`image-caption-${block.id}`}>Legenda</FieldLabel>
      <Input
        id={`image-caption-${block.id}`}
        value={block.caption ?? ""}
        maxLength={300}
        onChange={(e) =>
          updateBlock(block.id, {
            caption: e.target.value.trim() ? e.target.value : undefined,
          })
        }
      />
    </div>
  );
}

/** Fields of a «callout» block. */
export function CalloutBlockEditor({ block, editor }: { block: BlockOf<"callout">; editor: CustomPageEditorState }) {
  const { updateBlock } = editor;
  return (
    <div className="grid gap-3">
      <FieldLabel htmlFor={`callout-title-${block.id}`}>Título do destaque</FieldLabel>
      <Input
        id={`callout-title-${block.id}`}
        value={block.title ?? ""}
        maxLength={160}
        onChange={(e) =>
          updateBlock(block.id, {
            title: e.target.value.trim() ? e.target.value : undefined,
          })
        }
      />
      <FieldLabel htmlFor={`callout-text-${block.id}`} required>
        Texto do destaque
      </FieldLabel>
      <Textarea
        id={`callout-text-${block.id}`}
        value={block.text}
        maxLength={1500}
        rows={3}
        onChange={(e) => updateBlock(block.id, { text: e.target.value })}
        required
      />
      <FieldLabel htmlFor={`callout-button-text-${block.id}`}>
        Texto do botão
      </FieldLabel>
      <Input
        id={`callout-button-text-${block.id}`}
        value={block.buttonText ?? ""}
        maxLength={80}
        onChange={(e) =>
          updateBlock(block.id, {
            buttonText: e.target.value.trim() ? e.target.value : undefined,
          })
        }
      />
      <FieldLabel htmlFor={`callout-button-href-${block.id}`}>
        Para onde leva
      </FieldLabel>
      <Input
        id={`callout-button-href-${block.id}`}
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
