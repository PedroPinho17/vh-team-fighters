"use client";

import { useEffect, useId, useMemo, useState } from "react";
import { plural } from "@vh/shared";
import { ApiError } from "@/lib/admin-api";
import {
  CANONICAL_IMPORT_FIELDS,
  IMPORT_FIELD_LABELS_PT,
  IMPORT_MAX_BYTES,
  IMPORT_MEMBER_STATUS_LABEL,
  IMPORT_PREVIEW_STATUS_LABEL,
  IMPORT_REGISTRATION_MODE_LABEL,
  buildImportReportCsv,
  commitAthletesImport,
  defaultRegistrationModeLabel,
  downloadAthletesImportTemplate,
  importableAthleteCount,
  previewAthletesImport,
  type CanonicalImportField,
  type ImportBatchOptions,
  type ImportCommitResult,
  type ImportPreviewResult,
  type ImportPreviewRow,
  type ImportRegistrationMode,
} from "@/lib/members-import";
import { REGISTRATION_MODE_OPTIONS } from "@/lib/new-athlete";
import { AdminModal, ModalActions } from "@/components/admin/admin-modal";
import { ResponsiveTable, type ResponsiveColumn } from "@/components/admin/responsive-table";
import { Button } from "@/components/ui/button";
import { SelectAllNone } from "@/components/admin/select-all-none";
import { allOptionsSelected, selectAllKeepingUnlisted } from "@/lib/bulk-select";
import { Input } from "@/components/ui/input";
import { FieldLabel } from "@/components/ui/field";
import { formatNumber } from "@/lib/format";
import { cn } from "@/lib/utils";

export type ImportAthletesModality = { id: string; name: string; published?: boolean };

export type ImportAthletesModalProps = {
  open: boolean;
  onClose: () => void;
  onCompleted: () => void;
  modalities: ImportAthletesModality[];
};

const STEPS = ["Ficheiro e opções", "Mapeamento e pré-visualização", "Resultado"] as const;

const SELECT_CLASS =
  "h-11 w-full rounded-md border border-line-strong bg-field px-3 text-sm text-cream focus-visible:border-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/60";

