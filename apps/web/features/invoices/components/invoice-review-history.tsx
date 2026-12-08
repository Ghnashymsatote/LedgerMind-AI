import { SectionPanel } from "@ledgermind/ui/components/section-panel";
import { formatDateTime } from "@/lib/format";
import type { InvoiceReviewEvent } from "../types/invoice.types";

const actionLabels: Record<InvoiceReviewEvent["action"], string> = {
  CORRECTED: "Corrections saved",
  APPROVED: "Approved",
  REJECTED: "Rejected",
  REOPENED: "Reopened",
};

export function InvoiceReviewHistory({ events }: { events: InvoiceReviewEvent[] }) {
  return (
    <SectionPanel title="Review history" description="Times shown in IST">
      <div className="px-4 py-3">
        {events.length === 0 ? <p className="text-sm text-muted-foreground">No review actions yet.</p> : (
          <ol className="divide-y">
            {events.map((event) => (
              <li key={event.id} className="space-y-1 py-3 first:pt-0 last:pb-0">
                <p className="text-sm font-medium">{actionLabels[event.action]} (version {event.invoiceVersion})</p>
                <p className="break-words text-xs text-muted-foreground">{event.actor.email} · <time dateTime={event.createdAt}>{formatDateTime(event.createdAt)}</time></p>
                {event.reason && <p className="break-words text-sm">{event.reason}</p>}
              </li>
            ))}
          </ol>
        )}
      </div>
    </SectionPanel>
  );
}
