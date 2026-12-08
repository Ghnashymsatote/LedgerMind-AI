import type { ReactNode } from "react";
import { cn } from "../lib/utils";
import { Badge } from "./badge";

const tones = {
  neutral: "border-transparent bg-muted text-muted-foreground",
  active: "border-transparent bg-accent text-accent-foreground",
  success: "border-transparent bg-success-muted text-success",
  warning: "border-transparent bg-warning-muted text-warning-foreground",
  danger: "border-transparent bg-destructive-muted text-destructive",
};

export function StatusBadge({ tone = "neutral", children }: { tone?: keyof typeof tones; children: ReactNode }) {
  return (
    <Badge variant="outline" className={cn("gap-1.5 rounded-md px-2 py-0.5 text-[11px]", tones[tone])}>
      <span aria-hidden="true" className="size-1.5 shrink-0 rounded-full bg-current" />
      {children}
    </Badge>
  );
}
