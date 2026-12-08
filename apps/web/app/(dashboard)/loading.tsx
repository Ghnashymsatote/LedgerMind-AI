import { BrandMark } from "@/components/brand-mark";

export default function DashboardLoading() {
  return (
    <div role="status" className="grid min-h-[50dvh] place-content-center justify-items-center gap-3">
      <div className="relative grid size-16 place-items-center">
        <span aria-hidden="true" className="absolute inset-0 rounded-full border-2 border-accent border-t-primary motion-safe:animate-spin" />
        <BrandMark className="size-9" />
      </div>
      <p className="text-sm font-medium text-muted-foreground">Loading workspace…</p>
    </div>
  );
}
