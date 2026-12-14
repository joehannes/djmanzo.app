/**
 * Money and licences, for Backstage's Insights: what was paid, on which day,
 * for what and through whom; how trials turn into purchases; how the codes
 * and vouchers given away are taken; and what licences stand.
 *
 * Everything is read from what KV lists beside each key -- an order's status,
 * total, currency, edition, plan, provider, when it was placed and paid
 * (`orderMeta`), a promo code's uses, a voucher's takes, a licence's edition
 * and state -- never from the records themselves, so one page of Backstage
 * costs a few KV listings rather than a read per order. Each listing is
 * capped as the overview caps it, and the answer says which caps were hit:
 * a figure from a cut list is a lower bound.
 *
 * Money is kept in cents per currency and never added across currencies.
 * Orders paid in a provider's test mode are left out and counted apart;
 * those written before 12 December 2026 carry no mark and cannot be told
 * apart without reading each order. A visit to the site is never tied to
 * an order here: Insights cannot know who a visitor was, by design.
 */

import type { AppEnv } from "./env";
import { dayOf, paidAt, paidFor, periods, ORDERS_READ, type OrderRow, type Period } from "./insights";
import { listed, type Listed } from "./store";

/** The windows a trial is given to turn into a purchase, in days. */
export const WINDOWS = [7, 14, 30] as const;
const DAY = 86_400_000;
export const PROMOS_READ = 10000;
export const VOUCHERS_READ = 20000;
export const LICENCES_READ = 10000;

type Cents = Record<string, number>;

/** Paid orders of one kind, with their money per currency. */
export interface Split {
  value: string;
  orders: number;
  revenue: Cents;
}

/** What the shop did in the period before, cut where the visits are cut (`Period.before.cut`). */
export interface Before {
  from: string;
  to: string;
  paid: number;
  revenue: Cents;
  trials: number;
  gifts: number;
}

/** The ways a licence is given, as an order says it. */
export const WAYS = ["bought", "gift voucher", "free code", "crew grant", "trial"] as const;
export type Way = (typeof WAYS)[number];
const WAY_OF: Record<string, Way> = { voucher: "gift voucher", free: "free code", grant: "crew grant", trial: "trial" };

export interface Money {
  days: number;
  since: string;
  to: string;
  /** Every currency money was paid in during the period. */
  currencies: string[];
  daily: { day: string; paid: number; revenue: Cents; trials: number; gifts: number }[];
  paid: number;
  revenue: Cents;
  refunded: { orders: number; revenue: Cents };
  by: { edition: Split[]; plan: Split[]; provider: Split[] };
  trials: { started: number; byEdition: { edition: string; started: number }[] };
  /** Gift vouchers redeemed and free codes used: licences given, not sold. */
  gifts: { taken: number };
  /** The licences given in the period, by way (a rehearsal and a test payment are not given). */
  licencesBy: { way: Way; count: number }[];
  /** The same figures for the period before; null when there is none. */
  before: Before | null;
  /**
   * Of every trial on record (not only this period's), those old enough for
   * each window, and how many of their accounts paid within it: per trial
   * edition, the first row for every edition together.
   */
  conversion: { edition: string; windows: { days: number; trials: number; paid: number }[] }[];
  promos: { campaign: string | null; codes: number; used: number; uses: number; allowed: number | null; off: number; expired: number }[];
  vouchers: { campaign: string | null; name: string | null; given: number; taken: number; allowed: number; passedOn: number; withdrawn: number }[];
  licences: { edition: string; status: string; count: number }[];
  /** Paid in a provider's test mode during the period: not in any figure above. */
  test: { orders: number; revenue: Cents };
  capped: { orders: boolean; promos: boolean; vouchers: boolean; licences: boolean };
}

const add = (into: Cents, c: string, t: number) => {
  into[c] = (into[c] ?? 0) + t;
};

/** Every order KV lists, as far as the cap reaches. */
export const orderList = (env: AppEnv) => listed<OrderRow["metadata"]>(env.KV, "order:", ORDERS_READ);

/**
 * Trials turned into purchases: for each window, the trials started at least
 * that long ago, and how many of their accounts made a paid order after the
 * trial began and within the window. A trial younger than a window is not
 * counted in it, so a week-old trial does not pull the 30-day rate down.
 * Pure, for the tests.
 */
