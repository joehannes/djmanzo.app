/**
 * Insights: what visitors look at and look for, so the owner can give them
 * more of it — read in Backstage, never sold or shared.
 *
 * Kept without knowing who anyone is. There is no cookie and the browser
 * stores nothing for it; a visit is the first sixteen hex digits of a
 * SHA-256 of the day's secret salt, the connection's address and the
 * browser's name. The salt is random, kept in KV for two days and then
 * gone, so a visit cannot be traced back to an address nor followed from
 * one day to the next. The address itself is never stored. A browser that
 * sends Global Privacy Control or Do Not Track is not counted at all, nor
 * is anything that says it is a robot. What a visitor types into a search
 * or the assistant is kept as typed, with anything shaped like an address
 * or a phone number taken out. Rows are kept 90 days (`KEEP_DAYS`).
 *
 * The report (`report`) is read in SQL, in a handful of statements: every
 * visit of the period once (and of the period before, cut at the same time
 * of day), added up by site, country, language, device, look, day, hour,
 * weekday and the page it came in and left on. A period of up to 45 days is
 * set beside the one before it (`COMPARE_DAYS`), and only as far as visits
 * were recorded then (`coverage`). Hours and weekdays are read in the
 * crew's own time; days are UTC days. Any slice of fewer than three visits
 * is folded into "Other" or left out before it leaves the Worker (`fold`),
 * and a visit is never set against an account or an order: there is
 * nothing to join them on, by design. Paid orders and their money come
 * from what KV lists beside each order (`worker/sales.ts`), per currency,
 * never added across currencies.
 *
 * `suggest` turns the report into starting points: rules of thumb read from
 * the numbers, not conclusions. `advise` asks the site's AI for its reading
 * of the same numbers.
 */

import { z } from "zod";
import type { AppEnv } from "./env";
import { clientIp, fail } from "./http";
import { OverBudget } from "./model";
import type { Money } from "./sales";
import { provider, siteJson } from "./writers";
import type { OrderMeta } from "./store";
import { uncounted } from "../shared/uncounted";

export const KINDS = ["view", "leave", "section", "search", "ask", "click"] as const;
export type Kind = (typeof KINDS)[number];
export const KEEP_DAYS = 90;
/** The most one page sends at once, and the most a visit is counted for in a day (in one Worker). */
const BATCH = 40;
const DAILY = 1500;

const Hit = z.object({
  k: z.enum(KINDS),
  p: z.string().max(400),
  d: z.string().max(400).nullish(),
  n: z.number().finite().nullish(),
  s: z.number().int().min(0).max(1_000_000),
});
const Batch = z.object({
  events: z.array(Hit).max(BATCH),
  lang: z.string().max(8).nullish(),
  look: z.string().max(32).nullish(),
  ref: z.string().max(400).nullish(),
});

const ROBOT = /bot|crawl|spider|slurp|preview|headless|lighthouse|facebookexternalhit|curl|wget|python|node-fetch|go-http|java\//i;

export const dayOf = (t: number) => new Date(t).toISOString().slice(0, 10);

/**
 * An order someone paid money for: not a rehearsal, a trial, a crew's grant,
 * a free one, or one paid in a provider's test mode (`x`, marked since 12
 * December 2026; an older test order cannot be told apart from its metadata).
 */
export const paidFor = (o: { s?: string; v?: string; t?: number; x?: number } | null | undefined) => o?.s === "paid" && (o.t ?? 0) > 0 && !o.x && !["demo", "trial", "grant", "free"].includes(o.v ?? "");

