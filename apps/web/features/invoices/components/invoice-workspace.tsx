"use client";

import { Button } from "@ledgermind/ui/components/button";

import { useCurrentUser } from "@/features/auth/hooks/use-current-user";
import type { InvoiceScreen } from "../types/invoice.types";
import { InvoiceDetail } from "./invoice-detail";
import { InvoiceList } from "./invoice-list";
import { InvoiceUploadForm } from "./invoice-upload-form";

export function InvoiceWorkspace({ screen }: { screen: InvoiceScreen }) {
  const current = useCurrentUser();

  if (!current.data) {
    return (
      <section className="mx-auto max-w-xl px-6 py-16">
        {current.isError ? (
          <>
            <p role="alert">The session could not be checked.</p>
            <Button type="button" className="mt-5" onClick={() => void current.refetch()}>Try again</Button>
          </>
        ) : <p role="status">Checking your session…</p>}
      </section>
    );
  }

  const user = current.data;
  return (
    <div key={user.id}>
      {screen.view === "list" && <InvoiceList userId={user.id} canViewTally={user.role === "ADMIN"} />}
      {screen.view === "upload" && <InvoiceUploadForm userId={user.id} maxBytes={screen.maxBytes} />}
      {screen.view === "detail" && <InvoiceDetail userId={user.id} id={screen.id} canExportVoucher={user.role === "ADMIN"} />}
    </div>
  );
}
