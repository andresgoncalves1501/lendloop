import { httpRouter } from "convex/server";
import { internal } from "./_generated/api";
import { httpAction } from "./_generated/server";
import {
  SIGNATURE_HEADER,
  TIMESTAMP_HEADER,
  verifySignature,
} from "./helpers/hmac";

type WebhookEventType =
  | "owner_notified"
  | "requester_notified"
  | "overdue_reminder_sent"
  | "notification_failed";

type WritebackPayload = {
  eventId: string;
  requestId: string;
  type: WebhookEventType;
  occurredAt: number;
  error?: string;
};

const EVENT_TYPES: readonly WebhookEventType[] = [
  "owner_notified",
  "requester_notified",
  "overdue_reminder_sent",
  "notification_failed",
];

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json" },
  });
}

function parseWriteback(raw: string): WritebackPayload | null {
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return null;
  }
  if (typeof data !== "object" || data === null) return null;
  const record = data as Record<string, unknown>;
  const { eventId, requestId, type, occurredAt, error } = record;
  if (
    typeof eventId !== "string" ||
    eventId.length === 0 ||
    eventId.length > 200
  ) {
    return null;
  }
  if (typeof requestId !== "string" || requestId.length === 0) return null;
  if (
    typeof type !== "string" ||
    !EVENT_TYPES.includes(type as WebhookEventType)
  ) {
    return null;
  }
  if (error !== undefined && typeof error !== "string") return null;
  const occurred =
    typeof occurredAt === "number"
      ? occurredAt
      : typeof occurredAt === "string"
        ? Date.parse(occurredAt)
        : Date.now();
  if (!Number.isFinite(occurred)) return null;
  return {
    eventId,
    requestId,
    type: type as WebhookEventType,
    occurredAt: occurred,
    error,
  };
}

const http = httpRouter();

/**
 * n8n -> LendLoop write-back. Verifies the HMAC signature, then applies the
 * event idempotently (duplicate eventIds are acknowledged and ignored).
 */
http.route({
  path: "/webhooks/n8n-writeback",
  method: "POST",
  handler: httpAction(async (ctx, request) => {
    const secret = process.env.N8N_WEBHOOK_SECRET;
    if (!secret) return json({ error: "Webhook secret not configured" }, 500);

    const body = await request.text();
    const verification = await verifySignature({
      body,
      signature: request.headers.get(SIGNATURE_HEADER),
      timestamp: request.headers.get(TIMESTAMP_HEADER),
      secret,
    });
    if (!verification.ok) return json({ error: verification.reason }, 401);

    const payload = parseWriteback(body);
    if (!payload) return json({ error: "Invalid payload" }, 400);

    const result = await ctx.runMutation(
      internal.borrowRequests.applyWebhookEvent,
      payload,
    );
    return json(result, result.status === "not_found" ? 404 : 200);
  }),
});

/**
 * Overdue loans for the n8n daily reminder. The request carries no body, so
 * the signature covers `${timestamp}.` and expires after 5 minutes.
 */
http.route({
  path: "/api/overdue",
  method: "GET",
  handler: httpAction(async (ctx, request) => {
    const secret = process.env.N8N_WEBHOOK_SECRET;
    if (!secret) return json({ error: "Webhook secret not configured" }, 500);

    const verification = await verifySignature({
      body: "",
      signature: request.headers.get(SIGNATURE_HEADER),
      timestamp: request.headers.get(TIMESTAMP_HEADER),
      secret,
    });
    if (!verification.ok) return json({ error: verification.reason }, 401);

    const items = await ctx.runQuery(internal.borrowRequests.listOverdue, {
      now: Date.now(),
    });
    return json({ items, generatedAt: new Date().toISOString() });
  }),
});

export default http;
