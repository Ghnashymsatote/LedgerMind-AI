import { redirect } from "next/navigation";
import { PageHeader } from "@ledgermind/ui/components/page-header";
import { requireCurrentUser } from "@/features/auth/api/require-current-user";
import { TallyConnection } from "@/features/tally/components/tally-connection";

export default async function SettingsPage() {
  const user = await requireCurrentUser();
  if (user.role !== "ADMIN") redirect("/invoices");

  return (
    <div className="space-y-6">
      <PageHeader title="Settings" description="Verify the TallyPrime connection and configured company." />
      <TallyConnection userId={user.id} />
    </div>
  );
}
