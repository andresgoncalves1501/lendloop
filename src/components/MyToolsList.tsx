"use client";

import { useState } from "react";
import { useMutation } from "convex/react";
import Link from "next/link";
import { useForm } from "react-hook-form";
import FieldError from "@/components/FieldError";
import { errorMessage } from "@/helpers/errors";
import { type ToolFormValues, toolFieldRules } from "@/helpers/toolForm";
import { api } from "@convex/_generated/api";
import type { Doc } from "@convex/_generated/dataModel";
import {
  CATEGORY_OPTIONS,
  CONDITION_OPTIONS,
  TOOL_CATEGORIES,
  TOOL_CONDITIONS,
  TOOL_DESCRIPTION_MAX,
  TOOL_NAME_MAX,
} from "@convex/helpers/toolFields";
import StatusBadge from "./StatusBadge";

interface ToolRowProps {
  tool: Doc<"tools">;
}

interface MyToolsListProps {
  tools: Doc<"tools">[] | undefined;
}

const ToolRow = ({ tool }: ToolRowProps) => {
  const update = useMutation(api.tools.update);
  const remove = useMutation(api.tools.remove);
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const form = useForm<ToolFormValues>();
  const { errors, isSubmitting } = form.formState;

  function startEditing() {
    form.reset({
      name: tool.name,
      description: tool.description,
      category: tool.category,
      condition: tool.condition,
    });
    setError(null);
    setEditing(true);
  }

  async function save({ category, ...values }: ToolFormValues) {
    if (category === "") return;
    try {
      await update({ id: tool._id, ...values, category });
      setEditing(false);
    } catch (err) {
      form.setError("root.server", { message: errorMessage(err) });
    }
  }

  async function onDelete() {
    if (
      !window.confirm(
        `Delete "${tool.name}"? This also removes its request history.`,
      )
    ) {
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await remove({ id: tool._id });
    } catch (err) {
      setError(errorMessage(err));
      setBusy(false);
    }
  }

  return (
    <li className="space-y-2 p-3">
      {editing ? (
        <form
          className="space-y-2"
          onSubmit={form.handleSubmit(save)}
          noValidate
        >
          <input
            className="input"
            aria-label="Name"
            maxLength={TOOL_NAME_MAX}
            aria-invalid={!!errors.name}
            {...form.register("name", toolFieldRules.name)}
          />
          <FieldError message={errors.name?.message} />
          <div className="grid gap-2 sm:grid-cols-2">
            <select
              className="input"
              aria-label="Category"
              {...form.register("category", toolFieldRules.category)}
            >
              {CATEGORY_OPTIONS.map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
            <select
              className="input"
              aria-label="Condition"
              {...form.register("condition")}
            >
              {CONDITION_OPTIONS.map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </div>
          <textarea
            className="input"
            aria-label="Description"
            maxLength={TOOL_DESCRIPTION_MAX}
            aria-invalid={!!errors.description}
            {...form.register("description", toolFieldRules.description)}
          />
          <FieldError message={errors.description?.message} />
          <FieldError message={errors.root?.server?.message} />
          <div className="flex gap-2">
            <button
              type="submit"
              className="btn-primary"
              disabled={isSubmitting}
            >
              Save
            </button>
            <button
              type="button"
              className="btn-secondary"
              disabled={isSubmitting}
              onClick={() => setEditing(false)}
            >
              Cancel
            </button>
          </div>
        </form>
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <Link
              href={`/tools/${tool._id}`}
              className="font-medium hover:text-emerald-700"
            >
              {tool.name}
            </Link>
            <p className="truncate text-sm text-slate-500">
              {TOOL_CATEGORIES[tool.category]} ·{" "}
              {TOOL_CONDITIONS[tool.condition]}
              {tool.description && ` · ${tool.description}`}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <StatusBadge status={tool.status} />
            <button
              className="btn-secondary"
              disabled={busy}
              onClick={startEditing}
            >
              Edit
            </button>
            <button className="btn-danger" disabled={busy} onClick={onDelete}>
              Delete
            </button>
          </div>
        </div>
      )}
      <FieldError message={error ?? undefined} />
    </li>
  );
};

const MyToolsList = ({ tools }: MyToolsListProps) => {
  if (tools === undefined)
    return <p className="text-sm text-slate-500">Loading…</p>;
  if (tools.length === 0) {
    return (
      <p className="text-sm text-slate-500">
        You haven&apos;t listed any tools yet.{" "}
        <Link href="/tools/new" className="text-emerald-700 underline">
          Lend one
        </Link>
        .
      </p>
    );
  }
  return (
    <ul className="divide-y divide-slate-200 rounded-lg border border-slate-200 bg-white">
      {tools.map((tool) => (
        <ToolRow key={tool._id} tool={tool} />
      ))}
    </ul>
  );
};

export default MyToolsList;
