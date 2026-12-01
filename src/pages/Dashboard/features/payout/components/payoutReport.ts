import jsPDF from "jspdf";
import type { DailyPayout } from "@/api/payout/types";
import { localDate } from "@/api/payout/utils";

const COLUMNS: Array<[string, number, (p: DailyPayout) => string]> = [
  ["Date", 22, (p) => p.date],
  ["Reference", 36, (p) => p.reference],
  ["Worker", 45, (p) => p.worker_name || p.worker?.name || p.worker_id],
  ["Site", 40, (p) => p.site_name || "-"],
  ["Method", 18, (p) => p.payment_method || p.worker?.payment_method || "-"],
  ["Bank / Account", 55, (p) => [p.bank_name || p.worker?.bank_name, p.account_number || p.worker?.account_number].filter(Boolean).join(" ") || "-"],
  ["Status", 20, (p) => p.status],
  // The built-in PDF fonts have no naira sign.
  ["Amount (NGN)", 30, (p) => (p.amount == null ? "-" : p.amount.toLocaleString())],
];

/** Writes a multi-page table of the given payouts and downloads it. */
export function downloadPayoutReport(rows: DailyPayout[], range: { from?: string; to?: string }) {
  const pdf = new jsPDF("l", "mm", "a4");
  const left = 12;
  const bottom = pdf.internal.pageSize.getHeight() - 12;
  let y = 0;

  const line = (values: string[]) => {
    let x = left;
    values.forEach((value, index) => {
      const width = COLUMNS[index][1];
      const fitted: string[] = pdf.splitTextToSize(String(value ?? "-"), width - 2);
      pdf.text(fitted.slice(0, 2), x, y);
      x += width;
    });
    y += 9;
  };
  const header = () => {
    y = 14;
    pdf.setFont("helvetica", "bold").setFontSize(13);
    pdf.text("Payslip Summary", left, y);
    pdf.setFont("helvetica", "normal").setFontSize(8);
    y += 5;
    pdf.text(`Period: ${range.from || "start"} to ${range.to || "today"} | Records: ${rows.length} | Printed: ${localDate()}`, left, y);
    y += 8;
    pdf.setFont("helvetica", "bold");
    line(COLUMNS.map(([title]) => title));
    pdf.setFont("helvetica", "normal");
  };

  header();
  rows.forEach((row) => {
    if (y > bottom) {
      pdf.addPage();
      header();
    }
    line(COLUMNS.map(([, , read]) => read(row)));
  });
  pdf.save(`Batch_Payslips_Report_${localDate()}.pdf`);
}
