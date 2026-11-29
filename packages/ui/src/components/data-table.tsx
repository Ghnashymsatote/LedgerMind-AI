"use client";

import { flexRender, getCoreRowModel, useReactTable, type ColumnDef, type RowData } from "@tanstack/react-table";
import { Table2 } from "lucide-react";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "./table";

export type { ColumnDef } from "@tanstack/react-table";

declare module "@tanstack/react-table" {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars -- TanStack requires matching type parameters for augmentation.
  interface ColumnMeta<TData extends RowData, TValue> {
    className?: string;
  }
}

export function DataTable<T extends { id: string }>({
  columns, data, label, emptyMessage,
}: {
  columns: ColumnDef<T>[];
  data: T[];
  label: string;
  emptyMessage: string;
}) {
  // TanStack Table provides its own state and memoization.
  // eslint-disable-next-line react-hooks/incompatible-library
  const table = useReactTable({ columns, data, getCoreRowModel: getCoreRowModel(), getRowId: (row) => row.id });
  const rows = table.getRowModel().rows;

  return (
    <Table aria-label={label} scrollLabel={label + " table area"}>
      <TableHeader className="bg-muted/40">
        {table.getHeaderGroups().map((group) => (
          <TableRow key={group.id}>
            {group.headers.map((header) => (
              <TableHead key={header.id} colSpan={header.colSpan} scope="col" className={header.column.columnDef.meta?.className}>
                {header.isPlaceholder ? null : flexRender(header.column.columnDef.header, header.getContext())}
              </TableHead>
            ))}
          </TableRow>
        ))}
      </TableHeader>
      <TableBody>
        {rows.length ? rows.map((row) => (
          <TableRow key={row.id}>
            {row.getVisibleCells().map((cell) => (
              <TableCell key={cell.id} className={cell.column.columnDef.meta?.className}>{flexRender(cell.column.columnDef.cell, cell.getContext())}</TableCell>
            ))}
          </TableRow>
        )) : (
          <TableRow><TableCell colSpan={columns.length} className="h-24 text-center text-muted-foreground"><div className="grid justify-items-center gap-2 py-2"><Table2 aria-hidden="true" className="size-5 text-muted-foreground/75" />{emptyMessage}</div></TableCell></TableRow>
        )}
      </TableBody>
    </Table>
  );
}
