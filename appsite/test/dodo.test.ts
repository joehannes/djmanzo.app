/**
 * Dodo Payments, beside Stripe, without money: Dodo and Resend stood in for
 * by what their APIs answer (as documented: checkout sessions, payments,
 * refunds, Standard Webhooks), so every step the site takes is checked —
 * where Dodo is offered, the price laid on the product, the order finished
 * from Dodo's word and not the return address, the regional price proven
 * after the money is taken and given back when it is not, the webhook, and
 * a refund taking the licence back.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { browser, crew, openSite, person } from "./people";
import { signWebhook, verifyWebhook } from "../worker/dodo";

afterEach(() => vi.unstubAllGlobals());

const MAIL = { RESEND_API_KEY: "re_test_AbCdEfGhIjKl", MAIL_FROM: "djmanzo <hello@djmanzo.test>", RECEIPT_NOTE: "Sold through Dodo Payments." };
const SECRET = `whsec_${btoa("a thirty-two byte secret for test")}`;
const DODO = { DODO_API_KEY: "dodo_test_AbCdEfGhIjKlMnOpQrSt", DODO_PRODUCT_EUR: "pdt_EuroPwyw01", DODO_WEBHOOK_SECRET: SECRET };
const buyOnce = { edition: "karaoke", plan: "perpetual", country: "AT" };

interface Asked {
  call: string;
  body: Record<string, any> | null;
}

/**
 * Dodo's test host and Resend. A payment answers for the last checkout
 * opened (its order, its session) unless the test says otherwise.
 */
function world(payment: (checkout: Record<string, any>) => Record<string, any> = () => ({}), refunds = true) {
  const asked: Asked[] = [];
  const mails: { subject: string; text: string }[] = [];
  let checkout: Record<string, any> = {};
  vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => {
    const u = String(url);
    if (u === "https://api.resend.com/emails") {
      mails.push(JSON.parse(String(init?.body)));
      return Response.json({ id: `email_${mails.length}` });
    }
    if (!u.startsWith("https://test.dodopayments.com/")) throw new Error(`unexpected fetch ${u}`);
    expect(new Headers(init?.headers).get("authorization")).toBe(`Bearer ${DODO.DODO_API_KEY}`);
    const path = u.slice("https://test.dodopayments.com".length);
    const body = init?.body ? JSON.parse(String(init.body)) : null;
    const call = `${init?.method ?? "GET"} ${path}`;
    asked.push({ call, body });
    if (call === "POST /checkouts") {
      checkout = body;
      return Response.json({ session_id: "cks_1", checkout_url: "https://test.checkout.dodopayments.com/session/cks_1" });
    }
    if (call === "GET /checkouts/cks_1") return Response.json({ id: "cks_1", payment_id: "pay_1", payment_status: "succeeded" });
    if (call.startsWith("GET /payments/")) {
      return Response.json({
        payment_id: path.split("/").pop(),
        status: "succeeded",
        total_amount: checkout.product_cart?.[0]?.amount ?? 0,
        currency: "EUR",
        metadata: checkout.metadata ?? {},
        checkout_session_id: "cks_1",
        card_issuing_country: "AT",
        billing: { country: "AT" },
        card_network: "VISA",
        card_last_four: "4242",
        ...payment(checkout),
      });
    }
    if (call === "POST /refunds") return refunds ? Response.json({ refund_id: "ref_1", payment_id: body?.payment_id, status: "pending" }) : Response.json({ message: "Refunds are paused" }, { status: 422 });
    throw new Error(`unexpected Dodo call ${call}`);
  });
  return { asked, mails, checkout: () => checkout };
}

async function buyer(env: never, name: string) {
  const dj = await person(env, name);
  await dj.call("/api/me/contact", { method: "POST", json: { email: `${name.toLowerCase()}@example.test` } });
  return dj;
}

async function hook(env: never, event: Record<string, unknown>, id = `msg_${Math.random().toString(36).slice(2)}`, secret = SECRET) {
  const payload = JSON.stringify(event);
  const ts = Math.floor(Date.now() / 1000);
  return browser(env, "", { "webhook-id": id, "webhook-timestamp": String(ts), "webhook-signature": await signWebhook(secret, id, ts, payload), "content-type": "application/json" })("/api/webhooks/dodo", { method: "POST", body: payload });
}

