import { v } from "convex/values";
import { internal } from "./_generated/api";
import { internalAction } from "./_generated/server";
import {
  SIGNATURE_HEADER,
  TIMESTAMP_HEADER,
  signPayload,
} from "./helpers/hmac";
import { notificationEventValidator } from "./schema";

const MAX_ATTEMPTS = 3;
const BASE_RETRY_DELAY_MS = 30_000;

/**
 * Sends a signed `borrow_request.<event>` to the n8n webhook, which emails the
 * recipient: the owner for "created", the requester for every status change.
 * Retries with exponential backoff on failure.
 *
 * Data minimisation: the payload carries only the recipient's name and email,
 * the other party's name, the tool name and the dates.
 */
export const notifyBorrowRequest = internalAction({
  args: {
    requestId: v.id("borrow_requests"),
    event: notificationEventValidator,
    attempt: v.number(),
  },
  handler: async (ctx, { requestId, event, attempt }) => {
    const url = process.env.N8N_WEBHOOK_URL;
    const secret = process.env.N8N_WEBHOOK_SECRET;
    if (!url || !secret) {
      console.warn(
        `N8N_WEBHOOK_URL / N8N_WEBHOOK_SECRET not set; skipping "${event}" notification.`,
      );
      return;
    }

    const details = await ctx.runQuery(
      internal.borrowRequests.getNotificationDetails,
      { requestId },
    );
    if (!details) return; // Request was deleted in the meantime.
    const { request, tool, owner, requester } = details;
    const toOwner = event === "created";
    const recipient = toOwner ? owner : requester;
    const counterpart = toOwner ? requester : owner;
    if (!recipient.email) {
      await ctx.runMutation(internal.borrowRequests.recordNotificationError, {
        requestId,
        error: `No email address on file for the ${toOwner ? "owner" : "requester"} ("${event}" notification).`,
      });
      return;
    }

    const appUrl = process.env.APP_URL ?? "http://localhost:3000";
    const body = JSON.stringify({
      event: `borrow_request.${event}`,
      // One event per request and transition, so n8n's write-back is
      // idempotent across retries.
      eventId: `borrow-request-${event}:${request._id}`,
      requestId: request._id,
      recipientRole: toOwner ? "owner" : "requester",
      recipient: { name: recipient.name, email: recipient.email },
      counterpart: { name: counterpart.name },
      tool: { name: tool.name },
      startDate: new Date(request.startDate).toISOString(),
      dueDate: new Date(request.dueDate).toISOString(),
      dashboardUrl: `${appUrl}/dashboard`,
    });
    const { timestamp, signature } = await signPayload(body, secret);

    try {
      const response = await fetch(url, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          [TIMESTAMP_HEADER]: timestamp,
          [SIGNATURE_HEADER]: signature,
        },
        body,
      });
      if (!response.ok) {
        throw new Error(`n8n responded with HTTP ${response.status}`);
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      if (attempt < MAX_ATTEMPTS) {
        const delay = BASE_RETRY_DELAY_MS * 2 ** (attempt - 1);
        console.warn(
          `Notify "${event}" attempt ${attempt} failed (${message}); retrying in ${delay}ms`,
        );
        await ctx.scheduler.runAfter(
          delay,
          internal.notifications.notifyBorrowRequest,
          {
            requestId,
            event,
            attempt: attempt + 1,
          },
        );
      } else {
        console.error(
          `Notify "${event}" failed after ${attempt} attempts: ${message}`,
        );
        await ctx.runMutation(internal.borrowRequests.recordNotificationError, {
          requestId,
          error: `Could not send the "${event}" notification: ${message}`,
        });
      }
    }
  },
});
