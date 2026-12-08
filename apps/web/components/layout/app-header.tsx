"use client";

import { usePathname } from "next/navigation";
import { ThemeToggle } from "@/components/theme-toggle";
import { Breadcrumb, BreadcrumbItem, BreadcrumbLink, BreadcrumbList, BreadcrumbPage, BreadcrumbSeparator } from "@ledgermind/ui/components/breadcrumb";
import { Separator } from "@ledgermind/ui/components/separator";
import { SidebarTrigger, useSidebar } from "@ledgermind/ui/components/sidebar";

function breadcrumbFor(pathname: string) {
  if (pathname === "/dashboard") return { current: "Overview" };
  if (pathname === "/sync-monitor") return { current: "Sync Monitor" };
  if (pathname === "/invoices/upload") return { parent: "Invoices", parentHref: "/invoices", current: "Upload" };
  if (/^\/invoices\/[^/]+$/.test(pathname)) return { parent: "Invoices", parentHref: "/invoices", current: "Invoice details" };
  if (pathname.startsWith("/suppliers")) return { current: "Suppliers" };
  if (pathname === "/settings") return { current: "Settings" };
  return { current: "Invoices" };
}

export function AppHeader() {
  const pathname = usePathname();
  const breadcrumb = breadcrumbFor(pathname);
  const { isMobile, open, openMobile } = useSidebar();

  return (
    <header className="sticky top-0 z-20 flex h-(--header-height) shrink-0 items-center border-b bg-card">
      <div className="mx-auto flex w-full max-w-[100rem] items-center gap-1 px-4 sm:px-6 lg:gap-2 lg:px-7">
        <SidebarTrigger className="-ml-1 text-muted-foreground" aria-expanded={isMobile ? openMobile : open} />
        <Separator orientation="vertical" className="mx-2 data-[orientation=vertical]:h-4" />
        <Breadcrumb className="min-w-0 flex-1">
          <BreadcrumbList className="flex-nowrap">
            {breadcrumb.parent && (
              <>
                <BreadcrumbItem className="hidden sm:inline-flex"><BreadcrumbLink href={breadcrumb.parentHref}>{breadcrumb.parent}</BreadcrumbLink></BreadcrumbItem>
                <BreadcrumbSeparator className="hidden sm:list-item" />
              </>
            )}
            <BreadcrumbItem className="min-w-0"><BreadcrumbPage className="truncate text-[13px] font-medium">{breadcrumb.current}</BreadcrumbPage></BreadcrumbItem>
          </BreadcrumbList>
        </Breadcrumb>
        <ThemeToggle />
      </div>
    </header>
  );
}
