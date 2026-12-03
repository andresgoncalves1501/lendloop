import { ConvexError, type Infer, v } from "convex/values";
import { internal } from "./_generated/api";
import type { Doc, Id } from "./_generated/dataModel";
import {
  type MutationCtx,
  type QueryCtx,
  internalMutation,
  internalQuery,
  mutation,
  query,
} from "./_generated/server";
import {
  findUserByClerkId,
  getOrCreateUser,
  requireAdmin,
} from "./helpers/auth";
import type { notificationEventValidator } from "./schema";

type NotificationEvent = Infer<typeof notificationEventValidator>;

/** Emails the right party through n8n once the current transaction commits. */
async function notify(
  ctx: MutationCtx,
  requestId: Id<"borrow_requests">,
  event: NotificationEvent,
) {
  await ctx.scheduler.runAfter(0, internal.notifications.notifyBorrowRequest, {
    requestId,
    event,
    attempt: 1,
  });
}

const DAY_MS = 24 * 60 * 60 * 1000;
const MAX_LOAN_DAYS = 60;
/** How far ahead a loan may start. */
const MAX_ADVANCE_DAYS = 60;
/** Keep the idempotency log bounded; older event ids can no longer be replayed
 *  anyway because signatures expire after 5 minutes. */
const MAX_PROCESSED_WEBHOOK_IDS = 50;

async function userName(ctx: QueryCtx, clerkId: string): Promise<string> {
  return (await findUserByClerkId(ctx, clerkId))?.name ?? "Unknown neighbor";
}

/**
 * The dashboard's view of a request: names instead of ids, and only the
 * fields the UI shows. Internal bookkeeping (processedWebhookIds) never
 * leaves the server, and notification errors go only to the tool's owner.
 */
async function withDetails(
  ctx: QueryCtx,
  requests: Doc<"borrow_requests">[],
  viewer: "owner" | "requester",
) {
  const now = Date.now();
  return await Promise.all(
    requests.map(async (request) => {
      const tool = await ctx.db.get(request.toolId);
      return {
        _id: request._id,
        toolId: request.toolId,
        toolName: tool?.name ?? "Deleted tool",
        ownerName: await userName(ctx, request.ownerId),
        requesterName: await userName(ctx, request.requesterId),
        status: request.status,
        isOverdue: request.status === "approved" && request.dueDate < now,
        startDate: request.startDate,
        dueDate: request.dueDate,
        createdAt: request.createdAt,
        ownerNotifiedAt: request.ownerNotifiedAt,
        requesterNotifiedAt: request.requesterNotifiedAt,
        lastReminderAt: request.lastReminderAt,
        notificationError:
          viewer === "owner" ? request.notificationError : undefined,
      };
    }),
  );
}

async function loadOwnedRequest(
  ctx: MutationCtx,
  requestId: Id<"borrow_requests">,
): Promise<{ request: Doc<"borrow_requests">; tool: Doc<"tools"> }> {
  const user = await getOrCreateUser(ctx);
  const request = await ctx.db.get(requestId);
  if (!request) throw new ConvexError("Request not found.");
  const tool = await ctx.db.get(request.toolId);
  if (!tool) throw new ConvexError("Tool not found.");
  if (tool.ownerId !== user.clerkId) {
    throw new ConvexError("Only the tool's owner can do that.");
  }
  return { request, tool };
}

/** Pending requests and active loans on the caller's tools. */
export const listForOwner = query({
  args: {},
  handler: async (ctx) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) return [];
    const requests = await ctx.db
      .query("borrow_requests")
      .withIndex("by_owner", (q) => q.eq("ownerId", identity.subject))
      .order("desc")
      .collect();
    return await withDetails(
      ctx,
      requests.filter((r) => r.status === "pending" || r.status === "approved"),
      "owner",
    );
  },
});

export const listForRequester = query({
  args: {},
  handler: async (ctx) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) return [];
    const requests = await ctx.db
      .query("borrow_requests")
      .withIndex("by_requester", (q) => q.eq("requesterId", identity.subject))
      .order("desc")
      .collect();
    return await withDetails(ctx, requests, "requester");
  },
});

