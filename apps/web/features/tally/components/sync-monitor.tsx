"use client";

import { useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { RefreshCw } from "lucide-react";
import { Alert, AlertDescription } from "@ledgermind/ui/components/alert";
import { Button } from "@ledgermind/ui/components/button";
import { DataTablePagination } from "@ledgermind/ui/components/data-table-pagination";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@ledgermind/ui/components/select";
import { SectionPanel } from "@ledgermind/ui/components/section-panel";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@ledgermind/ui/components/table";
import { apiClient } from "@/lib/api/api-client";
import { invoiceKeys } from "@/features/invoices/invoice.keys";
import { formatDateTime } from "@/lib/format";
import { VerificationHistory } from "./verification-history";
import { SyncStatusBadge, syncStatusLabels as labels, type SyncStatus } from "./sync-status-badge";

type Job = {
  id: string;
  status: SyncStatus;
  company: string;
  error: string | null;
  invoiceVersion: number;
  createdAt: string;
  startedAt: string | null;
  finishedAt: string | null;
  invoice: { id: string; invoiceNumber: string | null; fileName: string; supplier: { name: string } };
  attempt: { code: string | null; voucherId: string | null } | null;
  canCheck: boolean;
  canRetry: boolean;
};
type Results = { items: Job[]; pageSize: number; total: number };

export function SyncMonitor({ userId }: { userId: string }) {
  const params = useSearchParams();
  const jobId = params.get("jobId");
  const searchStatus = params.get("status") ?? "";
  const status = searchStatus === "ATTENTION" || Object.hasOwn(labels, searchStatus) ? searchStatus : "";
  return <SyncMonitorContent key={jobId ?? status} userId={userId} initialStatus={status} jobId={jobId} />;
}

function SyncMonitorContent({ userId, initialStatus, jobId }: { userId: string; initialStatus: string; jobId: string | null }) {
  const client = useQueryClient();
  const [status, setStatus] = useState(initialStatus);
  const [page, setPage] = useState(1);
  const [confirming, setConfirming] = useState<string>();
  const key = ["sync-jobs", userId];
  const params = new URLSearchParams({ page: String(page) });
  if (jobId) params.set("jobId", jobId);
  else if (status) params.set("status", status);
  const query = useQuery({
    queryKey: [...key, status, page, jobId],
    queryFn: ({ signal }) => apiClient.request<Results>(`/sync-jobs?${params}`, { signal }),
    refetchInterval: 5000,
  });
  const recovery = useMutation({
    mutationFn: ({ job, action }: { job: Job; action: "check" | "send" }) =>
      apiClient.request(`/invoices/${encodeURIComponent(job.invoice.id)}/tally-purchase`, {
        method: "POST",
        body: action === "send"
          ? { action, version: job.invoiceVersion, expectedJobId: job.id }
          : { action, expectedJobId: job.id },
      }),
    onSuccess: (_result, { action }) => {
      if (action === "send") {
        setStatus("");
        setPage(1);
      }
    },
    onSettled: (_result, _error, { job }) => Promise.all([
      client.invalidateQueries({ queryKey: key }),
      client.invalidateQueries({ queryKey: invoiceKeys.lists(userId) }),
      client.invalidateQueries({ queryKey: ["sync-verification", userId, job.id] }),
      client.invalidateQueries({ queryKey: ["tally-purchase", userId, job.invoice.id] }),
    ]),
  });
  const total = query.data?.total ?? 0;
  const pages = Math.max(1, Math.ceil(total / (query.data?.pageSize ?? 20)));
  function filter(value: string) {
    setStatus(value);
    setPage(1);
    setConfirming(undefined);
  }

  return (
    <section aria-label="Tally sync jobs" className="space-y-4">
      {query.isError && <Alert variant="destructive"><AlertDescription>{query.error.message}</AlertDescription></Alert>}
      {recovery.isError && <Alert variant="destructive"><AlertDescription>{recovery.error.message}</AlertDescription></Alert>}
      {recovery.isSuccess && <p role="status" className="rounded-lg border bg-success-muted px-4 py-2.5 text-sm text-success">
        {recovery.variables.action === "send" ? "New posting job queued." : "Tally check complete. See the updated job status."}
      </p>}
      <SectionPanel title={jobId ? "Posting job" : "Posting jobs"} description="Timestamps in IST" action={
        <Button variant="outline" size="sm" disabled={query.isFetching} onClick={() => void query.refetch()}>
          <RefreshCw aria-hidden="true" />{query.isFetching ? "Refreshing…" : "Refresh"}
        </Button>
      }>
        {jobId ? <div className="border-b bg-muted/35 p-3 sm:px-4">
          <Button asChild variant="outline" size="sm"><Link href="/sync-monitor">View all jobs</Link></Button>
        </div> : <div className="flex flex-wrap items-center gap-2 border-b bg-muted/35 p-3 sm:px-4">
          <label htmlFor="sync-status" className="text-sm font-medium">Status</label>
          <Select value={status || "all"} onValueChange={(value) => filter(value === "all" ? "" : value)}>
            <SelectTrigger id="sync-status" className="w-full max-w-56"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All statuses</SelectItem>
              <SelectItem value="ATTENTION">Failed or needs verification</SelectItem>
              {Object.entries(labels).map(([value, label]) => <SelectItem key={value} value={value}>{label}</SelectItem>)}
            </SelectContent>
          </Select>
          <Button type="button" size="sm" variant={status === "ATTENTION" ? "secondary" : "ghost"} aria-pressed={status === "ATTENTION"}
            onClick={() => filter(status === "ATTENTION" ? "" : "ATTENTION")}>Needs attention</Button>
        </div>}
        <Table aria-label="Posting jobs" scrollLabel="Scrollable posting jobs">
          <TableHeader><TableRow>
            <TableHead>Invoice</TableHead><TableHead>Status</TableHead><TableHead>Timeline</TableHead>
            <TableHead>Details</TableHead><TableHead>Actions</TableHead>
          </TableRow></TableHeader>
          <TableBody>
            {query.data?.items.map((job) => (
              <TableRow key={job.id}>
                <TableCell className="max-w-60 whitespace-normal align-top">
                  <Link className="break-words font-medium underline-offset-4 hover:underline" href={`/invoices/${job.invoice.id}`}>
                    {job.invoice.invoiceNumber ?? job.invoice.fileName}
                  </Link>
                  <div className="mt-0.5 break-words text-xs text-muted-foreground">{job.invoice.supplier.name}</div>
                </TableCell>
                <TableCell className="align-top"><SyncStatusBadge status={job.status} /></TableCell>
                <TableCell className="align-top text-xs text-muted-foreground tabular-nums">
                  <div>Queued <time dateTime={job.createdAt}>{formatDateTime(job.createdAt)}</time></div>
                  {job.startedAt && <div>Started <time dateTime={job.startedAt}>{formatDateTime(job.startedAt)}</time></div>}
                  {job.finishedAt && <div>Updated <time dateTime={job.finishedAt}>{formatDateTime(job.finishedAt)}</time></div>}
                </TableCell>
                <TableCell className="min-w-44 max-w-xs space-y-1 whitespace-normal align-top">
                  <div className="font-medium">{job.company}</div>
                  {job.error && <p className="text-xs text-destructive">{job.error}</p>}
                  {job.attempt?.code && <p className="text-xs text-muted-foreground">{job.attempt.code.replaceAll("_", " ").toLowerCase()}</p>}
                  {job.attempt?.voucherId && <div className="text-xs tabular-nums">Voucher {job.attempt.voucherId}</div>}
                  {job.attempt && <VerificationHistory jobId={job.id} userId={userId} />}
                </TableCell>
                <TableCell className="align-top">
                  {job.canCheck && <Button size="sm" variant="outline" disabled={recovery.isPending}
                    onClick={() => { setConfirming(undefined); recovery.mutate({ job, action: "check" }); }}>Check Tally</Button>}
                  {job.canRetry && confirming !== job.id && <Button size="sm" variant="outline" disabled={recovery.isPending}
                    onClick={() => setConfirming(job.id)}>Send again</Button>}
                  {job.canRetry && confirming === job.id && <div className="flex gap-2">
                    <Button size="sm" disabled={recovery.isPending}
                      onClick={() => { setConfirming(undefined); recovery.mutate({ job, action: "send" }); }}>Confirm send</Button>
                    <Button size="sm" variant="ghost" onClick={() => setConfirming(undefined)}>Cancel</Button>
                  </div>}
                </TableCell>
              </TableRow>
            ))}
            {!query.data?.items.length && <TableRow><TableCell colSpan={5} className="py-8 text-center text-muted-foreground">
              {query.isPending ? "Loading sync jobs…" : query.isError ? "Sync jobs could not be loaded." : jobId ? "Posting job not found." : status ? "No jobs match this status." : "No sync jobs yet."}
            </TableCell></TableRow>}
          </TableBody>
        </Table>
        {!jobId && <div className="border-t px-4 py-3">
          <DataTablePagination page={page} pageCount={Math.max(page, pages)} total={total} label="Sync job pages"
            onPageChange={(next) => { setPage(next); setConfirming(undefined); }} />
        </div>}
      </SectionPanel>
    </section>
  );
}
