"use client";

import { useRef, useState, type DragEvent } from "react";
import { ArrowDown, ArrowUp, Copy, GripVertical, Trash2 } from "lucide-react";
import { EMAIL_LIMITS, type EmailBlockType } from "@vh/shared";
import { uploadImage } from "@/lib/admin-api";
import {
  EMAIL_BLOCK_LABEL,
  EMAIL_BLOCK_TYPES,
  blockSummary,
  duplicateBlock,
  moveBlock,
  newBlock,
  removeBlock,
  type EditorBlock,
} from "@/lib/emails";
import { insertAtCaret } from "@/lib/notifications";
import { UPLOAD_ACCEPT } from "@/lib/upload";
import { mediaUrl } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { FieldHint, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";

export type EmailVariableOption = { key: string; label: string; link: boolean };

export type EmailEditorContent = {
  subject: string;
  preheader: string;
  signature: string;
  blocks: EditorBlock[];
};

type TextTarget = HTMLInputElement | HTMLTextAreaElement;

const SELECT_CLASS =
  "h-11 w-full rounded-md border border-line-strong bg-field px-3 text-sm text-cream focus-visible:border-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/60";

/** Wrap the selection with markers (**negrito**, *itálico*) or turn it into a link. */
export function wrapSelection(
  text: string,
  start: number,
  end: number,
  kind: "bold" | "italic" | "link",
): { text: string; selectionStart: number; selectionEnd: number } {
  const selected = text.slice(start, end);
  if (kind === "link") {
    const label = selected || "texto";
    const insert = `[${label}](https://)`;
    const urlStart = start + label.length + 3;
    return { text: text.slice(0, start) + insert + text.slice(end), selectionStart: urlStart, selectionEnd: urlStart + 8 };
  }
  const mark = kind === "bold" ? "**" : "*";
  const inner = selected || (kind === "bold" ? "negrito" : "itálico");
  return {
    text: text.slice(0, start) + mark + inner + mark + text.slice(end),
    selectionStart: start + mark.length,
    selectionEnd: start + mark.length + inner.length,
  };
}

/**
 * Subject, preview text, blocks (no raw HTML) and signature of one email, with the
 * variables of that email as chips that insert at the caret of the last text field used.
 * Blocks can be added, reordered (drag or the arrow buttons), duplicated and removed.
 */
export function EmailContentEditor({
  content,
  onChange,
  variables,
  required,
}: {
  content: EmailEditorContent;
  onChange: (next: EmailEditorContent) => void;
  variables: EmailVariableOption[];
  required: string[];
}) {
  const lastField = useRef<{ el: TextTarget; apply: (value: string) => void } | null>(null);
  const [dragFrom, setDragFrom] = useState<number | null>(null);
  const [uploading, setUploading] = useState<string | null>(null);
  const [uploadError, setUploadError] = useState<Record<string, string>>({});
  const linkVars = variables.filter((v) => v.link).map((v) => v.key);

  const set = (patch: Partial<EmailEditorContent>) => onChange({ ...content, ...patch });
  const setBlocks = (blocks: EditorBlock[]) => set({ blocks });
  const updateBlock = (index: number, patch: Partial<EditorBlock>) =>
    setBlocks(content.blocks.map((b, i) => (i === index ? ({ ...b, ...patch } as EditorBlock) : b)));

  /** Remember where the next variable chip goes. */
  const track = (apply: (value: string) => void) => ({
    onFocus: (e: { currentTarget: TextTarget }) => {
      lastField.current = { el: e.currentTarget, apply };
    },
  });

  function insertVariable(key: string) {
    const target = lastField.current;
    if (!target || !target.el.isConnected) return;
    const { el, apply } = target;
    const { text, caret } = insertAtCaret(el.value, `{${key}}`, el.selectionStart, el.selectionEnd);
    apply(text);
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(caret, caret);
    });
  }

  function format(index: number, el: HTMLTextAreaElement | null, kind: "bold" | "italic" | "link") {
    if (!el) return;
    const out = wrapSelection(el.value, el.selectionStart, el.selectionEnd, kind);
    updateBlock(index, { text: out.text } as Partial<EditorBlock>);
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(out.selectionStart, out.selectionEnd);
    });
  }

  function focusAction(id: string, action: string) {
    requestAnimationFrame(() => {
      const el = document.querySelector<HTMLElement>(`[data-block-id="${id}"] [data-action="${action}"]`);
      (el && !(el as HTMLButtonElement).disabled ? el : document.querySelector<HTMLElement>(`[data-block-id="${id}"] [data-action="duplicate"]`))?.focus();
    });
  }

  function move(index: number, delta: -1 | 1) {
    const id = content.blocks[index]?.id;
    setBlocks(moveBlock(content.blocks, index, index + delta));
    if (id) focusAction(id, delta < 0 ? "up" : "down");
  }

  function add(type: EmailBlockType) {
    const block = newBlock(type, linkVars);
    setBlocks([...content.blocks, block]);
    requestAnimationFrame(() => {
      document.querySelector<HTMLElement>(`[data-block-id="${block.id}"] input, [data-block-id="${block.id}"] textarea, [data-block-id="${block.id}"] [data-action="duplicate"]`)?.focus();
    });
  }

  function onDrop(e: DragEvent<HTMLLIElement>, to: number) {
    e.preventDefault();
    if (dragFrom !== null) setBlocks(moveBlock(content.blocks, dragFrom, to));
    setDragFrom(null);
  }

  async function onImage(index: number, block: EditorBlock, file: File | undefined) {
    if (!file) return;
    setUploading(block.id);
    setUploadError((e) => ({ ...e, [block.id]: "" }));
    try {
      const { key } = await uploadImage(file, "uploads");
      updateBlock(index, { key } as Partial<EditorBlock>);
    } catch (err) {
      setUploadError((e) => ({ ...e, [block.id]: err instanceof Error ? err.message : "Não foi possível carregar a imagem." }));
    } finally {
      setUploading(null);
    }
  }

  const textareaRefs = useRef<Record<string, HTMLTextAreaElement | null>>({});

  return (
    <div className="space-y-6">
      <div className="space-y-3">
        <div className="space-y-1">
          <FieldLabel htmlFor="email-subject" required>
            Assunto
          </FieldLabel>
          <Input
            id="email-subject"
            value={content.subject}
            maxLength={EMAIL_LIMITS.subject}
            required
            onChange={(e) => set({ subject: e.target.value })}
            {...track((subject) => set({ subject }))}
          />
        </div>
        <div className="space-y-1">
          <FieldLabel htmlFor="email-preheader">Texto de pré-visualização</FieldLabel>
          <Input
            id="email-preheader"
            value={content.preheader}
            maxLength={EMAIL_LIMITS.preheader}
            aria-describedby="email-preheader-hint"
            onChange={(e) => set({ preheader: e.target.value })}
            {...track((preheader) => set({ preheader }))}
          />
          <FieldHint id="email-preheader-hint">
            Aparece ao lado do assunto na caixa de entrada. Não é mostrado dentro do email.
          </FieldHint>
        </div>
      </div>

      <section aria-labelledby="email-vars-title" className="sticky top-0 z-10 -mx-1 space-y-2 border-y border-line bg-panel/95 px-1 py-3 backdrop-blur">
        <h3 id="email-vars-title" className="text-sm font-semibold">
          Variáveis deste email
        </h3>
        <p className="text-xs text-muted">
          Coloca o cursor num campo e escolhe uma variável para a inserir.
          {required.length > 0 && (
            <> Obrigatórias: {required.map((r) => `{${r}}`).join(", ")}.</>
          )}
        </p>
        <ul className="flex flex-wrap gap-2">
          {variables.map((v) => (
            <li key={v.key}>
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => insertVariable(v.key)}
                className="rounded-md border border-line-strong bg-panel-2 px-2.5 py-1.5 font-mono text-xs text-cream hover:border-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/60"
                aria-label={`Inserir {${v.key}}: ${v.label}`}
                title={v.label}
              >
                {`{${v.key}}`}
                {required.includes(v.key) && <span className="ml-1 text-accent-bright" aria-hidden="true">*</span>}
              </button>
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="email-blocks-title" className="space-y-3">
        <h3 id="email-blocks-title" className="text-sm font-semibold">
          Conteúdo
        </h3>
        {content.blocks.length === 0 && (
          <p className="border border-dashed border-line p-4 text-sm text-muted">
            Ainda não há blocos. Adiciona um título ou um parágrafo para começar.
          </p>
        )}
        <ol className="space-y-3">
          {content.blocks.map((block, index) => {
            const n = index + 1;
            const fieldId = `block-${block.id}`;
            const summary = blockSummary(block);
            return (
              <li
                key={block.id}
                data-block-id={block.id}
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => onDrop(e, index)}
                className={`border bg-panel p-3 sm:p-4 ${dragFrom === index ? "border-accent opacity-60" : "border-line"}`}
                aria-label={`Bloco ${n}: ${summary}`}
              >
                <div className="mb-3 flex flex-wrap items-center gap-2">
                  <span
                    draggable
                    onDragStart={(e) => {
                      setDragFrom(index);
                      e.dataTransfer.effectAllowed = "move";
                    }}
                    onDragEnd={() => setDragFrom(null)}
                    className="cursor-grab rounded p-1 text-muted hover:text-cream"
                    title="Arrastar para mudar a ordem"
                    aria-hidden="true"
                  >
                    <GripVertical className="h-4 w-4" />
                  </span>
                  <span className="text-sm font-semibold">
                    {n}. {EMAIL_BLOCK_LABEL[block.type]}
                  </span>
                  <span className="ml-auto flex flex-wrap gap-1">
                    <Button type="button" variant="ghost" size="sm" data-action="up" disabled={index === 0} onClick={() => move(index, -1)} aria-label={`Subir o bloco ${n}`}>
                      <ArrowUp className="h-4 w-4" aria-hidden="true" />
                    </Button>
                    <Button type="button" variant="ghost" size="sm" data-action="down" disabled={index === content.blocks.length - 1} onClick={() => move(index, 1)} aria-label={`Descer o bloco ${n}`}>
                      <ArrowDown className="h-4 w-4" aria-hidden="true" />
                    </Button>
                    <Button type="button" variant="ghost" size="sm" data-action="duplicate" onClick={() => setBlocks(duplicateBlock(content.blocks, index))} aria-label={`Duplicar o bloco ${n}`}>
                      <Copy className="h-4 w-4" aria-hidden="true" />
                    </Button>
                    <Button type="button" variant="ghost" size="sm" data-action="remove" onClick={() => setBlocks(removeBlock(content.blocks, index))} aria-label={`Remover o bloco ${n}`}>
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                    </Button>
                  </span>
                </div>

                {block.type === "heading" && (
                  <div className="space-y-1">
                    <FieldLabel htmlFor={fieldId}>Texto do título</FieldLabel>
                    <Input
                      id={fieldId}
                      value={block.text}
                      maxLength={EMAIL_LIMITS.heading}
                      onChange={(e) => updateBlock(index, { text: e.target.value })}
                      {...track((text) => updateBlock(index, { text }))}
                    />
                  </div>
                )}

                {(block.type === "paragraph" || block.type === "callout") && (
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-end justify-between gap-2">
                      <FieldLabel htmlFor={fieldId}>{block.type === "callout" ? "Texto em destaque" : "Texto"}</FieldLabel>
                      <span className="flex gap-1" role="group" aria-label={`Formatação do bloco ${n}`}>
                        <Button type="button" variant="outline" size="sm" onMouseDown={(e) => e.preventDefault()} onClick={() => format(index, textareaRefs.current[block.id] ?? null, "bold")}>
                          <strong>Negrito</strong>
                        </Button>
                        <Button type="button" variant="outline" size="sm" onMouseDown={(e) => e.preventDefault()} onClick={() => format(index, textareaRefs.current[block.id] ?? null, "italic")}>
                          <em>Itálico</em>
                        </Button>
                        <Button type="button" variant="outline" size="sm" onMouseDown={(e) => e.preventDefault()} onClick={() => format(index, textareaRefs.current[block.id] ?? null, "link")}>
                          Ligação
                        </Button>
                      </span>
                    </div>
                    <Textarea
                      id={fieldId}
                      ref={(el) => {
                        textareaRefs.current[block.id] = el;
                      }}
                      rows={block.type === "callout" ? 3 : 4}
                      value={block.text}
                      maxLength={block.type === "callout" ? EMAIL_LIMITS.callout : EMAIL_LIMITS.paragraph}
                      aria-describedby={`${fieldId}-hint`}
                      onChange={(e) => updateBlock(index, { text: e.target.value })}
                      {...track((text) => updateBlock(index, { text }))}
                    />
                    <FieldHint id={`${fieldId}-hint`}>
                      **negrito**, *itálico* e [texto da ligação](https://…). Ligações só com https://, mailto: ou tel:.
                    </FieldHint>
                  </div>
                )}

                {block.type === "image" && (
                  <div className="grid gap-3 sm:grid-cols-[auto_1fr]">
                    <div className="flex h-24 w-32 items-center justify-center overflow-hidden rounded-md border border-line bg-panel-2">
                      {block.key ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={mediaUrl(block.key) ?? ""} alt="" className="max-h-full max-w-full object-contain" />
                      ) : (
                        <span className="text-xs text-muted">Sem imagem</span>
                      )}
                    </div>
                    <div className="space-y-2">
                      <div className="space-y-1">
                        <FieldLabel htmlFor={`${fieldId}-file`} required>
                          {block.key ? "Trocar imagem" : "Imagem"}
                        </FieldLabel>
                        <input
                          id={`${fieldId}-file`}
                          type="file"
                          accept={UPLOAD_ACCEPT}
                          disabled={uploading === block.id}
                          aria-describedby={`${fieldId}-file-error`}
                          onChange={(e) => void onImage(index, block, e.target.files?.[0])}
                          className="block w-full text-sm text-muted file:mr-3 file:rounded-md file:border file:border-line-strong file:bg-panel-2 file:px-3 file:py-2 file:text-cream"
                        />
                        {uploading === block.id && <p className="text-xs text-muted" role="status">A carregar a imagem…</p>}
                        {uploadError[block.id] && (
                          <p id={`${fieldId}-file-error`} className="text-sm text-red-300" role="alert">
                            {uploadError[block.id]}
                          </p>
                        )}
                      </div>
                      <div className="space-y-1">
                        <FieldLabel htmlFor={`${fieldId}-alt`} required>
                          Texto alternativo
                        </FieldLabel>
                        <Input
                          id={`${fieldId}-alt`}
                          value={block.alt}
                          maxLength={EMAIL_LIMITS.alt}
                          required
                          aria-describedby={`${fieldId}-alt-hint`}
                          onChange={(e) => updateBlock(index, { alt: e.target.value })}
                          {...track((alt) => updateBlock(index, { alt }))}
                        />
                        <FieldHint id={`${fieldId}-alt-hint`}>
                          Descreve a imagem para quem não a vê (leitores de ecrã, imagens bloqueadas).
                        </FieldHint>
                      </div>
                      <div className="space-y-1">
                        <FieldLabel htmlFor={`${fieldId}-width`}>Largura máxima (píxeis)</FieldLabel>
                        <Input
                          id={`${fieldId}-width`}
                          type="number"
                          inputMode="numeric"
                          min={EMAIL_LIMITS.minImageWidth}
                          max={EMAIL_LIMITS.maxImageWidth}
                          step={10}
                          value={block.maxWidth}
                          className="sm:max-w-40"
                          onChange={(e) => updateBlock(index, { maxWidth: Number(e.target.value) || 0 })}
                        />
                      </div>
                    </div>
                  </div>
                )}

                {block.type === "button" && (
                  <ButtonBlockFields
                    fieldId={fieldId}
                    block={block}
                    linkVariables={variables.filter((v) => v.link)}
                    onChange={(patch) => updateBlock(index, patch)}
                    track={track}
                  />
                )}

                {block.type === "divider" && <p className="text-sm text-muted">Linha horizontal para separar secções.</p>}
              </li>
            );
          })}
        </ol>

        <div className="space-y-2">
          <p className="text-sm font-semibold" id="email-add-title">
            Adicionar bloco
          </p>
          <div className="flex flex-wrap gap-2" role="group" aria-labelledby="email-add-title">
            {EMAIL_BLOCK_TYPES.map((type) => (
              <Button key={type} type="button" variant="secondary" size="sm" onClick={() => add(type)}>
                {EMAIL_BLOCK_LABEL[type]}
              </Button>
            ))}
          </div>
        </div>
      </section>

      <div className="space-y-1">
        <FieldLabel htmlFor="email-signature">Assinatura</FieldLabel>
        <Textarea
          id="email-signature"
          rows={2}
          value={content.signature}
          maxLength={EMAIL_LIMITS.signature}
          aria-describedby="email-signature-hint"
          onChange={(e) => set({ signature: e.target.value })}
          {...track((signature) => set({ signature }))}
        />
        <FieldHint id="email-signature-hint">Fica no fim do email. Vazio = sem assinatura.</FieldHint>
      </div>
    </div>
  );
}

