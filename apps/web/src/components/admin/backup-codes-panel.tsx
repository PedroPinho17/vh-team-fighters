"use client";

import { useState } from "react";
import { Copy, Download } from "lucide-react";
import { Button } from "@/components/ui/button";
import { backupCodesFile } from "@/lib/second-factor";
import { useBrand } from "@/components/brand-provider";

type Props = {
  codes: readonly string[];
  clubName?: string;
};

/** Backup codes shown once, with copy and download (plain text file). */
export function BackupCodesPanel({ codes, clubName: clubNameProp }: Props) {
  const brand = useBrand();
  const clubName = clubNameProp?.trim() || brand.clubName;
  const [status, setStatus] = useState("");

  async function onCopy() {
    try {
      await navigator.clipboard.writeText(codes.join("\n"));
      setStatus("Códigos copiados.");
    } catch {
      setStatus("Não foi possível copiar. Seleciona os códigos e copia-os à mão.");
    }
  }

  function onDownload() {
    const blob = new Blob([backupCodesFile(codes, clubName)], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "codigos-recuperacao-vh.txt";
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    setStatus("Ficheiro descarregado.");
  }

  return (
    <div className="space-y-3" data-testid="backup-codes">
      <ul
        className="grid grid-cols-2 gap-2 rounded-md border border-line bg-field p-3 font-mono text-sm text-cream"
        aria-label="Códigos de recuperação"
      >
        {codes.map((code) => (
          <li key={code} className="select-all">
            {code}
          </li>
        ))}
      </ul>
      <div className="flex flex-wrap gap-2">
        <Button type="button" variant="secondary" className="gap-2" onClick={() => void onCopy()}>
          <Copy className="h-4 w-4" aria-hidden />
          Copiar
        </Button>
        <Button type="button" variant="secondary" className="gap-2" onClick={onDownload}>
          <Download className="h-4 w-4" aria-hidden />
          Descarregar
        </Button>
      </div>
      <p className="text-sm text-muted" role="status" aria-live="polite">
        {status}
      </p>
    </div>
  );
}
