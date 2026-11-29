"use client";

import Link from "next/link";
import { ArrowUpRight, FileText, Plus } from "lucide-react";
import { useState, type FormEvent } from "react";
import { Button } from "@ledgermind/ui/components/button";
import { Card, CardContent } from "@ledgermind/ui/components/card";
import { DataTable, type ColumnDef } from "@ledgermind/ui/components/data-table";
import { DataTablePagination } from "@ledgermind/ui/components/data-table-pagination";
import { NativeSelect } from "@ledgermind/ui/components/native-select";
import { PageHeader } from "@ledgermind/ui/components/page-header";
import { SearchInput } from "@ledgermind/ui/components/search-input";
import { Skeleton } from "@ledgermind/ui/components/skeleton";
import { useSuppliers } from "@/features/suppliers/hooks/use-suppliers";
import { useHydrated } from "@/hooks/use-hydrated";
import { useInvoices } from "../hooks/use-invoices";
import type { Invoice, InvoiceFilters } from "../types/invoice.types";
import { InvoiceStatusBadge, invoiceStatusLabels } from "./invoice-status-badge";

const statuses = ["", "NEEDS_REVIEW", "APPROVED", "REJECTED", "EXTRACTION_FAILED", "PROCESSING", "UPLOADED"] as const;
const dateFormat = new Intl.DateTimeFormat("en", { dateStyle: "medium", timeZone: "UTC" });
const columns: ColumnDef<Invoice>[] = [
  {
    accessorKey: "fileName",
    header: "Document",
    cell: ({ row }) => (
      <Button asChild variant="link" className="h-auto justify-start gap-2 px-0 font-medium text-foreground">
        <Link href={`/invoices/${row.original.id}`} aria-label={row.original.fileName}><FileText aria-hidden="true" className="hidden text-muted-foreground sm:block" /><span className="min-w-0 text-left"><span className="block max-w-[8.5rem] truncate sm:max-w-60" title={row.original.fileName}>{row.original.fileName}</span><span className="mt-1 block max-w-[8.5rem] truncate text-xs font-normal text-muted-foreground sm:hidden">{row.original.supplier.name}</span></span></Link>
      </Button>
    ),
  },
  { id: "supplier", accessorFn: (invoice) => invoice.supplier.name, header: "Supplier", meta: { className: "hidden sm:table-cell" } },
  { accessorKey: "status", header: "Status", cell: ({ row }) => <InvoiceStatusBadge status={row.original.status} /> },
  {
    accessorKey: "uploadedAt",
    header: "Uploaded",
    meta: { className: "hidden md:table-cell" },
    cell: ({ row }) => <time className="tabular-nums text-muted-foreground" dateTime={row.original.uploadedAt}>{dateFormat.format(new Date(row.original.uploadedAt))}</time>,
  },
  {
    id: "open",
    header: () => <span className="sr-only">Actions</span>,
    meta: { className: "hidden sm:table-cell" },
    cell: ({ row }) => <Button asChild variant="ghost" size="icon-sm" className="float-right text-muted-foreground">
      <Link href={`/invoices/${row.original.id}`} aria-label={`Open ${row.original.fileName}`}><ArrowUpRight /></Link>
    </Button>,
  },
];

export function InvoiceList({ userId }: { userId: string }) {
  const [filters, setFilters] = useState<InvoiceFilters>({ page: 1, pageSize: 20, search: "", supplierId: "", status: "" });
  const hydrated = useHydrated();
  const invoices = useInvoices(userId, filters);
  const suppliers = useSuppliers(userId);
  const totalPages = Math.max(1, Math.ceil((invoices.data?.total ?? 0) / filters.pageSize));

  function applyFilters(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const input = new FormData(event.currentTarget);
    setFilters((previous) => ({
      ...previous,
      page: 1,
      search: String(input.get("search") ?? "").trim(),
      supplierId: String(input.get("supplierId") ?? ""),
    }));
  }

  return (
    <div className="space-y-5">
      <PageHeader title="Invoices" description="Track supplier documents from upload through extraction and review."
        action={<Button asChild><Link href="/invoices/upload"><Plus />Upload invoice</Link></Button>} />
      <Card className="gap-0 overflow-hidden py-0">
        <div role="group" aria-label="Invoice status" className="flex flex-wrap gap-1 border-b bg-muted/25 px-3 py-2 sm:px-4">
          {statuses.map((status) => (
            <Button key={status} type="button" size="sm" variant={filters.status === status ? "secondary" : "ghost"}
              aria-pressed={filters.status === status} disabled={!hydrated}
              className={filters.status === status ? "bg-accent text-accent-foreground hover:bg-accent" : "text-muted-foreground"}
              onClick={() => setFilters((current) => ({ ...current, page: 1, status }))}>
              {status ? invoiceStatusLabels[status] : "All invoices"}
            </Button>
          ))}
        </div>
        <CardContent className="grid gap-2 border-b p-3 sm:px-4">
          <form className="grid gap-2 sm:grid-cols-[minmax(0,18rem)_minmax(0,13rem)_auto] sm:justify-start" onSubmit={applyFilters}>
            <SearchInput aria-label="Search invoices" name="search" disabled={!hydrated} maxLength={120} placeholder="Search file or supplier" />
            <NativeSelect aria-label="Supplier" name="supplierId" disabled={!hydrated}>
              <option value="">All suppliers</option>
              {suppliers.data?.map((supplier) => <option key={supplier.id} value={supplier.id}>{supplier.name}</option>)}
            </NativeSelect>
            <Button variant="outline" type="submit" disabled={!hydrated}>Apply filters</Button>
          </form>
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
            <DataTable columns={columns} data={invoices.data.items} label="Invoices" emptyMessage="No invoices match your filters." />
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
