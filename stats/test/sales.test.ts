/**
 * Money and licences (`worker/sales.ts`): what was paid, per day and per
 * currency, for what and through whom; trials turned into purchases within
 * a week, two and a month; the codes and vouchers given away and taken; the
 * licences that stand. Seeded with KV entries carrying the metadata the
 * Worker writes, so every figure is known before it is read.
 */
import { describe, expect, it } from "vitest";
import { periods } from "../worker/insights";
import { conversion, money } from "../worker/sales";
import { listed } from "../worker/store";
import { crew, openSite } from "./people";

const NOW = Date.parse("2026-11-30T12:00:00Z");
const DAY = 86_400_000;
const kv = (env: never) => (env as unknown as { KV: KVNamespace }).KV;
const put = (env: never, key: string, metadata: Record<string, unknown>) => kv(env).put(key, "{}", { metadata });
const db = (env: never) => (env as unknown as { DB: { sqlite: { prepare(s: string): { run(...a: unknown[]): unknown } } } }).DB.sqlite;

/** Trials and what came of them, all forty days old unless said. */
const TRIALS = {
  // Paid five days in: within every window.
  tA: { u: "uA", s: "paid", t: 0, c: "EUR", e: "pro", p: "trial", v: "trial", at: NOW - 40 * DAY },
  pA: { u: "uA", s: "paid", t: 1900, c: "EUR", e: "pro", p: "perpetual", v: "stripe", at: NOW - 35 * DAY, pa: NOW - 35 * DAY },
  // Paid exactly fourteen days in: within two weeks and a month, not one week.
  tB: { u: "uB", s: "paid", t: 0, c: "EUR", e: "pro", p: "trial", v: "trial", at: NOW - 40 * DAY },
  pB: { u: "uB", s: "paid", t: 1900, c: "EUR", e: "pro", p: "perpetual", v: "stripe", at: NOW - 26 * DAY, pa: NOW - 26 * DAY },
  // A Karaoke trial paid twenty days in, and one never paid.
  tC: { u: "uC", s: "paid", t: 0, c: "USD", e: "karaoke", p: "trial", v: "trial", at: NOW - 40 * DAY },
  pC: { u: "uC", s: "paid", t: 2500, c: "USD", e: "karaoke", p: "yearly", v: "paypal", at: NOW - 20 * DAY, pa: NOW - 20 * DAY },
  tD: { u: "uD", s: "paid", t: 0, c: "USD", e: "karaoke", p: "trial", v: "trial", at: NOW - 40 * DAY },
  // Ten days old, paid on the third: old enough for the week only.
  tE: { u: "uE", s: "paid", t: 0, c: "EUR", e: "pro", p: "trial", v: "trial", at: NOW - 10 * DAY },
  pE: { u: "uE", s: "paid", t: 1900, c: "EUR", e: "pro", p: "perpetual", v: "stripe", at: NOW - 7 * DAY, pa: NOW - 7 * DAY },
  // Two days old: too young for any window, but this week's.
  tF: { u: "uF", s: "paid", t: 0, c: "EUR", e: "pro", p: "trial", v: "trial", at: NOW - 2 * DAY },
  // Bought before the trial, and a test payment after it: neither is the trial turning into a purchase.
  tG: { u: "uG", s: "paid", t: 0, c: "EUR", e: "pro", p: "trial", v: "trial", at: NOW - 40 * DAY },
  pG: { u: "uG", s: "paid", t: 1900, c: "EUR", e: "pro", p: "perpetual", v: "stripe", at: NOW - 41 * DAY, pa: NOW - 41 * DAY },
  pG2: { u: "uG", s: "paid", t: 1900, c: "EUR", e: "pro", p: "perpetual", v: "dodo", at: NOW - 38 * DAY, pa: NOW - 38 * DAY, x: 1 },
  // Just past a window's end: paid eight days in (two weeks and a month, not one week), and a Karaoke one thirty and a half days in (none).
  tH: { u: "uH", s: "paid", t: 0, c: "EUR", e: "pro", p: "trial", v: "trial", at: NOW - 40 * DAY },
  pH: { u: "uH", s: "paid", t: 1900, c: "EUR", e: "pro", p: "perpetual", v: "stripe", at: NOW - 32 * DAY, pa: NOW - 32 * DAY },
  tI: { u: "uI", s: "paid", t: 0, c: "USD", e: "karaoke", p: "trial", v: "trial", at: NOW - 40 * DAY },
  pI: { u: "uI", s: "paid", t: 2500, c: "USD", e: "karaoke", p: "yearly", v: "paypal", at: NOW - 9.5 * DAY, pa: NOW - 9.5 * DAY },
};

