"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button, Field, Input, PasswordInput } from "@/components/ui";
import { authClient } from "@/lib/auth-client";
import { FormError, FormNotice } from "./auth-card";

export function ForgotPasswordForm() {
  const [sent, setSent] = useState(false);
  const [pending, setPending] = useState(false);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setPending(true);
    await authClient.requestPasswordReset({ email: String(new FormData(e.currentTarget).get("email")), redirectTo: "/reset-password" });
    setPending(false);
    setSent(true);
  }

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-4">
      <Field label="Email">
        <Input name="email" type="email" placeholder="you@company.com" required />
      </Field>
      <FormNotice message={sent ? "If that email has an account, a reset link is on its way." : null} />
      <Button type="submit" variant="primary" size="lg" loading={pending} className="w-full">Send reset link</Button>
      <Link href="/login" className="text-center text-[13px] text-fg-muted hover:text-fg">Back to sign in</Link>
    </form>
  );
}

export function ResetPasswordForm({ token }: { token?: string }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(token ? null : "This reset link is invalid or has expired.");
  const [pending, setPending] = useState(false);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const password = String(new FormData(e.currentTarget).get("password"));
    if (password.length < 8) return setError("Use at least 8 characters.");
    setPending(true);
    const { error } = await authClient.resetPassword({ newPassword: password, token: token ?? "" });
    setPending(false);
    if (error) return setError("This reset link is invalid or has expired.");
    router.replace("/login");
  }

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-4">
      <Field label="New password">
        <PasswordInput name="password" autoComplete="new-password" required />
      </Field>
      <FormError message={error} />
      <Button type="submit" variant="primary" size="lg" loading={pending} disabled={!token} className="w-full">Set new password</Button>
    </form>
  );
}