const CUSTOM_LINK = "__custom__";

function ButtonBlockFields({
  fieldId,
  block,
  linkVariables,
  onChange,
  track,
}: {
  fieldId: string;
  block: Extract<EditorBlock, { type: "button" }>;
  linkVariables: EmailVariableOption[];
  onChange: (patch: Partial<EditorBlock>) => void;
  track: (apply: (value: string) => void) => { onFocus: (e: { currentTarget: TextTarget }) => void };
}) {
  const isVar = linkVariables.some((v) => block.href === `{${v.key}}`);
  const [custom, setCustom] = useState(!isVar);
  const choice = !custom && isVar ? block.href : CUSTOM_LINK;
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <div className="space-y-1">
        <FieldLabel htmlFor={`${fieldId}-label`} required>
          Texto do botão
        </FieldLabel>
        <Input
          id={`${fieldId}-label`}
          value={block.label}
          maxLength={EMAIL_LIMITS.buttonLabel}
          required
          onChange={(e) => onChange({ label: e.target.value })}
          {...track((label) => onChange({ label }))}
        />
      </div>
      <div className="space-y-1">
        <FieldLabel htmlFor={`${fieldId}-href`} required>
          Abre
        </FieldLabel>
        <select
          id={`${fieldId}-href`}
          className={SELECT_CLASS}
          value={choice}
          onChange={(e) => {
            if (e.target.value === CUSTOM_LINK) {
              setCustom(true);
              onChange({ href: "https://" });
            } else {
              setCustom(false);
              onChange({ href: e.target.value });
            }
          }}
        >
          {linkVariables.map((v) => (
            <option key={v.key} value={`{${v.key}}`}>
              {v.label} ({`{${v.key}}`})
            </option>
          ))}
          <option value={CUSTOM_LINK}>Outro endereço</option>
        </select>
      </div>
      {choice === CUSTOM_LINK && (
        <div className="space-y-1 sm:col-span-2">
          <FieldLabel htmlFor={`${fieldId}-url`} required>
            Endereço
          </FieldLabel>
          <Input
            id={`${fieldId}-url`}
            type="url"
            inputMode="url"
            value={block.href}
            required
            placeholder="https://"
            aria-describedby={`${fieldId}-url-hint`}
            onChange={(e) => onChange({ href: e.target.value.trim() })}
          />
          <FieldHint id={`${fieldId}-url-hint`}>https://, mailto: ou tel:.</FieldHint>
        </div>
      )}
    </div>
  );
}
