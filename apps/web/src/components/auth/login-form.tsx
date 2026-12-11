"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { ArrowRight } from "lucide-react";
import { Button, Field, Input, PasswordInput } from "@/components/ui";
import { authClient } from "@/lib/auth-client";
import { FormError } from "./auth-card";

export function LoginForm({ next }: { next?: string }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    setPending(true);
    setError(null);
    const { error } = await authClient.signIn.email({ email: String(form.get("email")), password: String(form.get("password")) });
    if (error) {
      setPending(false);
      setError(error.status === 429 ? "Too many attempts. Wait a minute and try again." : error.code === "BANNED_USER" ? (error.message ?? "This account has been suspended.") : "That email and password don't match.");
      return;
    }
    router.replace(next && next.startsWith("/") && !next.startsWith("//") ? next : "/");
    router.refresh();
  }

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-4">
      <Field label="Email">
        <Input name="email" type="email" placeholder="you@company.com" autoComplete="email" required />
      </Field>
      <div className="flex flex-col gap-2">
        <Field label="Password">
          <PasswordInput name="password" placeholder="••••••••" autoComplete="current-password" required />
        </Field>
        <Link href="/forgot-password" className="self-end rounded text-[13px] text-fg-muted underline-offset-4 transition-colors outline-none hover:text-fg hover:underline focus-visible:text-fg focus-visible:underline">
          Forgot password?
        </Link>
      </div>
      <FormError message={error} />
      <Button type="submit" variant="primary" size="lg" loading={pending} className="mt-2 w-full">
        Sign in {!pending && <ArrowRight />}
      </Button>
      <p className="text-center text-[13px] text-fg-muted">
        New to Riavelon? <Link href="/signup" className="text-fg underline-offset-4 hover:underline">Create an account</Link>
      </p>
    </form>
  );
}