async function shop(env: never) {
  for (const [id, m] of Object.entries(TRIALS)) await put(env, `order:${id}`, m);
  // This week: a Pro bought by card (paid yesterday), a Karaoke year through PayPal (placed two days ago, before `pa` was kept),
  // a test payment, a refund, and last week's order.
  await put(env, "order:o1", { u: "u1", s: "paid", t: 1900, c: "EUR", e: "pro", p: "perpetual", v: "stripe", at: NOW - DAY, pa: NOW - DAY });
  await put(env, "order:o2", { u: "u2", s: "paid", t: 2500, c: "USD", e: "karaoke", p: "yearly", v: "paypal", at: NOW - 2 * DAY });
  await put(env, "order:o3", { u: "u3", s: "paid", t: 1900, c: "EUR", e: "pro", p: "perpetual", v: "dodo", at: NOW - DAY, pa: NOW - DAY, x: 1 });
  await put(env, "order:o4", { u: "u4", s: "refunded", t: 1900, c: "EUR", e: "pro", p: "perpetual", v: "stripe", at: NOW - DAY, pa: NOW - DAY });
  await put(env, "order:o5", { u: "u5", s: "paid", t: 900, c: "EUR", e: "apprentice", p: "perpetual", v: "stripe", at: NOW - 9 * DAY, pa: NOW - 9 * DAY });
  await put(env, "order:o6", { u: "u6", s: "pending", t: 4900, c: "EUR", e: "full", p: "perpetual", v: "transfer", at: NOW - DAY });
}

