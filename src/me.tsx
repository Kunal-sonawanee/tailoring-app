// The logged-in user and shop, available to every screen.
import { createContext, useContext } from "react";
import type { Me } from "../shared/schemas";

export type MeCtx = { me: Me; reloadMe: () => Promise<void>; logout: () => Promise<void> };

export const MeContext = createContext<MeCtx | null>(null);

export function useMe(): MeCtx {
  const ctx = useContext(MeContext);
  if (!ctx) throw new Error("useMe outside MeContext");
  return ctx;
}
