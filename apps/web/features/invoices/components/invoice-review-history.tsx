import { Card, CardContent, CardHeader } from "@ledgermind/ui/components/card";
import type { InvoiceReviewEvent } from "../types/invoice.types";

const actionLabels: Record<InvoiceReviewEvent["action"], string> = {
  CORRECTED: "Corrections saved",
  APPROVED: "Approved",
  REJECTED: "Rejected",
  REOPENED: "Reopened",
};

export function InvoiceReviewHistory({ events }: { events: InvoiceReviewEvent[] }) {
  return (
    <Card className="gap-3">
      <CardHeader><h2 className="text-sm font-semibold">Review history</h2></CardHeader>
      <CardContent>
        {events.length === 0 ? <p className="text-sm text-muted-foreground">No review actions yet.</p> : (
          <ol className="divide-y">
            {events.map((event) => (
              <li key={event.id} className="space-y-1 py-3 first:pt-0 last:pb-0">
                <p className="text-sm font-medium">{actionLabels[event.action]} (version {event.invoiceVersion})</p>
                <p className="break-all text-xs text-muted-foreground">{event.actor.email} · <time dateTime={event.createdAt}>{new Date(event.createdAt).toLocaleString()}</time></p>
                {event.reason && <p className="break-words text-sm">{event.reason}</p>}
              </li>
            ))}
          </ol>
        )}
      </CardContent>
    </Card>
  );
}
