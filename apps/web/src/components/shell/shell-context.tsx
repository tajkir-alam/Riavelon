"use client";

import { createContext, use } from "react";
import type { EmployeeProfile } from "@riavelon/core/domain";

export type ToolsStatus = "ready" | "missing";

export type ShellData = {
  user: { id: string; name: string; email: string };
  workspace: { id: string; name: string };
  workspaces: { id: string; name: string }[];
  role: "owner" | "admin" | "member";
  employee: EmployeeProfile;
  tools: ToolsStatus;
  counts: { review: number; inbox: number; active: number; waiting: number };
  working: number;
  /** Platform super admin: shows the link to /admin. */
  superAdmin: boolean;
  /** A super admin is signed in as this user. */
  impersonating: boolean;
};

const ShellContext = createContext<ShellData | null>(null);

export function ShellProvider({ value, children }: { value: ShellData; children: React.ReactNode }) {
  return <ShellContext value={value}>{children}</ShellContext>;
}

export function useShell() {
  const value = use(ShellContext);
  if (!value) throw new Error("useShell must be used inside ShellProvider");
  return value;
}
