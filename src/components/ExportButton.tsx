import React from "react";
import { Button } from "@/components/ui/button";
import { exportCsv, exportPdf, exportXlsx } from "@/lib/api";

interface ExportButtonProps {
  type: "csv" | "pdf" | "xlsx";
  label?: string;
}

function download(blob: Blob, filename: string) {
  const url = window.URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  window.URL.revokeObjectURL(url);
}

export const ExportButton: React.FC<ExportButtonProps> = ({ type, label }) => {
  const onClick = async () => {
    const ts = new Date().toISOString().slice(0, 19).replace(/[:T]/g, "-");
    try {
      if (type === "csv") {
        const blob = await exportCsv();
        download(blob, `transactions-${ts}.csv`);
      } else if (type === "xlsx") {
        const blob = await exportXlsx();
        download(blob, `transactions-${ts}.xlsx`);
      } else if (type === "pdf") {
        const blob = await exportPdf();
        download(blob, `transactions-${ts}.pdf`);
      }
    } catch (e: any) {
      // You can swap with your toast system
      console.error("Export failed", e?.message || e);
    }
  };

  return (
    <Button variant="outline" onClick={onClick}>
      {label || `Export ${type.toUpperCase()}`}
    </Button>
  );
};
