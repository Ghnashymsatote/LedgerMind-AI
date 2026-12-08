import Link from "next/link";
import { BrandMark } from "@/components/brand-mark";

export default function Home() {
  return (
    <main className="mx-auto max-w-3xl px-6 py-16">
      <h1 className="flex items-center gap-3 text-3xl font-semibold tracking-tight"><BrandMark className="size-9" />LedgerMind AI</h1>
      <div className="mt-5 flex flex-wrap gap-3">
        <Link className="button" href="/dashboard">Open dashboard</Link>
        <Link className="button" href="/invoices">Open invoices</Link>
        <Link className="button button-secondary" href="/suppliers">Open suppliers</Link>
      </div>
    </main>
  );
}
