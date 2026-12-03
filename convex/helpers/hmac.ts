// HMAC-SHA256 signing for webhook payloads, using Web Crypto so it runs in
// the default Convex runtime. Mirrors src/helpers/hmac.ts (Node crypto) exactly.
//
// Scheme:
//   x-lendloop-timestamp: <unix seconds>
//   x-lendloop-signature: sha256=<hex(HMAC_SHA256(secret, `${timestamp}.${rawBody}`))>
//
// Signing the timestamp together with the body lets receivers reject replays
// older than MAX_SIGNATURE_AGE_SECONDS.

export const SIGNATURE_HEADER = "x-lendloop-signature";
export const TIMESTAMP_HEADER = "x-lendloop-timestamp";
export const MAX_SIGNATURE_AGE_SECONDS = 300;

const encoder = new TextEncoder();

async function hmacSha256Hex(secret: string, message: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const signature = await crypto.subtle.sign(
    "HMAC",
    key,
    encoder.encode(message),
  );
  return Array.from(new Uint8Array(signature))
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
}

function timingSafeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

export async function signPayload(
  body: string,
  secret: string,
  timestamp: number = Math.floor(Date.now() / 1000),
): Promise<{ timestamp: string; signature: string }> {
  const hex = await hmacSha256Hex(secret, `${timestamp}.${body}`);
  return { timestamp: String(timestamp), signature: `sha256=${hex}` };
}

export type VerifyResult = { ok: true } | { ok: false; reason: string };

export async function verifySignature(args: {
  body: string;
  signature: string | null;
  timestamp: string | null;
  secret: string;
  nowSeconds?: number;
}): Promise<VerifyResult> {
  const { body, signature, timestamp, secret } = args;
  if (!signature || !timestamp) {
    return { ok: false, reason: "Missing signature headers" };
  }
  const ts = Number(timestamp);
  if (!Number.isInteger(ts)) {
    return { ok: false, reason: "Invalid timestamp" };
  }
  const now = args.nowSeconds ?? Math.floor(Date.now() / 1000);
  if (Math.abs(now - ts) > MAX_SIGNATURE_AGE_SECONDS) {
    return { ok: false, reason: "Signature expired" };
  }
  const expected = await signPayload(body, secret, ts);
  if (!timingSafeEqual(expected.signature, signature)) {
    return { ok: false, reason: "Invalid signature" };
  }
  return { ok: true };
}
