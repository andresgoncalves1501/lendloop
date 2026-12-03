import { type Infer, v } from "convex/values";

// Shared by the Convex schema/functions and the UI (imported via @convex/helpers),
// so the allowed values and their labels live in one place.

export const TOOL_NAME_MAX = 80;
export const TOOL_DESCRIPTION_MAX = 1000;

export const TOOL_CATEGORIES = {
  power_tools: "Power tools",
  hand_tools: "Hand tools",
  garden: "Garden",
  kitchen: "Kitchen",
  camping: "Camping",
  cleaning: "Cleaning",
  other: "Other",
} as const;

export const TOOL_CONDITIONS = {
  new: "New",
  like_new: "Like new",
  good: "Good",
  fair: "Fair",
  worn: "Worn but works",
} as const;

export type ToolCategory = keyof typeof TOOL_CATEGORIES;
export type ToolCondition = keyof typeof TOOL_CONDITIONS;

export const categoryValidator = v.union(
  v.literal("power_tools"),
  v.literal("hand_tools"),
  v.literal("garden"),
  v.literal("kitchen"),
  v.literal("camping"),
  v.literal("cleaning"),
  v.literal("other"),
);

export const conditionValidator = v.union(
  v.literal("new"),
  v.literal("like_new"),
  v.literal("good"),
  v.literal("fair"),
  v.literal("worn"),
);

// Compile-time check that the validators and the label maps list the same keys.
type Same<A, B> = [A] extends [B] ? ([B] extends [A] ? true : never) : never;
const _categoriesMatch: Same<
  Infer<typeof categoryValidator>,
  ToolCategory
> = true;
const _conditionsMatch: Same<
  Infer<typeof conditionValidator>,
  ToolCondition
> = true;
void _categoriesMatch;
void _conditionsMatch;

export const CATEGORY_OPTIONS = Object.entries(TOOL_CATEGORIES) as [
  ToolCategory,
  string,
][];
export const CONDITION_OPTIONS = Object.entries(TOOL_CONDITIONS) as [
  ToolCondition,
  string,
][];