export function conversion(orders: readonly OrderRow[], now: number): Money["conversion"] {
  const trials = orders.map((o) => o.metadata).filter((m) => m?.v === "trial" && !!m.u);
  const bought = new Map<string, number[]>();
  for (const o of orders) {
    const m = o.metadata;
    if (!m?.u || !paidFor(m)) continue;
    bought.set(m.u, [...(bought.get(m.u) ?? []), paidAt(m)]);
  }
  const rows = (edition: string, of: typeof trials) => ({
    edition,
    windows: WINDOWS.map((days) => {
      const old = of.filter((t) => now - t!.at >= days * DAY);
      const paid = old.filter((t) => (bought.get(t!.u!) ?? []).some((p) => p > t!.at && p - t!.at <= days * DAY)).length;
      return { days, trials: old.length, paid };
    }),
  });
  const editions = [...new Set(trials.map((t) => t!.e ?? "?"))].sort();
  return [rows("every edition", trials), ...editions.map((e) => rows(e, trials.filter((t) => (t!.e ?? "?") === e)))];
}

/** How each campaign's promo codes stand, from their metadata: made, used, uses of how many, switched off, run out. */
export function promoState(keys: readonly { metadata: { u?: number; m?: number | null; a?: boolean; c?: string | null; x?: number | null } | null }[], now: number): Money["promos"] {
  const out = new Map<string, Money["promos"][number]>();
  for (const k of keys) {
    const m = k.metadata;
    if (!m) continue;
    const key = m.c ?? "";
    const row = out.get(key) ?? { campaign: m.c ?? null, codes: 0, used: 0, uses: 0, allowed: 0, off: 0, expired: 0 };
    row.codes += 1;
    row.uses += m.u ?? 0;
    if ((m.u ?? 0) > 0) row.used += 1;
    // A code without a limit makes its campaign's allowance unlimited.
    row.allowed = row.allowed == null || m.m == null ? null : row.allowed + m.m;
    if (m.a === false) row.off += 1;
    if (m.x && m.x < now) row.expired += 1;
    out.set(key, row);
  }
  return [...out.values()].sort((a, b) => b.codes - a.codes);
}

type VoucherMeta = { t: number; r: boolean; s?: number; a?: number; c?: string };

/** How each campaign's vouchers stand, from their metadata: given, taken of how many, passed on, withdrawn. */
export function voucherState(keys: readonly { metadata: VoucherMeta | null }[], names: Map<string, string>): Money["vouchers"] {
  const out = new Map<string, Money["vouchers"][number]>();
  for (const k of keys) {
    const m = k.metadata;
    if (!m) continue;
    const key = m.c ?? "";
    const row = out.get(key) ?? { campaign: m.c ?? null, name: m.c ? (names.get(m.c) ?? null) : null, given: 0, taken: 0, allowed: 0, passedOn: 0, withdrawn: 0 };
    row.given += 1;
    row.taken += m.t ?? 0;
    row.allowed += m.a ? m.a : 1;
    row.passedOn += m.s ?? 0;
    if (m.r) row.withdrawn += 1;
    out.set(key, row);
  }
  return [...out.values()].sort((a, b) => b.given - a.given);
}

/** The names of the outreach campaigns a set of vouchers came from, when there is a database to ask. */
async function campaignNames(env: AppEnv, ids: string[]): Promise<Map<string, string>> {
  if (!env.DB || !ids.length) return new Map();
  const rows = await env.DB.prepare(`SELECT id, name FROM outreach_campaign WHERE id IN (${ids.map(() => "?").join(", ")})`).bind(...ids).all<{ id: string; name: string }>();
  return new Map((rows.results ?? []).map((r) => [r.id, r.name]));
}

/** A licence given for nothing: a gift voucher redeemed or a free code, not a test. */
export const giftOf = (m: OrderRow["metadata"]) => !!m && m.s === "paid" && !m.x && (m.v === "voucher" || m.v === "free");

/** Whether a licence stands: active, and not a rehearsal's. The overview and Money say it the same way. */
export const stands = (m: { s?: string; d?: boolean } | null | undefined) => !!m && m.s === "active" && !m.d;

