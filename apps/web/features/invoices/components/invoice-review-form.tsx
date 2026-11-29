import { createContext, useContext, useId } from "react";
import { Plus, Save, Trash2 } from "lucide-react";
import { Badge } from "@ledgermind/ui/components/badge";
import { Button } from "@ledgermind/ui/components/button";
import { Card, CardAction, CardContent, CardHeader } from "@ledgermind/ui/components/card";
import { Input } from "@ledgermind/ui/components/input";
import { Label } from "@ledgermind/ui/components/label";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@ledgermind/ui/components/table";
import type { InvoiceCorrection, InvoiceLine } from "../types/invoice.types";

const lineFields: [keyof Omit<InvoiceLine, "id">, string][] = [
  ["description", "Description"], ["hsnSac", "HSN/SAC"], ["quantity", "Qty"],
  ["unitPrice", "Unit price"], ["taxableAmount", "Taxable"], ["taxRate", "Tax %"],
  ["cgstAmount", "CGST"], ["sgstAmount", "SGST"], ["igstAmount", "IGST"], ["totalAmount", "Total"],
];

const emptyLine: InvoiceLine = {
  description: null, hsnSac: null, quantity: null, unitPrice: null, taxableAmount: null,
  taxRate: null, cgstAmount: null, sgstAmount: null, igstAmount: null, totalAmount: null,
};

const taxFields = [
  ["taxableAmount", "Taxable amount", "taxable_amount"], ["cgstAmount", "CGST", "cgst_amount"],
  ["sgstAmount", "SGST", "sgst_amount"], ["igstAmount", "IGST", "igst_amount"],
  ["totalTax", "Total tax", "total_tax"], ["invoiceTotal", "Invoice total", "invoice_total"],
] as const;

const ReviewBaseline = createContext<InvoiceCorrection | null>(null);

const nullable = (value: string) => value.trim() || null;

function Field({ field, label, value, confidence, onChange, type = "text", placeholder }: {
  field: Exclude<keyof InvoiceCorrection, "lines">;
  label: string;
  value: string | null;
  confidence?: number | null;
  onChange(value: string | null): void;
  type?: string;
  placeholder?: string;
}) {
  const id = useId();
  const baseline = useContext(ReviewBaseline);
  const edited = baseline !== null && (value?.trim() || null) !== (baseline[field]?.trim() || null);
  const available = value !== null && value !== "";
  const confidenceStyle = edited ? "border-primary/25 bg-accent text-accent-foreground"
    : confidence == null || !available ? "text-muted-foreground"
    : confidence >= 0.85 ? "border-success/30 bg-success/10 text-success"
    : confidence >= 0.6 ? "border-warning/30 bg-warning/10 text-warning-foreground dark:text-warning"
    : "border-destructive/30 bg-destructive/10 text-destructive";
  return (
    <div className="grid min-w-0 gap-2">
      <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
        <Label htmlFor={id}>{label}</Label>
        <Badge id={`${id}-confidence`} variant="outline" className={"px-1.5 text-[0.625rem] " + confidenceStyle}>
          {edited ? "Edited" : !available ? "Missing" : confidence == null ? "Unscored" : `${Math.round(confidence * 100)}% confidence`}
        </Badge>
      </div>
      <Input id={id} aria-describedby={`${id}-confidence`} type={type} value={value ?? ""} className={placeholder === "0.00" ? "text-right tabular-nums" : undefined} placeholder={placeholder}
        onChange={(event) => onChange(event.target.value || null)} />
    </div>
  );
}

function trimFields<T extends Record<string, string | null>>(fields: T): T {
  return Object.fromEntries(Object.entries(fields).map(([key, value]) => [key, value == null ? null : nullable(value)])) as T;
}