export const create = mutation({
  args: { toolId: v.id("tools"), startDate: v.number(), dueDate: v.number() },
  handler: async (ctx, { toolId, startDate, dueDate }) => {
    const user = await getOrCreateUser(ctx);
    const tool = await ctx.db.get(toolId);
    if (!tool) throw new ConvexError("Tool not found.");
    if (tool.ownerId === user.clerkId) {
      throw new ConvexError("You cannot borrow your own tool.");
    }
    if (tool.status !== "available") {
      throw new ConvexError("This tool is currently on loan.");
    }
    const now = Date.now();
    if (!Number.isFinite(startDate) || !Number.isFinite(dueDate)) {
      throw new ConvexError("Pick a start date and a return date.");
    }
    // startDate is the start of a day in the borrower's time zone, so "today"
    // can be up to 24 hours before now.
    if (startDate <= now - DAY_MS) {
      throw new ConvexError("The start date can't be in the past.");
    }
    if (startDate > now + MAX_ADVANCE_DAYS * DAY_MS) {
      throw new ConvexError(
        `Loans can start at most ${MAX_ADVANCE_DAYS} days from now.`,
      );
    }
    if (dueDate <= startDate || dueDate <= now) {
      throw new ConvexError("The return date must be after the start date.");
    }
    if (dueDate - startDate > MAX_LOAN_DAYS * DAY_MS) {
      throw new ConvexError(`Loans can last at most ${MAX_LOAN_DAYS} days.`);
    }

    const mine = await ctx.db
      .query("borrow_requests")
      .withIndex("by_requester", (q) => q.eq("requesterId", user.clerkId))
      .collect();
    if (mine.some((r) => r.toolId === toolId && r.status === "pending")) {
      throw new ConvexError(
        "You already have a pending request for this tool.",
      );
    }

    const requestId = await ctx.db.insert("borrow_requests", {
      toolId,
      requesterId: user.clerkId,
      ownerId: tool.ownerId,
      status: "pending",
      startDate,
      dueDate,
      createdAt: now,
      processedWebhookIds: [],
    });

    await notify(ctx, requestId, "created");
    return requestId;
  },
});

export const approve = mutation({
  args: { requestId: v.id("borrow_requests") },
  handler: async (ctx, { requestId }) => {
    const { request, tool } = await loadOwnedRequest(ctx, requestId);
    if (request.status !== "pending") {
      throw new ConvexError("Only pending requests can be approved.");
    }
    if (tool.status !== "available") {
      throw new ConvexError("This tool is already on loan.");
    }
    const now = Date.now();
    await ctx.db.patch(requestId, { status: "approved", decidedAt: now });
    await ctx.db.patch(tool._id, { status: "borrowed" });

    // A tool can only be lent to one person at a time.
    const others = await ctx.db
      .query("borrow_requests")
      .withIndex("by_tool", (q) => q.eq("toolId", tool._id))
      .collect();
    const autoDeclined = others.filter(
      (r) => r._id !== requestId && r.status === "pending",
    );
    for (const r of autoDeclined) {
      await ctx.db.patch(r._id, { status: "declined", decidedAt: now });
      await notify(ctx, r._id, "declined");
    }
    await notify(ctx, requestId, "approved");
  },
});

export const decline = mutation({
  args: { requestId: v.id("borrow_requests") },
  handler: async (ctx, { requestId }) => {
    const { request } = await loadOwnedRequest(ctx, requestId);
    if (request.status !== "pending") {
      throw new ConvexError("Only pending requests can be declined.");
    }
    await ctx.db.patch(requestId, {
      status: "declined",
      decidedAt: Date.now(),
    });
    await notify(ctx, requestId, "declined");
  },
});

export const markReturned = mutation({
  args: { requestId: v.id("borrow_requests") },
  handler: async (ctx, { requestId }) => {
    const { request, tool } = await loadOwnedRequest(ctx, requestId);
    if (request.status !== "approved") {
      throw new ConvexError("Only active loans can be marked as returned.");
    }
    await ctx.db.patch(requestId, {
      status: "returned",
      returnedAt: Date.now(),
    });
    await ctx.db.patch(tool._id, { status: "available" });
    await notify(ctx, requestId, "returned");
  },
});

/**
 * Admin only: every borrow request, newest first, optionally filtered.
 * "overdue" means approved with the return date passed. Rows carry names but
 * no email addresses, and no internal webhook bookkeeping.
 */
export const listAll = query({
  args: {
    filter: v.optional(
      v.union(
        v.literal("pending"),
        v.literal("approved"),
        v.literal("overdue"),
        v.literal("declined"),
        v.literal("returned"),
      ),
    ),
  },
  handler: async (ctx, { filter }) => {
    await requireAdmin(ctx);
    const now = Date.now();
    let requests: Doc<"borrow_requests">[];
    if (filter === "overdue") {
      requests = await ctx.db
        .query("borrow_requests")
        .withIndex("by_status_and_dueDate", (q) =>
          q.eq("status", "approved").lt("dueDate", now),
        )
        .collect();
    } else if (filter) {
      requests = await ctx.db
        .query("borrow_requests")
        .withIndex("by_status_and_dueDate", (q) => q.eq("status", filter))
        .collect();
    } else {
      requests = await ctx.db.query("borrow_requests").collect();
    }
    requests.sort((a, b) => b.createdAt - a.createdAt);

    return await Promise.all(
      requests.map(async (r) => {
        const tool = await ctx.db.get(r.toolId);
        return {
          _id: r._id,
          toolName: tool?.name ?? "Deleted tool",
          ownerName: await userName(ctx, r.ownerId),
          requesterName: await userName(ctx, r.requesterId),
          status: r.status,
          isOverdue: r.status === "approved" && r.dueDate < now,
          startDate: r.startDate,
          dueDate: r.dueDate,
          createdAt: r.createdAt,
          ownerNotifiedAt: r.ownerNotifiedAt,
          requesterNotifiedAt: r.requesterNotifiedAt,
          lastReminderAt: r.lastReminderAt,
          notificationError: r.notificationError,
        };
      }),
    );
  },
});