describe("Dodo Payments' webhook signature", () => {
  it("is a Standard Webhooks signature: any one valid v1 of several, over id, timestamp and the raw body, within five minutes", async () => {
    const ts = Math.floor(Date.now() / 1000);
    const good = await signWebhook(SECRET, "msg_1", ts, '{"a":1}');
    const h = (sig: string, t = ts, id = "msg_1") => new Headers({ "webhook-id": id, "webhook-timestamp": String(t), "webhook-signature": sig });
    expect(await verifyWebhook(SECRET, h(`v1,AAAA ${good}`), '{"a":1}')).toBe(true);
    expect(await verifyWebhook(SECRET, h(good), '{"a":2}')).toBe(false);
    expect(await verifyWebhook(SECRET, h(good, ts, "msg_2"), '{"a":1}')).toBe(false);
    expect(await verifyWebhook(SECRET, h(await signWebhook(SECRET, "msg_1", ts - 600, '{"a":1}'), ts - 600), '{"a":1}')).toBe(false);
    expect(await verifyWebhook(`whsec_${btoa("another secret altogether, 32 by")}`, h(good), '{"a":1}')).toBe(false);
    expect(await verifyWebhook(SECRET, new Headers(), '{"a":1}')).toBe(false);
  });
});

describe("paying through Dodo Payments", () => {
  it("is offered only in a currency it has a product for, and lays the quote's own price on that product", async () => {
    const { asked } = world();
    const env = openSite({ ...MAIL, ...DODO });
    expect((await browser(env)("/api/catalog")).data.pay.dodo).toEqual({ currencies: ["EUR"], test: true });
    expect((await browser(env)("/api/catalog")).data.pay.dodo).not.toBeNull();
    expect((await browser(openSite({ ...MAIL, DODO_API_KEY: DODO.DODO_API_KEY }) as never)("/api/catalog")).data.pay.dodo).toBeNull();

    const dj = await buyer(env, "Nia");
    const q = await dj.call("/api/quote", { method: "POST", json: buyOnce });
    const r = await dj.call("/api/checkout/dodo", { method: "POST", json: buyOnce });
    expect(r.status).toBe(200);
    expect(r.data.url).toBe("https://test.checkout.dodopayments.com/session/cks_1");
    const sent = asked.find((a) => a.call === "POST /checkouts")!.body!;
    expect(sent.product_cart).toEqual([{ product_id: "pdt_EuroPwyw01", quantity: 1, amount: q.data.total }]);
    expect(sent.metadata).toEqual({ order: r.data.order, uid: dj.user.id });
    expect(sent.customer).toMatchObject({ email: "nia@example.test" });
    expect(sent.return_url).toMatch(new RegExp(`/pricing\\?order=${r.data.order}&via=dodo$`));
    // Dollar prices with only a euro product: not offered, and refused if asked for.
    const us = await dj.call("/api/checkout/dodo", { method: "POST", json: { ...buyOnce, country: "US" } });
    expect(us.status).toBe(400);
    expect(us.data.error).toContain("takes EUR here");
  });

  it("finishes from what Dodo says of the payment: the licence and the receipt, once, however often the buyer comes back", async () => {
    const { mails } = world();
    const env = openSite({ ...MAIL, ...DODO });
    const dj = await buyer(env, "Ola");
    const { order } = (await dj.call("/api/checkout/dodo", { method: "POST", json: buyOnce })).data;
    const r = await dj.call("/api/checkout/dodo/finish", { method: "POST", json: { order, payment: "pay_1" } });
    expect(r.status).toBe(200);
    // Dodo's test mode moves no money: the licence is a rehearsal's.
    expect(r.data.licence).toMatchObject({ edition: "karaoke", plan: "perpetual", status: "active", demo: true });
    expect(r.data.order).toMatchObject({ status: "paid", provider: "dodo", method: "Visa …4242 (Dodo Payments)", proof: { instrument: "AT", billing: "AT" } });
    expect(mails.map((m) => m.subject)).toEqual([`[test] djmanzo: your receipt and licence, order ${order}`]);
    expect(mails[0].text).toContain("Paid with: Visa …4242 (Dodo Payments)");
    // Marked as a test in what KV lists beside the order, with when it was paid, so no figure in Backstage counts its money.
    const listed = (await (env as unknown as { KV: KVNamespace }).KV.list({ prefix: `order:${order}` })).keys[0].metadata as Record<string, unknown>;
    expect(listed).toMatchObject({ s: "paid", v: "dodo", x: 1 });
    expect(listed.pa).toEqual(expect.any(Number));
    expect((await crew(env)("/api/admin/overview")).data).toMatchObject({ paid: 0, revenue: {} });
    // Back again, without the payment id (the session says it): the same licence, no second receipt.
    const again = await dj.call("/api/checkout/dodo/finish", { method: "POST", json: { order } });
    expect(again.data.licence.id).toBe(r.data.licence.id);
    expect(mails).toHaveLength(1);
  });

  it("a gift paid in test mode is a rehearsal too: a line nobody can redeem, as a test payment's licence is a demo's", async () => {
    world();
    const env = openSite({ ...MAIL, ...DODO });
    const dj = await buyer(env, "Pia");
    const { order } = (await dj.call("/api/checkout/dodo", { method: "POST", json: { ...buyOnce, gift: { for: "lena@example.test" } } })).data;
    const r = await dj.call("/api/checkout/dodo/finish", { method: "POST", json: { order, payment: "pay_1" } });
    expect(r.status).toBe(200);
    expect(r.data.gift).toMatchObject({ rehearsal: true });
    const lena = await person(env as never, "Lena");
    const redeemed = await lena.call("/redeem", { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" }, body: `voucher=${encodeURIComponent(r.data.gift.line)}` } as never);
    expect(redeemed.status).toBe(410);
  });

  it("will not finish an order with another order's payment, or with one Dodo did not take", async () => {
    let other = true;
    let status = "succeeded";
    world(() => (other ? { metadata: { order: "o_someoneelse" } } : { status }));
    const env = openSite({ ...MAIL, ...DODO });
    const dj = await buyer(env, "Pia");
    const { order } = (await dj.call("/api/checkout/dodo", { method: "POST", json: buyOnce })).data;
    const wrong = await dj.call("/api/checkout/dodo/finish", { method: "POST", json: { order, payment: "pay_9" } });
    expect(wrong.status).toBe(409);
    expect(wrong.data.licence).toBeUndefined();
    other = false;
    status = "processing";
    const clearing = await dj.call("/api/checkout/dodo/finish", { method: "POST", json: { order, payment: "pay_1" } });
    expect(clearing.data).toMatchObject({ processing: true, order: { status: "pending" } });
    status = "failed";
    const failed = await dj.call("/api/checkout/dodo/finish", { method: "POST", json: { order, payment: "pay_1" } });
    expect(failed.status).toBe(402);
    // Someone else cannot finish it at all.
    const ann = await buyer(env, "Ann");
    expect((await ann.call("/api/checkout/dodo/finish", { method: "POST", json: { order, payment: "pay_1" } })).status).toBe(404);
  });

  it("a buyer back before paying leaves the order open, and a payment made later is still finished by the webhook", async () => {
    let paid: string | null = null;
    const { mails } = world(() => (paid ? {} : { status: "failed" }));
    const env = openSite({ ...MAIL, ...DODO });
    const dj = await buyer(env, "Theo");
    const { order } = (await dj.call("/api/checkout/dodo", { method: "POST", json: buyOnce })).data;
    // A first try failed: the order says so.
    expect((await dj.call("/api/checkout/dodo/finish", { method: "POST", json: { order, payment: "pay_1" } })).status).toBe(402);
    // Then paid on Dodo's page, still open: the webhook takes it from failed to paid.
    paid = "pay_2";
    const event = { business_id: "bus_1", type: "payment.succeeded", timestamp: new Date().toISOString(), data: { payload_type: "Payment", payment_id: "pay_2" } };
    expect((await hook(env, event)).status).toBe(200);
    const kept = (await (env as unknown as { KV: KVNamespace }).KV.get(`order:${order}`, "json")) as { status: string; licence: string | null };
    expect(kept.status).toBe("paid");
    expect(kept.licence).toBeTruthy();
    expect(mails).toHaveLength(1);
  });

  it("a card and address that do not back the regional price: the payment is given back in full and the buyer told the price they do back", async () => {
    const { asked } = world(() => ({ currency: "USD", card_issuing_country: "US", billing: { country: "US" } }));
    const env = openSite({ ...MAIL, ...DODO, DODO_PRODUCT_USD: "pdt_DollarPwyw1" });
    const dj = await buyer(env, "Ravi");
    const inIndia = { ...buyOnce, country: "IN" };
    const q = await dj.call("/api/quote", { method: "POST", json: inIndia });
    const { order } = (await dj.call("/api/checkout/dodo", { method: "POST", json: inIndia })).data;
    expect(asked.find((a) => a.call === "POST /checkouts")!.body!.product_cart[0]).toEqual({ product_id: "pdt_DollarPwyw1", quantity: 1, amount: q.data.total });
    const r = await dj.call("/api/checkout/dodo/finish", { method: "POST", json: { order, payment: "pay_1" } });
    expect(r.status).toBe(409);
    expect(r.data.needsConfirm).toBe(true);
    expect(r.data.error).toContain("given back in full");
    expect(r.data.total).toBeGreaterThan(q.data.total);
    expect(r.data.licence).toBeUndefined();
    expect(asked.filter((a) => a.call === "POST /refunds").map((a) => a.body!.payment_id)).toEqual(["pay_1"]);
    const kept = (await (env as unknown as { KV: KVNamespace }).KV.get(`order:${order}`, "json")) as { status: string; licence?: string | null };
    expect(kept.status).toBe("refunded");
    expect(kept.licence ?? null).toBeNull();
  });

  it("a refund Dodo will not make: the order stays waiting for the crew, and the buyer is told who gives it back", async () => {
    world(() => ({ currency: "USD", card_issuing_country: "US", billing: { country: "US" } }), false);
    const env = openSite({ ...MAIL, ...DODO, DODO_PRODUCT_USD: "pdt_DollarPwyw1" });
    const dj = await buyer(env, "Sita");
    const { order } = (await dj.call("/api/checkout/dodo", { method: "POST", json: { ...buyOnce, country: "IN" } })).data;
    const r = await dj.call("/api/checkout/dodo/finish", { method: "POST", json: { order, payment: "pay_1" } });
    expect(r.status).toBe(409);
    expect(r.data.error).toContain("given back in full by the crew");
    const kept = (await (env as unknown as { KV: KVNamespace }).KV.get(`order:${order}`, "json")) as { status: string };
    expect(kept.status).toBe("pending");
  });

  it("the webhook finishes a payment whose buyer never came back, reads each delivery once, and a refund takes the licence back", async () => {
    const { asked, mails } = world();
    const env = openSite({ ...MAIL, ...DODO });
    const dj = await buyer(env, "Uma");
    const { order } = (await dj.call("/api/checkout/dodo", { method: "POST", json: buyOnce })).data;
    const event = { business_id: "bus_1", type: "payment.succeeded", timestamp: new Date().toISOString(), data: { payload_type: "Payment", payment_id: "pay_1" } };
    // A signature under another secret is refused, and nothing is asked of Dodo.
    expect((await hook(env, event, "msg_x", `whsec_${btoa("not the endpoint's secret at all!")}`)).status).toBe(400);
    expect(asked.filter((a) => a.call === "GET /payments/pay_1")).toHaveLength(0);
    expect((await hook(env, event, "msg_1")).status).toBe(200);
    const kept = (await (env as unknown as { KV: KVNamespace }).KV.get(`order:${order}`, "json")) as { status: string; licence: string | null };
    expect(kept.status).toBe("paid");
    expect(kept.licence).toBeTruthy();
    expect(mails).toHaveLength(1);
    // The same delivery again: read once.
    expect((await hook(env, event, "msg_1")).status).toBe(200);
    expect(asked.filter((a) => a.call === "GET /payments/pay_1")).toHaveLength(1);
    // The buyer comes back late: the licence the webhook made, not a second one.
    const back = await dj.call("/api/checkout/dodo/finish", { method: "POST", json: { order, payment: "pay_1" } });
    expect(back.data.licence.order).toBe(order);
    expect(mails).toHaveLength(1);
    // Refunded at Dodo: the order says so and the licence is taken back.
    expect((await hook(env, { ...event, type: "refund.succeeded", data: { payload_type: "Refund", payment_id: "pay_1", refund_id: "ref_1" } }, "msg_2")).status).toBe(200);
    const after = await dj.call("/api/checkout/dodo/finish", { method: "POST", json: { order, payment: "pay_1" } });
    expect(after.data.order.status).toBe("refunded");
    expect(after.data.licence.status).toBe("revoked");
  });
});
