/**
 * PayPal without money: its sandbox and Resend stood in for by what their
 * APIs answer (Orders v2: create, authorise, capture), so what the site
 * makes of a payment taken in PayPal's sandbox is checked.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { openSite, person } from "./people";

afterEach(() => vi.unstubAllGlobals());

const MAIL = { RESEND_API_KEY: "re_test_AbCdEfGhIjKl", MAIL_FROM: "djmanzo <hello@djmanzo.test>" };
const PAYPAL = { PAYPAL_CLIENT_ID: "sandbox-client", PAYPAL_CLIENT_SECRET: "sandbox-secret" };
const buyOnce = { edition: "karaoke", plan: "perpetual", country: "AT" };

/** PayPal's sandbox, which takes any sandbox buyer's account, and Resend. */
function sandbox() {
  vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => {
    const u = String(url);
    if (u === "https://api.resend.com/emails") return Response.json({ id: "email_1" });
    if (!u.startsWith("https://api-m.sandbox.paypal.com/")) throw new Error(`unexpected fetch ${u}`);
    const path = u.slice("https://api-m.sandbox.paypal.com".length);
    if (path === "/v1/oauth2/token") return Response.json({ access_token: "t" });
    if (path === "/v2/checkout/orders") return Response.json({ id: "PP-1", status: "CREATED" });
    if (path === "/v2/checkout/orders/PP-1/authorize") {
      return Response.json({ id: "PP-1", payer: { address: { country_code: "AT" } }, purchase_units: [{ payments: { authorizations: [{ id: "AUTH-1" }] } }] });
    }
    if (path === "/v2/payments/authorizations/AUTH-1/capture") return Response.json({ id: "CAP-1", status: "COMPLETED" });
    throw new Error(`unexpected PayPal call ${init?.method} ${path}`);
  });
}

describe("paying through PayPal's sandbox", () => {
  it("moves no money, so what it pays for is a rehearsal: a demo licence, and a gift nobody can redeem", async () => {
    sandbox();
    const env = openSite({ ...MAIL, ...PAYPAL });
    const dj = await person(env, "Ria");
    await dj.call("/api/me/contact", { method: "POST", json: { email: "ria@example.test" } });

    const { order } = (await dj.call("/api/checkout/paypal", { method: "POST", json: buyOnce })).data;
    const r = await dj.call("/api/checkout/paypal/capture", { method: "POST", json: { order } });
    expect(r.status).toBe(200);
    expect(r.data.licence).toMatchObject({ edition: "karaoke", status: "active", demo: true });
    expect(r.data.order).toMatchObject({ status: "paid", test: true });

    const gift = (await dj.call("/api/checkout/paypal", { method: "POST", json: { ...buyOnce, gift: { for: "lena@example.test" } } })).data;
    const g = await dj.call("/api/checkout/paypal/capture", { method: "POST", json: { order: gift.order } });
    expect(g.data.gift).toMatchObject({ rehearsal: true });
    const lena = await person(env, "Lena");
    const redeemed = await lena.call("/redeem", { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" }, body: `voucher=${encodeURIComponent(g.data.gift.line)}` } as never);
    expect(redeemed.status).toBe(410);
  });
});
