import { useState } from "react";
import { MoreHorizontal, Pencil } from "lucide-react";
import { Badge } from "@ledgermind/ui/components/badge";
import { Button } from "@ledgermind/ui/components/button";
import { Card, CardContent } from "@ledgermind/ui/components/card";
import { DataTable, type ColumnDef } from "@ledgermind/ui/components/data-table";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@ledgermind/ui/components/dropdown-menu";
import { NativeSelect } from "@ledgermind/ui/components/native-select";
import { SearchInput } from "@ledgermind/ui/components/search-input";
import type { Supplier } from "../types/supplier.types";

const supplierColumns: ColumnDef<Supplier>[] = [
  { accessorKey: "name", header: "Supplier", cell: ({ row }) => <div className="max-w-40 whitespace-normal sm:max-w-64"><span className="font-medium">{row.original.name}</span><span className="mt-1 block truncate text-xs text-muted-foreground sm:hidden">{row.original.tallyLedgerName}</span></div> },
  { accessorKey: "taxId", header: "Tax ID", meta: { className: "hidden md:table-cell" }, cell: ({ row }) => <span className="text-muted-foreground">{row.original.taxId ?? "—"}</span> },
  { accessorKey: "tallyLedgerName", header: "Tally ledger mapping", meta: { className: "hidden sm:table-cell" }, cell: ({ row }) => <span className="block max-w-72 whitespace-normal">{row.original.tallyLedgerName}</span> },
  {
    accessorKey: "status",
    header: "Status",
    cell: ({ row }) => {
      const active = row.original.status === "ACTIVE";
      return <Badge variant={active ? "secondary" : "outline"} className={active ? "bg-success/10 text-success" : "text-muted-foreground"}><span aria-hidden="true" className={active ? "size-1.5 rounded-full bg-success" : "size-1.5 rounded-full bg-muted-foreground"} />{active ? "Active" : "Inactive"}</Badge>;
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
      <CardContent className="flex flex-wrap items-center gap-2 border-b p-3 sm:px-4">
        <SearchInput aria-label="Search suppliers" placeholder="Search suppliers" value={search}
          onChange={(event) => setSearch(event.target.value)} />
        <NativeSelect aria-label="Filter suppliers by status" value={status} onChange={(event) => setStatus(event.target.value)}>
          <option value="">All statuses</option>
          <option value="ACTIVE">Active</option>
          <option value="INACTIVE">Inactive</option>
        </NativeSelect>
      </CardContent>
      <DataTable columns={columns} data={shown} label="Supplier records" emptyMessage={suppliers.length ? "No suppliers match these filters." : "No suppliers yet"} />
      <p className="border-t px-4 py-3 text-xs tabular-nums text-muted-foreground" aria-live="polite">
        {shown.length === suppliers.length ? suppliers.length : shown.length + " of " + suppliers.length} {suppliers.length === 1 ? "supplier" : "suppliers"}
      </p>
    </Card>
  );
}
