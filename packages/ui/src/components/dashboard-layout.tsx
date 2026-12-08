import type { CSSProperties, ReactNode } from "react";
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
      className={className}
      defaultOpen={defaultOpen}
      style={{ "--sidebar-width": "14rem", "--header-height": "3.25rem" } as CSSProperties}
    >
      <a href="#main-content" className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-50 focus:rounded-md focus:bg-primary focus:px-3 focus:py-2 focus:text-primary-foreground">
        Skip to content
      </a>
      {sidebar}
      <SidebarInset className="min-w-0">
        {header}
        <div id="main-content" tabIndex={-1} className="@container/main mx-auto flex w-full min-w-0 max-w-[100rem] flex-1 flex-col px-4 py-5 outline-none sm:px-6 lg:px-7 lg:py-6">
          {children}
        </div>
      </SidebarInset>
    </SidebarProvider>
  );
}
