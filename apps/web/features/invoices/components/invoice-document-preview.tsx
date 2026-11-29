"use client";

import dynamic from "next/dynamic";
import Image from "next/image";
import { Download, ExternalLink, FileText } from "lucide-react";
import { Button } from "@ledgermind/ui/components/button";
import { Card } from "@ledgermind/ui/components/card";
import { invoiceFileUrl } from "../api/invoice.service";
import type { Invoice } from "../types/invoice.types";

const PdfViewer = dynamic(() => import("./invoice-pdf-viewer").then((module) => module.InvoicePdfViewer), {
  ssr: false,
  loading: () => <p role="status" className="p-4 text-sm text-muted-foreground">Loading PDF viewer...</p>,
});

export function InvoiceDocumentPreview({ invoice }: { invoice: Invoice }) {
  const source = invoiceFileUrl(invoice.id);
  return (
    <Card className="h-[clamp(23rem,62dvh,45rem)] min-h-0 gap-0 overflow-hidden py-0 xl:h-full">
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b px-3 py-2.5">
        <h2 className="flex items-center gap-2 text-sm font-semibold"><FileText className="size-4 text-muted-foreground" />Source document</h2>
        <div className="flex gap-1">
          <Button asChild variant="ghost" size="icon-sm">
            <a href={source} target="_blank" rel="noreferrer" aria-label="View file" title="View file"><ExternalLink /></a>
          </Button>
          <Button asChild variant="ghost" size="icon-sm">
            <a href={invoiceFileUrl(invoice.id, true)} aria-label="Download file" title="Download file"><Download /></a>
          </Button>
        </div>
      </div>
      {invoice.mimeType === "application/pdf" ? <PdfViewer key={source} source={source} /> : (
        <div className="relative min-h-0 flex-1 bg-muted/70">
          <Image unoptimized fill className="object-contain p-4" src={source} alt="Uploaded invoice" />
        </div>
      )}
    </Card>
  );
}
