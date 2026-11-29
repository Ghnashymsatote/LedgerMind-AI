"use client";

import { useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { AlertTriangle, ArrowLeft, RotateCcw } from "lucide-react";
import { Alert, AlertDescription } from "@ledgermind/ui/components/alert";
import { Button } from "@ledgermind/ui/components/button";
import { Skeleton } from "@ledgermind/ui/components/skeleton";
import { ResizableHandle, ResizablePanel, ResizablePanelGroup } from "@ledgermind/ui/components/resizable";
import { useInvoice, useRetryExtraction, useSaveInvoice } from "../hooks/use-invoices";
import type { InvoiceCorrection, InvoiceDetail as Detail } from "../types/invoice.types";
import { InvoiceDocumentPreview } from "./invoice-document-preview";
import { InvoiceReviewActions } from "./invoice-review-actions";
import { InvoiceReviewHistory } from "./invoice-review-history";
import { InvoiceReviewForm } from "./invoice-review-form";
import { InvoiceStatusBadge } from "./invoice-status-badge";

const desktopReview = "(min-width: 75rem)";

function subscribeToDesktopReview(onChange: () => void) {
  const query = window.matchMedia(desktopReview);
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
}

function editable(invoice: Detail): InvoiceCorrection {
  return {
    invoiceNumber: invoice.invoiceNumber, invoiceDate: invoice.invoiceDate?.slice(0, 10) ?? null,
    supplierGstin: invoice.supplierGstin, buyerName: invoice.buyerName, buyerGstin: invoice.buyerGstin,
    currency: invoice.currency, taxableAmount: invoice.taxableAmount, cgstAmount: invoice.cgstAmount,
    sgstAmount: invoice.sgstAmount, igstAmount: invoice.igstAmount, totalTax: invoice.totalTax,
    invoiceTotal: invoice.invoiceTotal,
    lines: invoice.lines.map((line) => ({
      description: line.description, hsnSac: line.hsnSac, quantity: line.quantity, unitPrice: line.unitPrice,
      taxableAmount: line.taxableAmount, taxRate: line.taxRate, cgstAmount: line.cgstAmount,
      sgstAmount: line.sgstAmount, igstAmount: line.igstAmount, totalAmount: line.totalAmount,
    })),
  };
}

export function InvoiceDetail({ userId, id }: { userId: string; id: string }) {
  const detail = useInvoice(userId, id);
  const save = useSaveInvoice(userId, id);
  const retry = useRetryExtraction(userId, id);
  const [drafts, setDrafts] = useState<Record<string, { baseline: InvoiceCorrection; value: InvoiceCorrection; version: number }>>({});
  const wide = useSyncExternalStore(subscribeToDesktopReview, () => window.matchMedia(desktopReview).matches, () => false);

  if (detail.isPending) return <div role="status" aria-label="Loading invoice" className="space-y-4"><Skeleton className="h-8 w-52" /><Skeleton className="h-72 w-full" /></div>;
  if (detail.isError || !detail.data) {
    return (
      <Alert variant="destructive">
        <AlertTriangle />
        <AlertDescription>
          <p>{detail.error?.message ?? "Invoice not found."}</p>
          <Button type="button" variant="outline" onClick={() => void detail.refetch()}>Try again</Button>
        </AlertDescription>
      </Alert>
    );
  }

  const invoice = detail.data;
  const baseline = editable(invoice);
  const draft = drafts[id];
  const dirty = !!draft && JSON.stringify(draft.value) !== JSON.stringify(baseline);
  function clearDraft() {
    setDrafts(({ [id]: removed, ...remaining }) => removed ? remaining : { ...remaining });
  }
  const preview = <InvoiceDocumentPreview invoice={invoice} />;
  const review = (
    <InvoiceReviewForm
      form={draft?.value ?? baseline}
      baseline={draft?.baseline ?? baseline}
      setForm={(update) => setDrafts((current) => ({
        ...current,
        [id]: {
          baseline: current[id]?.baseline ?? baseline, value: update(current[id]?.value ?? baseline),
          version: current[id]?.version ?? invoice.version,
        },
      }))}
      confidence={invoice.extractionConfidence ?? {}}
      canSave={invoice.status === "NEEDS_REVIEW"}
      saving={save.isPending}
      error={save.error?.message}
      saved={save.isSuccess}
      onSave={(form) => save.mutate({ ...form, version: draft?.version ?? invoice.version }, { onSuccess: clearDraft })}
    />
  );

  return (
    <div className="min-w-0 space-y-4">
      <div className="space-y-2">
        <Button asChild variant="ghost" size="sm" className="-ml-2 text-muted-foreground"><Link href="/invoices"><ArrowLeft />Back to invoices</Link></Button>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-xs font-medium text-muted-foreground">Review invoice · {invoice.supplier.name}</p>
            <h1 className="break-all text-xl font-semibold tracking-tight sm:text-[1.55rem]">{invoice.fileName}</h1>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <InvoiceStatusBadge status={invoice.status} />
            <span className="text-xs text-muted-foreground">Version {invoice.version}</span>
            <InvoiceReviewActions key={id} invoice={invoice} userId={userId} dirty={dirty} saving={save.isPending} />
          </div>
        </div>
      </div>
      {draft && draft.version !== invoice.version && (
        <Alert><AlertDescription>
          <p>A newer invoice version is available.</p>
          <Button type="button" variant="outline" onClick={() => { clearDraft(); save.reset(); }}>Discard draft and load latest</Button>
        </AlertDescription></Alert>
      )}
      {invoice.extractionWarnings?.map((warning, index) => (
        <Alert key={index} className="border-warning/40 bg-warning/10">
          <AlertTriangle className="text-warning" /><AlertDescription>{warning}</AlertDescription>
        </Alert>
      ))}
      {invoice.status === "EXTRACTION_FAILED" && (
        <Button type="button" variant="outline" disabled={retry.isPending} onClick={() => retry.mutate()}>
          <RotateCcw />{retry.isPending ? "Retrying..." : "Retry extraction"}
        </Button>
      )}
      {retry.isError && <p role="alert" className="text-sm text-destructive">{retry.error.message}</p>}
      {wide ? (
        <ResizablePanelGroup orientation="horizontal" style={{ height: "calc(100dvh - 13rem)" }} className="min-h-[29rem]">
          <ResizablePanel id="invoice-document" defaultSize="46%" minSize="30%" className="min-h-0 pr-2.5">{preview}</ResizablePanel>
          <ResizableHandle withHandle aria-label="Resize document and review panels" />
          <ResizablePanel id="invoice-review" defaultSize="54%" minSize="35%" className="min-h-0 pl-2.5">{review}</ResizablePanel>
        </ResizablePanelGroup>
      ) : (
        <div className="space-y-4">{preview}{review}</div>
      )}
      <InvoiceReviewHistory events={invoice.reviewEvents} />
    </div>
  );
}
