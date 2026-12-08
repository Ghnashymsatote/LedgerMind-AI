import type { ReactNode } from "react";
import { cn } from "../lib/utils";

export function SectionPanel({ title, description, action, className, children }: {
  title: string;
  description?: string;
  action?: ReactNode;
  className?: string;
  children: ReactNode;
}) {
  return (
    <section className={cn("min-w-0 rounded-xl border bg-card text-card-foreground shadow-xs", className)}>
      <div className="flex min-h-12 flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b bg-accent/30 px-4 py-3">
        <div>
          <h2 className="text-base leading-5 font-semibold tracking-tight">{title}</h2>
          {description && <p className="mt-1 text-xs text-muted-foreground">{description}</p>}
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}
