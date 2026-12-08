"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Button } from "@ledgermind/ui/components/button";
import { apiClient } from "@/lib/api/api-client";
import { invoiceKeys } from "../invoice.keys";

type Attempt = {
  status: "PENDING" | "CREATED" | "REJECTED" | "UNKNOWN";
  voucherId: string | null;
  reference: string;
  company: string;
};
type Job = {
  id: string;
  status: "QUEUED" | "PROCESSING" | "SUCCEEDED" | "FAILED" | "NEEDS_VERIFICATION";
  error: string | null;
};
type Result = { job: Job | null; attempt: Attempt | null };
const isActive = (job?: Job | null) => job?.status === "QUEUED" || job?.status === "PROCESSING";

export function TallyPurchase({ userId, invoiceId, version }: { userId: string; invoiceId: string; version: number }) {
  const client = useQueryClient();
  const [confirming, setConfirming] = useState(false);
  const key = ["tally-purchase", userId, invoiceId];
  const path = `/invoices/${encodeURIComponent(invoiceId)}/tally-purchase` as const;
  const query = useQuery({
    queryKey: key,
    queryFn: ({ signal }) => apiClient.request<Result>(path, { signal }),
    refetchInterval: (query) => isActive(query.state.data?.job) || query.state.data?.attempt?.status === "PENDING" ? 5000 : false,
  });
  const mutation = useMutation({
    mutationFn: (action: "send" | "check") => apiClient.request<Result | { job: Job }>(path, {
      method: "POST", body: action === "send" ? { action, version } : { action },
    }),
    onSuccess: (result) => client.setQueryData<Result>(key, (current) =>
      "attempt" in result ? result : { job: result.job, attempt: current?.attempt ?? null }),
    onSettled: () => Promise.all([
      client.invalidateQueries({ queryKey: key }),
      client.invalidateQueries({ queryKey: invoiceKeys.lists(userId) }),
      client.invalidateQueries({ queryKey: ["sync-jobs", userId] }),
      client.invalidateQueries({ queryKey: ["sync-verification", userId] }),
    ]),
  });
  const attempt = query.data?.attempt;
  const job = query.data?.job;
  const active = isActive(job);
  const canSend = query.isSuccess && !active && (!attempt || attempt.status === "REJECTED");
  const canCheck = !active && (attempt?.status === "UNKNOWN" || attempt?.status === "PENDING");
  const description = {
    PENDING: "Submission in progress. If it stays pending, check Tally after two minutes.",
    CREATED: `Created in Tally${attempt?.voucherId ? ` (voucher ID ${attempt.voucherId})` : ""}.`,
    REJECTED: "Tally rejected the voucher. Check its import log and fix the issue before trying again.",
    UNKNOWN: "Tally creation could not be confirmed. Check Tally before taking any further action.",
  };
  const statusText = job?.status === "QUEUED" ? "Queued for Tally."
    : job?.status === "PROCESSING" ? "Sending to Tally in the background."
      : job?.error ?? (attempt ? description[attempt.status] : "No posting attempt recorded.");

  return (
    <section className="space-y-2 rounded-lg border bg-card p-3" aria-label="Tally purchase">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-sm font-semibold">Tally purchase</h2>
        <div className="flex flex-wrap items-center gap-2">
          {canSend && !confirming && <Button type="button" size="sm" disabled={mutation.isPending} onClick={() => setConfirming(true)}>Send to Tally</Button>}
          {canSend && confirming && (
            <>
              <span className="text-sm">Create this purchase voucher in Tally?</span>
              <Button type="button" size="sm" variant="outline" onClick={() => setConfirming(false)}>Cancel</Button>
              <Button type="button" size="sm" onClick={() => { setConfirming(false); mutation.mutate("send"); }}>Confirm send</Button>
            </>
          )}
          {canCheck && <Button type="button" size="sm" variant="outline" disabled={mutation.isPending} onClick={() => mutation.mutate("check")}>Check Tally</Button>}
          {query.isError && <Button type="button" size="sm" variant="outline" onClick={() => void query.refetch()}>Refresh status</Button>}
        </div>
      </div>
      <p role="status" className="text-sm text-muted-foreground">
        {mutation.isPending ? "Saving Tally request…" : query.isPending ? "Loading posting status…" : statusText}
      </p>
      {(mutation.error || query.error) && <p role="alert" className="text-sm text-destructive">{(mutation.error ?? query.error)?.message}</p>}
    </section>
  );
}
