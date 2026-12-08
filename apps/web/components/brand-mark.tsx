import { cn } from "@ledgermind/ui/lib/utils";

export function BrandMark({ className }: { className?: string }) {
  return (
    <span aria-hidden="true" className={cn("relative inline-block size-7 shrink-0 rounded-[28%] bg-primary text-primary-foreground", className)}>
      <span className="absolute inset-[24%] rounded-[18%] rounded-tr-none border-[0.09em] border-current" />
      <span className="absolute left-[38%] top-[42%] h-[7%] w-[24%] rounded-full bg-current" />
      <span className="absolute left-[38%] top-[57%] h-[7%] w-[15%] rounded-full bg-current" />
      <span className="absolute right-[16%] top-[16%] size-[19%] rounded-full bg-current ring-2 ring-primary" />
    </span>
  );
}
