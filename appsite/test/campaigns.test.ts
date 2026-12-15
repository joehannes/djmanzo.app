/**
 * How each outreach campaign did (`worker/campaigns.ts`): the funnel from
 * the list to the money, reply and answer times, sends a day, failures,
 * domains, gifts taken, revenue from discount codes, the writers compared,
 * and people writing in. Seeded with rows whose every figure is known.
 */
import { describe, expect, it } from "vitest";
import { insight, median } from "../worker/campaigns";
import { crew, openSite, person } from "./people";

const T0 = 1_700_000_000; // 2023-11-14 22:13:20 UTC, in seconds as outreach keeps time
const HOUR = 3600;
const DAY = 86_400;

type Sql = { prepare(s: string): { run(...a: unknown[]): unknown } };
const sql = (env: never) => (env as unknown as { DB: { sqlite: Sql } }).DB.sqlite;
const kv = (env: never) => (env as unknown as { KV: KVNamespace }).KV;

async function world(env: never) {
  const db = sql(env);
  const camp = db.prepare("INSERT INTO outreach_campaign (id, name, subject, body, percent, created, gift_mode, writer) VALUES (?, ?, 'S', 'B', ?, ?, ?, ?)");
  camp.run("camp_a", "Beta thanks", 30, 1000, "code", "groq:llama-3.3-70b-versatile");
  camp.run("camp_b", "By hand", 100, 2000, "lines", "");
  const to = db.prepare("INSERT INTO outreach_contact (id, campaign, email, status, vouchers, sent, error) VALUES (?, ?, ?, ?, ?, ?, ?)");
  to.run("c1", "camp_a", "ana@school.test", "sent", "V-ANA", T0, null);
  to.run("c2", "camp_a", "ben@school.test", "sent", "V-BEN", T0 + 3 * HOUR, null);
  to.run("c3", "camp_a", "cy@band.test", "sent", "V-CY", T0 + DAY, null);
  to.run("c4", "camp_a", "hal@band.test", "sent", "V-HAL", T0 + DAY, null);
  to.run("c5", "camp_a", "dee@gmail.com", "failed", "", null, "the message was not accepted");
  to.run("c6", "camp_a", "eve@gmail.com", "failed", "", null, "the message was not accepted");
  to.run("c7", "camp_a", "fay@band.test", "failed", "", null, "Domain not verified");
  to.run("c8", "camp_a", "gus@school.test", "queued", "", null, null);
  to.run("c9", "camp_b", "ivy@x.test", "sent", "V-IVY", T0 + 100, null);
  const re = db.prepare("INSERT INTO outreach_reply (id, campaign, email, subject, body, at, seen, answered) VALUES (?, ?, ?, 'Re', 'Thanks', ?, ?, ?)");
  // Ana two hours after her letter (answered in half an hour), and again later; Ben ten minutes after his, which went three hours after hers (answered in an hour); Cy a day after his, unread.
  re.run("r1", "camp_a", "ana@school.test", T0 + 2 * HOUR, 1, T0 + 2 * HOUR + 1800);
  re.run("r2", "camp_a", "ana@school.test", T0 + 5 * HOUR, 1, null);
  re.run("r3", "camp_a", "ben@school.test", T0 + 3 * HOUR + 600, 1, T0 + 4 * HOUR + 600);
  re.run("r4", "camp_a", "cy@band.test", T0 + 2 * DAY, 0, null);
  // People nobody wrote to.
  re.run("r5", null, "stranger@else.test", T0, 1, T0 + 600);
  re.run("r6", null, "another@else.test", T0 + HOUR, 0, null);
  const draft = db.prepare("INSERT INTO outreach_draft (id, kind, writer, model, ms, error, chosen, at) VALUES (?, ?, ?, 'm', ?, ?, ?, ?)");
  draft.run("d1", "letter", "groq", 2000, null, 1, T0);
  draft.run("d2", "letter", "groq", 4000, null, 0, T0);
  draft.run("d3", "letter", "groq", 100, "Groq: busy", 0, T0);
  draft.run("d4", "answer", "groq", 1500, null, 1, T0);
  draft.run("d5", "letter", "gemini", 3000, null, 0, T0);

  // The codes: Ana's and Ben's discount taken and paid for (in two currencies, Ben's twice, once in test mode); Cy's and Hal's not; Ivy's gift taken.
  const voucher = (id: string, metadata: Record<string, unknown>, taken: { order: string }[] = []) =>
    kv(env).put(`voucher:${id}`, JSON.stringify({ payload: { id }, taken: taken.map((t) => ({ uid: "u", account: null, at: T0 * 1000, ...t })), revoked: false }), { metadata });
  await voucher("V-ANA", { e: "pro", p: 30, t: 1, r: false, c: "camp_a" }, [{ order: "o_ana" }]);
  await voucher("V-BEN", { e: "pro", p: 30, t: 2, r: false, c: "camp_a" }, [{ order: "o_ben" }, { order: "o_test" }]);
  await voucher("V-CY", { e: "pro", p: 30, t: 0, r: false, c: "camp_a" });
  await voucher("V-HAL", { e: "pro", p: 30, t: 0, r: true, c: "camp_a" });
  await voucher("V-IVY", { e: "pro", p: 100, t: 1, r: false, c: "camp_b" }, [{ order: "o_gift" }]);
  const order = (id: string, metadata: Record<string, unknown>) => kv(env).put(`order:${id}`, "{}", { metadata });
  await order("o_ana", { u: "ua", s: "paid", t: 1330, c: "EUR", e: "pro", p: "perpetual", v: "stripe", at: T0 * 1000 });
  await order("o_ben", { u: "ub", s: "paid", t: 1750, c: "USD", e: "pro", p: "perpetual", v: "paypal", at: T0 * 1000 });
  await order("o_test", { u: "ut", s: "paid", t: 1330, c: "EUR", e: "pro", p: "perpetual", v: "dodo", at: T0 * 1000, x: 1 });
  await order("o_gift", { u: "ui", s: "paid", t: 0, c: "EUR", e: "pro", p: "perpetual", v: "voucher", at: T0 * 1000 });
}

