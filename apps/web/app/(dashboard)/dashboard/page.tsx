import Link from "next/link";
import { ArrowRight, CircleAlert, ClipboardCheck, FileCheck2, FileText, Plus, Send } from "lucide-react";
import { Button } from "@ledgermind/ui/components/button";
import { MetricCard } from "@ledgermind/ui/components/metric-card";
import { PageHeader } from "@ledgermind/ui/components/page-header";
import { SectionPanel } from "@ledgermind/ui/components/section-panel";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@ledgermind/ui/components/table";
import { getOverview } from "@/features/dashboard/api/overview.service";
import type { InvoiceListItem } from "@/features/invoices/types/invoice.types";
import { requireCurrentUser } from "@/features/auth/api/require-current-user";
import { InvoiceStatusBadge } from "@/features/invoices/components/invoice-status-badge";
import { formatCount, formatDate, formatDateTime, formatMoney } from "@/lib/format";

const eventLabels: Record<string, string> = {
  UPLOADED: "Invoice uploaded", CORRECTED: "Corrections saved", APPROVED: "Invoice approved",
  REJECTED: "Invoice rejected", REOPENED: "Invoice reopened", TALLY_QUEUED: "Tally job queued",
  TALLY_PROCESSING: "Posting to Tally", TALLY_SUCCEEDED: "Posted to Tally", TALLY_FAILED: "Tally posting failed",
  TALLY_NEEDS_VERIFICATION: "Tally verification needed",
};

function PanelLink({ href, children }: { href: string; children: string }) {
  return <Button asChild variant="ghost" size="sm" className="-mr-2 text-xs text-muted-foreground">
    <Link href={href}>{children}<ArrowRight aria-hidden="true" /></Link>
  </Button>;
}

function CountLink({ href, label, count }: { href: string; label: string; count: number }) {
  return (
    <li>
      <Link href={href} className="flex items-center justify-between gap-3 px-4 py-2.5 text-[13px] transition-colors hover:bg-muted/50 focus-visible:outline-2 focus-visible:-outline-offset-2">
        <span>{label}</span>
        <span className="flex items-center gap-2 font-medium tabular-nums">
          {formatCount(count)}<ArrowRight aria-hidden="true" className="size-3.5 text-muted-foreground" />
        </span>
      </Link>
    </li>
  );
}

