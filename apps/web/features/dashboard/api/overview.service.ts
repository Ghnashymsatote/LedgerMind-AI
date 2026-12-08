import "server-only";

import { cookies } from "next/headers";
import { apiBaseUrl } from "@/config/api";
import type { Invoice, InvoicePage } from "@/features/invoices/types/invoice.types";
import { createApiClient } from "@/lib/api/api-client";

type DashboardSummary = {
  needsReview: number;
  approved: number;
  tally: { posted: number; attention: number } | null;
  recentActivity: { id: string; invoiceId: string; fileName: string; event: string; at: string }[];
};

export async function getOverview() {
  const api = createApiClient(apiBaseUrl, { cookie: (await cookies()).toString() });
  const statusTotal = async (status: Invoice["status"]) =>
    (await api.request<InvoicePage>(`/invoices?pageSize=1&status=${status}`)).total;
  const [summary, recent, uploaded, processing, extractionFailed, rejected] = await Promise.all([
    api.request<DashboardSummary>("/dashboard"),
    api.request<InvoicePage>("/invoices?pageSize=5"),
    statusTotal("UPLOADED"),
    statusTotal("PROCESSING"),
    statusTotal("EXTRACTION_FAILED"),
    statusTotal("REJECTED"),
  ]);
  return { ...summary, total: recent.total, uploaded, processing, extractionFailed, rejected, recentInvoices: recent.items };
}
