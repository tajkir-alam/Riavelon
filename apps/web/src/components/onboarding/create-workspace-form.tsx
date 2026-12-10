"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { ArrowRight } from "lucide-react";
import { FormError } from "@/components/auth/auth-card";
import { Button, Field, Input } from "@/components/ui";
import { authClient } from "@/lib/auth-client";

const slugify = (v: string) =>
  v.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40) || "workspace";

export function CreateWorkspaceForm() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) return;
    setPending(true);
    setError(null);
    const slug = `${slugify(name)}-${Math.random().toString(36).slice(2, 6)}`;
    const { data, error } = await authClient.organization.create({ name: name.trim(), slug });
    if (error || !data) {
      setPending(false);
      return setError(error?.message ?? "Could not create the workspace.");
    }
    await authClient.organization.setActive({ organizationId: data.id });
    router.replace("/onboarding");
    router.refresh();
  }

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-4">
      <Field label="Business or brand name">
        <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Bloom Coffee Co." autoFocus required maxLength={60} />
      </Field>
      <FormError message={error} />
      <Button type="submit" variant="primary" size="lg" loading={pending} className="w-full">
        Continue to Riavelon&apos;s interview {!pending && <ArrowRight />}
      </Button>
    </form>
  );
}
