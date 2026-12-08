import type { ReactNode } from "react";
import { ArrowUpRight } from "lucide-react";
import { Card } from "./card";
import { cn } from "../lib/utils";

const iconTones = {
  neutral: "bg-muted text-muted-foreground",
  success: "bg-success-muted text-success",
  warning: "bg-warning-muted text-warning-foreground",
};

export function MetricCard({ label, value, icon, detail, children, tone = "neutral" }: {
  label: string;
  value: string;
  icon: ReactNode;
  detail: string;
  children: ReactNode;
  tone?: keyof typeof iconTones;
}) {
  return (
    <Card className="relative min-w-0 gap-0 px-4 py-3.5 transition-colors focus-within:border-ring hover:border-input">
      <div className="flex items-center justify-between gap-2">
        <span className={cn("grid size-7 shrink-0 place-items-center rounded-md [&_svg]:size-4", iconTones[tone])} aria-hidden="true">{icon}</span>
        <ArrowUpRight aria-hidden="true" className="size-4 text-muted-foreground" />
      </div>
      <div className="mt-2.5 text-[13px] font-medium text-muted-foreground">{label}</div>
      <p className="mt-0.5 text-[1.75rem] leading-tight font-semibold tracking-tight tabular-nums">{value}</p>
      <p className="mt-1 text-xs text-muted-foreground">{detail}</p>
      {children}
    </Card>
  );
}
