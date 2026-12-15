"use client";

import { Button } from "@/components/ui/button";
import { FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import type { BlockOf } from "./types";
import { newBlockId, moveItem } from "./utils";
import type { CustomPageEditorState } from "./use-custom-page-editor";

/** Fields of a «faq» block. */
export function FaqBlockEditor({ block, editor }: { block: BlockOf<"faq">; editor: CustomPageEditorState }) {
  const { updateBlock, replaceBlock } = editor;
  return (
    <div className="grid gap-4">
      <FieldLabel htmlFor={`faq-title-${block.id}`}>Título da secção</FieldLabel>
      <Input
        id={`faq-title-${block.id}`}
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
              <p className="text-xs text-muted">Pergunta {itemIndex + 1}</p>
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
              <FieldLabel htmlFor={`faq-q-${item.id}`} required>
                Pergunta
              </FieldLabel>
              <Input
                id={`faq-q-${item.id}`}
                value={item.question}
                maxLength={240}
                onChange={(e) =>
                  replaceBlock(block.id, {
                    ...block,
                    items: block.items.map((row) =>
                      row.id === item.id
                        ? { ...row, question: e.target.value }
                        : row,
                    ),
                  })
                }
                required
              />
              <FieldLabel htmlFor={`faq-a-${item.id}`} required>
                Resposta
              </FieldLabel>
              <Textarea
                id={`faq-a-${item.id}`}
                value={item.answer}
                maxLength={3000}
                rows={3}
                onChange={(e) =>
                  replaceBlock(block.id, {
                    ...block,
                    items: block.items.map((row) =>
                      row.id === item.id
                        ? { ...row, answer: e.target.value }
                        : row,
                    ),
                  })
                }
                required
              />
            </div>
          </li>
        ))}
      </ul>
      <Button
        type="button"
        size="sm"
        variant="outline"
        disabled={block.items.length >= 20}
        onClick={() =>
          replaceBlock(block.id, {
            ...block,
            items: [
              ...block.items,
              { id: newBlockId(), question: "", answer: "" },
            ],
          })
        }
      >
        + Pergunta
      </Button>
    </div>
  );
}
