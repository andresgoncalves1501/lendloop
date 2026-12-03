"use client";

import { useConvexAuth, useMutation } from "convex/react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import FieldError from "@/components/FieldError";
import { errorMessage } from "@/helpers/errors";
import { type ToolFormValues, toolFieldRules } from "@/helpers/toolForm";
import { api } from "@convex/_generated/api";
import {
  CATEGORY_OPTIONS,
  CONDITION_OPTIONS,
  TOOL_DESCRIPTION_MAX,
  TOOL_NAME_MAX,
} from "@convex/helpers/toolFields";

const NewToolView = () => {
  const router = useRouter();
  const create = useMutation(api.tools.create);
  // Right after page load, Convex may not have the Clerk token yet, and the
  // mutation would fail with "You must be signed in". Wait for it.
  const { isAuthenticated } = useConvexAuth();
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting, isSubmitSuccessful },
  } = useForm<ToolFormValues>({
    defaultValues: {
      name: "",
      description: "",
      category: "",
      condition: "good",
    },
  });

  async function onSubmit({ category, ...values }: ToolFormValues) {
    if (category === "") return;
    try {
      const id = await create({ ...values, category });
      router.push(`/tools/${id}`);
    } catch (err) {
      setError("root.server", { message: errorMessage(err) });
    }
  }

  return (
    <div className="mx-auto max-w-lg space-y-4">
      <h1 className="text-2xl font-bold">Lend a tool</h1>
      <form
        onSubmit={handleSubmit(onSubmit)}
        className="card space-y-4"
        noValidate
      >
        <label className="block space-y-1">
          <span className="text-sm font-medium">Name</span>
          <input
            className="input"
            maxLength={TOOL_NAME_MAX}
            placeholder="Cordless drill"
            aria-invalid={!!errors.name}
            {...register("name", toolFieldRules.name)}
          />
          <FieldError message={errors.name?.message} />
        </label>
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="block space-y-1">
            <span className="text-sm font-medium">Category</span>
            <select
              className="input"
              aria-invalid={!!errors.category}
              {...register("category", toolFieldRules.category)}
            >
              <option value="" disabled>
                Choose…
              </option>
              {CATEGORY_OPTIONS.map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
            <FieldError message={errors.category?.message} />
          </label>
          <label className="block space-y-1">
            <span className="text-sm font-medium">Condition</span>
            <select className="input" {...register("condition")}>
              {CONDITION_OPTIONS.map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </label>
        </div>
        <label className="block space-y-1">
          <span className="text-sm font-medium">Description</span>
          <textarea
            className="input min-h-28"
            maxLength={TOOL_DESCRIPTION_MAX}
            placeholder="Accessories included, pickup notes…"
            aria-invalid={!!errors.description}
            {...register("description", toolFieldRules.description)}
          />
          <FieldError message={errors.description?.message} />
        </label>
        <FieldError message={errors.root?.server?.message} />
        <button
          type="submit"
          className="btn-primary w-full py-2"
          // Stays disabled after success while the router navigates away.
          disabled={!isAuthenticated || isSubmitting || isSubmitSuccessful}
        >
          {isSubmitting || isSubmitSuccessful ? "Saving…" : "List tool"}
        </button>
      </form>
    </div>
  );
};

export default NewToolView;