export async function money(env: AppEnv, asked: Period | number, now = Date.now(), orders?: Listed<OrderRow["metadata"]>): Promise<Money> {
  const p = typeof asked === "number" ? periods({ range: `${asked}d` }, now) : asked;
  const fromMs = Date.parse(`${p.from}T00:00:00Z`);
  const end = Date.parse(`${p.to}T00:00:00Z`) + DAY;
  const [ordered, promos, vouchers, licences] = await Promise.all([
    orders ?? orderList(env),
    listed<{ u?: number; m?: number | null; a?: boolean; c?: string | null; x?: number | null }>(env.KV, "promo:", PROMOS_READ),
    listed<VoucherMeta>(env.KV, "voucher:", VOUCHERS_READ),
    listed<{ e?: string; s?: string; d?: boolean }>(env.KV, "licence:", LICENCES_READ),
  ]);
  const dayList = Array.from({ length: p.days }, (_, i) => dayOf(fromMs + i * DAY));
  const daily = new Map(dayList.map((day) => [day, { day, paid: 0, revenue: {} as Cents, trials: 0, gifts: 0 }]));
  const revenue: Cents = {};
  const refunded = { orders: 0, revenue: {} as Cents };
  const test = { orders: 0, revenue: {} as Cents };
  const splits = { edition: new Map<string, Split>(), plan: new Map<string, Split>(), provider: new Map<string, Split>() };
  const trialsBy = new Map<string, number>();
  const ways = new Map<Way, number>();
  const b = p.before;
  const bFrom = b ? Date.parse(`${b.from}T00:00:00Z`) : 0;
  const before: Before | null = b ? { from: b.from, to: b.to, paid: 0, revenue: {}, trials: 0, gifts: 0 } : null;
  const inBefore = (t: number) => !!b && t >= bFrom && t < b.cut;
  let paid = 0;
  let trials = 0;
  let gifts = 0;
  for (const o of ordered.keys) {
    const m = o.metadata;
    if (!m) continue;
    const placed = m.at >= fromMs && m.at < end;
    if (m.v === "trial") {
      if (placed) {
        trials += 1;
        trialsBy.set(m.e ?? "?", (trialsBy.get(m.e ?? "?") ?? 0) + 1);
        const d = daily.get(dayOf(m.at));
        if (d) d.trials += 1;
      } else if (before && inBefore(m.at)) before.trials += 1;
    }
    if (giftOf(m)) {
      if (placed) {
        gifts += 1;
        const d = daily.get(dayOf(m.at));
        if (d) d.gifts += 1;
      } else if (before && inBefore(m.at)) before.gifts += 1;
    }
    // A licence given in the period, by the way it was given: bought ones by when they were paid.
    const way: Way | undefined = paidFor(m) ? "bought" : m.s === "paid" && !m.x ? WAY_OF[m.v] : undefined;
    const when = paidAt(m);
    if (way && (way === "bought" ? when >= fromMs && when < end : placed)) ways.set(way, (ways.get(way) ?? 0) + 1);
    if (before && paidFor(m) && inBefore(when)) {
      before.paid += 1;
      add(before.revenue, m.c, m.t);
    }
    if (when < fromMs || when >= end) continue;
    if (m.s === "refunded" && (m.t ?? 0) > 0) {
      refunded.orders += 1;
      add(refunded.revenue, m.c, m.t);
    }
    if (m.x && m.s === "paid" && (m.t ?? 0) > 0) {
      test.orders += 1;
      add(test.revenue, m.c, m.t);
    }
    if (!paidFor(m)) continue;
    paid += 1;
    add(revenue, m.c, m.t);
    const d = daily.get(dayOf(when));
    if (d) {
      d.paid += 1;
      add(d.revenue, m.c, m.t);
    }
    for (const [k, v] of [["edition", m.e], ["plan", m.p], ["provider", m.v]] as const) {
      const value = String(v ?? "?");
      const row = splits[k].get(value) ?? { value, orders: 0, revenue: {} };
      row.orders += 1;
      add(row.revenue, m.c, m.t);
      splits[k].set(value, row);
    }
  }
  const sorted = (m: Map<string, Split>) => [...m.values()].sort((a, b) => b.orders - a.orders || a.value.localeCompare(b.value));
  const ids = [...new Set(vouchers.keys.map((k) => k.metadata?.c).filter((c): c is string => !!c))];
  const held = new Map<string, number>();
  for (const l of licences.keys) {
    if (!l.metadata || l.metadata.d) continue;
    const key = `${l.metadata.e ?? "?"}|${l.metadata.s ?? "?"}`;
    held.set(key, (held.get(key) ?? 0) + 1);
  }
  return {
    days: p.days,
    since: p.from,
    to: p.to,
    currencies: Object.keys(revenue).sort(),
    daily: [...daily.values()],
    paid,
    revenue,
    refunded,
    by: { edition: sorted(splits.edition), plan: sorted(splits.plan), provider: sorted(splits.provider) },
    trials: { started: trials, byEdition: [...trialsBy].map(([edition, started]) => ({ edition, started })).sort((a, b) => b.started - a.started) },
    gifts: { taken: gifts },
    licencesBy: WAYS.map((way) => ({ way, count: ways.get(way) ?? 0 })).filter((w) => w.count),
    before,
    conversion: conversion(ordered.keys, now),
    promos: promoState(promos.keys, now),
    vouchers: voucherState(vouchers.keys, await campaignNames(env, ids.slice(0, 90))),
    licences: [...held].map(([k, count]) => ({ edition: k.split("|")[0], status: k.split("|")[1], count })).sort((a, b) => a.edition.localeCompare(b.edition) || b.count - a.count),
    test,
    capped: { orders: ordered.capped, promos: promos.capped, vouchers: vouchers.capped, licences: licences.capped },
  };
}
