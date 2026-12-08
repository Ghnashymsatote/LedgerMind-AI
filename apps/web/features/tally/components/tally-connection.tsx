"use client";

import { useQuery } from "@tanstack/react-query";
import { CircleAlert, Loader2, RefreshCw } from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@ledgermind/ui/components/alert";
import { Button } from "@ledgermind/ui/components/button";
import { SectionPanel } from "@ledgermind/ui/components/section-panel";
import { StatusBadge } from "@ledgermind/ui/components/status-badge";
import { formatDateTime } from "@/lib/format";
import { checkTallyStatus } from "../api/tally.service";

export function TallyConnection({ userId }: { userId: string }) {
  const status = useQuery({
    queryKey: ["tally", userId, "status"],
    queryFn: ({ signal }) => checkTallyStatus(signal),
    retry: false,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  });
  const result = status.data;
  const error = status.error?.message ?? result?.error?.message;
  const connected = !status.isError && result?.connected;

  return (
    <SectionPanel className="max-w-3xl" title="TallyPrime connection" action={
      <Button variant="outline" size="sm" disabled={status.isFetching} onClick={() => void status.refetch()}>
        {status.isFetching ? <Loader2 className="motion-safe:animate-spin" aria-hidden="true" /> : <RefreshCw aria-hidden="true" />}
        Test Connection
      </Button>
    }>
      <div className="space-y-4 p-4">
        <dl className="grid gap-4 text-sm sm:grid-cols-3" aria-live="polite">
          <div className="space-y-1">
            <dt className="text-muted-foreground">Connection status</dt>
            <dd><StatusBadge tone={status.isFetching ? "neutral" : connected ? "success" : "danger"}>{status.isFetching ? "Checking…" : status.isError ? "Check failed" : connected ? "Connected" : "Disconnected"}</StatusBadge></dd>
          </div>
          <div className="space-y-1">
            <dt className="text-muted-foreground">Configured company</dt>
            <dd className="break-words font-medium">{result?.company ?? "—"}</dd>
          </div>
          <div className="space-y-1">
            <dt className="text-muted-foreground">Last connectivity check</dt>
            <dd className="tabular-nums">{result ? <time dateTime={result.checkedAt}>{formatDateTime(result.checkedAt)} IST</time> : "—"}</dd>
          </div>
        </dl>
        {error && (
          <Alert variant="destructive">
            <CircleAlert aria-hidden="true" />
            <AlertTitle>Connection check failed</AlertTitle>
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        )}
      </div>
    </SectionPanel>
  );
}
