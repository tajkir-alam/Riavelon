import type { Metadata } from "next";
import { AuthHeading } from "@/components/auth/auth-card";
import { SignupForm } from "@/components/auth/signup-form";

export const metadata: Metadata = { title: "Create your account" };

export default async function SignupPage({ searchParams }: { searchParams: Promise<{ next?: string; email?: string }> }) {
  const { next, email } = await searchParams;
  return (
    <>
      <AuthHeading eyebrow="Step 1 · Your account" title="Hire your first AI employee" subtitle="Takes about five minutes. Next, you'll brief Riavelon on your business." />
      <SignupForm next={next} email={email} />
    </>
  );
}
