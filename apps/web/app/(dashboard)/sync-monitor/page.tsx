import { redirect } from "next/navigation";
import { PageHeader } from "@ledgermind/ui/components/page-header";
import { requireCurrentUser } from "@/features/auth/api/require-current-user";
import { SyncMonitor } from "@/features/tally/components/sync-monitor";

export default async function SyncMonitorPage() {
  const user = await requireCurrentUser();
  if (user.role !== "ADMIN") redirect("/invoices");

  return (
    <div className="space-y-6">
      <PageHeader title="Sync Monitor" description="Track Tally postings and verify uncertain outcomes." />
      <SyncMonitor userId={user.id} />
    </div>
  );
}
