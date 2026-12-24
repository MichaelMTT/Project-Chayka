import { create } from "zustand";

export type ClubLevel = "NHL" | "AHL";
export const useClubView = create<{ level: ClubLevel; selectLevel: (level: ClubLevel) => void }>((set) => ({
  level: "NHL",
  selectLevel: (level) => set({ level }),
}));
