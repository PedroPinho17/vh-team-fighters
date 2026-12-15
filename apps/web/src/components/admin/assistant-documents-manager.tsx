"use client";

import Link from "next/link";
import { FormEvent, useCallback, useEffect, useId, useState } from "react";
import { AlertTriangle, ExternalLink, FileText, Pencil, Trash2 } from "lucide-react";
import { can } from "@vh/shared";
import { AdminListBody } from "@/components/admin/admin-list-body";
import { AdminModal, ModalActions } from "@/components/admin/admin-modal";
import { Button } from "@/components/ui/button";
import { FieldError, FieldHint, FieldLabel } from "@/components/ui/field";
import { PdfUpload } from "@/components/ui/pdf-upload";
import { adminFetch, ApiError } from "@/lib/admin-api";
import { buildDeleteConfirm } from "@/lib/admin-delete";
import { confirmDanger, toastError, toastSuccess } from "@/lib/admin-dialog";
import {
  ASSISTANT_DOCUMENTS_ENDPOINT,
  documentFileHref,
  documentFormErrors,
  formatFileSize,
  newDocumentForm,
  replaceFileForm,
  sortDocuments,
  type AssistantDocument,
  type DocumentVisibility,
} from "@/lib/assistant-documents";
import { authClient } from "@/lib/auth-client";
import { formatDate } from "@/lib/format";
import { BACKOFFICE_COPY } from "@/lib/i18n/backoffice";
import { localize } from "@/lib/i18n/pack";
import { normalizeRole } from "@/lib/roles";

const COPY = localize(BACKOFFICE_COPY.assistantDocuments, "pt");

/** API messages are pt-PT; network failures fall back to the generic text. */
function errorText(err: unknown): string {
  return err instanceof ApiError && err.status >= 400 && err.status < 500 && err.message ? err.message : COPY.errorGeneric;
}

function VisibilityFields({
  name,
  value,
  onChange,
  disabled,
}: {
  name: string;
  value: DocumentVisibility;
  onChange: (next: DocumentVisibility) => void;
  disabled?: boolean;
}) {
  const options: Array<{ value: DocumentVisibility; label: string; hint: string }> = [
    { value: "INTERNAL", label: COPY.internal, hint: COPY.internalHint },
    { value: "PUBLIC", label: COPY.public, hint: COPY.publicHint },
  ];
  return (
    <fieldset className="space-y-2">
      <legend className="mb-1 text-sm font-medium text-cream">{COPY.visibilityLabel}</legend>
      {options.map((option) => {
        const id = `${name}-${option.value}`;
        return (
          <label
            key={option.value}
            htmlFor={id}
            className="flex min-h-11 cursor-pointer items-start gap-3 rounded-md border border-line bg-ink/30 px-3 py-2 has-[:checked]:border-accent/60"
          >
            <input
              id={id}
              type="radio"
              name={name}
              value={option.value}
              checked={value === option.value}
              onChange={() => onChange(option.value)}
              disabled={disabled}
              aria-describedby={`${id}-hint`}
              className="mt-1 size-4 accent-[var(--accent)]"
            />
            <span>
              <span className="block text-sm text-cream">{option.label}</span>
              <span id={`${id}-hint`} className="block text-xs text-muted">
                {option.hint}
              </span>
            </span>
          </label>
        );
      })}
    </fieldset>
  );
}

