import { apiClient } from "@/lib/api/api-client";
import type { Invoice, InvoiceCorrection, InvoiceDetail, InvoiceFilters, InvoicePage, InvoiceReview } from "../types/invoice.types";

function invoiceFilterParams(filters: Omit<InvoiceFilters, "page" | "pageSize">) {
  const params = new URLSearchParams();
  if (filters.search) params.set("search", filters.search);
  if (filters.supplierId) params.set("supplierId", filters.supplierId);
  if (filters.status) params.set("status", filters.status);
  return params;
}

export function getInvoices(filters: InvoiceFilters, signal?: AbortSignal) {
  const params = invoiceFilterParams(filters);
  params.set("page", String(filters.page));
  params.set("pageSize", String(filters.pageSize));
  return apiClient.request<InvoicePage>(`/invoices?${params}`, { signal });
}

export async function downloadInvoicesCsv(filters: Omit<InvoiceFilters, "page" | "pageSize">) {
  const response = await fetch(`/api/invoices/export.csv?${invoiceFilterParams(filters)}`, { cache: "no-store" });
  if (!response.ok || !response.headers.get("Content-Type")?.startsWith("text/csv")) {
    throw new Error("Invoice export failed.");
  }
  const url = URL.createObjectURL(await response.blob());
  const link = document.createElement("a");
  link.href = url;
  link.download = "invoices.csv";
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function getInvoice(id: string, signal?: AbortSignal) {
  return apiClient.request<InvoiceDetail>(`/invoices/${encodeURIComponent(id)}`, { signal });
}

export function saveInvoice(id: string, data: InvoiceCorrection & { version: number }) {
  return apiClient.request<InvoiceDetail>(`/invoices/${encodeURIComponent(id)}`, { method: "PATCH", body: data });
}

export function submitInvoiceReview(id: string, review: InvoiceReview) {
  return apiClient.request<InvoiceDetail>(`/invoices/${encodeURIComponent(id)}/review`, { method: "POST", body: review });
}

export function retryExtraction(id: string) {
  return apiClient.request<InvoiceDetail>(`/invoices/${encodeURIComponent(id)}/extraction/retry`, { method: "POST" });
}

export function uploadInvoice({ supplierId, file }: { supplierId: string; file: File }) {
  const body = new FormData();
  body.set("supplierId", supplierId);
  body.set("file", file);
  return apiClient.request<Invoice>("/invoices/upload", { method: "POST", body });
}

export function invoiceFileUrl(id: string, download = false) {
  return `/api/invoices/${encodeURIComponent(id)}/file${download ? "?download=1" : ""}`;
}
