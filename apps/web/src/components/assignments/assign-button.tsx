"use client";

import { Plus } from "lucide-react";
import type { AssignPreset } from "@/components/shell/ui-store";
import { useUi } from "@/components/shell/ui-store";
import { Button, type ButtonProps } from "@/components/ui";

export function AssignButton({ preset, children, ...props }: ButtonProps & { preset?: AssignPreset }) {
  const openAssign = useUi((s) => s.openAssign);
  return (
    <Button variant="primary" onClick={() => openAssign(preset)} {...props}>
      {children ?? (
        <>
          <Plus />
          Assign work
        </>
      )}
    </Button>
  );
}
