import { useSyncExternalStore } from "react";
import { create } from "zustand";

const key = "project-chayka-reduce-motion";
const system = matchMedia("(prefers-reduced-motion: reduce)");

function initialPreference() {
  try {
    return localStorage.getItem(key) === "on";
  } catch {
    return false;
  }
}

const applyPreference = (reduce: boolean) => {
  document.documentElement.toggleAttribute("data-reduce-motion", reduce);
};

export const useMotionPreference = create<{
  reduce: boolean;
  setReduce: (reduce: boolean) => void;
}>((set) => {
  const reduce = initialPreference();
  applyPreference(reduce);
  return {
    reduce,
    setReduce: (reduce) => {
      set({ reduce });
      applyPreference(reduce);
      try {
        localStorage.setItem(key, reduce ? "on" : "off");
      } catch {
        // Without storage the preference lasts until the game closes.
      }
    },
  };
});

function subscribeToSystem(listener: () => void) {
  system.addEventListener("change", listener);
  return () => system.removeEventListener("change", listener);
}

export function useReducedMotion() {
  const manual = useMotionPreference((s) => s.reduce);
  const systemReduced = useSyncExternalStore(subscribeToSystem, () => system.matches);
  return manual || systemReduced;
}
