import { apiClient } from "@/lib/api/api-client";

export type TallyStatus = {
  connected: boolean;
  company: string;
  checkedAt: string;
  error: { code: string; message: string } | null;
};

type SupplierLedger = {
  name: string;
  group: string | null;
  guid: string | null;
  gstin: string | null;
  state: string | null;
};

export function checkTallyStatus(signal: AbortSignal) {
  return apiClient.request<TallyStatus>("/tally/status", { signal });
}

export function getTallySupplierLedgers(signal: AbortSignal) {
  return apiClient.request<{ company: string; ledgers: SupplierLedger[] }>("/tally/ledgers/suppliers", { signal });
}
