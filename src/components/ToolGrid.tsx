"use client";

import { type Preloaded, usePreloadedQuery } from "convex/react";
import type { api } from "@convex/_generated/api";
import ToolCard from "./ToolCard";

interface ToolGridProps {
  preloaded: Preloaded<typeof api.tools.listPublic>;
}

const ToolGrid = ({ preloaded }: ToolGridProps) => {
  const tools = usePreloadedQuery(preloaded);
  if (tools.length === 0) {
    return (
      <p className="card text-sm text-slate-500">
        No tools available right now. Be the first to lend one!
      </p>
    );
  }
  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {tools.map((tool) => (
        <ToolCard key={tool._id} tool={tool} />
      ))}
    </div>
  );
};

export default ToolGrid;
