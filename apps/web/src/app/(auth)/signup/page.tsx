import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AuthHeading } from "@/components/auth/auth-card";
import { SignupForm } from "@/components/auth/signup-form";
import { getSession } from "@/server/session";

export const metadata: Metadata = { title: "Create your account" };

export default async function SignupPage({ searchParams }: { searchParams: Promise<{ next?: string; email?: string }> }) {
  if (await getSession()) redirect("/");
  const { next, email } = await searchParams;
  return (
    <>
      <AuthHeading eyebrow="Step 1 · Your account" title="Hire your first AI employee" subtitle="Takes about five minutes. Next, you'll brief Riavelon on your business." />
      <SignupForm next={next} email={email} />
    </>
  );
}
