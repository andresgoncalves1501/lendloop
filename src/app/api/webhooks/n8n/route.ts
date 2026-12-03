import { type NextRequest, NextResponse } from "next/server";
import {
  SIGNATURE_HEADER,
  TIMESTAMP_HEADER,
  verifyRequest,
} from "@/helpers/hmac";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Public endpoint for n8n write-backs on the app's own domain.
 *
 * 1. Verifies the HMAC signature here and rejects bad requests before they
 *    reach the backend.
 * 2. Forwards the untouched body and signature headers to the Convex HTTP
 *    action, which verifies the signature again (it never trusts its caller)
 *    and applies the event idempotently.
 */
export async function POST(request: NextRequest) {
  const secret = process.env.N8N_WEBHOOK_SECRET;
  const convexSiteUrl = process.env.NEXT_PUBLIC_CONVEX_SITE_URL;
  if (!secret || !convexSiteUrl) {
    return NextResponse.json(
      { error: "Webhook not configured" },
      { status: 500 },
    );
  }

  const body = await request.text();
  const signature = request.headers.get(SIGNATURE_HEADER);
  const timestamp = request.headers.get(TIMESTAMP_HEADER);

  const result = verifyRequest({ body, signature, timestamp, secret });
  if (!result.ok) {
    return NextResponse.json({ error: result.reason }, { status: 401 });
  }

  try {
    const upstream = await fetch(`${convexSiteUrl}/webhooks/n8n-writeback`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        [SIGNATURE_HEADER]: signature ?? "",
        [TIMESTAMP_HEADER]: timestamp ?? "",
      },
      body,
      cache: "no-store",
    });
    const data: unknown = await upstream.json().catch(() => ({}));
    return NextResponse.json(data, { status: upstream.status });
  } catch {
    return NextResponse.json({ error: "Backend unavailable" }, { status: 502 });
  }
}
