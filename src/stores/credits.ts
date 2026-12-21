import { readonly, writable } from "svelte/store";

import { fetchCreditSnapshot, type CreditEstimate } from "../api/credits";

export type CreditStatus = "idle" | "loading" | "ready" | "error";

const balance = writable<number | null>(null);
const status = writable<CreditStatus>("idle");
const charge = writable<number | null>(null);
const estimate = writable<CreditEstimate | null>(null);

/**
 * The signed-in user's balance as the server last reported it, or null until
 * it has. Readonly on purpose: it changes only when the server says so, either
 * because `refreshCredits` asked it or because a response carried the new
 * balance. The UI never computes it and no component sets it.
 */
export const creditBalance = readonly(balance);
export const creditStatus = readonly(status);
/**
 * What the latest request cost, in credits, for the line shown under its
 * reply. A request that ran more than one charged pass (a repair) adds them.
 */
export const lastCreditCharge = readonly(charge);
/**
 * What a request is expected to cost, so the composer can show it before the
 * user sends one. Null until the first refresh, and stays null on a
 * deployment that is not charging for requests.
 */
export const creditEstimate = readonly(estimate);

/**
 * Why the popup is up, so it can say what the credits were for: `cut` the
 * first AI cut of someone's clips, `edit` an AI change in the editor, and
 * `generate` anything else (a film, a storyboard).
 */
export type OutOfCreditsReason = "cut" | "edit" | "generate";

const outOfCredits = writable(false);
const outOfCreditsWhy = writable<OutOfCreditsReason>("generate");
/** True while the "you're out of credits" popup should be on screen. */
export const outOfCreditsPrompt = readonly(outOfCredits);
/** What the request the popup is about would have done. */
export const outOfCreditsReason = readonly(outOfCreditsWhy);

/** Opens the out-of-credits popup, after (or instead of) a request the account cannot pay for. */
export function promptOutOfCredits(
  reason: OutOfCreditsReason = "generate",
): void {
  outOfCreditsWhy.set(reason);
  outOfCredits.set(true);
}

/** Closes the out-of-credits popup. */
export function dismissOutOfCredits(): void {
  outOfCredits.set(false);
}

/** What one AI cut or AI edit of footage costs, in credits: a flat price during the beta. */
export const FOOTAGE_EDIT_CREDITS = 10;

/**
 * Whether the server would refuse a request from this balance. It takes any
 * account holding at least its minimum (`estimate.min`) and charges what is
 * left when that is under the price, so this asks the same question. Unknown
 * (null) is not short: the server decides, and says so with a 402. With no
 * estimate the deployment is not charging, so nothing is short either.
 */
export function cannotAfford(
  balance: number | null,
  estimate: Pick<CreditEstimate, "min"> | null,
): boolean {
  if (balance === null || estimate === null) return false;
  return balance < estimate.min || balance <= 0;
}

let request = 0;

/** Asks the server for the balance and its cost estimate. A newer call, or a sign-out, supersedes an older one. */
export async function refreshCredits(): Promise<void> {
  const current = ++request;
  status.set("loading");
  try {
    const snapshot = await fetchCreditSnapshot();
    if (current !== request) return;
    balance.set(snapshot.balance);
    estimate.set(snapshot.estimate);
    status.set("ready");
  } catch {
    if (current !== request) return;
    // Keep the last known balance: a failed refresh is not a reason to say 0.
    status.set("error");
  }
}

/**
 * Takes the balance a generation response reported, so the pill is right the
 * moment the answer arrives. Any refresh still in flight is older than this
 * response and is dropped.
 */
export function applyServerCharge(credits: {
  charged: number;
  remaining: number;
}): void {
  const valid = (value: number) => Number.isFinite(value) && value >= 0;
  if (!valid(credits.charged) || !valid(credits.remaining)) return;
  request += 1;
  balance.set(credits.remaining);
  status.set("ready");
  charge.update((total) => (total ?? 0) + credits.charged);
}

/** Forgets the last request's cost, before the next one starts. */
export function clearLastCharge(): void {
  charge.set(null);
}

/** Forgets the balance, so the next account never briefly sees the last one's. */
export function resetCredits(): void {
  request += 1;
  balance.set(null);
  status.set("idle");
  charge.set(null);
  estimate.set(null);
  outOfCredits.set(false);
}
