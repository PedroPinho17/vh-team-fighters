"use client";

import { Button } from "@/components/ui/button";
import { FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { FileUpload } from "@/components/ui/file-upload";
import type { BlockOf } from "./types";
import { newBlockId, SELECT_CLASS, moveItem } from "./utils";
import type { CustomPageEditorState } from "./use-custom-page-editor";

/** Fields of a «gallery» block. */
export function GalleryBlockEditor({ block, editor }: { block: BlockOf<"gallery">; editor: CustomPageEditorState }) {
  const { updateBlock, replaceBlock } = editor;
  return (
    <div className="grid gap-4">
      <div>
        <FieldLabel htmlFor={`gallery-cols-${block.id}`}>Colunas</FieldLabel>
        <select
          id={`gallery-cols-${block.id}`}
          className={SELECT_CLASS}
          value={block.columns}
          onChange={(e) =>
            updateBlock(block.id, {
              columns: e.target.value === "3" ? 3 : 2,
            })
          }
        >
          <option value="2">2 colunas</option>
          <option value="3">3 colunas</option>
        </select>
      </div>
      <ul className="space-y-4">
        {block.items.map((item, itemIndex) => (
          <li key={item.id} className="border border-line/70 bg-ink/20 p-3">
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs text-muted">Imagem {itemIndex + 1}</p>
              <div className="flex flex-wrap gap-1">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={itemIndex === 0}
                  onClick={() => {
                    const items = moveItem(block.items, item.id, -1);
                    if (items) replaceBlock(block.id, { ...block, items });
                  }}
                >
                  Subir
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={itemIndex === block.items.length - 1}
                  onClick={() => {
                    const items = moveItem(block.items, item.id, 1);
                    if (items) replaceBlock(block.id, { ...block, items });
                  }}
                >
                  Descer
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={block.items.length <= 1}
                  onClick={() =>
                    replaceBlock(block.id, {
                      ...block,
                      items: block.items.filter((row) => row.id !== item.id),
                    })
                  }
                >
                  Remover
                </Button>
              </div>
            </div>
            <div className="grid gap-3">
              <FileUpload
                label="Carregar imagem"
                folder="pages"
                value={item.imageUrl || null}
                onChange={(key) =>
                  replaceBlock(block.id, {
                    ...block,
                    items: block.items.map((row) =>
                      row.id === item.id
                        ? { ...row, imageUrl: key ?? "" }
                        : row,
                    ),
                  })
                }
                preview="wide"
              />
              <FieldLabel htmlFor={`gallery-alt-${item.id}`} required>
                Descrição da imagem
              </FieldLabel>
              <Input
                id={`gallery-alt-${item.id}`}
                value={item.alt}
                maxLength={200}
                onChange={(e) =>
                  replaceBlock(block.id, {
                    ...block,
                    items: block.items.map((row) =>
                      row.id === item.id ? { ...row, alt: e.target.value } : row,
                    ),
                  })
                }
                required
              />
              <FieldLabel htmlFor={`gallery-caption-${item.id}`}>
                Legenda
              </FieldLabel>
              <Input
                id={`gallery-caption-${item.id}`}
                value={item.caption ?? ""}
                maxLength={300}
                onChange={(e) =>
                  replaceBlock(block.id, {
                    ...block,
                    items: block.items.map((row) =>
                      row.id === item.id
                        ? {
                            ...row,
                            caption: e.target.value.trim()
                              ? e.target.value
                              : undefined,
                          }
                        : row,
                    ),
                  })
                }
              />
            </div>
          </li>
        ))}
      </ul>
      <Button
        type="button"
        size="sm"
        variant="outline"
        disabled={block.items.length >= 12}
        onClick={() =>
          replaceBlock(block.id, {
            ...block,
            items: [
              ...block.items,
              { id: newBlockId(), imageUrl: "", alt: "" },
            ],
          })
        }
      >
        + Imagem na galeria
      </Button>
    </div>
  );
}
