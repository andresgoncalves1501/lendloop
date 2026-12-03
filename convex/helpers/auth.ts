import type { UserIdentity } from "convex/server";
import { ConvexError } from "convex/values";
import type { Doc } from "../_generated/dataModel";
import type { MutationCtx, QueryCtx } from "../_generated/server";

export async function requireIdentity(ctx: QueryCtx): Promise<UserIdentity> {
  const identity = await ctx.auth.getUserIdentity();
  if (!identity) {
    throw new ConvexError("You must be signed in to do that.");
  }
  return identity;
}

export async function findUserByClerkId(
  ctx: QueryCtx,
  clerkId: string,
): Promise<Doc<"users"> | null> {
  return await ctx.db
    .query("users")
    .withIndex("by_clerkId", (q) => q.eq("clerkId", clerkId))
    .unique();
}

/** The signed-in user's record, or null if signed out / not yet synced. */
export async function getCurrentUser(
  ctx: QueryCtx,
): Promise<Doc<"users"> | null> {
  const identity = await ctx.auth.getUserIdentity();
  if (!identity) return null;
  return await findUserByClerkId(ctx, identity.subject);
}

function profileFromIdentity(identity: UserIdentity): {
  email: string;
  name: string;
} {
  const email = identity.email ?? "";
  const name = identity.name ?? identity.nickname ?? (email || "Neighbor");
  return { email, name };
}

/**
 * Returns the caller's user record, creating it on first use. Identity always
 * comes from the verified Clerk JWT, never from client-supplied arguments.
 */
export async function getOrCreateUser(ctx: MutationCtx): Promise<Doc<"users">> {
  const identity = await requireIdentity(ctx);
  const existing = await findUserByClerkId(ctx, identity.subject);
  if (existing) return existing;

  const id = await ctx.db.insert("users", {
    clerkId: identity.subject,
    ...profileFromIdentity(identity),
    role: "user",
    isTrustedLender: false,
  });
  const created = await ctx.db.get(id);
  if (!created) throw new ConvexError("Failed to create user record.");
  return created;
}

export async function syncUserProfile(ctx: MutationCtx): Promise<Doc<"users">> {
  const identity = await requireIdentity(ctx);
  const user = await getOrCreateUser(ctx);
  const profile = profileFromIdentity(identity);
  if (profile.email !== user.email || profile.name !== user.name) {
    await ctx.db.patch(user._id, profile);
    return { ...user, ...profile };
  }
  return user;
}

export async function requireAdmin(ctx: QueryCtx): Promise<Doc<"users">> {
  const user = await getCurrentUser(ctx);
  if (!user || user.role !== "admin") {
    throw new ConvexError("Admin access required.");
  }
  return user;
}
