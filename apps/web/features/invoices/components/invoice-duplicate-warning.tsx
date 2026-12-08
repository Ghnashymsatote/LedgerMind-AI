import Link from "next/link";
import { AlertTriangle } from "lucide-react";
import { formatMoney } from "@/lib/format";
import type { InvoiceDuplicateMatch } from "../types/invoice.types";
import { InvoiceStatusBadge } from "./invoice-status-badge";

export function InvoiceDuplicateWarning({ matches }: { matches: InvoiceDuplicateMatch[] }) {
  if (!matches.length) return null;

  return (
    <section aria-labelledby="possible-duplicate-heading" className="rounded-lg border bg-warning-muted px-4 py-3 text-sm text-warning-foreground">
      <h2 id="possible-duplicate-heading" className="flex items-center gap-2 font-semibold">
        <AlertTriangle aria-hidden="true" className="size-4" />Possible duplicate invoices ({matches.length})
      </h2>
      <ul className="mt-2 max-h-52 divide-y overflow-y-auto">
        {matches.map((match) => (
          <li key={match.id} className="flex flex-wrap items-start justify-between gap-x-4 gap-y-1 py-2">
            <div className="min-w-0 space-y-1">
              <Link href={`/invoices/${match.id}`} target="_blank" rel="noopener"
                className="break-all font-medium underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-ring">
                {match.fileName}<span className="sr-only"> (opens in a new tab)</span>
              </Link>
              <p className="break-words text-xs">
                {[match.supplier.name, match.invoiceNumber, match.invoiceDate?.slice(0, 10),
                  match.invoiceTotal === null ? null : formatMoney(match.invoiceTotal, match.currency)]
                  .filter(Boolean).join(" · ")}
              </p>
              <p className="text-xs">
                {[match.sameFile && "Same file", match.sameInvoiceNumber && "Same supplier and invoice number"]
                  .filter(Boolean).join(" · ")}
              </p>
            </div>
            <InvoiceStatusBadge status={match.status} />
          </li>
        ))}
      </ul>
    </section>
  );
}
