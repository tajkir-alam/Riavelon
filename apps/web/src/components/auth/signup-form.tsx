"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { ArrowRight } from "lucide-react";
import { Button, Field, Input, PasswordInput } from "@/components/ui";
import { authClient } from "@/lib/auth-client";
import { FormError } from "./auth-card";

export function SignupForm({ next, email: presetEmail }: { next?: string; email?: string }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const password = String(form.get("password"));
    if (password.length < 8) return setError("Use at least 8 characters for your password.");
    setPending(true);
    setError(null);
    const { error } = await authClient.signUp.email({
      name: String(form.get("name")).trim(),
      email: String(form.get("email")).trim().toLowerCase(),
      password,
    });
    if (error) {
      setPending(false);
      setError(error.code === "USER_ALREADY_EXISTS" || error.status === 422 ? "An account with this email already exists. Sign in instead." : (error.message ?? "Could not create your account."));
      return;
    }
    router.replace(next && next.startsWith("/") ? next : "/onboarding/workspace");
    router.refresh();
  }

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-4">
      <Field label="Your name">
        <Input name="name" placeholder="Alex Morgan" autoComplete="name" required />
      </Field>
      <Field label="Work email">
        <Input name="email" type="email" placeholder="you@company.com" autoComplete="email" defaultValue={presetEmail} required />
      </Field>
      <Field label="Password" hint="At least 8 characters.">
        <PasswordInput name="password" placeholder="••••••••" autoComplete="new-password" required />
      </Field>
      <FormError message={error} />
      <Button type="submit" variant="primary" size="lg" loading={pending} className="mt-2 w-full">
        Create account {!pending && <ArrowRight />}
      </Button>
      <p className="text-center text-[13px] text-fg-muted">
        Already have an account? <Link href={next ? `/login?next=${encodeURIComponent(next)}` : "/login"} className="text-fg underline-offset-4 hover:underline">Sign in</Link>
      </p>
    </form>
  );
}
