"use client";

import { Button } from "@/components/ui/button";
import { FieldError } from "@/components/ui/field";
import { blockTypeLabel, CUSTOM_PAGE_ERROR_IDS, ADD_BLOCK_BUTTONS } from "./utils";
import type { CustomPageEditorState } from "./use-custom-page-editor";
import {
  HeadingBlockEditor,
  TextBlockEditor,
  ImageBlockEditor,
  CalloutBlockEditor,
} from "./block-editors-basic";
import { SplitBlockEditor } from "./block-editor-split";
import { GalleryBlockEditor } from "./block-editor-gallery";
import { FaqBlockEditor } from "./block-editor-faq";
import { StatsBlockEditor } from "./block-editor-stats";

/** «Blocos da página»: add, order and edit each block. */
export function CustomPageBlocksSection({ editor }: { editor: CustomPageEditorState }) {
  const { form, fieldErrors, moveBlock, duplicateBlock, removeBlock, addBlock } = editor;
  return (
    <section className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-xs uppercase tracking-widest text-muted">Blocos da página</h2>
        <div className="flex flex-wrap gap-2">
          {ADD_BLOCK_BUTTONS.map((entry) => (
            <Button
              key={entry.type}
              type="button"
              size="sm"
              variant="outline"
              onClick={() => addBlock(entry.type)}
            >
              {entry.label}
            </Button>
          ))}
        </div>
      </div>

      <FieldError id={CUSTOM_PAGE_ERROR_IDS.blocks}>{fieldErrors.blocks}</FieldError>

      {form.blocks.length === 0 ? (
        <p className="border border-dashed border-line-strong px-4 py-8 text-center text-sm text-muted">
          Ainda não há blocos. Usa os botões acima para começar a montar a página.
        </p>
      ) : (
        <ul className="space-y-4">
          {form.blocks.map((block, index) => (
            <li key={block.id} className="border border-line bg-panel/40 p-4">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs uppercase tracking-widest text-muted">
                  {blockTypeLabel(block.type)} · {index + 1}
                </p>
                <div className="flex flex-wrap gap-1">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={index === 0}
                    onClick={() => moveBlock(block.id, -1)}
                  >
                    Subir
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={index === form.blocks.length - 1}
                    onClick={() => moveBlock(block.id, 1)}
                  >
                    Descer
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => duplicateBlock(block.id)}
                  >
                    Duplicar
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => removeBlock(block.id)}
                  >
                    Remover
                  </Button>
                </div>
              </div>

              {block.type === "heading" ? <HeadingBlockEditor block={block} editor={editor} /> : null}

              {block.type === "text" ? <TextBlockEditor block={block} editor={editor} /> : null}

              {block.type === "image" ? <ImageBlockEditor block={block} editor={editor} /> : null}

              {block.type === "callout" ? <CalloutBlockEditor block={block} editor={editor} /> : null}

              {block.type === "split" ? <SplitBlockEditor block={block} editor={editor} /> : null}

              {block.type === "gallery" ? <GalleryBlockEditor block={block} editor={editor} /> : null}

              {block.type === "faq" ? <FaqBlockEditor block={block} editor={editor} /> : null}

              {block.type === "stats" ? <StatsBlockEditor block={block} editor={editor} /> : null}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
