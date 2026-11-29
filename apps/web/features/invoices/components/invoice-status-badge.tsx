import { Badge } from "@ledgermind/ui/components/badge";
import type { Invoice } from "../types/invoice.types";

export const invoiceStatusLabels: Record<Invoice["status"], string> = {
  UPLOADED: "Uploaded",
  APPROVED: "Approved",
  REJECTED: "Rejected",
  PROCESSING: "Processing",
  NEEDS_REVIEW: "Needs review",
  EXTRACTION_FAILED: "Extraction failed",
};

const tones = {
  APPROVED: "border-success/30 bg-success/10 text-success",
  REJECTED: "border-destructive/30 bg-destructive/10 text-destructive",
  UPLOADED: "bg-muted text-muted-foreground",
  PROCESSING: "border-primary/25 bg-accent text-accent-foreground",
  NEEDS_REVIEW: "border-warning/30 bg-warning/10 text-warning-foreground dark:text-warning",
  EXTRACTION_FAILED: "border-destructive/30 bg-destructive/10 text-destructive",
};

export function InvoiceStatusBadge({ status }: { status: Invoice["status"] }) {
  return <Badge variant="outline" className={tones[status]}><span aria-hidden="true" className="size-1.5 rounded-full bg-current" />{invoiceStatusLabels[status]}</Badge>;
}
