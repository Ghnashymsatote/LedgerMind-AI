"use client";

import { Button } from "@ledgermind/ui/components/button";

export default function InvoiceError({ reset }: { reset: () => void }) {
  return (
    <main className="mx-auto max-w-xl px-6 py-16">
      <h1 className="text-2xl font-semibold">Invoices unavailable</h1>
      <Button type="button" className="mt-5" onClick={reset}>Try again</Button>
    </main>
  );
}
