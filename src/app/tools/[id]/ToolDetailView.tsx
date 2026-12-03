"use client";

import { useMutation, useQuery } from "convex/react";
import Link from "next/link";
import { useForm, useWatch } from "react-hook-form";
import FieldError from "@/components/FieldError";
import StatusBadge from "@/components/StatusBadge";
import TrustedBadge from "@/components/TrustedBadge";
import {
  addDays,
  endOfDay,
  isoDateFromToday,
  startOfDay,
} from "@/helpers/dates";
import { errorMessage } from "@/helpers/errors";
import { api } from "@convex/_generated/api";
import type { Id } from "@convex/_generated/dataModel";
import { TOOL_CATEGORIES, TOOL_CONDITIONS } from "@convex/helpers/toolFields";

interface ToolDetailViewProps {
  id: string;
}

type BorrowFormValues = { startDate: string; dueDate: string };

const ToolDetailView = ({ id }: ToolDetailViewProps) => {
  const toolId = id as Id<"tools">;
  const tool = useQuery(api.tools.getById, { id });
  const requestBorrow = useMutation(api.borrowRequests.create);
  const {
    register,
    handleSubmit,
    getValues,
    setValue,
    setError,
    control,
    formState: { errors, isSubmitting, isSubmitSuccessful },
  } = useForm<BorrowFormValues>({
    defaultValues: {
      startDate: isoDateFromToday(0),
      dueDate: isoDateFromToday(7),
    },
  });
  const startDate = useWatch({ control, name: "startDate" });

  async function onSubmit({ startDate, dueDate }: BorrowFormValues) {
    try {
      await requestBorrow({
        toolId,
        startDate: startOfDay(startDate),
        dueDate: endOfDay(dueDate),
      });
    } catch (err) {
      setError("root.server", { message: errorMessage(err) });
    }
  }

  if (tool === undefined) return <p className="text-slate-500">Loading…</p>;
  if (tool === null) {
    return (
      <div className="card space-y-2">
        <p>This tool doesn&apos;t exist or was removed.</p>
        <Link href="/" className="text-emerald-700 underline">
          Back to all tools
        </Link>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <Link href="/" className="text-sm text-slate-500 hover:text-emerald-700">
        ← All tools
      </Link>
      <div className="card space-y-3 p-6">
        <div className="flex items-start justify-between gap-3">
          <h1 className="text-2xl font-bold">{tool.name}</h1>
          <StatusBadge status={tool.status} />
        </div>
        <p className="text-sm text-slate-500">
          {TOOL_CATEGORIES[tool.category]} · Condition:{" "}
          {TOOL_CONDITIONS[tool.condition]}
        </p>
        <p className="whitespace-pre-line text-slate-700">
          {tool.description || "No description."}
        </p>
        <div className="flex items-center gap-2 text-sm text-slate-500">
          <span>Lent by {tool.owner.name}</span>
          {tool.owner.isTrustedLender && <TrustedBadge />}
        </div>
      </div>

      {tool.viewer.isOwner ? (
        <p className="card text-sm text-slate-600">
          This is your tool. Manage it and its requests from your{" "}
          <Link href="/dashboard" className="text-emerald-700 underline">
            dashboard
          </Link>
          .
        </p>
      ) : tool.status !== "available" ? (
        <p className="card text-sm text-slate-600">
          This tool is currently on loan. Check back later.
        </p>
      ) : isSubmitSuccessful || tool.viewer.hasPendingRequest ? (
        <p className="card text-sm text-emerald-700">
          Request sent. {tool.owner.name} will be notified by email; track it on
          your{" "}
          <Link href="/dashboard" className="underline">
            dashboard
          </Link>
          .
        </p>
      ) : (
        <form
          onSubmit={handleSubmit(onSubmit)}
          className="card flex flex-wrap items-end gap-3"
          noValidate
        >
          <label className="space-y-1">
            <span className="block text-sm font-medium">From</span>
            <input
              type="date"
              className="input"
              min={isoDateFromToday(0)}
              max={isoDateFromToday(60)}
              aria-invalid={!!errors.startDate}
              {...register("startDate", {
                required: "Pick a start date.",
                onChange: (e) => {
                  const next: string = e.target.value;
                  if (next && getValues("dueDate") <= next) {
                    setValue("dueDate", addDays(next, 1));
                  }
                },
              })}
            />
          </label>
          <label className="space-y-1">
            <span className="block text-sm font-medium">Return by</span>
            <input
              type="date"
              className="input"
              min={startDate ? addDays(startDate, 1) : isoDateFromToday(1)}
              max={startDate ? addDays(startDate, 60) : isoDateFromToday(60)}
              aria-invalid={!!errors.dueDate}
              {...register("dueDate", {
                required: "Pick a return date.",
                validate: (dueDate, { startDate }) =>
                  !startDate ||
                  dueDate > startDate ||
                  "The return date must be after the start date.",
              })}
            />
          </label>
          <button
            type="submit"
            className="btn-primary py-2"
            disabled={isSubmitting}
          >
            {isSubmitting ? "Sending…" : "Request to borrow"}
          </button>
          <div className="w-full empty:hidden">
            <FieldError message={errors.startDate?.message} />
            <FieldError message={errors.dueDate?.message} />
            <FieldError message={errors.root?.server?.message} />
          </div>
        </form>
      )}
    </div>
  );
};

export default ToolDetailView;