function EditDocumentModal({
  doc,
  onClose,
  onChanged,
  onDeleted,
}: {
  doc: AssistantDocument;
  onClose: () => void;
  onChanged: (next: AssistantDocument) => void;
  onDeleted: (id: string) => void;
}) {
  const nameId = useId();
  const [name, setName] = useState(doc.name);
  const [visibility, setVisibility] = useState<DocumentVisibility>(doc.visibility);
  const [nameError, setNameError] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [fileBusy, setFileBusy] = useState(false);
  const [fileError, setFileError] = useState("");
  const busy = saving || fileBusy;

  async function save(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    if (!name.trim()) {
      setNameError(COPY.nameRequired);
      document.getElementById(nameId)?.focus();
      return;
    }
    setNameError("");
    setError("");
    setSaving(true);
    try {
      const next = await adminFetch<AssistantDocument>(`${ASSISTANT_DOCUMENTS_ENDPOINT}/${encodeURIComponent(doc.id)}`, {
        method: "PATCH",
        body: JSON.stringify({ name: name.trim(), visibility }),
      });
      onChanged(next);
      void toastSuccess(COPY.saved, { link: false });
      onClose();
    } catch (err) {
      setError(errorText(err));
    } finally {
      setSaving(false);
    }
  }

  async function replaceFile(file: File) {
    setFileError("");
    setFileBusy(true);
    try {
      const next = await adminFetch<AssistantDocument>(
        `${ASSISTANT_DOCUMENTS_ENDPOINT}/${encodeURIComponent(doc.id)}/file`,
        { method: "PUT", body: replaceFileForm(file) },
      );
      onChanged(next);
      void toastSuccess(COPY.replaced, { link: false });
    } catch (err) {
      setFileError(errorText(err));
    } finally {
      setFileBusy(false);
    }
  }

  async function removeDocument() {
    const ok = await confirmDanger({ title: COPY.deleteTitle, text: buildDeleteConfirm(doc.name), confirmText: COPY.delete });
    if (!ok) return;
    setFileBusy(true);
    try {
      await adminFetch(`${ASSISTANT_DOCUMENTS_ENDPOINT}/${encodeURIComponent(doc.id)}`, { method: "DELETE" });
      onDeleted(doc.id);
      void toastSuccess(COPY.deleted, { link: false });
      onClose();
    } catch (err) {
      setFileError(errorText(err));
    } finally {
      setFileBusy(false);
    }
  }

  return (
    <AdminModal title={COPY.editTitle} onClose={onClose} error={error || undefined} size="md">
      <form id={`${nameId}-form`} className="space-y-5" onSubmit={save} noValidate>
        <div className="space-y-1.5">
          <FieldLabel htmlFor={nameId} required>
            {COPY.nameLabel}
          </FieldLabel>
          <input
            id={nameId}
            value={name}
            maxLength={120}
            onChange={(e) => setName(e.target.value)}
            aria-invalid={nameError ? true : undefined}
            aria-describedby={nameError ? `${nameId}-err` : `${nameId}-hint`}
            disabled={busy}
            className="h-11 w-full rounded-md border border-line bg-ink px-3 text-base text-cream sm:text-sm"
          />
          {nameError ? <FieldError id={`${nameId}-err`}>{nameError}</FieldError> : <FieldHint id={`${nameId}-hint`}>{COPY.nameHint}</FieldHint>}
        </div>
        <VisibilityFields name={`${nameId}-visibility`} value={visibility} onChange={setVisibility} disabled={busy} />
        <PdfUpload
          label={COPY.fileLabel}
          value={doc.fileName}
          fileName={doc.fileName}
          sizeLabel={`${doc.pageCount} ${COPY.pages} · ${formatFileSize(doc.sizeBytes)}`}
          href={documentFileHref(doc.id)}
          onSelect={replaceFile}
          onRemove={removeDocument}
          busy={fileBusy}
          error={fileError || null}
          hint={COPY.fileHint}
        />
      </form>
      <ModalActions>
        <Button type="button" variant="secondary" onClick={onClose} disabled={busy}>
          {COPY.cancel}
        </Button>
        <Button type="submit" form={`${nameId}-form`} disabled={busy}>
          {saving ? COPY.saving : COPY.save}
        </Button>
      </ModalActions>
    </AdminModal>
  );
}