export function InvoiceReviewForm({ form, baseline, setForm, confidence, canSave, saving, error, saved, onSave }: {
  form: InvoiceCorrection;
  baseline: InvoiceCorrection;
  setForm(update: (form: InvoiceCorrection) => InvoiceCorrection): void;
  confidence: Record<string, number | null>;
  canSave: boolean;
  saving: boolean;
  error?: string;
  saved: boolean;
  onSave(form: InvoiceCorrection): void;
}) {
  const set = <K extends keyof InvoiceCorrection>(key: K, value: InvoiceCorrection[K]) =>
    setForm((current) => ({ ...current, [key]: value }));
  const setLine = (index: number, key: keyof Omit<InvoiceLine, "id">, value: string | null) =>
    setForm((current) => ({ ...current, lines: current.lines.map((line, position) => position === index ? { ...line, [key]: value } : line) }));

  return (
    <ReviewBaseline.Provider value={baseline}>
      <form className="@container/review flex min-h-0 min-w-0 flex-col xl:h-full" onSubmit={(event) => {
        event.preventDefault();
        if (!canSave || saving) return;
        const { lines, currency, ...fields } = form;
        onSave({ ...trimFields(fields), currency: currency.trim() || "INR", lines: lines.map((line) => trimFields(line)) });
      }}>
        <fieldset disabled={!canSave || saving} className="min-h-0 min-w-0 space-y-3 xl:flex-1 xl:overflow-y-auto xl:overscroll-contain xl:pr-1">
          <Card className="gap-4">
            <CardHeader><h2 className="text-sm font-semibold">Invoice details</h2></CardHeader>
            <CardContent className="grid gap-4 @md/review:grid-cols-2">
              <Field field="invoiceNumber" label="Invoice number" value={form.invoiceNumber} confidence={confidence.invoice_number} onChange={(value) => set("invoiceNumber", value)} />
              <Field field="invoiceDate" label="Invoice date" type="date" value={form.invoiceDate} confidence={confidence.invoice_date} onChange={(value) => set("invoiceDate", value)} />
              <Field field="buyerName" label="Buyer name" value={form.buyerName} confidence={confidence.buyer_name} onChange={(value) => set("buyerName", value)} />
              <Field field="currency" label="Currency" value={form.currency} confidence={confidence.currency} onChange={(value) => set("currency", (value ?? "").toUpperCase())} />
            </CardContent>
          </Card>
          <Card className="gap-4">
            <CardHeader><h2 className="text-sm font-semibold">GST registration</h2></CardHeader>
            <CardContent className="grid gap-4 @md/review:grid-cols-2">
              <Field field="supplierGstin" label="Supplier GSTIN" value={form.supplierGstin} confidence={confidence.supplier_gstin} placeholder="15-character GSTIN" onChange={(value) => set("supplierGstin", value?.toUpperCase() ?? null)} />
              <Field field="buyerGstin" label="Buyer GSTIN" value={form.buyerGstin} confidence={confidence.buyer_gstin} placeholder="15-character GSTIN" onChange={(value) => set("buyerGstin", value?.toUpperCase() ?? null)} />
            </CardContent>
          </Card>
          <Card className="gap-4">
            <CardHeader><h2 className="text-sm font-semibold">Tax summary</h2></CardHeader>
            <CardContent className="grid gap-4 @md/review:grid-cols-2 @2xl/review:grid-cols-3">
              {taxFields.map(([key, label, confidenceKey]) => (
                <Field key={key} field={key} label={label} value={form[key]} confidence={confidence[confidenceKey]} placeholder="0.00" onChange={(value) => set(key, value)} />
              ))}
            </CardContent>
          </Card>
          <Card className="gap-0 overflow-hidden py-0">
            <CardHeader className="items-center border-b py-4">
              <h2 className="text-sm font-semibold">Line items</h2>
              <CardAction><Button type="button" variant="outline" size="sm" onClick={() => setForm((current) => ({ ...current, lines: [...current.lines, { ...emptyLine }] }))}><Plus />Add line</Button></CardAction>
            </CardHeader>
            <Table aria-label="Invoice line items" scrollLabel="Scrollable invoice line items">
              <TableHeader className="bg-muted/40">
                <TableRow>
                  {lineFields.map(([key, label]) => <TableHead scope="col" key={key} className={key === "description" || key === "hsnSac" ? undefined : "text-right"}>{label}</TableHead>)}
                  <TableHead scope="col"><span className="sr-only">Actions</span></TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {form.lines.length === 0 && (
                  <TableRow><TableCell colSpan={11} className="whitespace-normal text-muted-foreground">No line items were extracted. Add them manually if present.</TableCell></TableRow>
                )}
                {form.lines.map((line, index) => (
                  <TableRow key={index}>
                    {lineFields.map(([key, label]) => (
                      <TableCell key={key} className="p-2">
                        <Input aria-label={`${label} line ${index + 1}`} className={key === "description" ? "min-w-44" : key === "hsnSac" ? "min-w-20" : "min-w-19 text-right tabular-nums"}
                          value={line[key] ?? ""} onChange={(event) => setLine(index, key, event.target.value || null)} />
                      </TableCell>
                    ))}
                    <TableCell className="p-2">
                      <Button type="button" variant="ghost" size="icon-sm" className="text-destructive" aria-label={`Remove line ${index + 1}`}
                        onClick={() => setForm((current) => ({ ...current, lines: current.lines.filter((_, position) => position !== index) }))}>
                        <Trash2 />
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </Card>
        </fieldset>
        <div className="sticky bottom-0 z-10 mt-3 flex flex-wrap items-center justify-end gap-2 rounded-lg border bg-card px-3 py-2.5">
          {error && <p role="alert" className="mr-auto text-xs text-destructive">{error}</p>}
          {saved && <p role="status" className="mr-auto text-xs text-success">Corrections saved.</p>}
          <Button type="submit" disabled={saving || !canSave}><Save />{saving ? "Saving..." : "Save corrections"}</Button>
        </div>
      </form>
    </ReviewBaseline.Provider>
  );
}