describe("money and licences", () => {
  it("counts this period's paid orders and their money per day and per currency, never adding currencies, and leaves test payments out", async () => {
    const env = openSite();
    await shop(env);
    const m = await money(env, 7, NOW);
    expect(m).toMatchObject({ days: 7, since: "2026-11-24", paid: 2, revenue: { EUR: 1900, USD: 2500 }, currencies: ["EUR", "USD"] });
    expect(Object.keys(m.revenue)).toEqual(["EUR", "USD"]);
    expect(m.test).toEqual({ orders: 1, revenue: { EUR: 1900 } });
    expect(m.refunded).toEqual({ orders: 1, revenue: { EUR: 1900 } });
    expect(m.daily.filter((d) => d.paid || d.trials)).toEqual([
      { day: "2026-11-28", paid: 1, revenue: { USD: 2500 }, trials: 1, gifts: 0 },
      { day: "2026-11-29", paid: 1, revenue: { EUR: 1900 }, trials: 0, gifts: 0 },
    ]);
    expect(m.daily).toHaveLength(7);
    expect(m.by.edition).toEqual([
      { value: "karaoke", orders: 1, revenue: { USD: 2500 } },
      { value: "pro", orders: 1, revenue: { EUR: 1900 } },
    ]);
    expect(m.by.provider.map((s) => s.value)).toEqual(["paypal", "stripe"]);
    expect(m.by.plan.map((s) => s.value)).toEqual(["perpetual", "yearly"]);
    expect(m.trials).toEqual({ started: 1, byEdition: [{ edition: "pro", started: 1 }] });
    expect(m.capped).toEqual({ orders: false, promos: false, vouchers: false, licences: false });
  });

  it("turns trials into purchases within 7, 14 and 30 days, counting a trial only once it is old enough for the window", async () => {
    const env = openSite();
    await shop(env);
    const rows = Object.fromEntries((await money(env, 7, NOW)).conversion.map((c) => [c.edition, c.windows.map((w) => [w.days, w.trials, w.paid])]));
    expect(rows).toEqual({
      "every edition": [
        [7, 8, 2],
        [14, 7, 3],
        [30, 7, 4],
      ],
      karaoke: [
        [7, 3, 0],
        [14, 3, 0],
        [30, 3, 1],
      ],
      pro: [
        [7, 5, 2],
        [14, 4, 3],
        [30, 4, 3],
      ],
    });
  });

  it("is a pure reading of the order list: the same rows, the same answer", () => {
    const keys = Object.entries(TRIALS).map(([id, metadata]) => ({ name: `order:${id}`, metadata })) as never;
    expect(conversion(keys, NOW)[0].windows).toEqual([
      { days: 7, trials: 8, paid: 2 },
      { days: 14, trials: 7, paid: 3 },
      { days: 30, trials: 7, paid: 4 },
    ]);
    // A month later every trial is old enough for every window.
    expect(conversion(keys, NOW + 30 * DAY)[0].windows.map((w) => w.trials)).toEqual([9, 9, 9]);
    // With no trial at all, only the row of every edition: the page says "No trials yet" from that (`noConversion`).
    const none = [{ name: "order:a", metadata: { u: "u1", s: "cancelled", t: 11900, c: "EUR", e: "pro", p: "perpetual", v: "stripe", at: NOW - 9e8 } }] as never;
    expect(conversion(none, NOW).map((c) => c.edition)).toEqual(["every edition"]);
  });

  it("says how each campaign's promo codes and vouchers were taken, passed on and withdrawn, and which licences stand", async () => {
    const env = openSite();
    await put(env, "promo:ISLA-AAAA", { k: "percent", v: 10, u: 2, m: 5, a: true, b: null, c: "island", x: null });
    await put(env, "promo:ISLA-BBBB", { k: "percent", v: 10, u: 0, m: null, a: true, b: null, c: "island", x: null });
    await put(env, "promo:SPRING", { k: "fixed", v: 500, u: 1, m: 1, a: false, b: null, c: "spring", x: NOW - DAY });
    db(env).prepare("INSERT INTO outreach_campaign (id, name, subject, body, created) VALUES ('camp_1', 'Beta thanks', 'Thanks', 'Hi', 0)").run();
    await put(env, "voucher:V1", { e: "pro", p: 100, t: 1, r: false, c: "camp_1" });
    await put(env, "voucher:V2", { e: "pro", p: 100, t: 0, r: true, c: "camp_1" });
    await put(env, "voucher:V3", { e: "pro", p: 30, t: 2, r: false, s: 1, a: 5, c: "camp_1" });
    await put(env, "voucher:V4", { e: "karaoke", p: 100, t: 1, r: false });
    await put(env, "licence:L1", { u: "u1", e: "pro", p: "perpetual", s: "active", d: false });
    await put(env, "licence:L2", { u: "u2", e: "pro", p: "yearly", s: "active", d: false });
    await put(env, "licence:L3", { u: "u3", e: "pro", p: "perpetual", s: "revoked", d: false });
    await put(env, "licence:L4", { u: "u4", e: "karaoke", p: "perpetual", s: "active", d: true });
    const m = await money(env, 30, NOW);
    expect(m.promos).toEqual([
      { campaign: "island", codes: 2, used: 1, uses: 2, allowed: null, off: 0, expired: 0 },
      { campaign: "spring", codes: 1, used: 1, uses: 1, allowed: 1, off: 1, expired: 1 },
    ]);
    expect(m.vouchers).toEqual([
      { campaign: "camp_1", name: "Beta thanks", given: 3, taken: 3, allowed: 7, passedOn: 1, withdrawn: 1 },
      { campaign: null, name: null, given: 1, taken: 1, allowed: 1, passedOn: 0, withdrawn: 0 },
    ]);
    // A rehearsal's licence is not one that stands.
    expect(m.licences).toEqual([
      { edition: "pro", status: "active", count: 2 },
      { edition: "pro", status: "revoked", count: 1 },
    ]);
  });

  it("says when a listing was cut at its cap, so a figure read from it is a lower bound", async () => {
    const env = openSite();
    for (const id of ["a", "b", "c"]) await put(env, `order:${id}`, { s: "paid" });
    expect((await listed(kv(env), "order:", 2)).capped).toBe(true);
    expect((await listed(kv(env), "order:", 2)).keys).toHaveLength(2);
    expect((await listed(kv(env), "order:", 3)).capped).toBe(false);
  });

  it("comes with Insights, for the crew only", async () => {
    const env = openSite();
    await put(env, "order:o1", { u: "u1", s: "paid", t: 1900, c: "EUR", e: "pro", p: "perpetual", v: "stripe", at: Date.now() - 1000, pa: Date.now() - 1000 });
    const got = await crew(env)("/api/admin/insights?days=7");
    expect(got.data.money).toMatchObject({ paid: 1, revenue: { EUR: 1900 } });
    expect(got.data.report.now).toMatchObject({ visits: 0 });
  });

  it("sets the period beside the one before, cut at the same time of day, and counts gifts and licences by the way they were given", async () => {
    const env = openSite();
    const at = (iso: string) => Date.parse(iso);
    // This week (24 to 30 November, noon): a card purchase, a gift voucher, a free code, a trial, a crew grant, a rehearsal and a test payment.
    await put(env, "order:n1", { u: "u1", s: "paid", t: 1900, c: "EUR", e: "pro", p: "perpetual", v: "stripe", at: at("2026-11-29T10:00:00Z"), pa: at("2026-11-29T10:00:00Z") });
    await put(env, "order:n2", { u: "u2", s: "paid", t: 0, c: "EUR", e: "pro", p: "perpetual", v: "voucher", at: at("2026-11-28T10:00:00Z") });
    await put(env, "order:n3", { u: "u3", s: "paid", t: 0, c: "EUR", e: "pro", p: "perpetual", v: "free", at: at("2026-11-27T10:00:00Z") });
    await put(env, "order:n4", { u: "u4", s: "paid", t: 0, c: "EUR", e: "pro", p: "trial", v: "trial", at: at("2026-11-26T10:00:00Z") });
    await put(env, "order:n5", { u: "u5", s: "paid", t: 0, c: "EUR", e: "pro", p: "perpetual", v: "grant", at: at("2026-11-26T10:00:00Z") });
    await put(env, "order:n6", { u: "u6", s: "paid", t: 0, c: "EUR", e: "pro", p: "perpetual", v: "demo", at: at("2026-11-26T10:00:00Z") });
    await put(env, "order:n7", { u: "u7", s: "paid", t: 1900, c: "EUR", e: "pro", p: "perpetual", v: "voucher", at: at("2026-11-26T10:00:00Z"), x: 1 });
    // The week before (17 to 23 November): paid at 11:00 on its last day counts by noon; a gift at 13:00 has not come round yet.
    await put(env, "order:b1", { u: "b1", s: "paid", t: 2500, c: "USD", e: "karaoke", p: "yearly", v: "paypal", at: at("2026-11-23T11:00:00Z"), pa: at("2026-11-23T11:00:00Z") });
    await put(env, "order:b2", { u: "b2", s: "paid", t: 0, c: "EUR", e: "pro", p: "perpetual", v: "voucher", at: at("2026-11-23T13:00:00Z") });
    await put(env, "order:b3", { u: "b3", s: "paid", t: 0, c: "EUR", e: "pro", p: "trial", v: "trial", at: at("2026-11-17T00:00:00Z") });
    // Placed the week before by transfer, paid this week: this week's money, not the week before's.
    await put(env, "order:b4", { u: "b4", s: "paid", t: 4900, c: "EUR", e: "full", p: "perpetual", v: "transfer", at: at("2026-11-20T10:00:00Z"), pa: at("2026-11-30T09:00:00Z") });
    // Before both weeks.
    await put(env, "order:o1", { u: "o1", s: "paid", t: 0, c: "EUR", e: "pro", p: "perpetual", v: "voucher", at: at("2026-11-16T23:59:59Z") });
    const m = await money(env, periods({ range: "7d" }, NOW), NOW);
    expect(m).toMatchObject({ since: "2026-11-24", to: "2026-11-30", paid: 2, revenue: { EUR: 6800 }, trials: { started: 1 }, gifts: { taken: 2 } });
    expect(m.before).toEqual({ from: "2026-11-17", to: "2026-11-23", paid: 1, revenue: { USD: 2500 }, trials: 1, gifts: 0 });
    expect(m.licencesBy).toEqual([
      { way: "bought", count: 2 },
      { way: "gift voucher", count: 1 },
      { way: "free code", count: 1 },
      { way: "crew grant", count: 1 },
      { way: "trial", count: 1 },
    ]);
    expect(m.daily.map((d) => d.gifts)).toEqual([0, 0, 0, 1, 1, 0, 0]);
    // Later the same day, the gift at 13:00 a week ago has come round.
    expect((await money(env, periods({ range: "7d" }, at("2026-11-30T20:00:00Z")), at("2026-11-30T20:00:00Z"))).before).toMatchObject({ gifts: 1 });
    // Without a period before, none is said.
    expect((await money(env, periods({ range: "7d", compare: false }, NOW), NOW)).before).toBeNull();
  });
});
