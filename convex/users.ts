import { ConvexError, v } from "convex/values";
import { internalMutation, mutation, query } from "./_generated/server";
import {
  findUserByClerkId,
  getCurrentUser,
  requireAdmin,
  syncUserProfile,
} from "./helpers/auth";
import { roleValidator } from "./schema";

/**
 * Creates or refreshes the caller's user record from their Clerk identity.
 * Takes no arguments on purpose: clerkId, email and name are read from the
 * verified JWT so a client cannot create or overwrite someone else's record.
 */
export const upsertFromClerk = mutation({
  args: {},
  handler: async (ctx) => {
    const user = await syncUserProfile(ctx);
    return user._id;
  },
});

export const me = query({
  args: {},
  handler: async (ctx) => {
    return await getCurrentUser(ctx);
  },
});

export const listAll = query({
  args: {},
  handler: async (ctx) => {
    await requireAdmin(ctx);
    const users = await ctx.db.query("users").collect();
    return users.sort((a, b) => a.name.localeCompare(b.name));
  },
});

export const setRole = mutation({
  args: { targetClerkId: v.string(), role: roleValidator },
  handler: async (ctx, { targetClerkId, role }) => {
    const admin = await requireAdmin(ctx);
    if (admin.clerkId === targetClerkId && role !== "admin") {
      throw new ConvexError("You cannot remove your own admin role.");
    }
    const target = await findUserByClerkId(ctx, targetClerkId);
    if (!target) throw new ConvexError("User not found.");
    await ctx.db.patch(target._id, { role });
  },
});

export const setTrustedLender = mutation({
  args: { targetClerkId: v.string(), value: v.boolean() },
  handler: async (ctx, { targetClerkId, value }) => {
    await requireAdmin(ctx);
    const target = await findUserByClerkId(ctx, targetClerkId);
    if (!target) throw new ConvexError("User not found.");
    await ctx.db.patch(target._id, { isTrustedLender: value });
  },
});

/**
 * Bootstraps the first admin. Internal, so it can only be run by someone with
 * deployment access:
 *   npx convex run users:bootstrapAdmin '{"email":"you@example.com"}'
 */
export const bootstrapAdmin = internalMutation({
  args: { email: v.string() },
  handler: async (ctx, { email }) => {
    const user = await ctx.db
      .query("users")
      .withIndex("by_email", (q) => q.eq("email", email))
      .unique();
    if (!user) {
      throw new ConvexError(
        `No user with email ${email}. Sign in to the app once first.`,
      );
    }
    await ctx.db.patch(user._id, { role: "admin" });
    return user._id;
  },
});
