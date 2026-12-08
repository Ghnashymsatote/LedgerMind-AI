"use client";

import { useState } from "react";
import { FileText, Upload } from "lucide-react";
import Link from "next/link";
import { Button } from "@ledgermind/ui/components/button";
import { Card, CardContent, CardFooter, CardHeader } from "@ledgermind/ui/components/card";
import { Label } from "@ledgermind/ui/components/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@ledgermind/ui/components/select";
import { StatusBadge } from "@ledgermind/ui/components/status-badge";
import { useSuppliers } from "@/features/suppliers/hooks/use-suppliers";
import { bulkInvoiceLimit, useBulkInvoiceUpload } from "../hooks/use-bulk-invoice-upload";
import { invoiceFileAccept } from "../schemas/upload.schema";
import { InvoiceStatusBadge } from "./invoice-status-badge";

export function BulkInvoiceUpload({ userId, maxBytes, onBack }: { userId: string; maxBytes: number; onBack: () => void }) {
  const suppliers = useSuppliers(userId);
  const [supplierId, setSupplierId] = useState("");
  const batch = useBulkInvoiceUpload(userId, maxBytes);
  const validSupplier = suppliers.data?.some(({ id }) => id === supplierId);
  const ready = batch.entries.filter(({ status }) => status === "ready").length;
  const uploaded = batch.entries.filter(({ status }) => status === "uploaded").length;
  const failed = batch.entries.filter(({ status }) => status === "failed" || status === "invalid").length;

  return (
    <form aria-busy={batch.working} onSubmit={(event) => {
      event.preventDefault();
      if (validSupplier && !batch.selectionError) void batch.upload(supplierId);
    }}>
      <Card className="gap-0 overflow-hidden py-0">
        <CardHeader className="border-b py-4"><h2 className="font-semibold tracking-tight">Batch documents</h2></CardHeader>
        <CardContent className="space-y-4 py-5">
          {suppliers.isPending && <p role="status" className="text-sm text-muted-foreground">Loading suppliers…</p>}
          {suppliers.isError && <div className="flex flex-wrap items-center gap-2">
            <p role="alert" className="text-sm text-destructive">{suppliers.error.message}</p>
            <Button type="button" size="sm" variant="outline" onClick={() => void suppliers.refetch()}>Retry suppliers</Button>
          </div>}
          {suppliers.data?.length === 0 && <p className="text-sm text-muted-foreground">Ask an administrator to add a supplier before uploading.</p>}
          <div className="grid gap-2">
            <Label htmlFor="bulk-supplier">Supplier</Label>
            <Select value={supplierId} onValueChange={setSupplierId} disabled={batch.started || !suppliers.data?.length}>
              <SelectTrigger id="bulk-supplier" className="w-full"><SelectValue placeholder="Select a supplier" /></SelectTrigger>
              <SelectContent>
                {suppliers.data?.map((supplier) => <SelectItem value={supplier.id} key={supplier.id}>{supplier.name}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          {!batch.started && <div className="grid gap-2">
            <Label htmlFor="bulk-files">Invoice files</Label>
            <input id="bulk-files" type="file" multiple accept={invoiceFileAccept} aria-describedby="bulk-file-hint"
              className="block w-full rounded-lg border border-dashed border-input bg-muted/35 p-4 text-sm focus-visible:outline-2 focus-visible:outline-ring file:mr-3 file:rounded-md file:border-0 file:bg-accent file:px-3 file:py-2 file:font-medium file:text-accent-foreground"
              onChange={(event) => {
                const input = event.currentTarget;
                if (input.files?.length) batch.selectFiles(Array.from(input.files));
                input.value = "";
              }} />
            <p id="bulk-file-hint" className="text-xs text-muted-foreground">
              Up to {bulkInvoiceLimit} PDF, PNG, or JPEG files. {Number((maxBytes / 1048576).toFixed(2))} MB per file.
            </p>
          </div>}
          {batch.selectionError && <p role="alert" className="text-sm text-destructive">{batch.selectionError}</p>}
          {batch.entries.length > 0 && <div className="space-y-2">
            <p role="status" className="text-sm text-muted-foreground tabular-nums">
              <span className="font-medium text-foreground">{uploaded} of {batch.entries.length} uploaded</span>{failed > 0 && ` · ${failed} need attention`}
              {batch.working && " · Keep this page open until the batch finishes."}
            </p>
            <ul aria-label="Invoice upload results" className="divide-y rounded-md border">
              {batch.entries.map((entry) => (
                <li key={entry.id} className="flex flex-wrap items-center justify-between gap-2 p-3 text-sm">
                  <div className="flex min-w-0 items-start gap-2">
                    <FileText aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
                    <div className="min-w-0">
                      <p className="break-all font-medium">{entry.file.name}</p>
                      {entry.status === "ready" && <p className="text-xs text-muted-foreground">Ready to upload</p>}
                      {entry.status === "uploading" && <p className="text-xs text-muted-foreground">Uploading…</p>}
                      {(entry.status === "invalid" || entry.status === "failed") &&
                        <p className="text-xs text-destructive">{entry.message}</p>}
                    </div>
                  </div>
                  {entry.status === "uploaded" && <div className="flex flex-wrap items-center gap-2">
                    <InvoiceStatusBadge status={entry.invoice.status} />
                    <Button type="button" asChild size="sm" variant="outline">
                      <Link href={`/invoices/${entry.invoice.id}`} target={batch.working ? "_blank" : undefined}>Open invoice</Link>
                    </Button>
                  </div>}
                  {entry.status === "failed" && <div className="flex flex-wrap items-center gap-2">
                    <StatusBadge tone="danger">Upload failed</StatusBadge>
                    <Button type="button" size="sm" variant="outline" disabled={batch.working || !validSupplier}
                      onClick={() => void batch.retry(supplierId, entry.id)}>Retry upload</Button>
                  </div>}
                </li>
              ))}
            </ul>
          </div>}
        </CardContent>
        <CardFooter className="flex-wrap justify-end gap-2 border-t bg-muted/25 py-3">
          <Button type="button" variant="ghost" disabled={batch.working} onClick={onBack}>Single file</Button>
          {batch.started && <Button type="button" variant="outline" disabled={batch.working}
            onClick={() => batch.selectFiles([])}>Start another batch</Button>}
          {ready > 0 && <Button type="submit" disabled={batch.working || !validSupplier || !!batch.selectionError}>
            <Upload />Upload {ready} {ready === 1 ? "file" : "files"}
          </Button>}
        </CardFooter>
      </Card>
    </form>
  );
}
