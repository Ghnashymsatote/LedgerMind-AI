import { createContext, useContext, useId, type ReactNode } from "react";
import { ChevronDown, Plus, Save, Trash2 } from "lucide-react";
import { StatusBadge } from "@ledgermind/ui/components/status-badge";
import { SectionPanel } from "@ledgermind/ui/components/section-panel";
import { Button } from "@ledgermind/ui/components/button";
import { Input } from "@ledgermind/ui/components/input";
import { Label } from "@ledgermind/ui/components/label";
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
  ["totalTax", "Total tax", "total_tax"],
  ["discountAmount", "After-tax discount", "discount_amount"],
  ["roundingAdjustment", "Round-off", "rounding_adjustment"],
  ["invoiceTotal", "Invoice total", "invoice_total"],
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
  const confidenceTone = edited ? "active"
    : confidence == null || !available ? "neutral"
    : confidence >= 0.85 ? "success"
    : confidence >= 0.6 ? "warning"
    : "danger";
  return (
    <div className="grid min-w-0 gap-2">
      <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
        <Label htmlFor={id}>{label}</Label>
        <span id={`${id}-confidence`}><StatusBadge tone={confidenceTone}>
          {edited ? "Edited" : !available ? "Missing" : confidence == null ? "Unscored" : `${Math.round(confidence * 100)}% confidence`}
        </StatusBadge></span>
      </div>
      <Input id={id} aria-describedby={`${id}-confidence`} type={type} inputMode={placeholder === "0.00" ? "decimal" : undefined} value={value ?? ""} className={placeholder === "0.00" ? "text-right tabular-nums" : undefined} placeholder={placeholder}
        onChange={(event) => onChange(event.target.value || null)} />
    </div>
  );
}

function LineField({ field, label, line, index, onChange }: {
  field: keyof Omit<InvoiceLine, "id">;
  label: string;
  line: InvoiceLine;
  index: number;
  onChange(index: number, key: keyof Omit<InvoiceLine, "id">, value: string | null): void;
}) {
  const text = field === "description" || field === "hsnSac";
  return (
    <Label className={field === "description" ? "col-span-full grid gap-1.5 text-xs" : "grid min-w-0 gap-1.5 text-xs"}>
      {label}
      <Input aria-label={`${label} line ${index + 1}`} inputMode={text ? undefined : "decimal"}
        className={text ? "bg-card" : "bg-card text-right tabular-nums"}
        value={line[field] ?? ""} onChange={(event) => onChange(index, field, event.target.value || null)} />
    </Label>
  );
}

function trimFields<T extends Record<string, string | null>>(fields: T): T {
  return Object.fromEntries(Object.entries(fields).map(([key, value]) => [key, value == null ? null : nullable(value)])) as T;
}

