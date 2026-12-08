import { StatusBadge } from "@ledgermind/ui/components/status-badge";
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
  APPROVED: "success",
  REJECTED: "danger",
  UPLOADED: "neutral",
  PROCESSING: "active",
  NEEDS_REVIEW: "warning",
  EXTRACTION_FAILED: "danger",
} as const;

export function InvoiceStatusBadge({ status }: { status: Invoice["status"] }) {
  return <StatusBadge tone={tones[status]}>{invoiceStatusLabels[status]}</StatusBadge>;
}