/** The page's address alone: no query, no fragment, never longer than 120. */
export function cleanPath(p: string): string {
  const path = p.split(/[?#]/)[0].trim();
  return (path.startsWith("/") ? path : `/${path}`).slice(0, 120);
}

/** What was typed, without an address or a phone number in it. */
export function cleanWords(d: string | null | undefined): string | null {
  if (!d) return null;
  const s = d
    .replace(/[^\s@]+@[^\s@]+\.[^\s@]+/g, "[address]")
    .replace(/\+?\d[\d\s()./-]{6,}\d/g, "[number]")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 100);
  return s || null;
}

export function deviceOf(ua: string): "phone" | "tablet" | "computer" {
  if (/iPad|Tablet/i.test(ua) || (/Android/i.test(ua) && !/Mobile/i.test(ua))) return "tablet";
  return /Mobi|iPhone|Android/i.test(ua) ? "phone" : "computer";
}

let salted: { day: string; salt: string } | null = null;
async function saltFor(env: AppEnv, day: string): Promise<string> {
  if (salted?.day === day) return salted.salt;
  const key = `insights:salt:${day}`;
  let salt = await env.KV.get(key);
  if (!salt) {
    salt = [...crypto.getRandomValues(new Uint8Array(32))].map((b) => b.toString(16).padStart(2, "0")).join("");
    await env.KV.put(key, salt, { expirationTtl: 2 * 86400 });
  }
  salted = { day, salt };
  return salt;
}

async function visitOf(env: AppEnv, req: Request, day: string): Promise<string> {
  const bytes = new TextEncoder().encode(`${await saltFor(env, day)}|${clientIp(req)}|${req.headers.get("user-agent") ?? ""}`);
  return [...new Uint8Array(await crypto.subtle.digest("SHA-256", bytes))]
    .slice(0, 8)
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

const counted = new Map<string, number>();

/** One page's batch of what happened on it. Says nothing back: 204 whether kept or not. */
export async function record(env: AppEnv, req: Request, raw: unknown, now = Date.now()): Promise<void> {
  if (!env.DB) return;
  if (req.headers.get("sec-gpc") === "1" || req.headers.get("dnt") === "1") return;
  const ua = req.headers.get("user-agent") ?? "";
  if (!ua || ROBOT.test(ua)) return;
  const parsed = Batch.safeParse(raw);
  if (!parsed.success) return;
  // Backstage is never counted, even from a browser that still sends it.
  const b = { ...parsed.data, events: parsed.data.events.filter((e) => !uncounted(cleanPath(e.p))) };
  if (!b.events.length) return;
  const day = dayOf(now);
  const visit = await visitOf(env, req, day);
  const key = `${day}:${visit}`;
  const already = counted.get(key) ?? 0;
  if (already >= DAILY) return;
  if (counted.size > 50_000) counted.clear();
  counted.set(key, already + b.events.length);

  const own = new URL(req.url).hostname;
  let referrer: string | null = null;
  try {
    const host = b.ref ? new URL(b.ref).hostname.replace(/^www\./, "") : null;
    referrer = host && host !== own ? host.slice(0, 80) : null;
  } catch {
    referrer = null;
  }
  const country = (req as Request & { cf?: { country?: string } }).cf?.country ?? null;
  const device = deviceOf(ua);
  const insert = env.DB.prepare(
    "INSERT INTO hits (day, at, visit, seq, kind, path, detail, n, lang, look, country, device, referrer) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
  );
  await env.DB.batch(
    b.events.map((e) =>
      insert.bind(day, now, visit, e.s, e.k, cleanPath(e.p), cleanWords(e.d), e.n == null ? null : Math.round(e.n), b.lang?.slice(0, 8) ?? null, b.look?.slice(0, 32) ?? null, country === "XX" ? null : country, device, e.k === "view" ? referrer : null),
    ),
  );
  // Now and then, what is older than KEEP_DAYS goes.
  if (Math.random() < 0.02) await forget(env, now);
}

export async function forget(env: AppEnv, now = Date.now()): Promise<void> {
  if (!env.DB) return;
  await env.DB.prepare("DELETE FROM hits WHERE day < ?").bind(dayOf(now - KEEP_DAYS * 86400_000)).run();
}

// --- The period --------------------------------------------------------------------------

/** The longest period compared with the one before it: twice this must fit in `KEEP_DAYS`. */
export const COMPARE_DAYS = 45;
/** The most orders read for the paid figures, as the overview reads them. */
export const ORDERS_READ = 10000;
/** A slice of fewer visits than this is never shown on its own: it is folded into "Other" or left out. */
export const FEW = 3;
/** The fewest recorded days of the period before that are set beside this one, a day at a time. */
export const MIN_RECORDED = 7;

const DAY = 86_400_000;
const ISO = /^\d{4}-\d{2}-\d{2}$/;
const startOf = (day: string) => Date.parse(`${day}T00:00:00Z`);
const addDays = (day: string, n: number) => dayOf(startOf(day) + n * DAY);
/** Whole days from `a` to `b`. */
const daysFrom = (a: string, b: string) => Math.round((startOf(b) - startOf(a)) / DAY);

/** What the crew asked for: a preset (`7d`, `30d`, `90d`, any `Nd` up to 90), this month, or two days of their own. */
export interface RangeQuery {
  range: string;
  from?: string | null;
  to?: string | null;
  /** Set the period beside the one before it (on unless said otherwise). */
  compare?: boolean;
  /** The crew's own offset from UTC, in minutes east: hours and weekdays are read in it. */
  tz?: number;
}

/**
 * The days read, and the days set beside them. Days are UTC days, as they
 * are kept. A period that ends today ends now, and the one before it is cut
 * at the same time of day (`cut`), so a morning is never set against whole
 * days. Pure, for the tests.
 */
export interface Period {
  range: string;
  from: string;
  to: string;
  days: number;
  /** The last day is today, counted so far. */
  partial: boolean;
  tz: number;
  before: { from: string; to: string; days: number; cut: number } | null;
  /** Why there is no period before: not asked for, or too long for a whole one to be kept. */
  why: "off" | "too-long" | null;
}

const tzOf = (tz: unknown) => {
  const n = Number(tz);
  return Number.isInteger(n) && Math.abs(n) <= 840 ? n : 0;
};

export function periods(q: RangeQuery, now: number): Period {
  const today = dayOf(now);
  const oldest = addDays(today, -(KEEP_DAYS - 1));
  const clamp = (d: string) => (d < oldest ? oldest : d > today ? today : d);
  let range = q.range;
  let from: string;
  let to = today;
  let before: { from: string; to: string } | null = null;
  if (range === "month") {
    from = `${today.slice(0, 8)}01`;
    // The same day numbers of the month before, as far as it has them: 1 to 13 November for 1 to 13 December.
    const first = new Date(startOf(from));
    const last = dayOf(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() - 1, 1));
    const length = daysFrom(last, from);
    before = { from: last, to: addDays(last, Math.min(Number(today.slice(8)), length) - 1) };
  } else if (range === "custom" && ISO.test(q.from ?? "") && ISO.test(q.to ?? "") && !Number.isNaN(startOf(q.from!)) && !Number.isNaN(startOf(q.to!))) {
    from = clamp(q.from!);
    to = clamp(q.to!);
    if (from > to) [from, to] = [to, from];
  } else {
    const n = /^(\d{1,3})d$/.exec(range);
    const span = n ? Math.max(1, Math.min(KEEP_DAYS, Number(n[1]))) : 30;
    range = `${span}d`;
    from = addDays(today, -(span - 1));
  }
  const days = daysFrom(from, to) + 1;
  const partial = to === today;
  const tz = tzOf(q.tz);
  if (q.compare === false) return { range, from, to, days, partial, tz, before: null, why: "off" };
  if (days > COMPARE_DAYS) return { range, from, to, days, partial, tz, before: null, why: "too-long" };
  before ??= { from: addDays(from, -days), to: addDays(from, -1) };
  // The same moment of the day before's last day, or the end of it when this period ended before today.
  const cut = partial ? startOf(before.to) + (now - startOf(today)) : startOf(before.to) + DAY;
  return { range, from, to, days, partial, tz, before: { ...before, days: daysFrom(before.from, before.to) + 1, cut }, why: null };
}

/** The crew's query string (`?range=30d&compare=1&tz=60`, or the older `?days=30`) as a `RangeQuery`. */
export function rangeOf(p: { get(name: string): string | null }): RangeQuery {
  const days = p.get("days");
  return {
    range: p.get("range") || (days ? `${Math.round(Number(days)) || 30}d` : "30d"),
    from: p.get("from"),
    to: p.get("to"),
    compare: p.get("compare") !== "0",
    tz: tzOf(p.get("tz")),
  };
}

/**
 * How much of each period was recorded. Visits are only kept since the
 * first one came in (and for 90 days), so a period before that start is
 * partly empty for want of counting, not of visitors: set beside the days
 * it has, a day at a time, when it has at least a week of them, and not at
 * all when it has less. Shop figures are kept for good and always compare
 * whole periods.
 */
export interface Coverage {
  recorded: string | null;
  mode: "whole" | "per-day" | "none";
  nowDays: number;
  beforeDays: number;
  why: "off" | "too-long" | "too-little" | "nothing" | null;
}

export function coverage(p: Period, recorded: string | null): Coverage {
  const kept = (from: string, to: string) => (recorded == null || recorded > to ? 0 : daysFrom(recorded > from ? recorded : from, to) + 1);
  const nowDays = kept(p.from, p.to);
  if (!p.before) return { recorded, mode: "none", nowDays, beforeDays: 0, why: p.why };
  const beforeDays = kept(p.before.from, p.before.to);
  if (recorded == null) return { recorded, mode: "none", nowDays, beforeDays, why: "nothing" };
  if (beforeDays === p.before.days && p.before.days === p.days) return { recorded, mode: "whole", nowDays, beforeDays, why: null };
  if (beforeDays >= MIN_RECORDED) return { recorded, mode: "per-day", nowDays, beforeDays, why: null };
  return { recorded, mode: "none", nowDays, beforeDays, why: "too-little" };
}

// --- Privacy: no slice under three -------------------------------------------------------

/** A count of visits inside a slice, kept when it is none or at least `FEW`; one or two are said as "fewer than 3" (null). */
export const few = (n: number | null | undefined): number | null => (n == null ? null : n === 0 || n >= FEW ? n : null);

/**
 * Most visits first, then by name; the folded "Other" row (value null) always last. Names are
 * compared by code point, not `localeCompare`: the first `localeCompare` in a Worker sets up a
 * collator, about 5 ms of CPU on a cold start, half the 10 ms a free Worker has for the request.
 */
export const byName = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);
export const most = (a: { value: string | null; visits: number }, b: { value: string | null; visits: number }) =>
  a.value === null ? 1 : b.value === null ? -1 : b.visits - a.visits || byName(a.value, b.value);

