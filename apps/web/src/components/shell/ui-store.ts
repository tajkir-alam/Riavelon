"use client";

import { create } from "zustand";
import type { AssignmentType } from "@riavelon/core/db/schema";

export type AssignPreset = { type?: AssignmentType; title?: string; instructions?: string };

type UiState = {
  paletteOpen: boolean;
  assignOpen: boolean;
  assignPreset: AssignPreset | null;
  mobileNavOpen: boolean;
  setPaletteOpen: (open: boolean) => void;
  setAssignOpen: (open: boolean) => void;
  openAssign: (preset?: AssignPreset) => void;
  setMobileNavOpen: (open: boolean) => void;
};

export const useUi = create<UiState>((set) => ({
  paletteOpen: false,
  assignOpen: false,
  assignPreset: null,
  mobileNavOpen: false,
  setPaletteOpen: (paletteOpen) => set({ paletteOpen }),
  setAssignOpen: (assignOpen) => set(assignOpen ? { assignOpen } : { assignOpen, assignPreset: null }),
  openAssign: (preset) => set({ assignOpen: true, assignPreset: preset ?? null }),
  setMobileNavOpen: (mobileNavOpen) => set({ mobileNavOpen }),
}));
