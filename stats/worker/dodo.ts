/**
 * Dodo Payments over REST: an optional way to pay beside Stripe, as a
 * merchant of record (Dodo sells to the buyer and pays the site out, taking
 * on sales tax and VAT where it is due).
 *
 * The buyer is sent to Dodo's own checkout page and comes back; the order is
 * finished by asking Dodo for the payment, never by trusting the return
 * address, and Dodo's webhook finishes it too when the buyer never comes
 * back. Every plan is sold as a prepaid term that does not renew, as with
 * PayPal: renewing through Dodo needs a subscription product per plan made
 * in its dashboard ahead of time.
 *
 * Webhooks follow Standard Webhooks: the id, the timestamp and the raw body
 * are signed with HMAC-SHA256 under the endpoint's secret (`whsec_` and its
 * key in base64).
 */

import type { Currency } from "../shared/catalog";
import type { AppEnv } from "./env";
import { equalBytes, fail } from "./http";

/** Test or live: as set, else as the key's prefix says (`dodo_live_…`; keys made before prefixes have none and count as test). */
export function mode(env: AppEnv): "live" | "test" {
  if (env.DODO_ENV === "live" || env.DODO_ENV === "test") return env.DODO_ENV;
  return String(env.DODO_API_KEY ?? "").startsWith("dodo_live_") ? "live" : "test";
}

export function base(env: AppEnv): string {
  return mode(env) === "live" ? "https://live.dodopayments.com" : "https://test.dodopayments.com";
}

/** The product a price in this currency is laid on, if there is one. */
export function productFor(env: AppEnv, currency: Currency): string | null {
  return (currency === "EUR" ? env.DODO_PRODUCT_EUR : env.DODO_PRODUCT_USD) || null;
}

/** The currencies Dodo takes here: those with a product. */
export function currencies(env: AppEnv): Currency[] {
  return (["EUR", "USD"] as const).filter((c) => productFor(env, c));
}

/** Whether Dodo is set up: its key and a product for at least one currency. */
export function ready(env: AppEnv): boolean {
  return !!env.DODO_API_KEY && currencies(env).length > 0;
}

export async function dodo<T = Record<string, any>>(env: AppEnv, method: "GET" | "POST", path: string, payload?: unknown, idempotency?: string): Promise<T> {
  if (!env.DODO_API_KEY) fail(503, "Dodo Payments is not set up yet.");
  const r = await fetch(`${base(env)}${path}`, {
    method,
    headers: {
      authorization: `Bearer ${env.DODO_API_KEY}`,
      "content-type": "application/json",
      ...(idempotency ? { "idempotency-key": idempotency } : {}),
    },
    body: payload ? JSON.stringify(payload) : undefined,
  }).catch(() => null);
  if (!r) fail(502, "Dodo Payments could not be reached.");
  const text = await r.text();
  let data: T & { message?: string; code?: string };
  try {
    data = (text ? JSON.parse(text) : {}) as T & { message?: string };
  } catch {
    data = {} as T & { message?: string };
  }
  if (r.status === 401 || r.status === 403) fail(502, "Dodo Payments refused the key: check it in Backstage → Payments, and that a test key goes with test mode and a live key with live.");
  if (!r.ok) fail(402, data.message ? `Dodo Payments said: ${data.message}` : `Dodo Payments answered ${r.status}.`);
  return data;
}

/**
 * A Standard Webhooks signature: `webhook-signature` holds one or more
 * `v1,<base64>` separated by spaces, over `<id>.<timestamp>.<body>`, and the
 * timestamp must be within five minutes.
 */
export async function verifyWebhook(secret: string, headers: Headers, payload: string, now = Date.now()): Promise<boolean> {
  const id = headers.get("webhook-id");
  const ts = headers.get("webhook-timestamp");
  const sig = headers.get("webhook-signature");
  if (!id || !ts || !sig || !/^\d+$/.test(ts)) return false;
  if (Math.abs(now / 1000 - Number(ts)) > 300) return false;
  let raw: Uint8Array;
  try {
    raw = Uint8Array.from(atob(secret.replace(/^whsec_/, "")), (c) => c.charCodeAt(0));
  } catch {
    return false;
  }
  if (!raw.length) return false;
  const key = await crypto.subtle.importKey("raw", raw, { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const mac = new Uint8Array(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(`${id}.${ts}.${payload}`)));
  const want = new TextEncoder().encode(btoa(String.fromCharCode(...mac)));
  return sig
    .split(" ")
    .filter((s) => s.startsWith("v1,"))
    .some((s) => equalBytes(new TextEncoder().encode(s.slice(3)), want));
}

/** Sign as Dodo does, for the tests. */
export async function signWebhook(secret: string, id: string, ts: number, payload: string): Promise<string> {
  const raw = Uint8Array.from(atob(secret.replace(/^whsec_/, "")), (c) => c.charCodeAt(0));
  const key = await crypto.subtle.importKey("raw", raw, { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const mac = new Uint8Array(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(`${id}.${ts}.${payload}`)));
  return `v1,${btoa(String.fromCharCode(...mac))}`;
}
