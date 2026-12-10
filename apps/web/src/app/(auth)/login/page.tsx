import type { Metadata } from "next";
import { AuthHeading } from "@/components/auth/auth-card";
import { LoginForm } from "@/components/auth/login-form";

export const metadata: Metadata = { title: "Sign in" };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const { next } = await searchParams;
  return (
    <>
      <AuthHeading eyebrow="Welcome back" title="Sign in to Riavelon" subtitle="Your employee kept working while you were away." />
      <LoginForm next={next} />
    </>
  );
}