/**
 * Slices of fewer than `FEW` visits folded into one "Other" row (value
 * null), made by `other` from the rows it takes in. "Other" is shown only
 * when it reaches `FEW` itself, as `other` counts it: where one visit can
 * be in several slices (pages, presses) that is each visit once, not the
 * slices added up. Otherwise it is left out, and `dropped` says how many
 * slices went. Pure, for the tests.
 */
export function fold<T extends { visits: number }>(rows: readonly T[], other: (rest: T[]) => T): { rows: T[]; dropped: number } {
  const kept = rows.filter((r) => r.visits >= FEW);
  const rest = rows.filter((r) => r.visits < FEW);
  const folded = rest.length ? other(rest) : null;
  if (folded && folded.visits >= FEW) return { rows: [...kept, folded], dropped: 0 };
  return { rows: kept, dropped: rest.length };
}

// --- The report ------------------------------------------------------------------------

/** What visits did, added up over a period. A visit is one browser's day. */
export interface Figures {
  visits: number;
  views: number;
  /** Visits that opened at least one page, and those that opened one only. */
  viewed: number;
  single: number;
  /** Different pages each visit opened, added up. */
  pages: number;
  features: number;
  pricing: number;
  download: number;
  trial: number;
  checkout: number;
  signin: number;
}
/** One site people came from ('' for none: typed, a bookmark, or not said; null for the folded rest). */
export interface Source {
  value: string | null;
  visits: number;
  /** Visits from it in the period before: null when fewer than 3, or nothing to set beside. */
  before: number | null;
  /** Of its visits, those that pressed a download: null when fewer than 3. */
  download: number | null;
}
export interface Count {
  value: string | null;
  visits: number;
}
export interface PageRow {
  /** null: the pages under 3 visits each, together. */
  path: string | null;
  visits: number;
  views: number;
  seconds: number | null;
  before: number | null;
  entries: number | null;
  exits: number | null;
}
export interface Campaign {
  id: string;
  name: string;
  created: number;
  /** What its codes take off: 100 gives the edition (a gift), less is a discount. */
  percent: number;
  contacts: number;
  sent: number;
  failed: number;
  queued: number;
  wroteBack: number;
  lastSent: number | null;
}

