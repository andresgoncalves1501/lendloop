import { createHmac, timingSafeEqual } from "node:crypto";

// HMAC-SHA256 webhook signatures (Node runtime). Mirrors convex/helpers/hmac.ts.
//
//   x-lendloop-timestamp: <unix seconds>
//   x-lendloop-signature: sha256=<hex(HMAC_SHA256(secret, `${timestamp}.${rawBody}`))>

export const SIGNATURE_HEADER = "x-lendloop-signature";
export const TIMESTAMP_HEADER = "x-lendloop-timestamp";
export const MAX_SIGNATURE_AGE_SECONDS = 300;

export function sign(payload: string, secret: string): string {
  return `sha256=${createHmac("sha256", secret).update(payload, "utf8").digest("hex")}`;
}

/** Constant-time check that `signature` is the HMAC of `payload`. */
export function verify(
  payload: string,
  signature: string,
  secret: string,
): boolean {
  const expected = Buffer.from(sign(payload, secret), "utf8");
  const received = Buffer.from(signature, "utf8");
  return (
    expected.length === received.length && timingSafeEqual(expected, received)
  );
}

export function signedMessage(timestamp: string, body: string): string {
  return `${timestamp}.${body}`;
}

export function signRequest(
  body: string,
  secret: string,
  timestamp: number = Math.floor(Date.now() / 1000),
): { timestamp: string; signature: string } {
  const ts = String(timestamp);
  return { timestamp: ts, signature: sign(signedMessage(ts, body), secret) };
}

export type VerifyResult = { ok: true } | { ok: false; reason: string };

/** Verifies signature + timestamp headers, rejecting stale (replayed) requests. */
export function verifyRequest(args: {
  body: string;
  signature: string | null;
  timestamp: string | null;
  secret: string;
  nowSeconds?: number;
}): VerifyResult {
  const { body, signature, timestamp, secret } = args;
  if (!signature || !timestamp)
    return { ok: false, reason: "Missing signature headers" };
  const ts = Number(timestamp);
  if (!Number.isInteger(ts)) return { ok: false, reason: "Invalid timestamp" };
  const now = args.nowSeconds ?? Math.floor(Date.now() / 1000);
  if (Math.abs(now - ts) > MAX_SIGNATURE_AGE_SECONDS) {
    return { ok: false, reason: "Signature expired" };
  }
  if (!verify(signedMessage(timestamp, body), signature, secret)) {
    return { ok: false, reason: "Invalid signature" };
  }
  return { ok: true };
}
