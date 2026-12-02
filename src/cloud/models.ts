/**
 * The two models people can pick: Free, which every plan has, and Pro, which
 * comes with a paid plan. The backend decides which model each one runs on
 * (packages/ai/agent/model-choices.ts reads `flash` as the free model and
 * `pro` as the paid plans' model), so the editor never names one.
 */
export type GenerationModel = "flash" | "pro";

export interface ModelOption {
  value: GenerationModel;
  name: string;
  description: string;
  /** Needs a paid plan. */
  paid: boolean;
}

/** The free plan's model; every plan has it. */
export const FREE_MODEL: GenerationModel = "flash";

/** A subscriber's model until they pick another. */
export const PAID_DEFAULT_MODEL: GenerationModel = "pro";

export const MODEL_OPTIONS: readonly ModelOption[] = [
  {
    value: "flash",
    name: "Free",
    description: "Fast and capable",
    paid: false,
  },
  {
    value: "pro",
    name: "Pro",
    description: "Our most capable model",
    paid: true,
  },
];

export function modelOption(value: GenerationModel): ModelOption {
  return (
    MODEL_OPTIONS.find((option) => option.value === value) ??
    (MODEL_OPTIONS[0] as ModelOption)
  );
}

/** Where the editor keeps a subscriber's pick between visits. */
export const PICKED_MODEL_KEY = "motify:model";

/**
 * The model a subscriber picked on an earlier visit; Pro when they picked
 * none, or picked one of the named models that are no longer offered.
 */
export function readPickedModel(): GenerationModel {
  try {
    const stored = localStorage.getItem(PICKED_MODEL_KEY);
    return (
      MODEL_OPTIONS.find((option) => option.value === stored)?.value ??
      PAID_DEFAULT_MODEL
    );
  } catch {
    return PAID_DEFAULT_MODEL;
  }
}
