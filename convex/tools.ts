import { ConvexError, v } from "convex/values";
import type { Doc, Id } from "./_generated/dataModel";
import { type QueryCtx, mutation, query } from "./_generated/server";
import {
  findUserByClerkId,
  getCurrentUser,
  getOrCreateUser,
  requireAdmin,
} from "./helpers/auth";
import {
  TOOL_DESCRIPTION_MAX,
  TOOL_NAME_MAX,
  categoryValidator,
  conditionValidator,
} from "./helpers/toolFields";

function validateFields(name: string, description: string) {
  const cleanName = name.trim();
  const cleanDescription = description.trim();
  if (cleanName.length === 0) throw new ConvexError("Name is required.");
  if (cleanName.length > TOOL_NAME_MAX) {
    throw new ConvexError(`Name must be at most ${TOOL_NAME_MAX} characters.`);
  }
  if (cleanDescription.length > TOOL_DESCRIPTION_MAX) {
    throw new ConvexError(
      `Description must be at most ${TOOL_DESCRIPTION_MAX} characters.`,
    );
  }
  return { name: cleanName, description: cleanDescription };
}

export type PublicOwner = { name: string; isTrustedLender: boolean };

/** Owner fields that are safe to show publicly (no email). */
async function publicOwner(
  ctx: QueryCtx,
  ownerId: string,
): Promise<PublicOwner> {
  const owner = await findUserByClerkId(ctx, ownerId);
  return {
    name: owner?.name ?? "Unknown neighbor",
    isTrustedLender: owner?.isTrustedLender ?? false,
  };
}

async function withOwners(ctx: QueryCtx, tools: Doc<"tools">[]) {
  return await Promise.all(
    tools.map(async (tool) => ({
      ...tool,
      owner: await publicOwner(ctx, tool.ownerId),
    })),
  );
}

async function loadEditableTool(
  ctx: QueryCtx,
  id: Id<"tools">,
  user: Doc<"users">,
): Promise<Doc<"tools">> {
  const tool = await ctx.db.get(id);
  if (!tool) throw new ConvexError("Tool not found.");
  if (tool.ownerId !== user.clerkId && user.role !== "admin") {
    throw new ConvexError("You can only manage your own tools.");
  }
  return tool;
}

/**
 * Public (no auth): tools that can currently be borrowed. Returns only what
 * the signed-out landing page shows (name and category). Description,
 * condition and anything about the owner stay behind sign-in.
 */
export const listPublic = query({
  args: {},
  handler: async (ctx) => {
    const tools = await ctx.db
      .query("tools")
      .withIndex("by_status", (q) => q.eq("status", "available"))
      .order("desc")
      .collect();
    return tools.map(({ _id, name, category }) => ({ _id, name, category }));
  },
});

/**
 * Signed-in catalogue: every tool with its availability, optionally filtered
 * by category. Available tools come first, newest first within each group.
 * Returns null to signed-out callers.
 */
export const browse = query({
  args: { category: v.optional(categoryValidator) },
  handler: async (ctx, { category }) => {
    if (!(await ctx.auth.getUserIdentity())) return null;
    const tools = category
      ? await ctx.db
          .query("tools")
          .withIndex("by_category", (q) => q.eq("category", category))
          .order("desc")
          .collect()
      : await ctx.db.query("tools").order("desc").collect();
    tools.sort(
      (a, b) =>
        Number(b.status === "available") - Number(a.status === "available"),
    );
    const withOwner = await withOwners(ctx, tools);
    // Only what the catalogue card shows; the description is on the detail page.
    return withOwner.map(
      ({ _id, name, category, condition, status, owner }) => ({
        _id,
        name,
        category,
        condition,
        status,
        owner,
      }),
    );
  },
});

export const listMine = query({
  args: {},
  handler: async (ctx) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) return [];
    return await ctx.db
      .query("tools")
      .withIndex("by_owner", (q) => q.eq("ownerId", identity.subject))
      .order("desc")
      .collect();
  },
});

export const listAll = query({
  args: {},
  handler: async (ctx) => {
    await requireAdmin(ctx);
    const tools = await ctx.db.query("tools").order("desc").collect();
    return await withOwners(ctx, tools);
  },
});

/** Signed-in only: full tool details (description, condition, owner). */
export const getById = query({
  // A plain string, so a malformed id from the URL yields "not found" rather
  // than a validation error.
  args: { id: v.string() },
  handler: async (ctx, args) => {
    // Signed-out callers get nothing: the public surface is listPublic.
    if (!(await ctx.auth.getUserIdentity())) return null;

    const id = ctx.db.normalizeId("tools", args.id);
    const tool = id ? await ctx.db.get(id) : null;
    if (!id || !tool) return null;

    const viewer = await getCurrentUser(ctx);
    let hasPendingRequest = false;
    if (viewer) {
      const mine = await ctx.db
        .query("borrow_requests")
        .withIndex("by_requester", (q) => q.eq("requesterId", viewer.clerkId))
        .collect();
      hasPendingRequest = mine.some(
        (r) => r.toolId === id && r.status === "pending",
      );
    }

    return {
      _id: tool._id,
      name: tool.name,
      description: tool.description,
      category: tool.category,
      condition: tool.condition,
      status: tool.status,
      owner: await publicOwner(ctx, tool.ownerId),
      viewer: {
        isOwner: viewer?.clerkId === tool.ownerId,
        hasPendingRequest,
      },
    };
  },
});

const toolFieldArgs = {
  name: v.string(),
  description: v.string(),
  category: categoryValidator,
  condition: conditionValidator,
};

export const create = mutation({
  args: toolFieldArgs,
  handler: async (ctx, args) => {
    const user = await getOrCreateUser(ctx);
    const fields = validateFields(args.name, args.description);
    return await ctx.db.insert("tools", {
      ...fields,
      category: args.category,
      condition: args.condition,
      ownerId: user.clerkId,
      status: "available",
      createdAt: Date.now(),
    });
  },
});

export const update = mutation({
  args: { id: v.id("tools"), ...toolFieldArgs },
  handler: async (ctx, { id, name, description, category, condition }) => {
    const user = await getOrCreateUser(ctx);
    await loadEditableTool(ctx, id, user);
    await ctx.db.patch(id, {
      ...validateFields(name, description),
      category,
      condition,
    });
  },
});

export const remove = mutation({
  args: { id: v.id("tools") },
  handler: async (ctx, { id }) => {
    const user = await getOrCreateUser(ctx);
    const tool = await loadEditableTool(ctx, id, user);
    if (tool.status === "borrowed") {
      throw new ConvexError(
        "This tool is on loan. Mark it as returned before deleting it.",
      );
    }
    const requests = await ctx.db
      .query("borrow_requests")
      .withIndex("by_tool", (q) => q.eq("toolId", id))
      .collect();
    await Promise.all(requests.map((r) => ctx.db.delete(r._id)));
    await ctx.db.delete(id);
  },
});