export interface Report {
  period: Period;
  coverage: Coverage;
  now: Figures;
  before: Figures | null;
  /** Every day of the period; `before` is the day as far into the period before, when it was recorded. */
  daily: { day: string; visits: number; views: number; download: number; before: number | null }[];
  /** Visits by the hour and the weekday (0 Monday) they began, in the crew's own time (`period.tz`). */
  hours: number[];
  weekdays: number[];
  sources: Source[];
  who: { country: Count[]; lang: Count[]; device: Count[]; look: Count[] };
  pages: PageRow[];
  searches: { where: string; words: string; times: number; visits: number; found: number | null }[];
  asks: { words: string; times: number; visits: number }[];
  clicks: { what: string | null; times: number; visits: number }[];
  /** How many searched or asked words were left out for coming from fewer than 3 visits. */
  few: { searches: number; asks: number };
  /** How far down the home page visits read: each section reached by three visits or more, of the home page's visits. */
  sections: { section: string; visits: number; share: number | null }[];
  homeVisits: number;
  community: { what: string; now: number; before: number | null }[];
  campaigns: Campaign[];
}

/** An order as KV lists it: its key and what `orderMeta` put beside it. */
export type OrderRow = { name: string; metadata: OrderMeta | null };

/** When an order counts as paid: when it was, or, before that was kept (12 December 2026), when it was placed. */
export const paidAt = (m: { at?: number; pa?: number } | null | undefined) => m?.pa ?? m?.at ?? 0;

const one = <T>(r: { results?: T[] }) => r.results ?? [];
const EMPTY: Figures = { visits: 0, views: 0, viewed: 0, single: 0, pages: 0, features: 0, pricing: 0, download: 0, trial: 0, checkout: 0, signin: 0 };

/**
 * Every visit of both periods once, as one row (`v`), then added up along
 * each way of slicing it (`d`). A visit's columns are the same on all its
 * rows, so `MAX` picks them; where it came in and left are its first and
 * last page by (at, seq). A visit of the period before counts only when it
 * began before `cut`. Only the totals, the sites and the days are needed
 * of the period before. The last row is when recording began.
 */
const CUBE = `WITH v AS (
 SELECT MIN(day) AS day, CASE WHEN MIN(day) >= ?1 THEN 'now' ELSE 'before' END AS period,
  MAX(referrer) AS ref, MAX(country) AS country, MAX(lang) AS lang, MAX(device) AS device, MAX(look) AS look,
  CAST(strftime('%H', MIN(at) / 1000, 'unixepoch', ?4) AS INTEGER) AS hour,
  (CAST(strftime('%w', MIN(at) / 1000, 'unixepoch', ?4) AS INTEGER) + 6) % 7 AS weekday,
  substr(MIN(CASE WHEN kind = 'view' THEN printf('%015d%07d', at, seq) || path END), 23) AS entry,
  substr(MAX(CASE WHEN kind = 'view' THEN printf('%015d%07d', at, seq) || path END), 23) AS exit,
  SUM(kind = 'view') AS views, COUNT(DISTINCT CASE WHEN kind = 'view' THEN path END) AS pages,
  MAX(kind = 'view' AND (path = '/features' OR path LIKE '/features/%')) AS features,
  MAX(kind = 'view' AND (path = '/pricing' OR path LIKE '/pricing/%')) AS pricing,
  MAX(kind = 'click' AND detail LIKE 'download%') AS download,
  MAX(kind = 'click' AND detail = 'trial') AS trial,
  MAX(kind = 'click' AND detail LIKE 'checkout%') AS checkout,
  MAX(kind = 'click' AND detail LIKE 'signin%') AS signin
 FROM hits WHERE day >= ?2 AND day <= ?3
 GROUP BY visit HAVING MIN(day) >= ?1 OR MIN(at) < ?5),
 d(col) AS (VALUES ('total'), ('ref'), ('country'), ('lang'), ('device'), ('look'), ('day'), ('hour'), ('weekday'), ('entry'), ('exit'))
SELECT d.col AS col, v.period AS period,
 CASE d.col WHEN 'ref' THEN COALESCE(v.ref, '') WHEN 'country' THEN COALESCE(v.country, '') WHEN 'lang' THEN COALESCE(v.lang, '') WHEN 'device' THEN COALESCE(v.device, '') WHEN 'look' THEN COALESCE(v.look, '')
  WHEN 'day' THEN v.day WHEN 'hour' THEN CAST(v.hour AS TEXT) WHEN 'weekday' THEN CAST(v.weekday AS TEXT) WHEN 'entry' THEN COALESCE(v.entry, '') WHEN 'exit' THEN COALESCE(v.exit, '') ELSE '' END AS value,
 COUNT(*) AS visits, SUM(v.views) AS views, SUM(v.pages > 0) AS viewed, SUM(v.pages = 1) AS single, SUM(v.pages) AS pages,
 SUM(v.features) AS features, SUM(v.pricing) AS pricing, SUM(v.download) AS download, SUM(v.trial) AS trial, SUM(v.checkout) AS checkout, SUM(v.signin) AS signin
FROM v CROSS JOIN d
WHERE v.period = 'now' OR d.col IN ('total', 'ref', 'day')
GROUP BY d.col, v.period, value
UNION ALL SELECT 'recorded', 'now', MIN(day), 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0 FROM hits`;

/**
 * Each page's views, visits and time on it, in both periods; the period before cut where the cube cuts it.
 * Then the pages of fewer than `FEW` visits this period together ('now rest', 'before rest'), each visit
 * counted once however many of them it opened: added up page by page, one visit to three of them would
 * be three, and an "Other" of one visit would be shown.
 */
const PAGES = `WITH p AS (SELECT CASE WHEN day >= ?1 THEN 'now' ELSE 'before' END AS period, path,
 SUM(kind = 'view') AS views, COUNT(DISTINCT CASE WHEN kind = 'view' THEN visit END) AS visits,
 AVG(CASE WHEN kind = 'leave' AND n BETWEEN 500 AND 1800000 THEN n END) AS ms
FROM hits WHERE kind IN ('view', 'leave') AND day >= ?2 AND day <= ?3 AND (day >= ?1 OR at < ?4)
GROUP BY period, path HAVING views > 0)
SELECT period, path, views, visits, ms FROM p
UNION ALL SELECT CASE WHEN day >= ?1 THEN 'now rest' ELSE 'before rest' END, NULL, COUNT(*), COUNT(DISTINCT visit), NULL
FROM hits WHERE kind = 'view' AND day >= ?2 AND day <= ?3 AND (day >= ?1 OR at < ?4)
 AND path IN (SELECT path FROM p WHERE period = 'now' AND visits < ${FEW})
GROUP BY 1`;

