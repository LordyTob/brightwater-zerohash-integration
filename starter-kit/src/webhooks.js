/**
 * Receiving zerohash webhooks (docs: Webhook Security).
 *
 *   - The signed string is the raw request body followed by x-zh-hook-timestamp (milliseconds), no delimiter.
 *   - x-zh-hook-rsa-signature: hex RSA signature over SHA-256 (preferred). Verify it with the webhook public
 *     key zerohash gives you, which is not your API key.
 *   - x-zh-hook-signature: hex HMAC-SHA256, if zerohash set Brightwater up for HMAC instead.
 *   - Reject timestamps more than 5 minutes from now. Verify before parsing the JSON.
 *   - zerohash may deliver a notification more than once: dedupe on x-zh-hook-notification-id.
 *   - Answer 200 quickly and do the work afterwards.
 * zerohash also publishes the IP addresses webhooks come from; allowlist them at the edge.
 */
import { createHmac, timingSafeEqual, verify } from 'node:crypto';

const MAX_SKEW_MS = 5 * 60 * 1000;

export function verifyWebhook(rawBody, headers, { publicKey, hmacSecret }, now = Date.now()) {
  const ts = headers['x-zh-hook-timestamp'];
  if (!ts || !(Math.abs(now - Number(ts)) <= MAX_SKEW_MS)) return { ok: false, reason: 'timestamp missing or more than 5 minutes off' };
  const signed = Buffer.concat([Buffer.from(rawBody), Buffer.from(String(ts))]);

  const rsaSig = headers['x-zh-hook-rsa-signature'];
  if (rsaSig && publicKey) {
    return verify('sha256', signed, publicKey, Buffer.from(rsaSig, 'hex')) ? { ok: true } : { ok: false, reason: 'RSA signature does not match' };
  }
  const hmacSig = headers['x-zh-hook-signature'];
  if (hmacSig && hmacSecret) {
    const want = createHmac('sha256', hmacSecret).update(signed).digest();
    const got = Buffer.from(hmacSig, 'hex');
    return got.length === want.length && timingSafeEqual(got, want) ? { ok: true } : { ok: false, reason: 'HMAC signature does not match' };
  }
  return { ok: false, reason: 'no signature this server is set up to check' };
}

/** Which handler a payload belongs to, from its fields (the payload-type header is logged alongside). */
export function webhookKind(payload) {
  if ('participant_status' in payload) return 'participant';
  if ('status_reason_code' in payload && 'transaction_id' in payload) return 'fund';
  return 'other';
}