/** «Documentos do assistente»: add, edit, replace and delete the PDFs the assistants search. */
export function AssistantDocumentsManager() {
  const { data: session, isPending } = authClient.useSession();
  const role = normalizeRole((session?.user as { role?: string } | undefined)?.role);
  const allowed = can(role, "clube.assistente");
  const formId = useId();

  const [docs, setDocs] = useState<AssistantDocument[]>([]);
  const [loadState, setLoadState] = useState<"loading" | "ready" | "error" | "forbidden">("loading");
  const [name, setName] = useState("");
  const [visibility, setVisibility] = useState<DocumentVisibility>("INTERNAL");
  const [file, setFile] = useState<File | null>(null);
  const [errors, setErrors] = useState<{ name?: string; file?: string }>({});
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState<AssistantDocument | null>(null);

  const load = useCallback(async () => {
    setLoadState("loading");
    try {
      setDocs(sortDocuments(await adminFetch<AssistantDocument[]>(ASSISTANT_DOCUMENTS_ENDPOINT)));
      setLoadState("ready");
    } catch (err) {
      setLoadState(err instanceof ApiError && err.status === 403 ? "forbidden" : "error");
    }
  }, []);

  useEffect(() => {
    if (isPending || !allowed) return;
    void load();
  }, [isPending, allowed, load]);

  async function add(e: FormEvent) {
    e.preventDefault();
    if (adding) return;
    const found = documentFormErrors({ name, file }, COPY);
    setErrors(found);
    if (found.name) {
      document.getElementById(`${formId}-name`)?.focus();
      return;
    }
    if (found.file || !file) {
      document.getElementById(`${formId}-file`)?.focus();
      return;
    }
    setAdding(true);
    try {
      const created = await adminFetch<AssistantDocument>(ASSISTANT_DOCUMENTS_ENDPOINT, {
        method: "POST",
        body: newDocumentForm({ name, visibility, file }),
      });
      setDocs((prev) => sortDocuments([created, ...prev]));
      setName("");
      setFile(null);
      setVisibility("INTERNAL");
      void toastSuccess(COPY.added, { link: false });
    } catch (err) {
      setErrors({ file: errorText(err) });
    } finally {
      setAdding(false);
    }
  }

  async function remove(doc: AssistantDocument) {
    const ok = await confirmDanger({ title: COPY.deleteTitle, text: buildDeleteConfirm(doc.name), confirmText: COPY.delete });
    if (!ok) return;
    try {
      await adminFetch(`${ASSISTANT_DOCUMENTS_ENDPOINT}/${encodeURIComponent(doc.id)}`, { method: "DELETE" });
      setDocs((prev) => prev.filter((d) => d.id !== doc.id));
      void toastSuccess(COPY.deleted, { link: false });
    } catch (err) {
      void toastError(errorText(err));
    }
  }

  const header = (
    <div className="space-y-2">
      <Link href="/admin/assistente" className="text-sm text-muted underline-offset-2 hover:text-cream hover:underline">
        {COPY.back}
      </Link>
      <h1 className="font-display text-4xl sm:text-5xl">{COPY.title}</h1>
      <p className="max-w-2xl text-sm text-muted">{COPY.intro}</p>
    </div>
  );

  if (isPending) return <p className="text-sm text-muted">{COPY.loading}</p>;

  if (!allowed || loadState === "forbidden") {
    return (
      <div className="space-y-4">
        {header}
        <p className="rounded-md border border-line bg-panel p-4 text-sm text-cream/70">{COPY.noPermission}</p>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      {header}

      <div role="note" className="flex gap-3 rounded-md border border-amber-500/40 bg-amber-500/10 p-4 text-sm text-amber-100">
        <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" aria-hidden />
        <div>
          <p className="font-semibold">{COPY.warningTitle}</p>
          <p className="mt-1 leading-relaxed">{COPY.warning}</p>
        </div>
      </div>

      <section className="space-y-4 rounded-md border border-line bg-panel p-4 sm:p-5" aria-labelledby={`${formId}-title`}>
        <h2 id={`${formId}-title`} className="font-display text-2xl tracking-wide">
          {COPY.addTitle}
        </h2>
        <form className="space-y-5" onSubmit={add} noValidate>
          <div className="space-y-1.5">
            <FieldLabel htmlFor={`${formId}-name`} required>
              {COPY.nameLabel}
            </FieldLabel>
            <input
              id={`${formId}-name`}
              value={name}
              maxLength={120}
              onChange={(e) => setName(e.target.value)}
              aria-invalid={errors.name ? true : undefined}
              aria-describedby={errors.name ? `${formId}-name-err` : `${formId}-name-hint`}
              disabled={adding}
              className="h-11 w-full rounded-md border border-line bg-ink px-3 text-base text-cream sm:text-sm"
            />
            {errors.name ? (
              <FieldError id={`${formId}-name-err`}>{errors.name}</FieldError>
            ) : (
              <FieldHint id={`${formId}-name-hint`}>{COPY.nameHint}</FieldHint>
            )}
          </div>
          <VisibilityFields name={`${formId}-visibility`} value={visibility} onChange={setVisibility} disabled={adding} />
          <PdfUpload
            id={`${formId}-file`}
            label={COPY.fileLabel}
            value={file ? file.name : null}
            fileName={file?.name ?? null}
            sizeLabel={file ? formatFileSize(file.size) : null}
            href={null}
            onSelect={(next) => {
              setFile(next);
              setErrors((prev) => ({ ...prev, file: undefined }));
            }}
            onRemove={() => setFile(null)}
            busy={adding}
            error={errors.file ?? null}
            hint={COPY.fileHint}
          />
          <Button type="submit" disabled={adding}>
            {adding ? COPY.adding : COPY.add}
          </Button>
        </form>
      </section>

      <section className="space-y-3" aria-labelledby={`${formId}-list`}>
        <h2 id={`${formId}-list`} className="font-display text-2xl tracking-wide">
          {COPY.listTitle}
        </h2>
        {loadState === "error" ? (
          <div role="alert" className="rounded-md border border-red-500/40 bg-red-500/10 p-4 text-sm text-red-200">
            <p>{COPY.loadError}</p>
            <Button type="button" variant="secondary" size="sm" className="mt-3" onClick={() => void load()}>
              {COPY.retry}
            </Button>
          </div>
        ) : (
          <AdminListBody
            loading={loadState === "loading"}
            empty={docs.length === 0}
            emptyTitle={COPY.empty}
            emptyDescription={COPY.emptyHint}
            skeletonRows={3}
          >
            <ul className="space-y-2">
              {docs.map((doc) => (
                <li key={doc.id} className="rounded-md border border-line bg-panel px-4 py-3">
                  <div className="flex flex-wrap items-start gap-3">
                    <FileText className="mt-0.5 h-5 w-5 shrink-0 text-accent-bright" aria-hidden />
                    <div className="min-w-0 flex-1">
                      <p className="flex flex-wrap items-center gap-2">
                        <span className="font-medium text-cream">{doc.name}</span>
                        <span
                          className={
                            doc.visibility === "PUBLIC"
                              ? "rounded-full border border-emerald-500/40 px-2 py-0.5 text-[11px] text-emerald-200"
                              : "rounded-full border border-line-strong px-2 py-0.5 text-[11px] text-cream/70"
                          }
                        >
                          {doc.visibility === "PUBLIC" ? COPY.public : COPY.internal}
                        </span>
                      </p>
                      <p className="mt-0.5 text-xs text-muted">
                        {doc.pageCount} {COPY.pages} · {formatFileSize(doc.sizeBytes)} · {COPY.updatedAt}{" "}
                        {formatDate(doc.updatedAt)}
                      </p>
                      {doc.textPages === 0 ? <p className="mt-1 text-xs text-amber-200">{COPY.noText}</p> : null}
                    </div>
                    <div className="flex flex-wrap items-center gap-1">
                      <a
                        href={documentFileHref(doc.id)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex h-11 items-center gap-1.5 rounded px-2 text-xs text-accent-bright hover:bg-white/5 hover:text-cream sm:pointer-fine:h-8"
                      >
                        <ExternalLink className="h-3.5 w-3.5" aria-hidden />
                        {COPY.open}
                        <span className="sr-only">
                          {doc.name} {COPY.opensNewWindow}
                        </span>
                      </a>
                      <button
                        type="button"
                        onClick={() => setEditing(doc)}
                        className="inline-flex h-11 items-center gap-1.5 rounded px-2 text-xs text-muted hover:bg-white/5 hover:text-cream sm:pointer-fine:h-8"
                      >
                        <Pencil className="h-3.5 w-3.5" aria-hidden />
                        {COPY.edit}
                        <span className="sr-only">{doc.name}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => void remove(doc)}
                        className="inline-flex h-11 items-center gap-1.5 rounded px-2 text-xs text-muted hover:bg-red-500/10 hover:text-red-300 sm:pointer-fine:h-8"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden />
                        {COPY.delete}
                        <span className="sr-only">{doc.name}</span>
                      </button>
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          </AdminListBody>
        )}
      </section>

      {editing ? (
        <EditDocumentModal
          doc={editing}
          onClose={() => setEditing(null)}
          onChanged={(next) => {
            setDocs((prev) => sortDocuments(prev.map((d) => (d.id === next.id ? next : d))));
            setEditing(next);
          }}
          onDeleted={(id) => setDocs((prev) => prev.filter((d) => d.id !== id))}
        />
      ) : null}
    </div>
  );
}
