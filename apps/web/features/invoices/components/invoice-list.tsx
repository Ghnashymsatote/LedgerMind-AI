"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ArrowUpRight, Download, FileText, Plus } from "lucide-react";
import { useState, type FormEvent } from "react";
import { Button } from "@ledgermind/ui/components/button";
import { Card, CardContent } from "@ledgermind/ui/components/card";
import { DataTable, type ColumnDef } from "@ledgermind/ui/components/data-table";
import { DataTablePagination } from "@ledgermind/ui/components/data-table-pagination";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@ledgermind/ui/components/select";
import { PageHeader } from "@ledgermind/ui/components/page-header";
import { SearchInput } from "@ledgermind/ui/components/search-input";
import { Skeleton } from "@ledgermind/ui/components/skeleton";
import { useSuppliers } from "@/features/suppliers/hooks/use-suppliers";
import { useHydrated } from "@/hooks/use-hydrated";
import { formatCount, formatDate, formatMoney } from "@/lib/format";
import { SyncStatusBadge, syncStatusLabels } from "@/features/tally/components/sync-status-badge";
import { useInvoices } from "../hooks/use-invoices";
import { downloadInvoicesCsv } from "../api/invoice.service";
import type { InvoiceFilters, InvoiceListItem } from "../types/invoice.types";
import { InvoiceStatusBadge, invoiceStatusLabels } from "./invoice-status-badge";

const statuses = ["", "NEEDS_REVIEW", "APPROVED", "REJECTED", "EXTRACTION_FAILED", "PROCESSING", "UPLOADED"] as const;
const columns: ColumnDef<InvoiceListItem>[] = [
  {
    accessorKey: "fileName",
    header: "Invoice",
    cell: ({ row }) => (
      <Link href={`/invoices/${row.original.id}`} aria-label={row.original.fileName}
        className="group/invoice inline-flex max-w-full items-center gap-2.5 rounded-md focus-visible:outline-2 focus-visible:outline-ring">
        <span className="hidden size-8 shrink-0 place-items-center rounded-lg bg-accent text-accent-foreground sm:grid">
          <FileText aria-hidden="true" className="size-4" />
        </span>
        <span className="min-w-0 text-left">
          <span className="block max-w-32 truncate font-semibold group-hover/invoice:underline sm:max-w-64" title={row.original.fileName}>{row.original.fileName}</span>
          <span className="mt-0.5 block max-w-32 truncate text-xs text-muted-foreground sm:max-w-64" title={row.original.supplier.name}>{row.original.supplier.name}</span>
        </span>
      </Link>
    ),
  },
  {
    accessorKey: "invoiceTotal",
    header: "Amount",
    meta: { className: "text-right" },
    cell: ({ row: { original: invoice } }) => invoice.invoiceTotal == null
      ? <span className="text-muted-foreground" aria-label="Amount unavailable">—</span>
      : <span className="font-medium tabular-nums">{formatMoney(invoice.invoiceTotal, invoice.currency)}</span>,
  },
  { accessorKey: "status", header: "Status", cell: ({ row }) => <InvoiceStatusBadge status={row.original.status} /> },
  {
    accessorKey: "uploadedAt",
    header: "Uploaded",
    meta: { className: "hidden md:table-cell" },
    cell: ({ row }) => <time className="tabular-nums text-muted-foreground" dateTime={row.original.uploadedAt}>{formatDate(row.original.uploadedAt)}</time>,
  },
];

const openColumn: ColumnDef<InvoiceListItem> = {
  id: "open",
  header: () => <span className="sr-only">Actions</span>,
  meta: { className: "hidden sm:table-cell" },
  cell: ({ row }) => <Button asChild variant="ghost" size="icon-sm" className="float-right text-muted-foreground">
    <Link href={`/invoices/${row.original.id}`} aria-label={`Open ${row.original.fileName}`}><ArrowUpRight /></Link>
  </Button>,
};

const tallyColumn: ColumnDef<InvoiceListItem> = {
  id: "tally",
  header: "Tally",
  cell: ({ row: { original: invoice } }) => {
    const tally = invoice.tally;
    if (!tally) return <span className="text-xs text-muted-foreground">{invoice.status === "APPROVED" ? "Not sent" : "—"}</span>;
    const badge = <SyncStatusBadge status={tally.status} />;
    return tally.jobId ? (
      <Link href={`/sync-monitor?jobId=${encodeURIComponent(tally.jobId)}`}
        aria-label={`Open Tally job for ${invoice.fileName}, ${syncStatusLabels[tally.status]}`}
        className="inline-flex rounded-md hover:ring-1 hover:ring-ring focus-visible:outline-2 focus-visible:outline-ring">
        {badge}
      </Link>
    ) : badge;
  },
};
const operatorColumns = [...columns, openColumn];
const adminColumns = [...columns, tallyColumn, openColumn];

export function InvoiceList({ userId, canViewTally }: { userId: string; canViewTally: boolean }) {
  const searchStatus = useSearchParams().get("status");
  const status = statuses.find((value) => value === searchStatus) ?? "";
  return <InvoiceListContent key={status} userId={userId} initialStatus={status} canViewTally={canViewTally} />;
}