/**
 * What was searched (by box), asked and pressed, and which home page sections were reached, this period.
 * Then the presses of fewer than `FEW` visits together ('click rest'), each visit counted once, as `PAGES` does.
 */
const TEXT = `WITH t AS (SELECT kind, CASE WHEN kind IN ('search', 'section') THEN path ELSE '' END AS place, lower(detail) AS words, MIN(detail) AS said,
 COUNT(*) AS times, COUNT(DISTINCT visit) AS visits, MAX(n) AS found
FROM hits WHERE kind IN ('search', 'ask', 'click', 'section') AND day >= ?1 AND day <= ?2 AND detail IS NOT NULL
GROUP BY kind, place, words)
SELECT kind, place, words, said, times, visits, found FROM t
UNION ALL SELECT 'click rest', '', NULL, NULL, COUNT(*), COUNT(DISTINCT visit), NULL
FROM hits WHERE kind = 'click' AND day >= ?1 AND day <= ?2 AND detail IS NOT NULL
 AND lower(detail) IN (SELECT words FROM t WHERE kind = 'click' AND visits < ${FEW})`;

/** Outboard and Talkback, new in the period and in the one before (cut where the visits are). */
const COMMUNITY = `SELECT 'posts' AS what, COALESCE(SUM(created >= ?1), 0) AS now, COALESCE(SUM(created < ?1 AND created < ?4), 0) AS before FROM posts WHERE created >= ?2 AND created < ?3
UNION ALL SELECT 'comments', COALESCE(SUM(created >= ?1), 0), COALESCE(SUM(created < ?1 AND created < ?4), 0) FROM comments WHERE created >= ?2 AND created < ?3
UNION ALL SELECT 'packs', COALESCE(SUM(created >= ?1), 0), COALESCE(SUM(created < ?1 AND created < ?4), 0) FROM items WHERE created >= ?2 AND created < ?3
UNION ALL SELECT 'ratings', COALESCE(SUM(created >= ?1), 0), COALESCE(SUM(created < ?1 AND created < ?4), 0) FROM ratings WHERE created >= ?2 AND created < ?3
UNION ALL SELECT 'pack downloads', COALESCE(SUM(at >= ?1), 0), COALESCE(SUM(at < ?1 AND at < ?4), 0) FROM downloads WHERE at >= ?2 AND at < ?3`;

/** The three campaigns written to most lately: counts only, since each began (outreach keeps Unix seconds). */
const CAMPAIGNS = `SELECT c.id, c.name, c.created, c.percent, COUNT(k.id) AS contacts, COALESCE(SUM(k.status = 'sent'), 0) AS sent,
 COALESCE(SUM(k.status = 'failed'), 0) AS failed, COALESCE(SUM(k.status = 'queued'), 0) AS queued,
 (SELECT COUNT(DISTINCT lower(r.email)) FROM outreach_reply r WHERE r.campaign = c.id) AS wrote_back, MAX(k.sent) AS last_sent
FROM outreach_campaign c LEFT JOIN outreach_contact k ON k.campaign = c.id
GROUP BY c.id ORDER BY COALESCE(MAX(k.sent), c.created) DESC LIMIT 3`;

type CubeRow = Figures & { col: string; period: "now" | "before"; value: string };

/** The tz offset as SQLite's modifier: "+60 minutes". */
const modifier = (tz: number) => `${tz < 0 ? "-" : "+"}${Math.abs(tz)} minutes`;

