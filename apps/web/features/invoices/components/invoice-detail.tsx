"use client";

import { useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { AlertTriangle, ArrowLeft, RotateCcw } from "lucide-react";
import { Alert, AlertDescription } from "@ledgermind/ui/components/alert";
import { Button } from "@ledgermind/ui/components/button";
import { PageHeader } from "@ledgermind/ui/components/page-header";
import { Skeleton } from "@ledgermind/ui/components/skeleton";
import { ResizableHandle, ResizablePanel, ResizablePanelGroup } from "@ledgermind/ui/components/resizable";
import { useInvoice, useRetryExtraction, useSaveInvoice } from "../hooks/use-invoices";
import type { InvoiceCorrection, InvoiceDetail as Detail } from "../types/invoice.types";
import { InvoiceDocumentPreview } from "./invoice-document-preview";
import { InvoiceDuplicateWarning } from "./invoice-duplicate-warning";
import { InvoiceReviewActions } from "./invoice-review-actions";
import { InvoiceReviewHistory } from "./invoice-review-history";
import { InvoiceReviewForm } from "./invoice-review-form";
import { InvoiceStatusBadge } from "./invoice-status-badge";
import { PurchaseVoucherDownload } from "./purchase-voucher-download";
import { TallyPurchase } from "./tally-purchase";
import { formatMoney } from "@/lib/format";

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
    discountAmount: invoice.discountAmount ?? null, roundingAdjustment: invoice.roundingAdjustment ?? null,
    lines: invoice.lines.map((line) => ({
      description: line.description, hsnSac: line.hsnSac, quantity: line.quantity, unitPrice: line.unitPrice,
      taxableAmount: line.taxableAmount, taxRate: line.taxRate, cgstAmount: line.cgstAmount,
      sgstAmount: line.sgstAmount, igstAmount: line.igstAmount, totalAmount: line.totalAmount,
    })),
  };
}

export function InvoiceDetail({ userId, id, canExportVoucher }: { userId: string; id: string; canExportVoucher: boolean }) {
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
  const summary = [
    { label: "Invoice number", value: invoice.invoiceNumber },
    { label: "Invoice date", value: invoice.invoiceDate?.slice(0, 10) },
    { label: "Taxable amount", value: invoice.taxableAmount === null ? null : formatMoney(invoice.taxableAmount, invoice.currency) },
    { label: "Total tax", value: invoice.totalTax === null ? null : formatMoney(invoice.totalTax, invoice.currency) },
    { label: "Saved total", value: invoice.invoiceTotal === null ? null : formatMoney(invoice.invoiceTotal, invoice.currency) },
  ];
  const actions = <InvoiceReviewActions key={id} invoice={invoice} userId={userId} dirty={dirty} saving={save.isPending} />;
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
      actions={invoice.status === "NEEDS_REVIEW" ? actions : undefined}
      onSave={(form) => save.mutate({ ...form, version: draft?.version ?? invoice.version }, { onSuccess: clearDraft })}
    />
  );

  return (
    <div className="min-w-0 space-y-4">
      <div className="space-y-2">
        <Button asChild variant="ghost" size="sm" className="-ml-2 text-muted-foreground"><Link href="/invoices"><ArrowLeft />Back to invoices</Link></Button>
        <PageHeader title={invoice.fileName} description={invoice.supplier.name} action={
          <div className="flex flex-wrap items-center gap-2">
            <InvoiceStatusBadge status={invoice.status} />
            <span className="text-xs text-muted-foreground">Version {invoice.version}</span>
            {invoice.status !== "NEEDS_REVIEW" && actions}
            {canExportVoucher && invoice.status === "APPROVED" && <PurchaseVoucherDownload key={invoice.version} invoiceId={id} />}
          </div>
        } />
      </div>
      <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-lg border bg-border sm:grid-cols-5">
        {summary.map(({ label, value }) => (
          <div key={label} className={label === "Saved total" ? "col-span-2 bg-accent px-3 py-2.5 text-accent-foreground sm:col-span-1" : "min-w-0 bg-card px-3 py-2.5"}>
            <dt className="text-xs font-medium text-muted-foreground">{label}</dt>
            <dd className="mt-1 break-words text-sm font-semibold tabular-nums">{value ?? "—"}</dd>
          </div>
        ))}
      </dl>
      {dirty && <p className="text-xs font-medium text-warning-foreground" role="status">Unsaved corrections</p>}
      <InvoiceDuplicateWarning matches={invoice.duplicateMatches ?? []} />
      {canExportVoucher && invoice.status === "APPROVED" && <TallyPurchase key={id} userId={userId} invoiceId={id} version={invoice.version} />}
      {draft && draft.version !== invoice.version && (
        <Alert><AlertDescription>
          <p>A newer invoice version is available.</p>
          <Button type="button" variant="outline" onClick={() => { clearDraft(); save.reset(); }}>Discard draft and load latest</Button>
        </AlertDescription></Alert>
      )}
      {!!invoice.extractionWarnings?.length && (
        <details className="rounded-lg border bg-warning-muted px-4 py-2.5 text-sm text-warning-foreground">
          <summary className="cursor-pointer font-medium">Extraction warnings ({invoice.extractionWarnings.length})</summary>
          <ul className="mt-2 list-disc space-y-1 pl-5">
            {invoice.extractionWarnings.map((warning, index) => <li key={index}>{warning}</li>)}
          </ul>
        </details>
      )}
      {invoice.status === "EXTRACTION_FAILED" && (
        <Button type="button" variant="outline" disabled={retry.isPending} onClick={() => retry.mutate()}>
          <RotateCcw />{retry.isPending ? "Retrying..." : "Retry extraction"}
        </Button>
      )}
      {retry.isError && <p role="alert" className="text-sm text-destructive">{retry.error.message}</p>}
      {wide ? (
        <ResizablePanelGroup orientation="horizontal" style={{ height: "calc(100dvh - 13rem)" }} className="min-h-[29rem]">
          <ResizablePanel id="invoice-document" defaultSize="42%" minSize="30%" className="min-h-0 pr-2.5">{preview}</ResizablePanel>
          <ResizableHandle withHandle aria-label="Resize document and review panels" />
          <ResizablePanel id="invoice-review" defaultSize="58%" minSize="35%" className="min-h-0 pl-2.5">{review}</ResizablePanel>
        </ResizablePanelGroup>
      ) : (
        <div className="space-y-4">
          <nav aria-label="Invoice review sections" className="flex flex-wrap gap-2">
            <Button asChild variant="outline" size="sm"><a href="#source-document" onClick={() => { const source = document.querySelector<HTMLDetailsElement>("#source-document"); if (source) source.open = true; }}>Source document</a></Button>
            <Button asChild variant="outline" size="sm"><a href="#review-fields">Review fields</a></Button>
          </nav>
          <details id="source-document" className="scroll-mt-20 rounded-xl border bg-card">
            <summary className="cursor-pointer px-4 py-3 text-sm font-medium text-primary">Show source document</summary>
            {preview}
          </details>
          <div id="review-fields" tabIndex={-1} className="scroll-mt-20">{review}</div>
        </div>
      )}
      <InvoiceReviewHistory events={invoice.reviewEvents} />
    </div>
  );
}
