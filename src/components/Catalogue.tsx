"use client";

import { useState } from "react";
import { useConvexAuth, useQuery } from "convex/react";
import { api } from "@convex/_generated/api";
import {
  CATEGORY_OPTIONS,
  type ToolCategory,
} from "@convex/helpers/toolFields";
import ToolCard from "./ToolCard";

const Catalogue = () => {
  const { isAuthenticated } = useConvexAuth();
  const [category, setCategory] = useState<ToolCategory | undefined>(undefined);
  // Wait for Convex to have the Clerk token, otherwise the query answers null.
  const tools = useQuery(
    api.tools.browse,
    isAuthenticated ? { category } : "skip",
  );

  const chip = (active: boolean) =>
    `rounded-full border px-3 py-1 text-sm transition-colors ${
      active
        ? "border-emerald-600 bg-emerald-600 text-white"
        : "border-slate-300 bg-white text-slate-700 hover:border-emerald-600"
    }`;

  return (
    <div className="space-y-4">
      <div
        className="flex flex-wrap gap-2"
        role="group"
        aria-label="Filter by category"
      >
        <button
          type="button"
          className={chip(category === undefined)}
          aria-pressed={category === undefined}
          onClick={() => setCategory(undefined)}
        >
          All
        </button>
        {CATEGORY_OPTIONS.map(([value, label]) => (
          <button
            key={value}
            type="button"
            className={chip(category === value)}
            aria-pressed={category === value}
            onClick={() => setCategory(value)}
          >
            {label}
          </button>
        ))}
      </div>

      {tools == null ? (
        <p className="text-sm text-slate-500">Loading…</p>
      ) : tools.length === 0 ? (
        <p className="card text-sm text-slate-500">
          {category
            ? "No tools in this category yet."
            : "No tools listed yet. Be the first to lend one!"}
        </p>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {tools.map((tool) => (
            <ToolCard key={tool._id} tool={tool} />
          ))}
        </div>
      )}
    </div>
  );
};

export default Catalogue;
