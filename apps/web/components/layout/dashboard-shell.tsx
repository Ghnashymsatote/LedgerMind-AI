import { GeistSans } from "geist/font/sans";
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
    <DashboardLayout className={GeistSans.variable} defaultOpen={defaultOpen} sidebar={<AppSidebar user={user} />} header={<AppHeader />}>
      {children}
    </DashboardLayout>
  );
}
