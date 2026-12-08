import { StatusBadge } from "@ledgermind/ui/components/status-badge";

export const syncStatusLabels = {
  QUEUED: "Queued",
  PROCESSING: "Processing",
  SUCCEEDED: "Posted",
  FAILED: "Failed",
  NEEDS_VERIFICATION: "Needs verification",
};

export type SyncStatus = keyof typeof syncStatusLabels;

const tones = { QUEUED: "neutral", PROCESSING: "active", SUCCEEDED: "success", FAILED: "danger", NEEDS_VERIFICATION: "warning" } as const;

export function SyncStatusBadge({ status }: { status: SyncStatus }) {
  return <StatusBadge tone={tones[status]}>{syncStatusLabels[status]}</StatusBadge>;
}
