import type { RegisterOptions } from "react-hook-form";
import {
  TOOL_DESCRIPTION_MAX,
  TOOL_NAME_MAX,
  type ToolCategory,
  type ToolCondition,
} from "@convex/helpers/toolFields";

export type ToolFormValues = {
  name: string;
  description: string;
  // "" until the user picks one on the new-tool form.
  category: ToolCategory | "";
  condition: ToolCondition;
};

// The same limits the server enforces in convex/tools.ts.
export const toolFieldRules = {
  name: {
    validate: (value) => value.trim().length > 0 || "Name is required.",
    maxLength: {
      value: TOOL_NAME_MAX,
      message: `Name must be at most ${TOOL_NAME_MAX} characters.`,
    },
  },
  description: {
    maxLength: {
      value: TOOL_DESCRIPTION_MAX,
      message: `Description must be at most ${TOOL_DESCRIPTION_MAX} characters.`,
    },
  },
  category: { required: "Pick a category." },
} satisfies {
  [K in keyof ToolFormValues]?: RegisterOptions<ToolFormValues, K>;
};
