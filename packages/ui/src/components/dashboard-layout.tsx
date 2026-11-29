import type { CSSProperties, ReactNode } from "react";
import { cn } from "../lib/utils";
import { SidebarInset, SidebarProvider } from "./sidebar";

// Adapted from shadcn/ui dashboard-01.
export function DashboardLayout({ sidebar, header, children, defaultOpen, className }: {
  sidebar: ReactNode;
  header: ReactNode;
  children: ReactNode;
  defaultOpen: boolean;
  className?: string;
}) {
  return (
    <SidebarProvider
      className={cn("font-[family-name:var(--workspace-font)]", className)}
      defaultOpen={defaultOpen}
      style={{ "--sidebar-width": "15rem", "--header-height": "calc(var(--spacing) * 12)" } as CSSProperties}
    >
      {sidebar}
      <SidebarInset className="min-w-0">
        {header}
        <div id="main-content" className="@container/main flex min-w-0 flex-1 flex-col px-4 py-5 sm:px-6 md:py-7 lg:px-8">
          {children}
        </div>
      </SidebarInset>
    </SidebarProvider>
  );
}
