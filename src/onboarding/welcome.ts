import type {
  OnboardingProfile,
  OnboardingRole,
  OnboardingSource,
  OnboardingVideoType,
} from "../api/onboarding";

/**
 * The welcome questions, asked one to a screen: where they heard about
 * Motify, what they do, and what they came to make today. The last answer
 * opens the AI Video Editor on that kind of video. Labels live in the i18n
 * messages (onboard.*), keyed by these ids.
 */

export type WelcomeStep = "source" | "role" | "make" | "start";
export const WELCOME_STEPS: readonly WelcomeStep[] = [
  "source",
  "role",
  "make",
  "start",
];

/**
 * How they want to start, asked last, so nobody is pushed into writing a
 * prompt: with their own footage, in an empty editor, or from a recipe.
 */
export type WelcomeStart = "footage" | "empty" | "recipe";
export const START_CHOICES: readonly WelcomeChoice<WelcomeStart>[] = [
  { id: "footage", icon: "upload" },
  { id: "empty", icon: "film" },
  { id: "recipe", icon: "grid" },
];

/** Lucide icon names; WelcomeFlow maps each to its component. */
export type WelcomeIcon =
  | "share"
  | "music"
  | "send"
  | "message"
  | "sparkles"
  | "users"
  | "search"
  | "help"
  | "rocket"
  | "megaphone"
  | "pen"
  | "grid"
  | "code"
  | "palette"
  | "cap"
  | "mic"
  | "lightbulb"
  | "monitor"
  | "camera"
  | "clapper"
  | "wave"
  | "upload"
  | "film";

export interface WelcomeChoice<Id extends string> {
  readonly id: Id;
  readonly icon: WelcomeIcon;
}

export const SOURCE_CHOICES: readonly WelcomeChoice<OnboardingSource>[] = [
  { id: "social", icon: "share" },
  { id: "tiktok", icon: "music" },
  { id: "telegram", icon: "send" },
  { id: "community", icon: "message" },
  { id: "ai-tools", icon: "sparkles" },
  { id: "friend", icon: "users" },
  { id: "google", icon: "search" },
  { id: "other", icon: "help" },
];

export const WELCOME_ROLES: readonly WelcomeChoice<OnboardingRole>[] = [
  { id: "founder", icon: "rocket" },
  { id: "marketer", icon: "megaphone" },
  { id: "creator", icon: "pen" },
  { id: "product", icon: "grid" },
  { id: "engineer", icon: "code" },
  { id: "designer", icon: "palette" },
  { id: "student", icon: "cap" },
  { id: "other", icon: "help" },
];

export const VIDEO_TYPE_CHOICES: readonly WelcomeChoice<OnboardingVideoType>[] =
  [
    { id: "talking-head", icon: "mic" },
    { id: "explainer", icon: "lightbulb" },
    { id: "product-demo", icon: "monitor" },
    { id: "launch", icon: "rocket" },
    { id: "vlog", icon: "camera" },
    { id: "montage", icon: "clapper" },
    { id: "podcast", icon: "wave" },
    { id: "ad", icon: "megaphone" },
    { id: "other", icon: "help" },
  ];

export interface WelcomeAnswers {
  source: OnboardingSource | null;
  role: OnboardingRole | null;
  videoType: OnboardingVideoType;
  /** How they want to start; null when they skipped past it. */
  start: WelcomeStart | null;
}

/** What goes on the account: the answers, with anything left blank left out. */
export function welcomeProfile(
  answers: WelcomeAnswers,
): Omit<OnboardingProfile, "planOfferShownAt"> {
  return {
    videoType: answers.videoType,
    ...(answers.role ? { role: answers.role } : {}),
    ...(answers.source ? { source: answers.source } : {}),
  };
}

/** Whether a step's answer is given, so Continue can be pressed. */
export function stepAnswered(
  step: WelcomeStep,
  answers: {
    source: OnboardingSource | null;
    role: OnboardingRole | null;
    videoType: OnboardingVideoType | null;
    start?: WelcomeStart | null;
  },
): boolean {
  if (step === "source") return answers.source !== null;
  if (step === "role") return answers.role !== null;
  if (step === "start") return (answers.start ?? null) !== null;
  return answers.videoType !== null;
}
