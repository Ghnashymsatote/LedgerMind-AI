import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { getInvoice, getInvoices, retryExtraction, saveInvoice, submitInvoiceReview } from "../api/invoice.service";
import { invoiceKeys } from "../invoice.keys";
import type { InvoiceCorrection, InvoiceFilters, InvoiceReview } from "../types/invoice.types";

export function useInvoices(userId: string, filters: InvoiceFilters) {
  return useQuery({
    queryKey: invoiceKeys.list(userId, filters),
    queryFn: ({ signal }) => getInvoices(filters, signal),
    refetchOnMount: "always",
    refetchInterval: (query) => query.state.data?.items.some(({ tally }) =>
      tally?.status === "QUEUED" || tally?.status === "PROCESSING") ? 5000 : false,
    meta: { protected: true },
  });
}

export function useSaveInvoice(userId: string, id: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (data: InvoiceCorrection & { version: number }) => saveInvoice(id, data),
    onSuccess(invoice) {
      client.setQueryData(invoiceKeys.detail(userId, id), invoice);
      return client.invalidateQueries({ queryKey: invoiceKeys.lists(userId) });
    },
  });
}

export function useInvoiceReview(userId: string, id: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (review: InvoiceReview) => submitInvoiceReview(id, review),
    onSuccess(invoice) {
      client.setQueryData(invoiceKeys.detail(userId, id), invoice);
      return client.invalidateQueries({ queryKey: invoiceKeys.lists(userId) });
    },
  });
}

export function useRetryExtraction(userId: string, id: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: () => retryExtraction(id),
    onSuccess(invoice) {
      client.setQueryData(invoiceKeys.detail(userId, id), invoice);
      return client.invalidateQueries({ queryKey: invoiceKeys.lists(userId) });
    },
  });
}

export function useInvoice(userId: string, id: string) {
  return useQuery({
    queryKey: invoiceKeys.detail(userId, id),
    queryFn: ({ signal }) => getInvoice(id, signal),
    refetchOnMount: "always",
    meta: { protected: true },
  });
}