export async function report(env: AppEnv, asked: RangeQuery | number | Period, now = Date.now()): Promise<Report> {
  const p: Period = typeof asked === "number" ? periods({ range: `${asked}d` }, now) : "days" in asked && "partial" in asked ? asked : periods(asked, now);
  const db = env.DB;
  if (!db) fail(503, "Insights are kept in the D1 database, which this site has not got.");
  const first = p.before?.from ?? p.from;
  const cut = p.before?.cut ?? 0;
  const fromMs = startOf(p.from);
  const end = startOf(p.to) + DAY;
  const [cube, pageRows, text, community, campaigns] = await Promise.all([
    db.prepare(CUBE).bind(p.from, first, p.to, modifier(p.tz), cut).all<CubeRow>().then(one),
    db.prepare(PAGES).bind(p.from, first, p.to, cut).all<{ period: string; path: string; views: number; visits: number; ms: number | null }>().then(one),
    db.prepare(TEXT).bind(p.from, p.to).all<{ kind: string; place: string; words: string; said: string; times: number; visits: number; found: number | null }>().then(one),
    db.prepare(COMMUNITY).bind(fromMs, startOf(first), end, p.before ? cut : 0).all<{ what: string; now: number; before: number }>().then(one),
    db.prepare(CAMPAIGNS).all<{ id: string; name: string; created: number; percent: number; contacts: number; sent: number; failed: number; queued: number; wrote_back: number; last_sent: number | null }>().then(one),
  ]);

  const recorded = (cube.find((r) => r.col === "recorded")?.value as string | null) ?? null;
  const cov = coverage(p, recorded);
  const rows = (col: string, period: "now" | "before" = "now") => cube.filter((r) => r.col === col && r.period === period);
  const figures = (r: CubeRow | undefined): Figures => (r ? { ...EMPTY, ...Object.fromEntries(Object.keys(EMPTY).map((k) => [k, Number(r[k as keyof Figures] ?? 0)])) } : { ...EMPTY });
  const nowTotals = figures(rows("total")[0]);
  const beforeTotals = p.before ? figures(rows("total", "before")[0]) : null;

  const byDay = new Map(rows("day").map((r) => [r.value, r]));
  const beforeByDay = new Map(rows("day", "before").map((r) => [r.value, r.visits]));
  const daily = Array.from({ length: p.days }, (_, i) => {
    const day = addDays(p.from, i);
    const r = byDay.get(day);
    const was = p.before && i < p.before.days ? addDays(p.before.from, i) : null;
    const kept = was != null && cov.mode !== "none" && recorded != null && was >= recorded;
    return { day, visits: r?.visits ?? 0, views: r?.views ?? 0, download: r?.download ?? 0, before: kept ? (beforeByDay.get(was!) ?? 0) : null };
  });
  const hours = Array.from({ length: 24 }, (_, h) => rows("hour").find((r) => Number(r.value) === h)?.visits ?? 0);
  const weekdays = Array.from({ length: 7 }, (_, w) => rows("weekday").find((r) => Number(r.value) === w)?.visits ?? 0);

  // Where they came from, the period before beside it only when it can be: a whole one.
  const whole = cov.mode === "whole";
  const beforeRef = new Map(rows("ref", "before").map((r) => [r.value, r.visits]));
  const sourceRows: Source[] = rows("ref").map((r) => ({ value: r.value, visits: r.visits, before: whole ? (beforeRef.get(r.value) ?? 0) : null, download: r.download }));
  const sources = fold(sourceRows, (rest) => ({
    value: null,
    visits: rest.reduce((a, r) => a + r.visits, 0),
    before: whole ? rest.reduce((a, r) => a + (r.before ?? 0), 0) : null,
    download: rest.reduce((a, r) => a + (r.download ?? 0), 0),
  }))
    .rows.sort(most)
    .map((s) => ({ ...s, before: few(s.before), download: few(s.download) }));
  const counts = (col: string) =>
    fold(
      rows(col).map((r): Count => ({ value: r.value, visits: r.visits })),
      (rest) => ({ value: null, visits: rest.reduce((a, r) => a + r.visits, 0) }),
    ).rows.sort(most);

  // Pages, with where visits came in and left, and the period before (whole only).
  const entries = new Map(rows("entry").map((r) => [r.value, r.visits]));
  const exits = new Map(rows("exit").map((r) => [r.value, r.visits]));
  const beforePages = new Map(pageRows.filter((r) => r.period === "before").map((r) => [r.path, r.visits]));
  const pageList: PageRow[] = pageRows
    .filter((r) => r.period === "now")
    .map((r) => ({ path: r.path, visits: r.visits, views: r.views, seconds: r.ms == null ? null : Math.round(r.ms / 100) / 10, before: whole ? (beforePages.get(r.path) ?? 0) : null, entries: entries.get(r.path) ?? 0, exits: exits.get(r.path) ?? 0 }));
  const homeVisits = pageList.find((r) => r.path === "/")?.visits ?? 0;
  // The small pages together, each visit once (`PAGES`); where it came in and left are a visit's one each, so they add up.
  const restOf = (period: string) => pageRows.find((r) => r.period === period)?.visits ?? 0;
  const pages = fold(pageList, (rest) => ({
    path: null,
    visits: restOf("now rest"),
    views: rest.reduce((a, r) => a + r.views, 0),
    seconds: null,
    before: whole ? restOf("before rest") : null,
    entries: rest.reduce((a, r) => a + (r.entries ?? 0), 0),
    exits: rest.reduce((a, r) => a + (r.exits ?? 0), 0),
  }))
    .rows.map((r) => ({ ...r, before: few(r.before), entries: few(r.entries), exits: few(r.exits) }))
    .sort((a, b) => (a.path === null ? 1 : b.path === null ? -1 : b.visits - a.visits || b.views - a.views));

  // Words: only those that came from at least three visits are said.
  const byVisits = <T extends { visits: number; times: number }>(a: T, b: T) => b.visits - a.visits || b.times - a.times;
  const search = text.filter((t) => t.kind === "search");
  const ask = text.filter((t) => t.kind === "ask");
  const searches = search.filter((t) => t.visits >= FEW).map((t) => ({ where: t.place, words: t.words, times: t.times, visits: t.visits, found: t.found })).sort(byVisits);
  const asks = ask.filter((t) => t.visits >= FEW).map((t) => ({ words: t.said, times: t.times, visits: t.visits })).sort(byVisits);
  const clicks = fold(
    text.filter((t) => t.kind === "click").map((t) => ({ what: t.words as string | null, times: t.times, visits: t.visits })),
    // The small presses together, each visit once (`TEXT`).
    (rest) => ({ what: null, times: rest.reduce((a, r) => a + r.times, 0), visits: text.find((t) => t.kind === "click rest")?.visits ?? 0 }),
  ).rows.sort((a, b) => (a.what === null ? 1 : b.what === null ? -1 : byVisits(a, b)));
  // A section's name comes from the visitor's browser like a search's words: one reached by fewer than three visits is not said.
  const sections = text
    .filter((t) => t.kind === "section" && t.place === "/" && t.visits >= FEW)
    .map((t) => ({ section: t.said, visits: t.visits, share: homeVisits ? Math.min(1, t.visits / homeVisits) : null }));

  return {
    period: p,
    coverage: cov,
    now: nowTotals,
    before: cov.mode === "none" ? null : beforeTotals,
    daily,
    hours,
    weekdays,
    sources,
    who: { country: counts("country"), lang: counts("lang"), device: counts("device"), look: counts("look") },
    pages,
    searches,
    asks,
    clicks,
    few: { searches: search.length - searches.length, asks: ask.length - asks.length },
    sections,
    homeVisits,
    community: community.map((c) => ({ what: c.what, now: c.now, before: p.before ? c.before : null })),
    campaigns: campaigns.map((c) => ({ id: c.id, name: c.name, created: c.created * 1000, percent: c.percent ?? 100, contacts: c.contacts, sent: c.sent, failed: c.failed, queued: c.queued, wroteBack: c.wrote_back, lastSent: c.last_sent == null ? null : c.last_sent * 1000 })),
  };
}

