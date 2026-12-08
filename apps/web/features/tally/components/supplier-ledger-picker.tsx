"use client";

import { useQuery } from "@tanstack/react-query";
import { Button } from "@ledgermind/ui/components/button";
import { Label } from "@ledgermind/ui/components/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@ledgermind/ui/components/select";
import { getTallySupplierLedgers } from "../api/tally.service";

export function SupplierLedgerPicker({ userId, disabled, onSelect }: {
  userId: string;
  disabled: boolean;
  onSelect: (name: string) => void;
}) {
  const discovery = useQuery({
    queryKey: ["tally", userId, "supplier-ledgers"],
    queryFn: ({ signal }) => getTallySupplierLedgers(signal),
    enabled: false,
    retry: false,
    gcTime: 0,
  });
  const ledgers = discovery.data?.ledgers ?? [];
  const selectable = ledgers.filter(({ name }) => name.length > 0 && name.length <= 160);

  return (
    <div className="grid gap-2">
      <Button type="button" variant="outline" size="sm" className="w-fit" disabled={disabled || discovery.isFetching} onClick={() => void discovery.refetch()}>
        {discovery.isFetching ? "Loading Tally ledgers…" : "Load Tally supplier ledgers"}
      </Button>
      {discovery.isError ? (
        <p className="text-xs text-muted-foreground" role="status">{discovery.error.message} You can enter the ledger name manually.</p>
      ) : selectable.length > 0 ? (
        <>
          <Label htmlFor="discovered-ledger">Select a Tally supplier ledger</Label>
          <Select value="" disabled={disabled || discovery.isFetching} onValueChange={onSelect}>
            <SelectTrigger id="discovered-ledger" className="w-full"><SelectValue placeholder="Choose a ledger" /></SelectTrigger>
            <SelectContent>
              {selectable.map(({ name, group }) => (
                <SelectItem key={name} value={name}>{group ? `${name} · ${group}` : name}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </>
      ) : discovery.isSuccess && <p className="text-xs text-muted-foreground" role="status">No selectable supplier ledgers were found. You can enter the ledger name manually.</p>}
    </div>
  );
}
