import type { ReactNode } from "react";

export function PageHeader({ title, description, action }: { title: string; description?: string; action?: ReactNode }) {
  return (
    <header className="flex flex-wrap items-center justify-between gap-x-6 gap-y-4 rounded-xl border border-border bg-linear-to-r from-card to-accent/60 px-4 py-4 sm:px-5">
      <div className="min-w-0">
        <h1 className="break-words text-2xl font-semibold leading-tight tracking-tight sm:text-[1.625rem]">{title}</h1>
        {description && <p className="mt-1.5 text-sm leading-5 text-muted-foreground">{description}</p>}
      </div>
      {action}
    </header>
  );
}
