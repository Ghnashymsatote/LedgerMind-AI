"use client";

import { FileText, LayoutDashboard, ListChecks, Settings, Users } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { AccountMenu } from "@/components/layout/account-menu";
import { BrandMark } from "@/components/brand-mark";
import { Sidebar, SidebarContent, SidebarFooter, SidebarGroup, SidebarGroupContent, SidebarGroupLabel, SidebarHeader, SidebarMenu, SidebarMenuButton, SidebarMenuItem, useSidebar } from "@ledgermind/ui/components/sidebar";
import type { CurrentUser } from "@/features/auth/types/auth.types";

const navigation = [
  { href: "/dashboard", label: "Overview", icon: LayoutDashboard },
  { href: "/invoices", label: "Invoices", icon: FileText },
  { href: "/suppliers", label: "Suppliers", icon: Users },
];
const administration = [
  { href: "/sync-monitor", label: "Sync Monitor", icon: ListChecks },
  { href: "/settings", label: "Settings", icon: Settings },
];

export function AppSidebar({ user }: { user: CurrentUser }) {
  const pathname = usePathname();
  const { setOpenMobile } = useSidebar();
  const groups = [
    { title: "Workspace", links: navigation },
    ...(user.role === "ADMIN" ? [{ title: "Administration", links: administration }] : []),
  ];

  return (
    <Sidebar collapsible="icon">
      <SidebarHeader className="flex h-(--header-height) shrink-0 justify-center border-b border-sidebar-border px-3 group-data-[collapsible=icon]:px-2">
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton asChild className="h-9 gap-2.5 rounded-lg px-1.5 group-data-[collapsible=icon]:justify-center group-data-[collapsible=icon]:p-0" tooltip="LedgerMind AI">
              <Link href="/dashboard" aria-label="LedgerMind AI" onClick={() => setOpenMobile(false)}>
                <BrandMark />
                <span className="truncate text-sm font-semibold tracking-tight group-data-[collapsible=icon]:hidden">LedgerMind AI</span>
              </Link>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarHeader>
      <SidebarContent className="pt-3">
        <nav aria-label="Dashboard">
          {groups.map(({ title, links }) => <SidebarGroup key={title} className="p-2.5 pt-1.5 group-data-[collapsible=icon]:px-2">
            <SidebarGroupLabel className="h-7 px-2.5 text-[10px] font-semibold tracking-wider text-sidebar-muted uppercase">{title}</SidebarGroupLabel>
            <SidebarGroupContent>
              <SidebarMenu>
                {links.map(({ href, label, icon: Icon }) => {
                  const active = pathname === href || pathname.startsWith(`${href}/`);
                  return (
                    <SidebarMenuItem key={href}>
                      <SidebarMenuButton asChild isActive={active} tooltip={label}
                        className="relative h-10 gap-2.5 rounded-lg px-2.5 text-[13px] text-sidebar-muted transition-colors data-[active=true]:font-semibold data-[active=true]:text-sidebar-accent-foreground data-[active=true]:ring-0 data-[active=true]:before:absolute data-[active=true]:before:inset-y-2.5 data-[active=true]:before:left-0 data-[active=true]:before:w-0.5 data-[active=true]:before:rounded-full data-[active=true]:before:bg-sidebar-primary group-data-[collapsible=icon]:gap-0 group-data-[collapsible=icon]:p-2">
                        <Link href={href} aria-label={label} aria-current={active ? "page" : undefined} onClick={() => setOpenMobile(false)}>
                          <Icon aria-hidden="true" /><span className="group-data-[collapsible=icon]:hidden">{label}</span>
                        </Link>
                      </SidebarMenuButton>
                    </SidebarMenuItem>
                  );
                })}
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>)}
        </nav>
      </SidebarContent>
      <SidebarFooter className="border-t border-sidebar-border px-2.5 py-2 group-data-[collapsible=icon]:px-2"><AccountMenu user={user} /></SidebarFooter>
    </Sidebar>
  );
}