// --- Starting points ---------------------------------------------------------------------

export interface Idea {
  area: "first look" | "finding" | "asking" | "reading" | "buying" | "devices" | "languages" | "arriving" | "too early";
  saw: string;
  idea: string;
}

const pct = (x: number) => `${Math.round(x * 100)}%`;
/** The site's own languages by their English names, for the ideas; any other is said as its code (no `Intl` here: see `byName`). */
const LANGUAGE: Record<string, string> = { en: "English", es: "Spanish", pt: "Portuguese", de: "German", fr: "French", it: "Italian", ja: "Japanese" };

/** Rules of thumb read from the report: where to look first, not what is true. */
export function suggest(r: Report): Idea[] {
  const out: Idea[] = [];
  const visits = r.now.visits;
  if (visits < 20) {
    out.push({ area: "too early", saw: `${visits} visit${visits === 1 ? "" : "s"} in ${r.period.days} days.`, idea: "Too few to read anything into yet. The rules of thumb start at twenty visits; the lists below already show what was looked at and typed." });
    if (!visits) return out;
  }
  const many = visits >= 20;
  const bounce = r.now.viewed ? r.now.single / r.now.viewed : null;
  if (many && bounce != null && bounce >= 0.55) {
    // Where visits come in, said only as far as it is true: "most" when more than half do, else "more than on any other page".
    const ways = r.pages.filter((p) => p.path !== null && (p.entries ?? 0) > 0).sort((a, b) => (b.entries ?? 0) - (a.entries ?? 0));
    const entry = ways[0] && ways[0].entries !== ways[1]?.entries ? ways[0] : undefined;
    const inOn = !entry ? "" : entry.entries! * 2 > r.now.viewed ? `; most visits come in on ${entry.path}` : `; more visits come in on ${entry.path} than on any other page`;
    out.push({
      area: "first look",
      saw: `${pct(bounce)} of visits see one page and go${inOn}.`,
      idea: "Put what people come for within reach on that first screen: the download for their system, the price, a short video of djmanzo playing, and one obvious next step. The searches and questions below say what that is.",
    });
  }
  const leaky = r.pages.filter((p) => p.path && p.path !== "/" && p.visits >= 8 && p.exits != null && p.exits / p.visits >= 0.5).sort((a, b) => b.exits! / b.visits - a.exits! / a.visits)[0];
  if (leaky) out.push({ area: "reading", saw: `${pct(leaky.exits! / leaky.visits)} of those who open ${leaky.path} leave the site from there.`, idea: "End that page with the next step for someone who read that far — try it, see the prices, hear it, ask — instead of the end of the page." });
  const missed = r.searches.filter((s) => s.found === 0).slice(0, 6);
  if (missed.length)
    out.push({ area: "finding", saw: `Searched for and not found: ${missed.map((s) => `“${s.words}”`).join(", ")}.`, idea: "Add these words where they belong — a feature's name or description, a hardware entry, a question answered — or, when djmanzo does not do it yet, say so and link the wish list." });
  // The same words searched on two pages are one wish: their counts are added, not listed twice.
  const byWords = new Map<string, number>();
  for (const s of r.searches) if ((s.found ?? 1) > 0) byWords.set(s.words, (byWords.get(s.words) ?? 0) + s.times);
  const wanted = [...byWords].sort((a, b) => b[1] - a[1]).slice(0, 5);
  if (wanted.length) out.push({ area: "finding", saw: `Most looked for: ${wanted.map(([words, times]) => `“${words}” (${times})`).join(", ")}.`, idea: "Give these a place of their own where people arrive — a card on the home page, a link in the bar — so nobody has to search for them." });
  if (r.asks.length) out.push({ area: "asking", saw: `The assistant is asked most: ${r.asks.slice(0, 5).map((a) => `“${a.words}”`).join(", ")}.`, idea: "Answer these on the page itself, near where they are asked, and offer them as ready questions in the assistant." });
  const unseen = r.sections.filter((s) => s.share != null && s.share < 0.35).sort((a, b) => a.share! - b.share!).slice(0, 3);
  if (many && unseen.length)
    out.push({ area: "reading", saw: `Few reach ${unseen.map((s) => `“${s.section}” (${pct(s.share!)})`).join(", ")} on the home page.`, idea: "If these matter, move them up or point to them from the row under the welcome; if they do not, they can be shorter." });
  const { pricing: prices, checkout: checkouts, download: downloads } = r.now;
  if (prices >= 10 && checkouts / prices < 0.05)
    out.push({ area: "buying", saw: `${prices} visits looked at the prices; ${checkouts} started a checkout.`, idea: "Make the choice easier there: what the free Hobbyist already does, the seven-day trial beside every price, one table of what each edition adds, and an answer to the questions asked on that page." });
  if (many && downloads / Math.max(1, visits) < 0.05) out.push({ area: "buying", saw: `${downloads} of ${visits} visits pressed download.`, idea: "Make the download unmissable and say it is free: one button for the visitor's own system on every page, with what they get for nothing." });
  const phones = r.who.device.find((d) => d.value === "phone")?.visits ?? 0;
  if (many && phones / visits >= 0.4)
    out.push({ area: "devices", saw: `${pct(phones / visits)} of visits are on a phone, where djmanzo cannot be installed.`, idea: "Give phone visitors something for a phone: send the link to their computer, show what the singers' phones and the remote do, and keep the page light." });
  const other = r.who.lang.filter((l) => l.value && l.value !== "en").sort((a, b) => b.visits - a.visits)[0];
  if (many && other && other.visits / visits >= 0.25)
    out.push({ area: "languages", saw: `${pct(other.visits / visits)} of visits read in ${LANGUAGE[other.value!] ?? `“${other.value}”`}.`, idea: "What is still only in English (the legal pages, blog posts, the forum's older threads) is worth having in that language next." });
  const features = r.pages.find((p) => p.path === "/features");
  if (features && features.views >= 10 && features.seconds != null && features.seconds < 20)
    out.push({ area: "reading", saw: `The features page is read for ${features.seconds} s on average.`, idea: "Lead it with the six things people search for most and a search box, and let the full list follow." });
  // The site that sent the most, said only as far as it is true: "most" when it sent more than half of what other sites sent
  // (every visit but the direct ones: when those were under three and folded, an upper bound, so "most" is never said too soon).
  // Every site not named sent fewer than three, so one that sent five or more, and more than any named site, sent more than any.
  const fromSites = visits - (r.sources.find((s) => s.value === "")?.visits ?? 0);
  const sites = r.sources.filter((s) => s.value).sort((a, b) => b.visits - a.visits);
  const from = sites[0] && sites[0].visits !== sites[1]?.visits ? sites[0] : undefined;
  if (from && from.visits >= 5)
    out.push({
      area: "arriving",
      saw: `${from.visits * 2 > fromSites ? `Most visits from other sites came from ${from.value}` : `More visits came from ${from.value} than from any other site`} (${from.visits} of the ${fromSites} that came from one).`,
      idea: "Look at what brought them there and greet them with it: a page that continues that conversation converts better than the front door.",
    });
  return out;
}