describe("campaign insight", () => {
  it("takes each campaign from its list to the money: sent, failed, replied, answered, codes taken, revenue from its discount codes", async () => {
    const env = openSite();
    await world(env);
    const got = await insight(env);
    const a = got.campaigns.find((c) => c.id === "camp_a")!;
    expect(a).toMatchObject({ name: "Beta thanks", contacts: 8, queued: 1, sent: 4, failed: 3, repliers: 3, replies: 4, answered: 2, answeredPeople: 2, unread: 1, replyRate: 0.75, answerRate: 0.5 });
    expect(a.gift).toMatchObject({ given: 4, taken: 3, allowed: 4, withdrawn: 1 });
    // Money in two currencies, never added; the test payment and the gift's order at nothing are not money.
    expect(a).toMatchObject({ orders: 2, revenue: { EUR: 1330, USD: 1750 } });
    const b = got.campaigns.find((c) => c.id === "camp_b")!;
    expect(b).toMatchObject({ sent: 1, repliers: 0, replyRate: 0, answerRate: null, orders: 0, revenue: {}, gift: { given: 1, taken: 1 } });
    expect(b.firstReply).toEqual({ median: null, n: 0 });
    expect(got.capped).toEqual({ vouchers: false, orders: false, records: false });
  });

  it("measures in seconds how soon people wrote back and how soon the crew answered, as medians", async () => {
    const env = openSite();
    await world(env);
    const a = (await insight(env)).campaigns.find((c) => c.id === "camp_a")!;
    // First replies, each against that person's own letter: Ben 600 s, Ana 7200 s (her second reply does not count), Cy a day.
    expect(a.firstReply).toEqual({ median: 7200, n: 3 });
    // Answers: half an hour and an hour; the middle of two is their mean.
    expect(a.toAnswer).toEqual({ median: 2700, n: 2 });
    expect(median([5, 1, 3])).toBe(3);
    expect(median([4, 1, 3, 2])).toBe(2.5);
    expect(median([])).toBeNull();
  });

  it("counts letters sent a day, groups the failures by reason and the replies by the recipients' domain", async () => {
    const env = openSite();
    await world(env);
    const a = (await insight(env)).campaigns.find((c) => c.id === "camp_a")!;
    expect(a.sends).toEqual([
      { day: "2023-11-14", sent: 1 },
      { day: "2023-11-15", sent: 3 },
    ]);
    expect(a.failures).toEqual([
      { error: "the message was not accepted", n: 2 },
      { error: "Domain not verified", n: 1 },
    ]);
    expect(a.domains).toEqual([
      { domain: "school.test", sent: 2, repliers: 2 },
      { domain: "band.test", sent: 2, repliers: 1 },
    ]);
  });

  it("sets the writers side by side: their campaigns' rates, and every draft offered, chosen, timed and failed", async () => {
    const env = openSite();
    await world(env);
    const { writers } = await insight(env);
    expect(writers.map((w) => w.label)).toEqual(["Groq", "By hand", "Google Gemini"]);
    expect(writers[0]).toEqual({
      writer: "groq",
      label: "Groq",
      campaigns: 1,
      sent: 4,
      repliers: 3,
      replyRate: 0.75,
      taken: 3,
      allowed: 4,
      takeRate: 0.75,
      // Milliseconds kept, seconds given: the two drafts that came back took 2 s and 4 s.
      letters: { offered: 3, chosen: 1, seconds: 3, errors: 1 },
      answers: { offered: 1, chosen: 1, seconds: 1.5, errors: 0 },
    });
    expect(writers[1]).toMatchObject({ writer: "", campaigns: 1, sent: 1, replyRate: 0, takeRate: 1, letters: { offered: 0 } });
    expect(writers[2]).toMatchObject({ writer: "gemini", campaigns: 0, replyRate: null, letters: { offered: 1, chosen: 0, seconds: 3, errors: 0 } });
  });

  it("keeps the people who wrote in without being written to apart from every campaign", async () => {
    const env = openSite();
    await world(env);
    expect((await insight(env)).inbound).toEqual({ replies: 2, people: 2, unread: 1, answered: 1, toAnswer: { median: 600, n: 1 } });
  });

  it("is read by the crew only", async () => {
    const env = openSite();
    await world(env);
    expect((await crew(env)("/api/admin/outreach/insight")).data.campaigns).toHaveLength(2);
    expect((await (await person(env, "Lena")).call("/api/admin/outreach/insight")).status).toBe(404);
  });
});
