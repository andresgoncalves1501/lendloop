import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";
import { categoryValidator, conditionValidator } from "./helpers/toolFields";

export const roleValidator = v.union(v.literal("admin"), v.literal("user"));

export const toolStatusValidator = v.union(
  v.literal("available"),
  v.literal("borrowed"),
);

export const requestStatusValidator = v.union(
  v.literal("pending"),
  v.literal("approved"),
  v.literal("declined"),
  v.literal("returned"),
);

/** Borrow-request lifecycle events sent to n8n, which emails the recipient. */
export const notificationEventValidator = v.union(
  v.literal("created"), // to the owner
  v.literal("approved"), // to the requester
  v.literal("declined"), // to the requester
  v.literal("returned"), // to the requester
);

export default defineSchema({
  users: defineTable({
    clerkId: v.string(),
    email: v.string(),
    name: v.string(),
    role: roleValidator,
    isTrustedLender: v.boolean(),
  })
    .index("by_clerkId", ["clerkId"])
    .index("by_email", ["email"]),

  tools: defineTable({
    name: v.string(),
    description: v.string(),
    category: categoryValidator,
    condition: conditionValidator,
    // Clerk user id of the owner (matches users.clerkId).
    ownerId: v.string(),
    status: toolStatusValidator,
    createdAt: v.number(),
  })
    .index("by_owner", ["ownerId"])
    .index("by_status", ["status"])
    .index("by_category", ["category"]),

  borrow_requests: defineTable({
    toolId: v.id("tools"),
    // Clerk user ids. ownerId is denormalised from the tool so owners can
    // list incoming requests with a single index lookup.
    requesterId: v.string(),
    ownerId: v.string(),
    status: requestStatusValidator,
    // Unix epoch milliseconds: start of the first day of the loan and end of
    // the return day, both in the borrower's local time.
    startDate: v.number(),
    dueDate: v.number(),
    createdAt: v.number(),
    decidedAt: v.optional(v.number()),
    returnedAt: v.optional(v.number()),
    // Written back by n8n (see convex/http.ts).
    ownerNotifiedAt: v.optional(v.number()),
    requesterNotifiedAt: v.optional(v.number()),
    lastReminderAt: v.optional(v.number()),
    notificationError: v.optional(v.string()),
    // Event ids already applied from n8n write-backs. Makes write-backs
    // idempotent: n8n may retry, and a replayed event is a no-op.
    processedWebhookIds: v.array(v.string()),
  })
    .index("by_tool", ["toolId"])
    .index("by_requester", ["requesterId"])
    .index("by_owner", ["ownerId"])
    .index("by_status_and_dueDate", ["status", "dueDate"]),
});