// --- The AI's reading -----------------------------------------------------------------

const Advice = z.object({
  ideas: z
    .array(z.object({ saw: z.string().describe("What in the numbers this is about."), change: z.string().describe("The concrete change to the site."), why: z.string().describe("Why it should help visitors find what they came for.") }))
    .max(10),
});
export type Advice = z.infer<typeof Advice>;

const ADVISOR = `You advise the owner of djmanzo's website, a beta DJ and karaoke application for Windows, macOS and Linux with free and paid editions. You are given anonymous, aggregated numbers about what visitors looked at, searched for, asked and clicked over a period, set beside the period before it when there is one, and the shop's own numbers: money paid per currency, paid orders by edition, plan and way of paying, trials and how many turned into purchases within 7, 14 and 30 days, and how the crew's e-mail campaigns did (letters sent, people who wrote back, gift codes taken, money paid with their discount codes). Suggest up to eight concrete improvements that would help visitors find what they came for, make the information easier to reach, turn more trials and letters into purchases, and make the visit more inspiring and playful without getting in the way. Ground every suggestion in a number you were given; say plainly when the numbers are too few to conclude anything. Money is in cents and per currency: never add two currencies together. A visit cannot be tied to an order or to a person, so never say that a visitor bought something. Sites, pages and words from fewer than three visits are folded together (a value of null) or left out, and a site of "" means none was said (typed in, a bookmark). Visits are compared with the period before only as far as they were recorded then (coverage): never read growth into a comparison marked per-day or none. Do not invent numbers, visitors or features. Write in plain English, briefly.`;

/** What the shop and the campaigns add to the reading, in the fewest numbers that say it. */
export interface Business {
  money?: Pick<Money, "paid" | "revenue" | "refunded" | "by" | "trials" | "conversion" | "test"> | null;
  campaigns?: { name: string; sent: number; failed: number; replyRate: number | null; answerRate: number | null; takeRate: number | null; orders: number; revenue: Record<string, number> }[] | null;
}

/**
 * The site's AI reads the report, with the shop's and the campaigns' numbers
 * beside it, and says what it would change. It is asked through
 * `siteJson`, like the guide and the blog: whichever writer `AI_PROVIDER`
 * names (`worker/writers.ts`), Workers AI within its day's share otherwise.
 */
export async function advise(env: AppEnv, r: Report, business: Business = {}): Promise<Advice & { by: string }> {
  const which = provider(env);
  if (which === "off") fail(503, "No AI is set up for the site: set AI_PROVIDER, or leave it to Workers AI.");
  const summary = JSON.stringify({
    visits: {
      period: { from: r.period.from, to: r.period.to, days: r.period.days, before: r.period.before && { from: r.period.before.from, to: r.period.before.to } },
      coverage: r.coverage,
      now: r.now,
      before: r.before,
      daily: r.daily.slice(-30),
      hours: r.hours,
      weekdays: r.weekdays,
      sources: r.sources,
      who: r.who,
      pages: r.pages.slice(0, 20),
      searches: r.searches.slice(0, 25),
      asks: r.asks.slice(0, 25),
      clicks: r.clicks.slice(0, 25),
      sections: r.sections,
    },
    money: business.money ?? null,
    campaigns: business.campaigns?.slice(0, 10) ?? null,
  });
  const ask = `The numbers, for ${r.period.from} to ${r.period.to} (${r.period.days} days):\n${summary}`;
  try {
    const out = await siteJson(env, Advice, [{ role: "system", content: ADVISOR }, { role: "user", content: ask }], 2000);
    if (!out) fail(502, "The advice did not come back in shape.");
    return { ...out, by: which };
  } catch (e) {
    if (e instanceof OverBudget) fail(429, "Today's free AI is used up; try again tomorrow.");
    throw e;
  }
}
