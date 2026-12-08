import { useState } from "react";
import { MoreHorizontal, Pencil } from "lucide-react";
import { Button } from "@ledgermind/ui/components/button";
import { Card, CardContent } from "@ledgermind/ui/components/card";
import { DataTable, type ColumnDef } from "@ledgermind/ui/components/data-table";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@ledgermind/ui/components/dropdown-menu";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@ledgermind/ui/components/select";
import { SearchInput } from "@ledgermind/ui/components/search-input";
import { StatusBadge } from "@ledgermind/ui/components/status-badge";
import { formatCount } from "@/lib/format";
import type { Supplier } from "../types/supplier.types";

const supplierColumns: ColumnDef<Supplier>[] = [
  { accessorKey: "name", header: "Supplier", cell: ({ row }) => <div className="max-w-40 whitespace-normal sm:max-w-64"><span className="font-medium">{row.original.name}</span><span className="mt-1 block truncate text-xs text-muted-foreground sm:hidden">{row.original.tallyLedgerName}</span></div> },
  { accessorKey: "taxId", header: "Tax ID", meta: { className: "hidden md:table-cell" }, cell: ({ row }) => <span className="text-muted-foreground">{row.original.taxId ?? "—"}</span> },
  { accessorKey: "tallyLedgerName", header: "Tally ledger mapping", meta: { className: "hidden sm:table-cell" }, cell: ({ row }) => <span className="block max-w-72 break-words whitespace-normal font-medium">{row.original.tallyLedgerName}</span> },
  {
    accessorKey: "status",
    header: "Status",
    cell: ({ row }) => {
      const active = row.original.status === "ACTIVE";
      return <StatusBadge tone={active ? "success" : "neutral"}>{active ? "Active" : "Inactive"}</StatusBadge>;
    },
  },
];

export function SupplierList({ suppliers, disabled, onEdit }: { suppliers: Supplier[]; disabled: boolean; onEdit?: (id: string) => void }) {
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const query = search.trim().toLowerCase();
  const shown = suppliers.filter((supplier) => (!status || supplier.status === status) &&
    [supplier.name, supplier.taxId, supplier.tallyLedgerName].some((value) => value?.toLowerCase().includes(query)));
  const columns: ColumnDef<Supplier>[] = onEdit ? [...supplierColumns, {
    id: "actions",
    header: () => <span className="sr-only">Actions</span>,
    meta: { className: "px-2 sm:px-4" },
    cell: ({ row: { original: supplier } }) => (
      <div className="text-right">
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button type="button" variant="ghost" size="icon-sm" disabled={disabled} aria-label={`Open actions for ${supplier.name}`}><MoreHorizontal /></Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem onSelect={() => onEdit(supplier.id)}><Pencil />Edit supplier</DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    ),
  }] : supplierColumns;

  return (
    <Card className="gap-0 overflow-hidden py-0">
      <CardContent className="grid gap-2 border-b bg-muted/35 p-3 sm:grid-cols-[minmax(0,19rem)_minmax(0,11rem)_auto] sm:justify-start sm:px-4">
        <SearchInput aria-label="Search suppliers" placeholder="Search name, tax ID or ledger" value={search}
          onChange={(event) => setSearch(event.target.value)} />
        <Select value={status || "all"} onValueChange={(value) => setStatus(value === "all" ? "" : value)}>
          <SelectTrigger aria-label="Filter suppliers by status" className="w-full"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All statuses</SelectItem>
            <SelectItem value="ACTIVE">Active</SelectItem>
            <SelectItem value="INACTIVE">Inactive</SelectItem>
          </SelectContent>
        </Select>
        {(search || status) && <Button type="button" variant="ghost" onClick={() => { setSearch(""); setStatus(""); }}>Clear filters</Button>}
      </CardContent>
      <DataTable columns={columns} data={shown} label="Supplier records" emptyMessage={suppliers.length ? "No suppliers match these filters." : "No suppliers yet"} />
      <p className="border-t px-4 py-3 text-xs tabular-nums text-muted-foreground" aria-live="polite">
        {shown.length === suppliers.length ? formatCount(suppliers.length) : `${formatCount(shown.length)} of ${formatCount(suppliers.length)}`} {suppliers.length === 1 ? "supplier" : "suppliers"}
      </p>
    </Card>
  );
}
