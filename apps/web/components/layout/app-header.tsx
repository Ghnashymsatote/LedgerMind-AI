"use client";

import { usePathname } from "next/navigation";
import { ThemeToggle } from "@/components/theme-toggle";
import { Breadcrumb, BreadcrumbItem, BreadcrumbLink, BreadcrumbList, BreadcrumbPage, BreadcrumbSeparator } from "@ledgermind/ui/components/breadcrumb";
import { Separator } from "@ledgermind/ui/components/separator";
import { SidebarTrigger } from "@ledgermind/ui/components/sidebar";

function breadcrumbFor(pathname: string) {
  if (pathname === "/invoices/upload") return { parent: "Invoices", parentHref: "/invoices", current: "Upload" };
  if (/^\/invoices\/[^/]+$/.test(pathname)) return { parent: "Invoices", parentHref: "/invoices", current: "Invoice details" };
  if (pathname.startsWith("/suppliers")) return { current: "Suppliers" };
  return { current: "Invoices" };
}

export function AppHeader() {
  const pathname = usePathname();
  const breadcrumb = breadcrumbFor(pathname);

  return (
    <header className="sticky top-0 z-20 flex h-(--header-height) shrink-0 items-center border-b bg-background md:rounded-t-xl">
      <div className="flex w-full items-center gap-1 px-4 lg:gap-2 lg:px-6">
        <SidebarTrigger className="-ml-1" />
        <Separator orientation="vertical" className="mx-2 data-[orientation=vertical]:h-4" />
        <Breadcrumb className="min-w-0 flex-1">
          <BreadcrumbList className="flex-nowrap">
            {breadcrumb.parent && (
              <>
                <BreadcrumbItem className="hidden sm:inline-flex"><BreadcrumbLink href={breadcrumb.parentHref}>{breadcrumb.parent}</BreadcrumbLink></BreadcrumbItem>
                <BreadcrumbSeparator className="hidden sm:list-item" />
              </>
            )}
            <BreadcrumbItem className="min-w-0"><BreadcrumbPage className="truncate">{breadcrumb.current}</BreadcrumbPage></BreadcrumbItem>
          </BreadcrumbList>
        </Breadcrumb>
        <ThemeToggle />
      </div>
    </header>
  );
}
