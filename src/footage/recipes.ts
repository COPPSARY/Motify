import type { OnboardingVideoType } from "../api/onboarding";
import type { FootageFormat } from "./edit";

/**
 * The AI Video Editor's home: the kinds of video it cuts, and the recipes
 * under each. A recipe is a brief the AI reads well, the caption look that
 * suits it and, where it matters, the shape; picking one fills the composer,
 * which the person can still rewrite. Its title and line of copy live in the
 * i18n messages (home.recipes), keyed by its id.
 */

export type VideoType = OnboardingVideoType;

/** The video types in the order the home page offers them. */
export const VIDEO_TYPES: readonly VideoType[] = [
  "talking-head",
  "explainer",
  "product-demo",
  "launch",
  "vlog",
  "montage",
  "podcast",
  "ad",
];

/** What a recipe card's preview draws: a small live sketch of the look, never stand-in footage. */
export type RecipeLook =
  | "stack"
  | "studio"
  | "bold"
  | "paper"
  | "steps"
  | "screen"
  | "launch"
  | "vlog"
  | "montage"
  | "podcast"
  | "promo"
  | "clean"
  | "broll"
  | "kinetic";

export interface Recipe {
  readonly id: string;
  readonly type: VideoType;
  readonly look: RecipeLook;
  readonly brief: string;
  /** The caption look the start page offers (presets.ts CAPTION_LOOKS). */
  readonly captions: string;
  readonly format?: FootageFormat;
}

export const RECIPES: readonly Recipe[] = [
  {
    id: "stacked-talk",
    type: "talking-head",
    look: "stack",
    brief:
      "A talking-head video from my clips. Cut my pauses, mistakes and repeats so it moves fast, and punch in on the jump cuts. Stacked captions that stress the words that matter. Show what I talk about on screen where it helps, using my pictures first. Give the key numbers, steps or claims a motion graphic only where they land, and end on a clear call to action.",
    captions: "stack",
    format: "9:16",
  },
  {
    id: "studio-explainer",
    type: "talking-head",
    look: "studio",
    brief:
      "Cut it as a studio explainer, like a YouTube creator. On my key points, graphics and charts take the screen while I keep talking in a round bubble, and steps build as a checklist. Cut my pauses and mistakes; keep it moving.",
    captions: "stack",
  },
  {
    id: "bold-creator",
    type: "talking-head",
    look: "bold",
    brief:
      "A punchy short for TikTok and Reels: open on my strongest line, cut every pause, bold captions word by word, quick cutaways to what I mention, and swipe transitions between my points. End on a follow.",
    captions: "bold",
    format: "9:16",
  },
  {
    id: "clean-cut",
    type: "talking-head",
    look: "clean",
    brief:
      "Just clean up my take. Keep my best take of every line and cut the silences, ums, false starts and repeats, so it sounds like I said it once without stopping. Plain captions. No graphics, no effects, no music: only cuts, and a punch-in to hide the jump cuts.",
    captions: "clean",
  },
  {
    id: "broll-story",
    type: "talking-head",
    look: "broll",
    brief:
      "Cover what I say with B-roll. Whenever I name a place, a thing, a product or an action, cut away to my own clips or pictures of it while my voice keeps going, then come back to me for the next point. Keep me on screen for the opening line and the ending.",
    captions: "stack",
    format: "9:16",
  },
  {
    id: "paper-doc",
    type: "explainer",
    look: "paper",
    brief:
      "Make it a paper documentary in the Vox style. My talk narrates while my pictures and footage appear as prints on textured paper, with paper graphics for the key quotes, dates and numbers.",
    captions: "serif",
  },
  {
    id: "step-by-step",
    type: "explainer",
    look: "steps",
    brief:
      "An explainer that teaches one thing clearly. Cut my pauses. When I list steps or reasons, show them as a checklist that builds as I say each one, and give the one number or result that matters a motion graphic.",
    captions: "clean",
  },
  {
    id: "screen-walkthrough",
    type: "product-demo",
    look: "screen",
    brief:
      "A product demo from my screen recordings and talk. Keep my explanation tight, show the screen while I describe each feature, and give the three features that matter most a short motion graphic. End with where to try it.",
    captions: "box",
    format: "16:9",
  },
  {
    id: "kinetic-hook",
    type: "ad",
    look: "kinetic",
    brief:
      "Open with a kinetic-type hook: my strongest line slams on screen word by word in big type for the first two seconds, then the video starts. Cut fast, bold captions, show the product while I talk about it, and end on the offer and how to buy.",
    captions: "bold",
    format: "9:16",
  },
  {
    id: "launch-film",
    type: "launch",
    look: "launch",
    brief:
      "Introduce our new product in 30 seconds: the problem, the product in use, three key features, the price, and a call to action. Open on the strongest shot and move between sections with real transitions.",
    captions: "box",
  },
  {
    id: "day-in-life",
    type: "vlog",
    look: "vlog",
    brief:
      "A vlog from my clips: keep the moments with life in them, cut the dead air, light captions on what I say, music under the parts nobody talks in, and smooth transitions when the place or time changes.",
    captions: "minimal",
    format: "9:16",
  },
  {
    id: "beat-montage",
    type: "montage",
    look: "montage",
    brief:
      "A montage of my best shots cut to music: short shots, the strongest one first, cuts and swipes on the beat, no talking, and a closing card with our name.",
    captions: "clean",
  },
  {
    id: "podcast-clip",
    type: "podcast",
    look: "podcast",
    brief:
      "Find the single best 30 to 60 second moment in this podcast, one complete thought with a strong opening line, and cut it as a vertical clip with stacked captions. Cut the pauses and the crosstalk.",
    captions: "stack",
    format: "9:16",
  },
  {
    id: "shop-promo",
    type: "ad",
    look: "promo",
    brief:
      "A 30-second promotional video for my shop. Open with the best shot, keep any talking short, show the price, and end with how to order.",
    captions: "bold",
  },
];

/** The recipes for a video type first, then the rest, so every home has something to remix. */
export function recipesFor(type: VideoType | null | undefined): {
  mine: Recipe[];
  more: Recipe[];
} {
  const mine = type ? RECIPES.filter((recipe) => recipe.type === type) : [];
  return {
    mine,
    more: RECIPES.filter((recipe) => !mine.includes(recipe)),
  };
}

/** The format a video type is usually cut in, when its recipe does not say. */
export function typeFormat(type: VideoType | null | undefined): FootageFormat {
  return type === "product-demo" ? "16:9" : "9:16";
}

/** The caption look a video type starts with, before a recipe is picked. */
export function typeCaptions(type: VideoType | null | undefined): string {
  switch (type) {
    case "explainer":
    case "product-demo":
      return "clean";
    case "launch":
    case "ad":
      return "bold";
    case "vlog":
      return "minimal";
    default:
      return "stack";
  }
}

/** A type the person named on the welcome questions, or null for one this page does not know. */
export function videoTypeOf(value: unknown): VideoType | null {
  return typeof value === "string" &&
    (VIDEO_TYPES as readonly string[]).includes(value)
    ? (value as VideoType)
    : null;
}
