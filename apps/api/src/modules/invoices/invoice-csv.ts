import type { InvoiceService } from "./invoice.service.js";

type ExportRow = Awaited<ReturnType<InvoiceService["exportRows"]>>[number];

function spreadsheetText(value: string | null) {
  if (value === null) return "";
  // Quoting alone does not stop spreadsheets from evaluating formulas.
  const safe = /^(?:[\t\r\n]|\s*[=+\-@＝＋－＠])/u.test(value) ? "'" + value : value;
  return '"' + safe.replaceAll('"', '""') + '"';
}

export function invoicesCsv(rows: ExportRow[], isAdmin: boolean) {
  const header = ["Supplier", "Invoice number", "Invoice date", "Amount", "Currency", "Workflow status"];
  if (isAdmin) header.push("Tally status");
  const lines = rows.map((row) => {
    const columns = [
      spreadsheetText(row.supplier.name),
      spreadsheetText(row.invoiceNumber),
      row.invoiceDate?.toISOString().slice(0, 10) ?? "",
      row.invoiceTotal?.toFixed(2) ?? "",
      spreadsheetText(row.currency),
      row.status,
    ];
    if (isAdmin) columns.push(row.tallyStatus ?? (row.status === "APPROVED" ? "NOT_SENT" : ""));
    return columns.join(",");
  });
  return "\uFEFF" + [header.join(","), ...lines].join("\r\n") + "\r\n";
}