// ---------------------------------------------------------------------------
// Internal functions used by n8n integrations (convex/notifications.ts and
// convex/http.ts). Not callable from clients.
// ---------------------------------------------------------------------------

export const getNotificationDetails = internalQuery({
  args: { requestId: v.id("borrow_requests") },
  handler: async (ctx, { requestId }) => {
    const request = await ctx.db.get(requestId);
    if (!request) return null;
    const tool = await ctx.db.get(request.toolId);
    const owner = await findUserByClerkId(ctx, request.ownerId);
    const requester = await findUserByClerkId(ctx, request.requesterId);
    if (!tool || !owner || !requester) return null;
    return { request, tool, owner, requester };
  },
});

/** Approved loans whose due date has passed, with everything n8n needs to
 *  send a reminder to the borrower. */
export const listOverdue = internalQuery({
  args: { now: v.number() },
  handler: async (ctx, { now }) => {
    const overdue = await ctx.db
      .query("borrow_requests")
      .withIndex("by_status_and_dueDate", (q) =>
        q.eq("status", "approved").lt("dueDate", now),
      )
      .collect();

    const items = await Promise.all(
      overdue.map(async (request) => {
        const tool = await ctx.db.get(request.toolId);
        const owner = await findUserByClerkId(ctx, request.ownerId);
        const borrower = await findUserByClerkId(ctx, request.requesterId);
        if (!tool || !owner || !borrower || !borrower.email) return null;
        return {
          requestId: request._id,
          toolName: tool.name,
          ownerName: owner.name,
          borrowerName: borrower.name,
          borrowerEmail: borrower.email,
          dueDate: new Date(request.dueDate).toISOString(),
          daysOverdue: Math.floor((now - request.dueDate) / DAY_MS),
          lastReminderAt: request.lastReminderAt
            ? new Date(request.lastReminderAt).toISOString()
            : null,
        };
      }),
    );
    return items.filter((item) => item !== null);
  },
});

export const webhookEventTypeValidator = v.union(
  v.literal("owner_notified"),
  v.literal("requester_notified"),
  v.literal("overdue_reminder_sent"),
  v.literal("notification_failed"),
);

/**
 * Applies a write-back event from n8n exactly once. Replays of an eventId the
 * request has already processed are acknowledged without changing anything.
 */
export const applyWebhookEvent = internalMutation({
  args: {
    eventId: v.string(),
    requestId: v.string(),
    type: webhookEventTypeValidator,
    occurredAt: v.number(),
    error: v.optional(v.string()),
  },
  handler: async (ctx, { eventId, requestId, type, occurredAt, error }) => {
    const id = ctx.db.normalizeId("borrow_requests", requestId);
    const request = id ? await ctx.db.get(id) : null;
    if (!id || !request) return { status: "not_found" as const };

    if (request.processedWebhookIds.includes(eventId)) {
      return { status: "duplicate" as const };
    }

    const processedWebhookIds = [...request.processedWebhookIds, eventId].slice(
      -MAX_PROCESSED_WEBHOOK_IDS,
    );
    switch (type) {
      case "owner_notified":
        await ctx.db.patch(id, {
          processedWebhookIds,
          ownerNotifiedAt: occurredAt,
          notificationError: undefined,
        });
        break;
      case "requester_notified":
        await ctx.db.patch(id, {
          processedWebhookIds,
          requesterNotifiedAt: occurredAt,
        });
        break;
      case "overdue_reminder_sent":
        await ctx.db.patch(id, {
          processedWebhookIds,
          lastReminderAt: occurredAt,
        });
        break;
      case "notification_failed":
        await ctx.db.patch(id, {
          processedWebhookIds,
          notificationError: (error ?? "Unknown error").slice(0, 500),
        });
        break;
    }
    return { status: "applied" as const };
  },
});

export const recordNotificationError = internalMutation({
  args: { requestId: v.id("borrow_requests"), error: v.string() },
  handler: async (ctx, { requestId, error }) => {
    const request = await ctx.db.get(requestId);
    if (!request) return;
    await ctx.db.patch(requestId, { notificationError: error.slice(0, 500) });
  },
});