function InvoiceListContent({ userId, initialStatus, canViewTally }: {
  userId: string; initialStatus: InvoiceFilters["status"]; canViewTally: boolean;
}) {
  const [filters, setFilters] = useState<InvoiceFilters>({ page: 1, pageSize: 20, search: "", supplierId: "", status: initialStatus });
  const [supplierDraft, setSupplierDraft] = useState("all");
  const hydrated = useHydrated();
  const invoices = useInvoices(userId, filters);
  const suppliers = useSuppliers(userId);
  const [exporting, setExporting] = useState(false);
  const [exportFailed, setExportFailed] = useState(false);
  const totalPages = Math.max(1, Math.ceil((invoices.data?.total ?? 0) / filters.pageSize));

  async function exportCsv() {
    setExporting(true);
    setExportFailed(false);
    try {
      await downloadInvoicesCsv(filters);
    } catch {
      setExportFailed(true);
    } finally {
      setExporting(false);
    }
  }

  function applyFilters(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const input = new FormData(event.currentTarget);
    setFilters((previous) => ({
      ...previous,
      page: 1,
      search: String(input.get("search") ?? "").trim(),
      supplierId: supplierDraft === "all" ? "" : supplierDraft,
    }));
  }

  return (
    <div className="space-y-5">
      <PageHeader title="Invoices" description="Track supplier documents from upload through extraction and review."
        action={<Button asChild><Link href="/invoices/upload"><Plus />Upload invoice</Link></Button>} />
      <Card className="gap-0 overflow-hidden py-0">
        <div role="group" aria-label="Invoice status" className="flex flex-wrap gap-1 border-b px-3 py-2 sm:px-4">
          {statuses.map((status) => (
            <Button key={status} type="button" size="sm" variant={filters.status === status ? "secondary" : "ghost"}
              aria-pressed={filters.status === status} disabled={!hydrated}
              className={filters.status === status ? "bg-accent font-semibold text-accent-foreground hover:bg-accent" : "text-muted-foreground"}
              onClick={() => setFilters((current) => ({ ...current, page: 1, status }))}>
              {status ? invoiceStatusLabels[status] : "All invoices"}
            </Button>
          ))}
        </div>
        <CardContent className="grid gap-2 border-b bg-muted/35 p-3 sm:px-4">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <form className="grid w-full gap-2 sm:w-auto sm:grid-cols-[minmax(0,18rem)_minmax(0,13rem)_auto_auto] sm:justify-start" onSubmit={applyFilters}
              onReset={() => {
                setSupplierDraft("all");
                setFilters((current) => ({ ...current, page: 1, search: "", supplierId: "" }));
              }}>
              <SearchInput aria-label="Search invoices" name="search" disabled={!hydrated} maxLength={120} placeholder="Search file or supplier" />
              <Select value={supplierDraft} onValueChange={setSupplierDraft} disabled={!hydrated}>
                <SelectTrigger aria-label="Supplier" className="w-full"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All suppliers</SelectItem>
                  {suppliers.data?.map((supplier) => <SelectItem key={supplier.id} value={supplier.id}>{supplier.name}</SelectItem>)}
                </SelectContent>
              </Select>
              <Button variant="outline" type="submit" disabled={!hydrated}>Apply filters</Button>
              {(filters.search || filters.supplierId) && <Button type="reset" variant="ghost" disabled={!hydrated}>Clear filters</Button>}
            </form>
            <Button variant="outline" type="button" disabled={!hydrated || exporting} onClick={() => void exportCsv()}>
              <Download aria-hidden="true" />{exporting ? "Exporting…" : "Export CSV"}
            </Button>
          </div>
          {exportFailed && <p className="text-xs text-destructive" role="alert">Could not export invoices. Try again.</p>}
          {suppliers.isError && <p className="text-xs text-destructive" role="alert">Supplier filters could not be loaded.</p>}
        </CardContent>
        {invoices.isPending && (
          <div role="status" aria-label="Loading invoices" className="space-y-4 p-4">
            {[0, 1, 2, 3].map((row) => <Skeleton key={row} className="h-5 w-full" />)}
          </div>
        )}
        {invoices.isError && (
          <div className="p-4">
            <p role="alert" className="text-sm text-destructive">{invoices.error.message}</p>
            <Button variant="outline" className="mt-3" onClick={() => void invoices.refetch()}>Try again</Button>
          </div>
        )}
        {invoices.data && (
          <>
            <div className="border-b px-4 py-2 text-xs text-muted-foreground" role="status">
              <span className="font-medium text-foreground tabular-nums">{formatCount(invoices.data.total)}</span> {invoices.data.total === 1 ? "invoice" : "invoices"}
            </div>
            <DataTable columns={canViewTally ? adminColumns : operatorColumns} data={invoices.data.items} label="Invoices" emptyMessage="No invoices match your filters." />
            <div className="border-t px-4 py-3">
              <DataTablePagination page={filters.page} pageCount={totalPages} total={invoices.data.total} label="Invoice pages"
                onPageChange={(page) => setFilters((previous) => ({ ...previous, page }))} />
            </div>
          </>
        )}
      </Card>
    </div>
  );
}
