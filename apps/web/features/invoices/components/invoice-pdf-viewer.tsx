"use client";

import { useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, Minus, Plus, RotateCw } from "lucide-react";
import { Document, Page, pdfjs } from "react-pdf";
import "react-pdf/dist/Page/TextLayer.css";
import { Button } from "@ledgermind/ui/components/button";

pdfjs.GlobalWorkerOptions.workerSrc = new URL("pdfjs-dist/build/pdf.worker.min.mjs", import.meta.url).toString();

export function InvoicePdfViewer({ source }: { source: string }) {
  const viewport = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  const [page, setPage] = useState(1);
  const [pageCount, setPageCount] = useState(0);
  const [zoom, setZoom] = useState(100);
  const [rotation, setRotation] = useState(0);

  useEffect(() => {
    const container = viewport.current;
    if (!container) return;
    const observer = new ResizeObserver(() => setWidth(Math.max(1, container.clientWidth - 32)));
    observer.observe(container);
    return () => observer.disconnect();
  }, []);

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-x-3 gap-y-1 border-b bg-card px-2 py-1.5 sm:px-3">
        <div aria-label="PDF pages" role="group" className="flex items-center gap-1">
          <Button type="button" size="icon-sm" variant="ghost" aria-label="Previous page" disabled={page <= 1}
            onClick={() => setPage((current) => current - 1)}><ChevronLeft /></Button>
          <span aria-live="polite" className="min-w-11 text-center text-xs tabular-nums text-muted-foreground">{pageCount ? `${page} / ${pageCount}` : "—"}</span>
          <Button type="button" size="icon-sm" variant="ghost" aria-label="Next page" disabled={page >= pageCount}
            onClick={() => setPage((current) => current + 1)}><ChevronRight /></Button>
        </div>
        <div aria-label="PDF view" role="group" className="flex items-center gap-1">
          <Button type="button" size="icon-sm" variant="ghost" aria-label="Zoom out" disabled={!pageCount || zoom <= 50}
            onClick={() => setZoom((current) => current - 25)}><Minus /></Button>
          <Button type="button" size="sm" variant="ghost" aria-label={`Reset zoom, current zoom ${zoom}%`} disabled={!pageCount}
            className="min-w-12 px-1 text-xs tabular-nums" onClick={() => setZoom(100)}>{zoom}%</Button>
          <Button type="button" size="icon-sm" variant="ghost" aria-label="Zoom in" disabled={!pageCount || zoom >= 200}
            onClick={() => setZoom((current) => current + 25)}><Plus /></Button>
          <Button type="button" size="icon-sm" variant="ghost" aria-label="Rotate clockwise" disabled={!pageCount}
            onClick={() => setRotation((current) => (current + 90) % 360)}><RotateCw /></Button>
        </div>
      </div>
      <div ref={viewport} tabIndex={0} role="region" aria-label="Scrollable PDF preview"
        className="min-h-0 flex-1 overflow-auto overscroll-contain bg-muted/70 p-4 focus-visible:outline-2 focus-visible:-outline-offset-2">
        <Document
          file={source}
          onLoadSuccess={({ numPages }) => setPageCount(numPages)}
          onLoadError={() => setPageCount(0)}
          loading={<p role="status" className="p-3 text-sm text-muted-foreground">Loading PDF...</p>}
          error={<p role="alert" className="p-3 text-sm text-muted-foreground">Preview unavailable. Use View file to open the original.</p>}
          className="mx-auto w-max min-w-full"
        >
          {width > 0 && (
            <Page pageNumber={page} width={Math.round(width * zoom / 100)} rotate={rotation || undefined}
              renderAnnotationLayer={false} className="mx-auto w-fit shadow-sm"
              loading={<p role="status" className="p-3 text-sm text-muted-foreground">Rendering page...</p>} />
          )}
        </Document>
      </div>
    </div>
  );
}
