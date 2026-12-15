/**
 * How each outreach campaign did, for the Outreach panel in Backstage:
 * from the people on its list to the letters that went or failed, the
 * people who wrote back and how soon, the answers the crew sent and how
 * soon, the gift codes taken, and the money paid with its discount codes.
 * Beside it, how each writer's campaigns did and how its drafts went, and
 * the people who wrote in without being written to.
 *
 * Only what is kept is counted. There is no delivery, bounce or open
 * receipt (no Resend webhook), so "sent" means Resend took the letter; a
 * reply is filed under the newest campaign its address was sent, so an
 * address on two campaigns answers for the newer one; and only the last
 * answer to a reply is kept. A campaign's writer is the provider whose
 * draft the crew chose (`outreach_draft`), empty when written by hand.
 *
 * Units: outreach keeps Unix seconds (`sent`, `at`, `answered`), a draft's
 * time taken is milliseconds (`ms`), and vouchers and orders keep
 * milliseconds. Every time span here is given in seconds.
 *
 * Bounded for Workers Free: about a dozen D1 queries, two KV listings with
 * the overview's caps, and at most `RECORDS_READ` voucher records read to
 * follow a discount code to the orders it paid for; the answer says when
 * any of them was cut short.
 */

import type { AppEnv } from "./env";
import { fail } from "./http";
import { paidFor } from "./insights";
import { giftState, type Campaign } from "./outreach";
import { orderList } from "./sales";
import { get, listed, type OrderMeta } from "./store";
import type { meta, VoucherRecord } from "./voucher";
import { writerOf } from "./writers";

/** The most voucher records read to follow discount codes to their orders. */
export const RECORDS_READ = 40;
const CAMPAIGNS = 50;
const ROWS = 5000;

type Cents = Record<string, number>;
type Gift = ReturnType<typeof giftState>;

/** The middle of a list of numbers (the mean of the two middles for an even count); null for none. Pure. */
export function median(xs: readonly number[]): number | null {
  if (!xs.length) return null;
  const s = [...xs].sort((a, b) => a - b);
  const mid = s.length >> 1;
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
}

export interface CampaignInsight {
  id: string;
  name: string;
  created: number;
  writer: string;
  gift_mode: Campaign["gift_mode"];
  percent: number;
  contacts: number;
  queued: number;
  sent: number;
  failed: number;
  /** Distinct addresses that wrote back, and how many messages. */
  repliers: number;
  replies: number;
  /** Replies the crew answered from Backstage, and the distinct people answered. */
  answered: number;
  answeredPeople: number;
  unread: number;
  replyRate: number | null;
  answerRate: number | null;
  /** Seconds from a person's letter going to their first reply, and from a reply to its answer: the median and how many. */
  firstReply: { median: number | null; n: number };
  toAnswer: { median: number | null; n: number };
  sends: { day: string; sent: number }[];
  failures: { error: string; n: number }[];
  domains: { domain: string; sent: number; repliers: number }[];
  gift: Gift;
  /** Paid orders made with this campaign's discount codes, and their money per currency. */
  orders: number;
  revenue: Cents;
}

export interface WriterInsight {
  /** The provider's id in `worker/writers.ts`, or "" for letters written by hand. */
  writer: string;
  label: string;
  campaigns: number;
  sent: number;
  repliers: number;
  replyRate: number | null;
  taken: number;
  allowed: number;
  takeRate: number | null;
  letters: Drafts;
  answers: Drafts;
}
/** A writer's drafts of one kind: offered, chosen, the seconds a draft that came back took on average, and those that failed. */
export interface Drafts {
  offered: number;
  chosen: number;
  seconds: number | null;
  errors: number;
}

export interface Insight {
  campaigns: CampaignInsight[];
  writers: WriterInsight[];
  /** Replies from people no campaign wrote to. */
  inbound: { replies: number; people: number; unread: number; answered: number; toAnswer: { median: number | null; n: number } };
  capped: { vouchers: boolean; orders: boolean; records: boolean };
}

const rate = (n: number, of: number) => (of ? n / of : null);
const noDrafts = (): Drafts => ({ offered: 0, chosen: 0, seconds: null, errors: 0 });

