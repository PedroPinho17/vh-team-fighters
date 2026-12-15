"use client";

import { Button } from "@/components/ui/button";
import { FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import type { BlockOf } from "./types";
import { newBlockId, moveItem } from "./utils";
import type { CustomPageEditorState } from "./use-custom-page-editor";

/** Fields of a «stats» block. */
export function StatsBlockEditor({ block, editor }: { block: BlockOf<"stats">; editor: CustomPageEditorState }) {
  const { updateBlock, replaceBlock } = editor;
  return (
    <div className="grid gap-4">
      <FieldLabel htmlFor={`stats-title-${block.id}`}>Título da secção</FieldLabel>
      <Input
        id={`stats-title-${block.id}`}
        value={block.title ?? ""}
        maxLength={160}
        onChange={(e) =>
          updateBlock(block.id, {
            title: e.target.value.trim() ? e.target.value : undefined,
          })
        }
      />
      <ul className="space-y-4">
        {block.items.map((item, itemIndex) => (
          <li key={item.id} className="border border-line/70 bg-ink/20 p-3">
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs text-muted">Número {itemIndex + 1}</p>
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
            <div className="grid gap-3 sm:grid-cols-3">
              <div>
                <FieldLabel htmlFor={`stats-value-${item.id}`} required>
                  Valor
                </FieldLabel>
                <Input
                  id={`stats-value-${item.id}`}
                  value={item.value}
                  maxLength={40}
                  onChange={(e) =>
                    replaceBlock(block.id, {
                      ...block,
                      items: block.items.map((row) =>
                        row.id === item.id
                          ? { ...row, value: e.target.value }
                          : row,
                      ),
                    })
                  }
                  required
                />
              </div>
              <div className="sm:col-span-2">
                <FieldLabel htmlFor={`stats-caption-${item.id}`} required>
                  Descrição curta
                </FieldLabel>
                <Input
                  id={`stats-caption-${item.id}`}
                  value={item.caption}
                  maxLength={100}
                  onChange={(e) =>
                    replaceBlock(block.id, {
                      ...block,
                      items: block.items.map((row) =>
                        row.id === item.id
                          ? { ...row, caption: e.target.value }
                          : row,
                      ),
                    })
                  }
                  required
                />
              </div>
            </div>
            <FieldLabel htmlFor={`stats-note-${item.id}`}>Nota opcional</FieldLabel>
            <Input
              id={`stats-note-${item.id}`}
              value={item.note ?? ""}
              maxLength={160}
              onChange={(e) =>
                replaceBlock(block.id, {
                  ...block,
                  items: block.items.map((row) =>
                    row.id === item.id
                      ? {
                          ...row,
                          note: e.target.value.trim()
                            ? e.target.value
                            : undefined,
                        }
                      : row,
                  ),
                })
              }
            />
          </li>
        ))}
      </ul>
      <Button
        type="button"
        size="sm"
        variant="outline"
        disabled={block.items.length >= 6}
        onClick={() =>
          replaceBlock(block.id, {
            ...block,
            items: [
              ...block.items,
              { id: newBlockId(), value: "", caption: "" },
            ],
          })
        }
      >
        + Número
      </Button>
    </div>
  );
}
