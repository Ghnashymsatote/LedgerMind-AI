"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { ArrowLeft, ArrowUpRight, Upload } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Controller, useForm } from "react-hook-form";
import type { z } from "zod";
import { Alert, AlertDescription } from "@ledgermind/ui/components/alert";
import { Button } from "@ledgermind/ui/components/button";
import { Card, CardContent, CardFooter, CardHeader } from "@ledgermind/ui/components/card";
import { FileUpload } from "@ledgermind/ui/components/file-upload";
import { Label } from "@ledgermind/ui/components/label";
import { NativeSelect } from "@ledgermind/ui/components/native-select";
import { PageHeader } from "@ledgermind/ui/components/page-header";
import { useSuppliers } from "@/features/suppliers/hooks/use-suppliers";
import { useHydrated } from "@/hooks/use-hydrated";
import { useUploadInvoice } from "../hooks/use-upload-invoice";
import { invoiceFileAccept, uploadSchema, validateInvoiceFile } from "../schemas/upload.schema";

export function InvoiceUploadForm({ userId, maxBytes }: { userId: string; maxBytes: number }) {
  const router = useRouter();
  const hydrated = useHydrated();
  const suppliers = useSuppliers(userId);
  const upload = useUploadInvoice(userId);
  const schema = uploadSchema(maxBytes);
  const { control, handleSubmit, formState: { errors } } = useForm<z.input<typeof schema>, unknown, z.output<typeof schema>>({
    resolver: zodResolver(schema),
    defaultValues: { supplierId: "" },
  });
  const disabled = !hydrated || !suppliers.data?.length || upload.isPending || upload.isSuccess;
  const error = errors.supplierId?.message ?? errors.file?.message ?? upload.error?.message;

  return (
    <div className="mx-auto w-full max-w-2xl space-y-4">
      <Button asChild variant="ghost" size="sm" className="-ml-2 text-muted-foreground"><Link href="/invoices"><ArrowLeft />Back to invoices</Link></Button>
      <PageHeader title="Upload invoice" description="Choose the supplier and attach the original document for extraction." />
      <form method="post" encType="multipart/form-data" noValidate aria-busy={upload.isPending}
        onSubmit={handleSubmit((data) => upload.mutate(data, { onSuccess: (invoice) => router.push(`/invoices/${invoice.id}`) }))}>
        <Card className="gap-0 overflow-hidden py-0">
          <CardHeader className="border-b py-4"><h2 className="text-sm font-semibold">Invoice document</h2></CardHeader>
          <CardContent className="space-y-4 py-5">
            {suppliers.isPending && <p role="status" className="text-sm text-muted-foreground">Loading suppliers...</p>}
            {suppliers.isError && (
              <Alert variant="destructive"><AlertDescription>
                <p>{suppliers.error.message}</p>
                <Button type="button" size="sm" variant="outline" onClick={() => void suppliers.refetch()}>Retry suppliers</Button>
              </AlertDescription></Alert>
            )}
            {suppliers.data?.length === 0 && <p className="text-sm text-muted-foreground">Ask an administrator to add a supplier before uploading.</p>}
            <div className="grid gap-2">
              <Label htmlFor="upload-supplier">Supplier</Label>
              <Controller name="supplierId" control={control} render={({ field }) => (
                <NativeSelect {...field} id="upload-supplier" disabled={disabled} aria-invalid={!!errors.supplierId}>
                  <option value="">Select a supplier</option>
                  {suppliers.data?.map((supplier) => <option key={supplier.id} value={supplier.id}>{supplier.name}</option>)}
                </NativeSelect>
              )} />
            </div>
            <div className="grid gap-2">
              <p className="text-sm font-medium">Invoice file</p>
              <Controller name="file" control={control} render={({ field }) => (
                <FileUpload label="Invoice file" value={field.value} onChange={(file) => field.onChange(file ?? null)}
                  accept={invoiceFileAccept} hint={`PDF, PNG or JPEG · Up to ${Number((maxBytes / 1048576).toFixed(2))} MB`}
                  validate={(file) => validateInvoiceFile(file, maxBytes)} disabled={disabled}
                  uploading={upload.isPending} invalid={!!errors.file} />
              )} />
            </div>
            {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
          </CardContent>
          <CardFooter className="justify-end gap-2 border-t bg-muted/25 py-3">
            <Button asChild variant="ghost"><Link href="/invoices">Cancel</Link></Button>
            <Button type="submit" disabled={disabled}><Upload />{upload.isPending ? "Uploading..." : "Upload invoice"}</Button>
          </CardFooter>
        </Card>
      </form>
      <p className="flex items-center gap-2 text-xs text-muted-foreground"><ArrowUpRight className="size-3.5" />After upload, review the extracted fields alongside the source file.</p>
    </div>
  );
}