export async function insight(env: AppEnv): Promise<Insight> {
  const db = env.DB;
  if (!db) fail(503, "Outreach is not set up on this site yet.");
  const all = <T>(sql: string, ...args: unknown[]) =>
    db
      .prepare(sql)
      .bind(...args)
      .all<T>()
      .then((r) => r.results ?? []);
  const [camps, counts, heard, firsts, answers, sends, failures, domains, given, drafts] = await Promise.all([
    all<Campaign>(`SELECT * FROM outreach_campaign ORDER BY created DESC LIMIT ${CAMPAIGNS}`),
    all<{ campaign: string; status: string; n: number }>("SELECT campaign, status, COUNT(*) AS n FROM outreach_contact GROUP BY campaign, status"),
    all<{ campaign: string | null; replies: number; people: number; answered: number; answeredPeople: number; unread: number }>(
      "SELECT campaign, COUNT(*) AS replies, COUNT(DISTINCT email) AS people, COALESCE(SUM(answered IS NOT NULL), 0) AS answered, COUNT(DISTINCT CASE WHEN answered IS NOT NULL THEN email END) AS answeredPeople, COALESCE(SUM(seen = 0), 0) AS unread FROM outreach_reply GROUP BY campaign",
    ),
    // Each person's first reply against the moment their letter went: one contact per address and campaign (a unique index).
    all<{ campaign: string; wait: number }>(
      `SELECT r.campaign AS campaign, MIN(r.at) - c.sent AS wait FROM outreach_reply r JOIN outreach_contact c ON c.campaign = r.campaign AND c.email = r.email WHERE c.sent IS NOT NULL GROUP BY r.campaign, r.email LIMIT ${ROWS}`,
    ),
    all<{ campaign: string | null; wait: number }>(`SELECT campaign, answered - at AS wait FROM outreach_reply WHERE answered IS NOT NULL ORDER BY at DESC LIMIT ${ROWS}`),
    all<{ campaign: string; day: string; n: number }>("SELECT campaign, date(sent, 'unixepoch') AS day, COUNT(*) AS n FROM outreach_contact WHERE status = 'sent' AND sent IS NOT NULL GROUP BY campaign, day ORDER BY day"),
    all<{ campaign: string; error: string | null; n: number }>("SELECT campaign, error, COUNT(*) AS n FROM outreach_contact WHERE status = 'failed' GROUP BY campaign, error ORDER BY n DESC"),
    all<{ campaign: string; domain: string; sent: number; repliers: number }>(
      "SELECT c.campaign AS campaign, lower(substr(c.email, instr(c.email, '@') + 1)) AS domain, COUNT(DISTINCT c.email) AS sent, COUNT(DISTINCT r.email) AS repliers FROM outreach_contact c LEFT JOIN outreach_reply r ON r.campaign = c.campaign AND r.email = c.email WHERE c.status = 'sent' GROUP BY c.campaign, domain ORDER BY repliers DESC, sent DESC, domain",
    ),
    all<{ campaign: string; vouchers: string }>("SELECT campaign, vouchers FROM outreach_contact WHERE vouchers <> ''"),
    all<{ writer: string; kind: "letter" | "answer"; offered: number; chosen: number; ms: number | null; errors: number }>(
      "SELECT writer, kind, COUNT(*) AS offered, COALESCE(SUM(chosen), 0) AS chosen, AVG(CASE WHEN error IS NULL THEN ms END) AS ms, COALESCE(SUM(error IS NOT NULL), 0) AS errors FROM outreach_draft GROUP BY writer, kind",
    ),
  ]);

  // The gifts, as the dashboard reads them: each contact's vouchers against what KV lists of them.
  const [vouchers, orders] = await Promise.all([listed<ReturnType<typeof meta>>(env.KV, "voucher:", 20000), orderList(env)]);
  const states = new Map(vouchers.keys.filter((k) => k.metadata).map((k) => [k.name.slice(8), k.metadata!]));
  const idsOf = new Map<string, string[]>();
  for (const g of given) idsOf.set(g.campaign, [...(idsOf.get(g.campaign) ?? []), ...g.vouchers.split(",").filter(Boolean)]);

  // Discount codes followed to the orders they paid for: only codes taken at under 100%, at most RECORDS_READ records.
  const orderMeta = new Map(orders.keys.map((o) => [o.name.slice(6), o.metadata]));
  const wanted = camps.flatMap((c) => [...new Set(idsOf.get(c.id) ?? [])].filter((id) => (states.get(id)?.t ?? 0) > 0 && (states.get(id)?.p ?? 100) < 100).map((id) => ({ campaign: c.id, id })));
  const records = await Promise.all(wanted.slice(0, RECORDS_READ).map(async (w) => ({ ...w, r: await get<VoucherRecord>(env.KV, `voucher:${w.id}`) })));
  const money = new Map<string, { orders: number; revenue: Cents }>();
  for (const { campaign, r } of records) {
    const into = money.get(campaign) ?? { orders: 0, revenue: {} };
    for (const t of r?.taken ?? []) {
      const m = orderMeta.get(t.order) as OrderMeta | null | undefined;
      if (!paidFor(m)) continue;
      into.orders += 1;
      into.revenue[m!.c] = (into.revenue[m!.c] ?? 0) + m!.t;
    }
    money.set(campaign, into);
  }

  const n = (cid: string, status: string) => counts.find((x) => x.campaign === cid && x.status === status)?.n ?? 0;
  const waits = (rows: { campaign: string | null; wait: number }[], cid: string | null) => rows.filter((r) => r.campaign === cid).map((r) => Math.max(0, r.wait));
  const campaigns: CampaignInsight[] = camps.map((c) => {
    const h = heard.find((x) => x.campaign === c.id);
    const sent = n(c.id, "sent");
    const first = waits(firsts, c.id);
    const answer = waits(answers, c.id);
    const got = money.get(c.id);
    return {
      id: c.id,
      name: c.name,
      created: c.created,
      writer: c.writer ?? "",
      gift_mode: c.gift_mode,
      percent: c.percent,
      contacts: n(c.id, "queued") + sent + n(c.id, "failed"),
      queued: n(c.id, "queued"),
      sent,
      failed: n(c.id, "failed"),
      repliers: h?.people ?? 0,
      replies: h?.replies ?? 0,
      answered: h?.answered ?? 0,
      answeredPeople: h?.answeredPeople ?? 0,
      unread: h?.unread ?? 0,
      replyRate: rate(h?.people ?? 0, sent),
      answerRate: rate(h?.answered ?? 0, h?.replies ?? 0),
      firstReply: { median: median(first), n: first.length },
      toAnswer: { median: median(answer), n: answer.length },
      sends: sends.filter((s) => s.campaign === c.id).map((s) => ({ day: s.day, sent: s.n })),
      failures: failures.filter((f) => f.campaign === c.id).map((f) => ({ error: f.error || "(no reason kept)", n: f.n })),
      domains: domains.filter((d) => d.campaign === c.id).slice(0, 8).map((d) => ({ domain: d.domain, sent: d.sent, repliers: d.repliers })),
      gift: giftState(idsOf.get(c.id) ?? [], states),
      orders: got?.orders ?? 0,
      revenue: got?.revenue ?? {},
    };
  });

  // Per writer: its campaigns' figures, and every draft it made, chosen or not.
  const byWriter = new Map<string, WriterInsight>();
  const rowFor = (writer: string) => {
    const w = byWriter.get(writer) ?? { writer, label: writer ? (writerOf(writer)?.label ?? writer) : "By hand", campaigns: 0, sent: 0, repliers: 0, replyRate: null, taken: 0, allowed: 0, takeRate: null, letters: noDrafts(), answers: noDrafts() };
    byWriter.set(writer, w);
    return w;
  };
  for (const c of campaigns) {
    const w = rowFor(c.writer.split(":")[0]);
    w.campaigns += 1;
    w.sent += c.sent;
    w.repliers += c.repliers;
    w.taken += c.gift.taken;
    w.allowed += c.gift.allowed;
  }
  for (const d of drafts) {
    const w = rowFor(d.writer);
    w[d.kind === "answer" ? "answers" : "letters"] = { offered: d.offered, chosen: d.chosen, seconds: d.ms == null ? null : Math.round(d.ms / 100) / 10, errors: d.errors };
  }
  for (const w of byWriter.values()) {
    w.replyRate = rate(w.repliers, w.sent);
    w.takeRate = rate(w.taken, w.allowed);
  }

  const inbound = heard.find((h) => h.campaign === null);
  const inboundWaits = waits(answers, null);
  return {
    campaigns,
    writers: [...byWriter.values()].sort((a, b) => b.campaigns - a.campaigns || b.letters.offered - a.letters.offered || a.label.localeCompare(b.label)),
    inbound: { replies: inbound?.replies ?? 0, people: inbound?.people ?? 0, unread: inbound?.unread ?? 0, answered: inbound?.answered ?? 0, toAnswer: { median: median(inboundWaits), n: inboundWaits.length } },
    capped: { vouchers: vouchers.capped, orders: orders.capped, records: wanted.length > RECORDS_READ },
  };
}
