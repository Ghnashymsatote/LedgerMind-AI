"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { Alert, AlertDescription } from "@ledgermind/ui/components/alert";
import { Button } from "@ledgermind/ui/components/button";
import { Input } from "@ledgermind/ui/components/input";
import { Label } from "@ledgermind/ui/components/label";
import { useHydrated } from "@/hooks/use-hydrated";
import { useLogin } from "../hooks/use-login";
import { loginSchema } from "../schemas/login.schema";
import type { LoginInput } from "../types/auth.types";

export function LoginForm() {
  const hydrated = useHydrated();
  const login = useLogin();
  const { register, handleSubmit, formState: { errors } } = useForm<LoginInput>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: "", password: "" },
  });
  const pending = login.isPending || login.isSuccess;
  return (
    <form className="space-y-4" method="post" noValidate aria-busy={pending} onSubmit={handleSubmit((values) => login.mutate(values))}>
      <div className="grid gap-2">
        <Label htmlFor="login-email">Email</Label>
        <Input id="login-email" type="email" autoComplete="username" maxLength={254} aria-invalid={!!errors.email}
          aria-describedby={errors.email ? "login-email-error" : undefined} disabled={!hydrated || pending} required {...register("email")} />
        {errors.email && <p role="alert" id="login-email-error" className="text-xs text-destructive">{errors.email.message}</p>}
      </div>
      <div className="grid gap-2">
        <Label htmlFor="login-password">Password</Label>
        <Input id="login-password" type="password" autoComplete="current-password" maxLength={128} aria-invalid={!!errors.password}
          aria-describedby={errors.password ? "login-password-error" : undefined} disabled={!hydrated || pending} required {...register("password")} />
        {errors.password && <p role="alert" id="login-password-error" className="text-xs text-destructive">{errors.password.message}</p>}
      </div>
      {login.error && <Alert variant="destructive"><AlertDescription>{login.error.message}</AlertDescription></Alert>}
      <Button className="w-full" type="submit" disabled={!hydrated || pending}>
        {pending ? "Signing in…" : "Sign in"}
      </Button>
    </form>
  );
}
