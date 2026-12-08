import { BrandMark } from "@/components/brand-mark";
import { Card, CardContent, CardHeader } from "@ledgermind/ui/components/card";
import { ThemeToggle } from "@/components/theme-toggle";
import { LoginForm } from "@/features/auth/components/login-form";

export default function LoginPage() {
  return (
    <main className="flex min-h-svh flex-col bg-background">
      <header className="flex h-[3.25rem] shrink-0 items-center justify-between border-b bg-card px-4 sm:px-7">
        <div className="flex items-center gap-2.5 text-sm font-semibold tracking-tight">
          <BrandMark />
          LedgerMind AI
        </div>
        <ThemeToggle />
      </header>
      <div className="grid flex-1 place-items-center bg-linear-to-br from-accent/70 via-background to-background px-4 py-8 sm:px-6">
        <Card className="w-full max-w-md gap-0 overflow-hidden py-0 shadow-lg">
          <CardHeader className="border-b bg-accent/40 px-6 py-5">
            <h1 className="text-xl font-semibold tracking-tight">Sign in</h1>
          </CardHeader>
          <CardContent className="px-6 py-6">
            <LoginForm />
          </CardContent>
        </Card>
      </div>
    </main>
  );
}
