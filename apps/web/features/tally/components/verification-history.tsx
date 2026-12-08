"use client";

import { useId, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Button } from "@ledgermind/ui/components/button";
import { apiClient } from "@/lib/api/api-client";
import { formatDateTime } from "@/lib/format";

const outcomes = {
  VOUCHER_FOUND: "Voucher found",
  NOT_CONFIRMED: "Voucher not confirmed",
  CHECK_FAILED: "Check failed",
};
type History = {
  items: {
    id: string;
    checkedAt: string;
    outcome: keyof typeof outcomes;
    code: string | null;
    voucherId: string | null;
    actor: { email: string };
  }[];
  hasMore: boolean;
};

export function VerificationHistory({ jobId, userId }: { jobId: string; userId: string }) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const [page, setPage] = useState(1);
  const history = useQuery({
    queryKey: ["sync-verification", userId, jobId, page],
    queryFn: ({ signal }) => apiClient.request<History>(`/sync-jobs/${jobId}/verification-history?page=${page}`, { signal }),
    enabled: open,
  });

  return (
    <div className="mt-2">
      <Button size="sm" variant="outline" aria-expanded={open} aria-controls={id} onClick={() => setOpen(!open)}>
        Verification history
      </Button>
      <div id={id} hidden={!open} className="mt-2 space-y-2 text-xs">
        {history.isPending && open && <p role="status">Loading verification history…</p>}
        {history.isError && <p role="alert" className="text-destructive">{history.error.message}</p>}
        {history.data?.items.length === 0 && <p className="text-muted-foreground">No checks recorded.</p>}
        {!!history.data?.items.length && <ul className="divide-y rounded-md border bg-muted/35">
          {history.data.items.map((check) => (
            <li key={check.id} className="space-y-0.5 p-2">
              <div className="font-medium">{outcomes[check.outcome]}</div>
              <div className="break-all text-muted-foreground">{check.actor.email}</div>
              <time dateTime={check.checkedAt} className="text-muted-foreground tabular-nums">{formatDateTime(check.checkedAt)}</time>
              {check.voucherId && <div>Voucher {check.voucherId}</div>}
              {check.code && <div className="text-muted-foreground">{check.code.replaceAll("_", " ").toLowerCase()}</div>}
            </li>
          ))}
        </ul>}
        {(page > 1 || history.data?.hasMore) && <div className="flex flex-wrap gap-1">
          <Button size="sm" variant="outline" disabled={page === 1} onClick={() => setPage(page - 1)}>Newer</Button>
          <Button size="sm" variant="outline" disabled={!history.data?.hasMore} onClick={() => setPage(page + 1)}>Older</Button>
        </div>}
      </div>
    </div>
  );
}
