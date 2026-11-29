"use client";

import { useState } from "react";
import { Button } from "@ledgermind/ui/components/button";
import { Input } from "@ledgermind/ui/components/input";
import { Label } from "@ledgermind/ui/components/label";
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from "@ledgermind/ui/components/sheet";
import { useInvoiceReview } from "../hooks/use-invoices";
import type { InvoiceDetail, InvoiceReview } from "../types/invoice.types";

const actions = {
  approve: { title: "Approve invoice", description: "Validate the saved invoice and record your approval." },
  reject: { title: "Reject invoice", description: "Record why you are rejecting this invoice." },
  reopen: { title: "Reopen invoice", description: "Return this invoice to review. Any prior approval will need to be renewed." },
};

export function InvoiceReviewActions({ invoice, userId, dirty, saving }: {
  invoice: InvoiceDetail;
  userId: string;
  dirty: boolean;
  saving: boolean;
}) {
  const [pending, setPending] = useState<{ action: InvoiceReview["action"]; version: number } | null>(null);
  const [reason, setReason] = useState("");
  const review = useInvoiceReview(userId, invoice.id);
  const open = (action: InvoiceReview["action"]) => {
    review.reset();
    setReason("");
    setPending({ action, version: invoice.version });
  };
  const current = pending && actions[pending.action];

  return (
    <>
      {invoice.status === "NEEDS_REVIEW" && (
        <div className="flex flex-wrap items-center gap-2">
          <Button type="button" variant="outline" disabled={saving || dirty} onClick={() => open("reject")}>Reject invoice</Button>
          <Button type="button" disabled={saving || dirty} onClick={() => open("approve")}>Approve invoice</Button>
          {dirty && <p className="basis-full text-xs text-muted-foreground">Save your corrections before deciding.</p>}
        </div>
      )}
      {(invoice.status === "APPROVED" || invoice.status === "REJECTED") && (
        <Button type="button" variant="outline" onClick={() => open("reopen")}>Reopen invoice</Button>
      )}
      <Sheet open={pending !== null} onOpenChange={(value) => { if (!value && !review.isPending) setPending(null); }}>
        <SheetContent className="gap-0">
          {pending && current && (
            <form className="flex h-full min-h-0 flex-col" onSubmit={(event) => {
              event.preventDefault();
              const request: InvoiceReview = pending.action === "reject" ? { ...pending, action: "reject", reason } : {
                action: pending.action, version: pending.version,
              };
              review.mutate(request, { onSuccess: () => setPending(null) });
            }}>
              <SheetHeader>
                <SheetTitle>{current.title}</SheetTitle>
                <SheetDescription>{current.description}</SheetDescription>
              </SheetHeader>
              <div className="flex-1 space-y-4 overflow-y-auto px-4 pb-4">
                <p className="text-xs text-muted-foreground">Invoice version {pending.version}</p>
                {pending.action === "reject" && (
                  <div className="grid gap-2">
                    <Label htmlFor="invoice-rejection-reason">Rejection reason</Label>
                    <Input id="invoice-rejection-reason" required maxLength={500} value={reason}
                      disabled={review.isPending} onChange={(event) => setReason(event.target.value)} />
                  </div>
                )}
                {review.error && <p role="alert" className="whitespace-pre-line text-sm text-destructive">{review.error.message}</p>}
              </div>
              <SheetFooter>
                <Button type="button" variant="outline" disabled={review.isPending} onClick={() => setPending(null)}>Cancel</Button>
                <Button type="submit" variant={pending.action === "reject" ? "destructive" : "default"}
                  disabled={review.isPending || (pending.action === "reject" && !reason.trim())}>
                  {review.isPending ? "Saving..." : "Confirm " + pending.action}
                </Button>
              </SheetFooter>
            </form>
          )}
        </SheetContent>
      </Sheet>
    </>
  );
}