const FILE_TOO_LARGE_MSG = "O ficheiro é demasiado grande (máximo 2 MB).";

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${formatNumber(bytes, { maximumFractionDigits: 0 })} B`;
  if (bytes < 1024 * 1024) {
    return `${formatNumber(bytes / 1024, { maximumFractionDigits: 0 })} KB`;
  }
  return `${formatNumber(bytes / (1024 * 1024), { maximumFractionDigits: 1 })} MB`;
}

function previewRowReason(row: ImportPreviewRow): string {
  if (row.status === "error") return row.errors.join(" ");
  if (row.status === "duplicate") return row.duplicateReasons.join("; ");
  return "—";
}

function contactPreview(row: ImportPreviewRow): string {
  const parts = [row.parsed.phone, row.parsed.email].filter(Boolean);
  return parts.length ? parts.join(" · ") : "—";
}

export function ImportAthletesModal({
  open,
  onClose,
  onCompleted,
  modalities,
}: ImportAthletesModalProps) {
  const baseId = useId();
  const [step, setStep] = useState(0);
  const [file, setFile] = useState<File | null>(null);
  const [fileError, setFileError] = useState("");
  const [defaultRegistrationMode, setDefaultRegistrationMode] =
    useState<ImportRegistrationMode>("LEGACY");
  const [defaultExemptReason, setDefaultExemptReason] = useState("");
  const [defaultModalityIds, setDefaultModalityIds] = useState<string[]>([]);
  const [mappingOpen, setMappingOpen] = useState(false);
  const [mapping, setMapping] = useState<Record<string, string | null>>({});
  const [preview, setPreview] = useState<ImportPreviewResult | null>(null);
  const [duplicatePolicy, setDuplicatePolicy] = useState<"skip" | "create">("skip");
  const [commitResult, setCommitResult] = useState<ImportCommitResult | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [templateBusy, setTemplateBusy] = useState(false);

  const selectableModalities = useMemo(
    () => modalities.filter((m) => m.published !== false),
    [modalities],
  );

  useEffect(() => {
    if (!open) {
      setStep(0);
      setFile(null);
      setFileError("");
      setDefaultRegistrationMode("LEGACY");
      setDefaultExemptReason("");
      setDefaultModalityIds([]);
      setMappingOpen(false);
      setMapping({});
      setPreview(null);
      setDuplicatePolicy("skip");
      setCommitResult(null);
      setError("");
      setBusy(false);
      setTemplateBusy(false);
    }
  }, [open]);

  if (!open) return null;

  const batchDefaults = (): Pick<
    ImportBatchOptions,
    "defaultRegistrationMode" | "defaultExemptReason" | "defaultModalityIds"
  > => ({
    defaultRegistrationMode,
    defaultExemptReason:
      defaultRegistrationMode === "EXEMPT" ? defaultExemptReason.trim() || undefined : undefined,
    defaultModalityIds: defaultModalityIds.length ? defaultModalityIds : undefined,
  });

  function onPickFile(list: FileList | null) {
    setFileError("");
    const picked = list?.[0] ?? null;
    if (!picked) {
      setFile(null);
      return;
    }
    if (picked.size > IMPORT_MAX_BYTES) {
      setFile(null);
      setFileError(FILE_TOO_LARGE_MSG);
      return;
    }
    setFile(picked);
  }

  function toggleDefaultModality(id: string) {
    setDefaultModalityIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
  }

  async function onDownloadTemplate() {
    setTemplateBusy(true);
    setError("");
    try {
      await downloadAthletesImportTemplate();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Não foi possível descarregar o modelo.");
    } finally {
      setTemplateBusy(false);
    }
  }

  function step1Valid(): boolean {
    if (!file || fileError) return false;
    if (defaultRegistrationMode === "EXEMPT" && !defaultExemptReason.trim()) return false;
    return true;
  }

  async function runPreview(fromStep: 0 | 1) {
    if (!file) return;
    setBusy(true);
    setError("");
    try {
      const customMapping = Object.fromEntries(
        CANONICAL_IMPORT_FIELDS.map((field) => [field, mapping[field] ?? null]),
      ) as Partial<Record<CanonicalImportField, string | null>>;
      const hasCustom = CANONICAL_IMPORT_FIELDS.some((f) => mapping[f] != null);
      const data = await previewAthletesImport(file, {
        ...batchDefaults(),
        mapping: hasCustom || fromStep === 1 ? customMapping : undefined,
      });
      setPreview(data);
      setMapping((prev) => {
        const next = { ...data.appliedMapping };
        for (const field of CANONICAL_IMPORT_FIELDS) {
          if (prev[field] !== undefined) next[field] = prev[field];
        }
        return next;
      });
      if (fromStep === 0) setStep(1);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Não foi possível pré-visualizar o ficheiro.");
    } finally {
      setBusy(false);
    }
  }

  async function onCommit() {
    if (!file || !preview) return;
    const n = importableAthleteCount(preview.counts, duplicatePolicy);
    if (n < 1) return;
    setBusy(true);
    setError("");
    try {
      const customMapping = Object.fromEntries(
        CANONICAL_IMPORT_FIELDS.map((field) => [field, mapping[field] ?? null]),
      ) as Partial<Record<CanonicalImportField, string | null>>;
      const result = await commitAthletesImport(file, {
        ...batchDefaults(),
        mapping: customMapping,
        duplicatePolicy,
      });
      setCommitResult(result);
      setStep(2);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Não foi possível importar os atletas.");
    } finally {
      setBusy(false);
    }
  }

  function onDownloadReport() {
    if (!commitResult) return;
    const csv = buildImportReportCsv(commitResult.results);
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "relatorio-importacao-atletas.csv";
    a.rel = "noopener";
    a.style.display = "none";
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 0);
  }

  function finish() {
    onCompleted();
    onClose();
  }

  const previewColumns: ResponsiveColumn<ImportPreviewRow>[] = [
    {
      key: "line",
      header: "Linha",
      cell: (row) => row.rowNumber,
      className: "tabular-nums",
    },
    {
      key: "name",
      header: "Nome",
      card: "title",
      cell: (row) => row.parsed.fullName || "—",
    },
    {
      key: "contact",
      header: "Contacto",
      cell: (row) => contactPreview(row),
    },
    {
      key: "modalities",
      header: "Modalidades",
      cell: (row) =>
        row.parsed.modalityNames.length ? row.parsed.modalityNames.join(", ") : "—",
    },
    {
      key: "registration",
      header: "Taxa de inscrição",
      cell: (row) => IMPORT_REGISTRATION_MODE_LABEL[row.parsed.registrationMode],
    },
    {
      key: "status",
      header: "Estado",
      card: "field",
      cell: (row) => (
        <div className="space-y-0.5 text-sm">
          <p>{IMPORT_PREVIEW_STATUS_LABEL[row.status]}</p>
          <p className="text-xs text-muted">
            {IMPORT_MEMBER_STATUS_LABEL[row.parsed.memberStatus]}
          </p>
        </div>
      ),
    },
    {
      key: "reason",
      header: "Motivo",
      cell: (row) => (
        <span className="text-xs text-muted">{previewRowReason(row)}</span>
      ),
    },
  ];

  const importCount = preview ? importableAthleteCount(preview.counts, duplicatePolicy) : 0;
  const exemptInvalid = defaultRegistrationMode === "EXEMPT" && !defaultExemptReason.trim();

  const commitProblemRows =
    commitResult?.results.filter((r) => r.status === "skipped" || r.status === "error") ?? [];

  return (
    <AdminModal
      title="Importar atletas a partir de Excel"
      description="Carrega um ficheiro .xlsx ou .csv com os dados dos atletas. Podes rever tudo antes de confirmar."
      error={error}
      onClose={onClose}
      size="xl"
      chrome={
        <ol className="mb-1 flex flex-wrap gap-2 text-xs" aria-label="Passos">
          {STEPS.map((label, i) => (
            <li
              key={label}
              aria-current={i === step ? "step" : undefined}
              className={cn(
                "rounded-md border px-2.5 py-1",
                i === step ? "border-accent bg-accent/15 text-cream" : "border-line text-muted",
              )}
            >
              {i + 1}. {label}
            </li>
          ))}
        </ol>
      }
    >
      {step === 0 && (
        <div className="space-y-5 text-sm text-cream">
          <p className="text-muted">
            Descarrega o modelo, preenche uma linha por atleta e escolhe as opções que se aplicam
            quando o ficheiro não indicar taxa de inscrição ou modalidades.
          </p>
          <Button
            type="button"
            variant="secondary"
            className="min-h-11"
            disabled={templateBusy}
            onClick={() => void onDownloadTemplate()}
          >
            Descarregar modelo (.xlsx)
          </Button>

          <div>
            <FieldLabel htmlFor={`${baseId}-file`} required>
              Ficheiro
            </FieldLabel>
            <input
              id={`${baseId}-file`}
              type="file"
              accept=".xlsx,.csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv"
              className="mt-1 block w-full min-h-11 text-sm file:mr-3 file:rounded-md file:border-0 file:bg-panel file:px-3 file:py-2 file:text-cream"
              onChange={(e) => onPickFile(e.target.files)}
            />
            {file && !fileError && (
              <p className="mt-1 text-xs text-muted">
                {file.name} ({formatBytes(file.size)})
              </p>
            )}
            {fileError && (
              <p role="alert" className="mt-1 text-xs text-red-200">
                {fileError}
              </p>
            )}
          </div>

          <fieldset className="space-y-2 rounded-md border border-line p-3">
            <legend className="px-1 text-sm font-medium">Taxa de inscrição por omissão</legend>
            {REGISTRATION_MODE_OPTIONS.map((option) => (
              <div key={option.value}>
                <label className="flex min-h-11 cursor-pointer items-start gap-2 py-1 sm:pointer-fine:min-h-0">
                  <input
                    type="radio"
                    name={`${baseId}-reg-default`}
                    className="mt-1 accent-accent"
                    value={option.value}
                    checked={defaultRegistrationMode === option.value}
                    onChange={() => setDefaultRegistrationMode(option.value)}
                  />
                  <span>
                    {option.label}
                    <span className="block text-xs text-muted">{option.hint}</span>
                  </span>
                </label>
                {option.value === "EXEMPT" && defaultRegistrationMode === "EXEMPT" && (
                  <div className="ml-6 mt-1">
                    <FieldLabel htmlFor={`${baseId}-exempt`} required>
                      Motivo da isenção
                    </FieldLabel>
                    <Input
                      id={`${baseId}-exempt`}
                      value={defaultExemptReason}
                      onChange={(e) => setDefaultExemptReason(e.target.value)}
                      aria-invalid={exemptInvalid || undefined}
                      placeholder="Ex.: filho de treinador"
                      className="border-line-strong bg-field text-cream"
                    />
                  </div>
                )}
              </div>
            ))}
          </fieldset>

          {selectableModalities.length > 0 && (
            <fieldset className="space-y-2 rounded-md border border-line p-3">
              <legend className="px-1 text-sm font-medium">Modalidades por omissão</legend>
              <p className="text-xs text-muted">
                Aplicam-se aos atletas cuja linha não tiver modalidades indicadas.
              </p>
              <SelectAllNone
                noun="modalidades"
                allSelected={allOptionsSelected(selectableModalities, defaultModalityIds)}
                noneSelected={defaultModalityIds.length === 0}
                onSelectAll={() =>
                  setDefaultModalityIds((prev) => selectAllKeepingUnlisted(selectableModalities, prev))
                }
                onSelectNone={() => setDefaultModalityIds([])}
              />
              <div className="flex flex-col gap-1">
                {selectableModalities.map((m) => (
                  <label
                    key={m.id}
                    className="flex min-h-11 cursor-pointer items-center gap-2 py-1 sm:pointer-fine:min-h-0"
                  >
                    <input
                      type="checkbox"
                      className="accent-accent"
                      checked={defaultModalityIds.includes(m.id)}
                      onChange={() => toggleDefaultModality(m.id)}
                    />
                    <span>{m.name}</span>
                  </label>
                ))}
              </div>
            </fieldset>
          )}
        </div>
      )}

      {step === 1 && preview && (
        <div className="space-y-4 text-sm text-cream">
          <details
            open={mappingOpen}
            onToggle={(e) => setMappingOpen((e.target as HTMLDetailsElement).open)}
            className="rounded-md border border-line"
          >
            <summary className="cursor-pointer px-3 py-2 font-medium">
              Ajustar mapeamento de colunas
            </summary>
            <div className="space-y-3 border-t border-line px-3 py-3">
              {CANONICAL_IMPORT_FIELDS.map((field) => (
                <div key={field}>
                  <FieldLabel htmlFor={`${baseId}-map-${field}`}>
                    {IMPORT_FIELD_LABELS_PT[field]}
                  </FieldLabel>
                  <select
                    id={`${baseId}-map-${field}`}
                    className={cn(SELECT_CLASS, "mt-1")}
                    value={mapping[field] ?? ""}
                    onChange={(e) =>
                      setMapping((prev) => ({
                        ...prev,
                        [field]: e.target.value ? e.target.value : null,
                      }))
                    }
                  >
                    <option value="">Ignorar</option>
                    {preview.headers.map((h) => (
                      <option key={h} value={h}>
                        {h}
                      </option>
                    ))}
                  </select>
                </div>
              ))}
              <Button
                type="button"
                variant="secondary"
                className="min-h-11"
                disabled={busy}
                onClick={() => void runPreview(1)}
              >
                Atualizar pré-visualização
              </Button>
            </div>
          </details>

          <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            <div className="rounded-md border border-line bg-panel px-3 py-2">
              <dt className="text-xs text-muted">Prontos</dt>
              <dd className="text-lg font-semibold tabular-nums">{preview.counts.ready}</dd>
            </div>
            <div className="rounded-md border border-line bg-panel px-3 py-2">
              <dt className="text-xs text-muted">Duplicados</dt>
              <dd className="text-lg font-semibold tabular-nums">{preview.counts.duplicate}</dd>
            </div>
            <div className="rounded-md border border-line bg-panel px-3 py-2">
              <dt className="text-xs text-muted">Com erro</dt>
              <dd className="text-lg font-semibold tabular-nums">{preview.counts.error}</dd>
            </div>
          </dl>

          {preview.counts.duplicate > 0 && (
            <fieldset className="space-y-2 rounded-md border border-line p-3">
              <legend className="px-1 text-sm font-medium">Atletas duplicados</legend>
              <label className="flex min-h-11 cursor-pointer items-center gap-2">
                <input
                  type="radio"
                  name={`${baseId}-dup`}
                  className="accent-accent"
                  checked={duplicatePolicy === "skip"}
                  onChange={() => setDuplicatePolicy("skip")}
                />
                Ignorar duplicados
              </label>
              <label className="flex min-h-11 cursor-pointer items-center gap-2">
                <input
                  type="radio"
                  name={`${baseId}-dup`}
                  className="accent-accent"
                  checked={duplicatePolicy === "create"}
                  onChange={() => setDuplicatePolicy("create")}
                />
                Importar mesmo assim
              </label>
            </fieldset>
          )}

          <ResponsiveTable<ImportPreviewRow>
            label="Pré-visualização da importação"
            rows={preview.rows}
            rowKey={(row) => String(row.rowNumber)}
            columns={previewColumns}
            empty="Sem linhas no ficheiro."
          />

          <div
            role="status"
            className="rounded-md border border-line bg-panel px-3 py-2 text-sm text-muted"
          >
            Vais importar{" "}
            <strong className="text-cream">
              {importCount} {plural(importCount, "atleta", "atletas")}
            </strong>
            . Taxa de inscrição por omissão:{" "}
            <strong className="text-cream">
              {defaultRegistrationModeLabel(defaultRegistrationMode)}
            </strong>
            .
          </div>
        </div>
      )}

      {step === 2 && commitResult && (
        <div className="space-y-4 text-sm text-cream">
          <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-md border border-emerald-400/30 bg-emerald-500/10 px-3 py-2">
              <dt className="text-xs text-muted">Importados</dt>
              <dd className="text-lg font-semibold tabular-nums">{commitResult.importedCount}</dd>
            </div>
            <div className="rounded-md border border-line bg-panel px-3 py-2">
              <dt className="text-xs text-muted">Duplicados ignorados</dt>
              <dd className="text-lg font-semibold tabular-nums">
                {commitResult.skippedDuplicates}
              </dd>
            </div>
            <div className="rounded-md border border-line bg-panel px-3 py-2">
              <dt className="text-xs text-muted">Erros</dt>
              <dd className="text-lg font-semibold tabular-nums">{commitResult.errorCount}</dd>
            </div>
            <div className="rounded-md border border-line bg-panel px-3 py-2">
              <dt className="text-xs text-muted">Total de linhas</dt>
              <dd className="text-lg font-semibold tabular-nums">{commitResult.totalRows}</dd>
            </div>
          </dl>

          {commitProblemRows.length > 0 && (
            <ul className="max-h-48 space-y-2 overflow-y-auto rounded-md border border-line p-3 text-xs">
              {commitProblemRows.map((row) => (
                <li key={row.rowNumber}>
                  <span className="font-medium">
                    Linha {row.rowNumber} — {row.fullName || "(sem nome)"}
                  </span>
                  {row.reason && <span className="text-muted"> — {row.reason}</span>}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      <ModalActions>
        {step === 0 && (
          <>
            <Button type="button" variant="secondary" className="min-h-11" onClick={onClose}>
              Cancelar
            </Button>
            <Button
              type="button"
              className="min-h-11"
              disabled={busy || !step1Valid()}
              onClick={() => void runPreview(0)}
            >
              Pré-visualizar importação
            </Button>
          </>
        )}
        {step === 1 && (
          <>
            <Button
              type="button"
              variant="secondary"
              className="min-h-11"
              disabled={busy}
              onClick={() => setStep(0)}
            >
              Voltar
            </Button>
            <Button
              type="button"
              className="min-h-11"
              disabled={busy || importCount < 1}
              onClick={() => void onCommit()}
            >
              Confirmar e importar ({importCount}{" "}
              {plural(importCount, "atleta", "atletas")})
            </Button>
          </>
        )}
        {step === 2 && (
          <>
            {(commitResult?.skippedDuplicates ?? 0) > 0 || (commitResult?.errorCount ?? 0) > 0 ? (
              <Button
                type="button"
                variant="secondary"
                className="min-h-11"
                onClick={onDownloadReport}
              >
                Descarregar relatório (CSV)
              </Button>
            ) : null}
            <Button type="button" className="min-h-11" onClick={finish}>
              Concluir
            </Button>
          </>
        )}
      </ModalActions>
    </AdminModal>
  );
}