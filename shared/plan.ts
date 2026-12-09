// Trial and subscription rules (spec: "Subscription and trial").
import { DAY_MS } from "./dates";

export const TRIAL_DAYS = 15;
/** The Home banner shows on days 12–15, i.e. when 4 or fewer days are left. */
export const TRIAL_BANNER_DAYS = 4;

export type Plan = "trial" | "active" | "locked";

export type PlanState = {
  plan: Plan;
  locked: boolean;
  /** Whole days until the trial or paid period ends (rounded up); null once locked. */
  daysLeft: number | null;
};

export function trialEndsAt(now: Date): string {
  return new Date(now.getTime() + TRIAL_DAYS * DAY_MS).toISOString();
}

/** Works out the effective plan. A trial past trial_ends_at, or a paid plan past paid_until, is locked. */
export function planState(
  shop: { plan: Plan; trialEndsAt: string; paidUntil: string | null },
  now: Date = new Date(),
): PlanState {
  const endsAt = shop.plan === "trial" ? shop.trialEndsAt : shop.plan === "active" ? shop.paidUntil : null;
  const msLeft = endsAt ? Date.parse(endsAt) - now.getTime() : 0;
  if (msLeft <= 0) return { plan: "locked", locked: true, daysLeft: null };
  return { plan: shop.plan, locked: false, daysLeft: Math.ceil(msLeft / DAY_MS) };
}
