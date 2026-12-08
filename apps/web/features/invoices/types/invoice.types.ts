import type { SyncStatus } from "@/features/tally/components/sync-status-badge";

export type Invoice = {
  id: string;
  fileName: string;
  mimeType: "application/pdf" | "image/png" | "image/jpeg";
  sizeBytes: number;
  status: "UPLOADED" | "PROCESSING" | "NEEDS_REVIEW" | "EXTRACTION_FAILED" | "APPROVED" | "REJECTED";
  uploadedAt: string;
  supplier: { id: string; name: string };
  uploadedBy: { id: string; email: string };
};

export type InvoiceLine = {
  id?: string; description: string | null; hsnSac: string | null; quantity: string | null;
  unitPrice: string | null; taxableAmount: string | null; taxRate: string | null;
  cgstAmount: string | null; sgstAmount: string | null; igstAmount: string | null; totalAmount: string | null;
};

export type InvoiceReviewEvent = {
  id: string;
  action: "CORRECTED" | "APPROVED" | "REJECTED" | "REOPENED";
  invoiceVersion: number;
  reason: string | null;
  createdAt: string;
  actor: { email: string };
};

export type InvoiceReview =
  | { action: "approve" | "reopen"; version: number }
  | { action: "reject"; version: number; reason: string };

export type InvoiceDuplicateMatch = Pick<Invoice, "id" | "fileName" | "status"> & {
  supplier: { name: string };
  invoiceNumber: string | null;
  invoiceDate: string | null;
  invoiceTotal: string | null;
  currency: string;
  sameFile: boolean;
  sameInvoiceNumber: boolean;
};

export type InvoiceDetail = Invoice & {
  version: number;
  duplicateMatches: InvoiceDuplicateMatch[];
  reviewEvents: InvoiceReviewEvent[];
  invoiceNumber: string | null; invoiceDate: string | null; supplierGstin: string | null;
  buyerName: string | null; buyerGstin: string | null; currency: string;
  taxableAmount: string | null; cgstAmount: string | null; sgstAmount: string | null;
  igstAmount: string | null; totalTax: string | null; invoiceTotal: string | null;
  discountAmount?: string | null; roundingAdjustment?: string | null;
  extractionWarnings: string[] | null; extractionConfidence: Record<string, number | null> | null;
  lines: InvoiceLine[];
  extractionRuns: Array<{ id: string; status: "PROCESSING" | "SUCCEEDED" | "FAILED"; provider: string | null; model: string | null; error: string | null; startedAt: string; completedAt: string | null }>;
};

export type InvoiceCorrection = Pick<InvoiceDetail, "invoiceNumber" | "supplierGstin" | "buyerName" | "buyerGstin" | "currency" | "taxableAmount" | "cgstAmount" | "sgstAmount" | "igstAmount" | "totalTax" | "invoiceTotal" | "discountAmount" | "roundingAdjustment" | "lines"> & { invoiceDate: string | null };

export type InvoiceFilters = {
  page: number;
  pageSize: number;
  search: string;
  supplierId: string;
  status: "" | Invoice["status"];
};

export type InvoiceListItem = Invoice & {
  invoiceTotal: string | null;
  currency: string;
  tally?: { jobId: string | null; status: SyncStatus } | null;
};

export type InvoicePage = { items: InvoiceListItem[]; total: number; page: number; pageSize: number };

export type InvoiceScreen =
  | { view: "list" }
  | { view: "upload"; maxBytes: number }
  | { view: "detail"; id: string };
