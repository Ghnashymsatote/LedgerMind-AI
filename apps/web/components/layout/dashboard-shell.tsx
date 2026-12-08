import type { ReactNode } from "react";
import { DashboardLayout } from "@ledgermind/ui/components/dashboard-layout";
import { AppHeader } from "@/components/layout/app-header";
import { AppSidebar } from "@/components/layout/app-sidebar";
import type { CurrentUser } from "@/features/auth/types/auth.types";

export function DashboardShell({ user, defaultOpen, children }: {
  user: CurrentUser;
  defaultOpen: boolean;
  children: ReactNode;
}) {
  return (
    <DashboardLayout defaultOpen={defaultOpen} sidebar={<AppSidebar user={user} />} header={<AppHeader />}>
      {children}
    </DashboardLayout>
  );
}