export function InvoiceReviewForm({ form, baseline, setForm, confidence, canSave, saving, error, saved, actions, onSave }: {
  form: InvoiceCorrection;
  baseline: InvoiceCorrection;
  setForm(update: (form: InvoiceCorrection) => InvoiceCorrection): void;
  confidence: Record<string, number | null>;
  canSave: boolean;
  saving: boolean;
  error?: string;
  saved: boolean;
  actions?: ReactNode;
  onSave(form: InvoiceCorrection): void;
}) {
  const formId = useId();
  const set = <K extends keyof InvoiceCorrection>(key: K, value: InvoiceCorrection[K]) =>
    setForm((current) => ({ ...current, [key]: value }));
  const setLine = (index: number, key: keyof Omit<InvoiceLine, "id">, value: string | null) =>
    setForm((current) => ({ ...current, lines: current.lines.map((line, position) => position === index ? { ...line, [key]: value } : line) }));

  return (
    <ReviewBaseline.Provider value={baseline}>
      <div className="@container/review flex min-h-0 min-w-0 flex-col xl:h-full">
        <form id={formId} className="flex min-h-0 min-w-0 flex-col xl:flex-1" onSubmit={(event) => {
          event.preventDefault();
          if (!canSave || saving) return;
          const { lines, currency, ...fields } = form;
          onSave({ ...trimFields(fields), currency: currency.trim() || "INR", lines: lines.map((line) => trimFields(line)) });
        }}>
          <fieldset disabled={!canSave || saving} className="min-h-0 min-w-0 space-y-3 xl:flex-1 xl:overflow-y-auto xl:overscroll-contain xl:pr-1">
            <SectionPanel title="Invoice details">
              <div className="grid gap-3 p-4 @md/review:grid-cols-2">
                <Field field="invoiceNumber" label="Invoice number" value={form.invoiceNumber} confidence={confidence.invoice_number} onChange={(value) => set("invoiceNumber", value)} />
                <Field field="invoiceDate" label="Invoice date" type="date" value={form.invoiceDate} confidence={confidence.invoice_date} onChange={(value) => set("invoiceDate", value)} />
                <Field field="buyerName" label="Buyer name" value={form.buyerName} confidence={confidence.buyer_name} onChange={(value) => set("buyerName", value)} />
                <Field field="currency" label="Currency" value={form.currency} confidence={confidence.currency} onChange={(value) => set("currency", (value ?? "").toUpperCase())} />
              </div>
            </SectionPanel>
            <SectionPanel title="GST registration">
              <div className="grid gap-3 p-4 @md/review:grid-cols-2">
                <Field field="supplierGstin" label="Supplier GSTIN" value={form.supplierGstin} confidence={confidence.supplier_gstin} placeholder="15-character GSTIN" onChange={(value) => set("supplierGstin", value?.toUpperCase() ?? null)} />
                <Field field="buyerGstin" label="Buyer GSTIN" value={form.buyerGstin} confidence={confidence.buyer_gstin} placeholder="15-character GSTIN" onChange={(value) => set("buyerGstin", value?.toUpperCase() ?? null)} />
              </div>
            </SectionPanel>
            <SectionPanel title="Line items" action={
              <Button type="button" variant="outline" size="sm" onClick={() => setForm((current) => ({ ...current, lines: [...current.lines, { ...emptyLine }] }))}><Plus />Add line</Button>
            }>
              <div className="grid gap-3 p-3 sm:p-4">
                {form.lines.length === 0 && (
                  <p className="rounded-lg border border-dashed p-4 text-sm text-muted-foreground">No line items were extracted. Add them manually if present.</p>
                )}
                {form.lines.map((line, index) => (
                  <article key={index} className="rounded-lg border bg-background/55">
                    <div className="flex items-center justify-between gap-2 border-b bg-accent/35 px-3 py-1.5">
                      <h3 className="text-sm font-semibold">Line {index + 1}</h3>
                      <Button type="button" variant="ghost" size="icon-sm" className="text-destructive" aria-label={`Remove line ${index + 1}`}
                        onClick={() => setForm((current) => ({ ...current, lines: current.lines.filter((_, position) => position !== index) }))}>
                        <Trash2 />
                      </Button>
                    </div>
                    <div className="grid grid-cols-2 gap-2.5 p-3 @lg/review:grid-cols-4">
                      {lineFields.slice(0, 5).map(([key, label]) => (
                        <LineField key={key} field={key} label={label} line={line} index={index} onChange={setLine} />
                      ))}
                    </div>
                    <details className="group border-t px-3">
                      <summary className="flex cursor-pointer list-none items-center justify-between gap-2 py-2 text-sm font-medium text-primary focus-visible:outline-2 focus-visible:outline-ring">
                        Tax breakdown and line total
                        <ChevronDown className="size-4 transition-transform group-open:rotate-180 motion-reduce:transition-none" aria-hidden="true" />
                      </summary>
                      <div className="grid grid-cols-2 gap-2.5 pb-3 @lg/review:grid-cols-3">
                        {lineFields.slice(5).map(([key, label]) => (
                          <LineField key={key} field={key} label={label} line={line} index={index} onChange={setLine} />
                        ))}
                      </div>
                    </details>
                  </article>
                ))}
              </div>
            </SectionPanel>
            <SectionPanel title="Tax and totals" description="Enter after-tax discounts as a positive amount. Round-off can be positive or negative. Leave unused adjustments blank.">
              <div className="grid gap-3 p-4 @md/review:grid-cols-2 @2xl/review:grid-cols-3">
                {taxFields.map(([key, label, confidenceKey]) => (
                  <Field key={key} field={key} label={label} value={form[key] ?? null} confidence={confidence[confidenceKey]} placeholder="0.00" onChange={(value) => set(key, value)} />
                ))}
              </div>
            </SectionPanel>
          </fieldset>
        </form>
        {canSave && (
          <div className="sticky bottom-0 z-10 mt-3 flex shrink-0 flex-wrap items-center justify-between gap-2 rounded-xl border bg-card px-3 py-2.5 shadow-sm">
            {error && <p role="alert" className="mr-auto text-xs text-destructive">{error}</p>}
            {saved && !error && <p role="status" className="basis-full text-xs text-success">Corrections saved.</p>}
            <Button type="submit" form={formId} variant="outline" disabled={saving}><Save />{saving ? "Saving..." : "Save corrections"}</Button>
            {actions}
          </div>
        )}
      </div>
    </ReviewBaseline.Provider>
  );
}