function RecentInvoices({ invoices }: { invoices: InvoiceListItem[] }) {
  return (
    <SectionPanel title="Recent invoices" action={<PanelLink href="/invoices">View invoices</PanelLink>}>
      {invoices.length ? (
        <Table aria-label="Recent invoices" className="table-fixed">
          <TableHeader>
            <TableRow>
              <TableHead scope="col">Document</TableHead>
              <TableHead scope="col" className="hidden w-24 md:table-cell">Uploaded</TableHead>
              <TableHead scope="col" className="w-28 text-right sm:w-36">Amount</TableHead>
              <TableHead scope="col" className="hidden w-36 lg:table-cell">Status</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {invoices.map((invoice) => {
              const status = <InvoiceStatusBadge status={invoice.status} />;
              const amount = invoice.invoiceTotal != null
                ? formatMoney(invoice.invoiceTotal, invoice.currency)
                : null;
              return (
                <TableRow key={invoice.id}>
                  <TableCell>
                    <div className="flex min-w-0 items-start gap-2.5">
                      <FileText aria-hidden="true" className="mt-0.5 hidden size-4 shrink-0 text-muted-foreground sm:block" />
                      <div className="min-w-0 space-y-0.5">
                        <Link href={`/invoices/${invoice.id}`} className="block truncate text-[13px] font-medium hover:underline" title={invoice.fileName}>{invoice.fileName}</Link>
                        <p className="truncate text-xs text-muted-foreground">{invoice.supplier.name}</p>
                        <div className="pt-1 lg:hidden">{status}</div>
                      </div>
                    </div>
                  </TableCell>
                  <TableCell className="hidden text-xs text-muted-foreground tabular-nums md:table-cell">
                    <time dateTime={invoice.uploadedAt}>{formatDate(invoice.uploadedAt)}</time>
                  </TableCell>
                  <TableCell className="text-right text-xs font-medium tabular-nums sm:text-[13px]">
                    {amount
                      ? <span className="block truncate" title={amount}>{amount}</span>
                      : <span className="text-muted-foreground" aria-label="Amount unavailable">—</span>}
                  </TableCell>
                  <TableCell className="hidden lg:table-cell">{status}</TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      ) : <p className="px-4 py-5 text-sm text-muted-foreground">Upload an invoice to see it here.</p>}
    </SectionPanel>
  );
}

export default async function DashboardPage() {
  await requireCurrentUser();
  const data = await getOverview();
  const cards = [
    { label: "Needs review", count: data.needsReview, detail: "Ready for a review decision", href: "/invoices?status=NEEDS_REVIEW", Icon: ClipboardCheck, tone: data.needsReview ? "warning" : "neutral" },
    { label: "Approved", count: data.approved, detail: "Includes invoices already posted", href: "/invoices?status=APPROVED", Icon: FileCheck2, tone: "success" },
    ...(data.tally ? [
      { label: "Posted to Tally", count: data.tally.posted, detail: "Vouchers confirmed", href: "/sync-monitor?status=SUCCEEDED", Icon: Send, tone: "success" },
      { label: "Tally needs attention", count: data.tally.attention, detail: "Failed or needs verification", href: "/sync-monitor?status=ATTENTION", Icon: CircleAlert, tone: data.tally.attention ? "warning" : "neutral" },
    ] as const : []),
  ] as const;
  const stages = [
    { label: "Uploaded", count: data.uploaded, tone: "bg-muted-foreground" },
    { label: "Extracting", count: data.processing, tone: "bg-primary" },
    { label: "Needs review", count: data.needsReview, tone: "bg-warning" },
    { label: "Approved", count: data.approved, tone: "bg-success" },
    { label: "Rejected", count: data.rejected, tone: "bg-destructive" },
    { label: "Extraction failed", count: data.extractionFailed, tone: "bg-destructive" },
  ];

  return (
    <div className="space-y-4 sm:space-y-5">
      <PageHeader title="Dashboard" description="Track invoices from intake to reconciliation." action={
        <Button asChild><Link href="/invoices/upload"><Plus aria-hidden="true" />Upload invoice</Link></Button>
      } />
      <div className={`grid grid-cols-2 gap-2.5 sm:gap-3 ${data.tally ? "xl:grid-cols-4" : ""}`}>
        {cards.map(({ label, count, detail, href, Icon, tone }) => (
          <MetricCard key={label} label={label} value={formatCount(count)} detail={detail} icon={<Icon />} tone={tone}>
            <Link href={href} aria-label={`${label}, ${formatCount(count)}`}
              className="absolute inset-0 rounded-lg focus-visible:outline-2 focus-visible:outline-ring focus-visible:-outline-offset-2" />
          </MetricCard>
        ))}
      </div>
      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)]">
        <SectionPanel title="Invoice processing" description="Current workflow stages" action={<PanelLink href="/invoices">All invoices</PanelLink>}>
          <div className="px-4 py-4">
            <p className="text-[13px] text-muted-foreground"><span className="font-semibold text-foreground tabular-nums">{formatCount(data.total)}</span> total invoices</p>
            <dl className="mt-3.5 space-y-2.5">
              {stages.map(({ label, count, tone }) => (
                <div key={label} className="grid grid-cols-[7.2rem_minmax(0,1fr)_2.5rem] items-center gap-2 sm:grid-cols-[8rem_minmax(0,1fr)_3rem] sm:gap-3">
                  <dt className="text-xs text-muted-foreground sm:text-[13px]">{label}</dt>
                  <div aria-hidden="true" className="h-1.5 overflow-hidden rounded-full bg-muted">
                    <div className={`h-full rounded-full ${tone}`} style={{ width: `${data.total ? Math.min(100, count / data.total * 100) : 0}%` }} />
                  </div>
                  <dd className="text-right text-[13px] font-medium tabular-nums">{formatCount(count)}</dd>
                </div>
              ))}
            </dl>
          </div>
        </SectionPanel>
        <div className="grid gap-4">
          {data.tally && (
            <SectionPanel title="Tally synchronization" action={<PanelLink href="/sync-monitor">Sync Monitor</PanelLink>}>
              <ul className="divide-y">
                <CountLink href="/sync-monitor?status=SUCCEEDED" label="Posted vouchers" count={data.tally.posted} />
                <CountLink href="/sync-monitor?status=ATTENTION" label="Failed or needs verification" count={data.tally.attention} />
              </ul>
            </SectionPanel>
          )}
          <SectionPanel title="Needs attention">
            <ul className="divide-y">
              <CountLink href="/invoices?status=NEEDS_REVIEW" label="Invoices awaiting review" count={data.needsReview} />
              <CountLink href="/invoices?status=EXTRACTION_FAILED" label="Extraction failures" count={data.extractionFailed} />
            </ul>
          </SectionPanel>
        </div>
      </div>
      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)]">
        <RecentInvoices invoices={data.recentInvoices} />
        <SectionPanel title="Recent activity" description="Times shown in IST">
          {data.recentActivity.length ? (
            <ul className="divide-y">
              {data.recentActivity.map((activity) => (
                <li key={activity.id} className="flex flex-wrap items-start justify-between gap-x-3 gap-y-1 px-4 py-2.5">
                  <div className="min-w-0 flex-1">
                    <p className="text-[13px] font-medium">{eventLabels[activity.event] ?? activity.event}</p>
                    <Link href={`/invoices/${activity.invoiceId}`} className="block truncate text-xs text-muted-foreground hover:underline" title={activity.fileName}>{activity.fileName}</Link>
                  </div>
                  <time dateTime={activity.at} className="shrink-0 text-xs text-muted-foreground tabular-nums">{formatDateTime(activity.at)}</time>
                </li>
              ))}
            </ul>
          ) : <p className="px-4 py-5 text-sm text-muted-foreground">No invoice activity yet.</p>}
        </SectionPanel>
      </div>
    </div>
  );
}
