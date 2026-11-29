import { ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "./button";

export function DataTablePagination({ page, pageCount, total, label, onPageChange }: {
  page: number;
  pageCount: number;
  total: number;
  label: string;
  onPageChange(page: number): void;
}) {
  return (
    <nav aria-label={label} className="flex flex-wrap items-center justify-between gap-3 text-xs tabular-nums">
      <span className="text-muted-foreground">Page {page} of {pageCount} · {total} results</span>
      <div className="flex gap-2">
        <Button type="button" variant="outline" size="sm" disabled={page <= 1} onClick={() => onPageChange(page - 1)}><ChevronLeft />Previous</Button>
        <Button type="button" variant="outline" size="sm" disabled={page >= pageCount} onClick={() => onPageChange(page + 1)}>Next<ChevronRight /></Button>
      </div>
    </nav>
  );
}
