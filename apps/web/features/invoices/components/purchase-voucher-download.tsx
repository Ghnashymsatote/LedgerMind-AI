"use client";

import { useMutation } from "@tanstack/react-query";
import { Download } from "lucide-react";
import { Button } from "@ledgermind/ui/components/button";

export function PurchaseVoucherDownload({ invoiceId }: { invoiceId: string }) {
  const download = useMutation({
    async mutationFn() {
      const response = await fetch(`/api/invoices/${encodeURIComponent(invoiceId)}/purchase-voucher`, { cache: "no-store" });
      if (!response.ok) {
        const body: { error?: unknown } | null = await response.json().catch(() => null);
        throw new Error(typeof body?.error === "string" ? body.error : "The purchase voucher could not be downloaded.");
      }
      if (!response.headers.get("Content-Type")?.startsWith("application/xml")) {
        throw new Error("The server did not return a purchase voucher.");
      }
      const url = URL.createObjectURL(await response.blob());
      const link = document.createElement("a");
      link.href = url;
      link.download = `purchase-voucher-${invoiceId}.xml`;
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    },
  });

  return (
    <>
      <Button type="button" variant="outline" size="sm" disabled={download.isPending} onClick={() => download.mutate()}>
        <Download />{download.isPending ? "Preparing voucher…" : "Download purchase voucher XML"}
      </Button>
      {download.isError && <p role="alert" className="text-sm text-destructive">{download.error.message}</p>}
    </>
  );
}
