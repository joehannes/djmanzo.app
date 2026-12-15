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
 * The report (`report`) is read in SQL where it can be; only the routes
 * through the site are walked here. A period of up to 45 days is set
 * beside the one before it (`COMPARE_DAYS`); a longer one cannot be, since
 * the rows before it are gone. Visits are counted by UTC weekday and hour,
 * and the most common sites and countries day by day, but never a visit
 * against an account or an order: there is nothing to join them on, by
 * design. Paid orders and their money come from what KV lists beside each
 * order, per currency, never added across currencies.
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
import { listed, type Listed, type OrderMeta } from "./store";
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

// --- The report ------------------------------------------------------------------------

export interface Count {
  value: string;
  visits: number;
}
/** One of the most common values of a column, with its visits on each day of the period (aligned with `daily`). */
export interface Series extends Count {
  daily: number[];
}
/** The figures compared with the period before, read the same way. */
export interface Totals {
  since: string;
  visits: number;
  views: number;
  bounce: number | null;
  pagesPerVisit: number | null;
  paid: number;
  /** Paid in cents, per currency: never added up across currencies. */
  revenue: Record<string, number>;
}
export interface Report extends Totals {
  days: number;
  daily: { day: string; visits: number; views: number }[];
  pages: { path: string; views: number; visits: number; seconds: number | null; entries: number; exits: number }[];
  paths: { path: string; visits: number }[];
  searches: { where: string; words: string; times: number; visits: number; found: number | null }[];
  asks: { words: string; times: number }[];
  clicks: { what: string; times: number; visits: number }[];
  sections: { path: string; section: string; visits: number; share: number }[];
  by: { lang: Count[]; look: Count[]; country: Count[]; device: Count[]; referrer: Count[] };
  funnel: { step: string; visits: number }[];
  /**
   * The period before, as long as this one and ending where it starts; null
   * when it reaches further back than rows are kept (`COMPARE_DAYS`).
   */
  before: Totals | null;
  /** Visits by UTC weekday (0 Monday … 6 Sunday) and hour, counted once in each hour a visit was seen. */
  heat: { weekday: number; hour: number; visits: number }[];
  /** The five sites people came from most, and the five countries, day by day. */
  over: { referrer: Series[]; country: Series[] };
  /** Each place with a search box: searches, those that said how much they found, and those that found nothing. */
  finding: { where: string; searches: number; counted: number; none: number; visits: number }[];
  /** Where a figure was read from a capped list: the routes from the first `WALKED` page views, the money from the first 10000 orders. */
  capped: { views: boolean; orders: boolean };
}

/** The longest period compared with the one before it: twice this must fit in `KEEP_DAYS`. */
export const COMPARE_DAYS = 45;
/** The most page views walked in order for the routes, entries and exits. */
export const WALKED = 40000;
/** The most orders read for the paid figures, as the overview reads them. */
export const ORDERS_READ = 10000;

/** An order as KV lists it: its key and what `orderMeta` put beside it. */
export type OrderRow = { name: string; metadata: OrderMeta | null };

/** A period of `days` ending today, as every figure here reads it: how many days, and the first of them. */
export function periodOf(days: number, now: number): { span: number; since: string } {
  const span = Math.max(1, Math.min(KEEP_DAYS, Math.round(Number.isFinite(days) ? days : 30)));
  return { span, since: dayOf(now - (span - 1) * 86400_000) };
}

/** When an order counts as paid: when it was, or, before that was kept (12 December 2026), when it was placed. */
export const paidAt = (m: { at?: number; pa?: number } | null | undefined) => m?.pa ?? m?.at ?? 0;

const one = <T>(r: { results?: T[] }) => r.results ?? [];
const startOf = (day: string) => Date.parse(`${day}T00:00:00Z`);

/** Paid orders and their money between two instants (ms), per currency. */
export function paidBetween(orders: readonly OrderRow[], from: number, to: number): { paid: number; revenue: Record<string, number> } {
  const revenue: Record<string, number> = {};
  let paid = 0;
  for (const o of orders) {
    const m = o.metadata;
    if (!paidFor(m)) continue;
    const t = paidAt(m);
    if (t < from || t >= to) continue;
    paid += 1;
    revenue[m!.c] = (revenue[m!.c] ?? 0) + (m!.t ?? 0);
  }
  return { paid, revenue };
}

export async function report(env: AppEnv, days: number, now = Date.now(), orders?: Listed<OrderRow["metadata"]>): Promise<Report> {
  const { span, since } = periodOf(days, now);
  // The period before is read only while both fit in what is kept.
  const compare = span <= COMPARE_DAYS;
  const from = compare ? dayOf(startOf(since) - span * 86400_000) : since;
  const db = env.DB;
  if (!db) fail(503, "Insights are kept in the D1 database, which this site has not got.");
  const q = <T>(sql: string, ...args: unknown[]) => db.prepare(sql).bind(since, ...args).all<T>().then(one);
  const byCol = (col: "lang" | "look" | "country" | "device" | "referrer") =>
    `SELECT * FROM (SELECT '${col}' AS col, ${col} AS value, COUNT(DISTINCT visit) AS visits FROM hits WHERE day >= ? AND ${col} IS NOT NULL GROUP BY ${col} ORDER BY visits DESC, value LIMIT 15)`;
  const [totals, walksBy, daily, pages, views, searches, asks, clicks, sections, byRows, heat, funnel, finding] = await Promise.all([
    // Both periods at once: a visit is one day's, so it never falls in both.
    db.prepare("SELECT CASE WHEN day >= ? THEN 'now' ELSE 'before' END AS period, COUNT(DISTINCT visit) AS visits, COALESCE(SUM(kind = 'view'), 0) AS views FROM hits WHERE day >= ? GROUP BY period").bind(since, from).all<{ period: string; visits: number; views: number }>().then(one),
    // Each visit's pages in order, as the walk below reads them, counted in SQL so no cap biases the bounce: a page seen twice in a row is one step.
    db.prepare(
      "WITH v AS (SELECT day, visit, path, LAG(path) OVER (PARTITION BY visit ORDER BY at, seq) AS prev FROM hits WHERE day >= ? AND kind = 'view'), w AS (SELECT MIN(day) AS day, SUM(prev IS NULL OR prev <> path) AS steps FROM v GROUP BY visit) SELECT CASE WHEN day >= ? THEN 'now' ELSE 'before' END AS period, COUNT(*) AS walked, SUM(steps = 1) AS single, SUM(steps) AS steps FROM w GROUP BY period",
    ).bind(from, since).all<{ period: string; walked: number; single: number; steps: number }>().then(one),
    q<{ day: string; visits: number; views: number }>("SELECT day, COUNT(DISTINCT visit) AS visits, SUM(kind = 'view') AS views FROM hits WHERE day >= ? GROUP BY day ORDER BY day"),
    q<{ path: string; views: number; visits: number; ms: number | null }>(
      "SELECT path, SUM(kind = 'view') AS views, COUNT(DISTINCT CASE WHEN kind = 'view' THEN visit END) AS visits, AVG(CASE WHEN kind = 'leave' AND n BETWEEN 500 AND 1800000 THEN n END) AS ms FROM hits WHERE day >= ? AND kind IN ('view', 'leave') GROUP BY path HAVING views > 0 ORDER BY views DESC LIMIT 40",
    ),
    q<{ visit: string; path: string }>(`SELECT visit, path FROM hits WHERE day >= ? AND kind = 'view' ORDER BY visit, at, seq LIMIT ${WALKED}`),
    q<{ path: string; words: string; times: number; visits: number; found: number | null }>(
      "SELECT path, lower(detail) AS words, COUNT(*) AS times, COUNT(DISTINCT visit) AS visits, MIN(n) AS found FROM hits WHERE day >= ? AND kind = 'search' AND detail IS NOT NULL GROUP BY path, lower(detail) ORDER BY times DESC LIMIT 40",
    ),
    q<{ words: string; times: number }>("SELECT MIN(detail) AS words, COUNT(*) AS times FROM hits WHERE day >= ? AND kind = 'ask' AND detail IS NOT NULL GROUP BY lower(detail) ORDER BY times DESC LIMIT 40"),
    q<{ what: string; times: number; visits: number }>("SELECT detail AS what, COUNT(*) AS times, COUNT(DISTINCT visit) AS visits FROM hits WHERE day >= ? AND kind = 'click' AND detail IS NOT NULL GROUP BY detail ORDER BY times DESC LIMIT 40"),
    q<{ path: string; section: string; visits: number }>("SELECT path, detail AS section, COUNT(DISTINCT visit) AS visits FROM hits WHERE day >= ? AND kind = 'section' AND detail IS NOT NULL GROUP BY path, detail ORDER BY path, visits DESC"),
    // The five breakdowns in one query: a request on Workers Free may make fifty.
    db.prepare((["lang", "look", "country", "device", "referrer"] as const).map(byCol).join(" UNION ALL ")).bind(since, since, since, since, since).all<Count & { col: keyof Report["by"] }>().then(one),
    q<{ weekday: number; hour: number; visits: number }>(
      "SELECT (CAST(strftime('%w', at / 1000, 'unixepoch') AS INTEGER) + 6) % 7 AS weekday, CAST(strftime('%H', at / 1000, 'unixepoch') AS INTEGER) AS hour, COUNT(DISTINCT visit) AS visits FROM hits WHERE day >= ? GROUP BY weekday, hour ORDER BY weekday, hour",
    ),
    // Each step counts a visit once, however many of the step's buttons it pressed.
    q<{ came: number; features: number; pricing: number; download: number; checkout: number; signin: number }>(
      "SELECT COUNT(DISTINCT CASE WHEN kind = 'view' THEN visit END) AS came, COUNT(DISTINCT CASE WHEN kind = 'view' AND (path = '/features' OR path LIKE '/features/%') THEN visit END) AS features, COUNT(DISTINCT CASE WHEN kind = 'view' AND (path = '/pricing' OR path LIKE '/pricing/%') THEN visit END) AS pricing, COUNT(DISTINCT CASE WHEN kind = 'click' AND detail LIKE 'download%' THEN visit END) AS download, COUNT(DISTINCT CASE WHEN kind = 'click' AND detail LIKE 'checkout%' THEN visit END) AS checkout, COUNT(DISTINCT CASE WHEN kind = 'click' AND detail LIKE 'signin%' THEN visit END) AS signin FROM hits WHERE day >= ? AND kind IN ('view', 'click')",
    ),
    q<{ place: string; searches: number; counted: number; none: number; visits: number }>(
      "SELECT path AS place, COUNT(*) AS searches, COALESCE(SUM(n IS NOT NULL), 0) AS counted, COALESCE(SUM(n = 0), 0) AS none, COUNT(DISTINCT visit) AS visits FROM hits WHERE day >= ? AND kind = 'search' GROUP BY path ORDER BY searches DESC LIMIT 20",
    ),
  ]);
  const by = { lang: [], look: [], country: [], device: [], referrer: [] } as Report["by"];
  for (const r of byRows) by[r.col].push({ value: r.value, visits: r.visits });

  // Every day of the period, a day without visits too.
  const dayList = Array.from({ length: span }, (_, i) => dayOf(startOf(since) + i * 86400_000));
  // The listed top five sites and countries, day by day, in one more query.
  const topRef = by.referrer.slice(0, 5).map((c) => c.value);
  const topCountry = by.country.slice(0, 5).map((c) => c.value);
  const parts: string[] = [];
  const args: unknown[] = [];
  for (const [col, values] of [["referrer", topRef], ["country", topCountry]] as const) {
    if (!values.length) continue;
    parts.push(`SELECT '${col}' AS col, ${col} AS value, day, COUNT(DISTINCT visit) AS visits FROM hits WHERE day >= ? AND ${col} IN (${values.map(() => "?").join(", ")}) GROUP BY ${col}, day`);
    args.push(since, ...values);
  }
  const overRows = parts.length ? one(await db.prepare(parts.join(" UNION ALL ")).bind(...args).all<{ col: "referrer" | "country"; value: string; day: string; visits: number }>()) : [];
  const seriesOf = (col: "referrer" | "country", top: Count[]): Series[] =>
    top.slice(0, 5).map((c) => ({ ...c, daily: dayList.map((day) => overRows.find((r) => r.col === col && r.value === c.value && r.day === day)?.visits ?? 0) }));

  // Each visit's pages in order, from the first `WALKED` views: where it came in, where it left, which way it went.
  const walks = new Map<string, string[]>();
  for (const v of views) {
    const walk = walks.get(v.visit) ?? [];
    if (walk[walk.length - 1] !== v.path) walk.push(v.path);
    walks.set(v.visit, walk);
  }
  const entries = new Map<string, number>();
  const exits = new Map<string, number>();
  const pathCount = new Map<string, number>();
  for (const walk of walks.values()) {
    entries.set(walk[0], (entries.get(walk[0]) ?? 0) + 1);
    exits.set(walk[walk.length - 1], (exits.get(walk[walk.length - 1]) ?? 0) + 1);
    const shown = walk.slice(0, 4).join(" → ") + (walk.length > 4 ? " → …" : "");
    pathCount.set(shown, (pathCount.get(shown) ?? 0) + 1);
  }
  const visitsOf = (path: string) => pages.find((p) => p.path === path)?.visits ?? 0;
  const homeVisits = visitsOf("/");

  const listedOrders = orders ?? (await listed<OrderRow["metadata"]>(env.KV, "order:", ORDERS_READ));
  const sinceMs = startOf(since);
  const period = (name: "now" | "before", start: string, to: number): Totals => {
    const t = totals.find((x) => x.period === name);
    const w = walksBy.find((x) => x.period === name);
    return {
      since: start,
      visits: t?.visits ?? 0,
      views: t?.views ?? 0,
      bounce: w?.walked ? w.single / w.walked : null,
      pagesPerVisit: w?.walked ? w.steps / w.walked : null,
      ...paidBetween(listedOrders.keys, startOf(start), to),
    };
  };
  const f = funnel[0];

  return {
    days: span,
    ...period("now", since, Infinity),
    before: compare ? period("before", from, sinceMs) : null,
    daily: dayList.map((day) => daily.find((d) => d.day === day) ?? { day, visits: 0, views: 0 }),
    pages: pages.map((p) => ({ path: p.path, views: p.views, visits: p.visits, seconds: p.ms == null ? null : Math.round(p.ms / 100) / 10, entries: entries.get(p.path) ?? 0, exits: exits.get(p.path) ?? 0 })),
    paths: [...pathCount.entries()]
      .map(([path, visits]) => ({ path, visits }))
      .sort((a, b) => b.visits - a.visits)
      .slice(0, 15),
    searches: searches.map((s) => ({ where: s.path, words: s.words, times: s.times, visits: s.visits, found: s.found })),
    asks,
    clicks,
    sections: sections.map((s) => {
      const base = s.path === "/" ? homeVisits : visitsOf(s.path);
      return { ...s, share: base ? Math.min(1, s.visits / base) : 0 };
    }),
    by,
    funnel: [
      { step: "came", visits: f?.came ?? 0 },
      { step: "looked at the features", visits: f?.features ?? 0 },
      { step: "looked at the prices", visits: f?.pricing ?? 0 },
      { step: "pressed download", visits: f?.download ?? 0 },
      { step: "started a checkout", visits: f?.checkout ?? 0 },
      { step: "started signing in", visits: f?.signin ?? 0 },
    ],
    heat,
    over: { referrer: seriesOf("referrer", by.referrer), country: seriesOf("country", by.country) },
    finding: finding.map((x) => ({ where: x.place, searches: x.searches, counted: x.counted, none: x.none, visits: x.visits })),
    capped: { views: views.length >= WALKED, orders: listedOrders.capped },
  };
}

// --- Starting points ---------------------------------------------------------------------

export interface Idea {
  area: "first look" | "finding" | "asking" | "reading" | "buying" | "devices" | "languages" | "arriving" | "too early";
  saw: string;
  idea: string;
}

const pct = (x: number) => `${Math.round(x * 100)}%`;

/** Rules of thumb read from the report: where to look first, not what is true. */
export function suggest(r: Report): Idea[] {
  const out: Idea[] = [];
  if (r.visits < 20) {
    out.push({ area: "too early", saw: `${r.visits} visit${r.visits === 1 ? "" : "s"} in ${r.days} days.`, idea: "Too few to read anything into yet. The lists below already show what each visitor looked at and typed; the rules of thumb start at twenty visits." });
    if (!r.visits) return out;
  }
  const many = r.visits >= 20;
  if (many && r.bounce != null && r.bounce >= 0.55) {
    const entry = [...r.pages].sort((a, b) => b.entries - a.entries)[0];
    out.push({
      area: "first look",
      saw: `${pct(r.bounce)} of visits see one page and go${entry ? `, most of them from ${entry.path}` : ""}.`,
      idea: "Put what people come for within reach on that first screen: the download for their system, the price, a short video of djmanzo playing, and one obvious next step. The searches and questions below say what that is.",
    });
  }
  const leaky = r.pages.filter((p) => p.path !== "/" && p.visits >= 8 && p.exits / p.visits >= 0.5).sort((a, b) => b.exits / b.visits - a.exits / a.visits)[0];
  if (leaky) out.push({ area: "reading", saw: `${pct(leaky.exits / leaky.visits)} of those who open ${leaky.path} leave the site from there.`, idea: "End that page with the next step for someone who read that far — try it, see the prices, hear it, ask — instead of the end of the page." });
  const missed = r.searches.filter((s) => s.found === 0).slice(0, 6);
  if (missed.length)
    out.push({ area: "finding", saw: `Searched for and not found: ${missed.map((s) => `“${s.words}”`).join(", ")}.`, idea: "Add these words where they belong — a feature's name or description, a hardware entry, a question answered — or, when djmanzo does not do it yet, say so and link the wish list." });
  const wanted = r.searches.filter((s) => (s.found ?? 1) > 0).slice(0, 5);
  if (wanted.length) out.push({ area: "finding", saw: `Most looked for: ${wanted.map((s) => `“${s.words}” (${s.times})`).join(", ")}.`, idea: "Give these a place of their own where people arrive — a card on the home page, a link in the bar — so nobody has to search for them." });
  if (r.asks.length) out.push({ area: "asking", saw: `The assistant is asked most: ${r.asks.slice(0, 5).map((a) => `“${a.words}”`).join(", ")}.`, idea: "Answer these on the page itself, near where they are asked, and offer them as ready questions in the assistant." });
  const homeSections = r.sections.filter((s) => s.path === "/");
  const unseen = homeSections.filter((s) => s.share < 0.35).sort((a, b) => a.share - b.share).slice(0, 3);
  if (many && homeSections.length && unseen.length)
    out.push({ area: "reading", saw: `Few reach ${unseen.map((s) => `“${s.section}” (${pct(s.share)})`).join(", ")} on the home page.`, idea: "If these matter, move them up or point to them from the row under the welcome; if they do not, they can be shorter." });
  const step = (name: string) => r.funnel.find((f) => f.step === name)?.visits ?? 0;
  const prices = step("looked at the prices");
  const checkouts = step("started a checkout");
  if (prices >= 10 && checkouts / prices < 0.05)
    out.push({ area: "buying", saw: `${prices} visits looked at the prices; ${checkouts} started a checkout.`, idea: "Make the choice easier there: what the free Hobbyist already does, the seven-day trial beside every price, one table of what each edition adds, and an answer to the questions asked on that page." });
  const downloads = step("pressed download");
  if (many && downloads / Math.max(1, r.visits) < 0.05) out.push({ area: "buying", saw: `${downloads} of ${r.visits} visits pressed download.`, idea: "Make the download unmissable and say it is free: one button for the visitor's own system on every page, with what they get for nothing." });
  const phones = r.by.device.find((d) => d.value === "phone")?.visits ?? 0;
  if (many && phones / r.visits >= 0.4)
    out.push({ area: "devices", saw: `${pct(phones / r.visits)} of visits are on a phone, where djmanzo cannot be installed.`, idea: "Give phone visitors something for a phone: send the link to their computer, show what the singers' phones and the remote do, and keep the page light." });
  const other = r.by.lang.filter((l) => l.value !== "en").sort((a, b) => b.visits - a.visits)[0];
  if (many && other && other.visits / r.visits >= 0.25)
    out.push({ area: "languages", saw: `${pct(other.visits / r.visits)} of visits read in ${other.value}.`, idea: "What is still only in English (the legal pages, blog posts, the forum's older threads) is worth having in that language next." });
  const features = r.pages.find((p) => p.path === "/features");
  if (features && features.views >= 10 && features.seconds != null && features.seconds < 20)
    out.push({ area: "reading", saw: `The features page is read for ${features.seconds} s on average.`, idea: "Lead it with the six things people search for most and a search box, and let the full list follow." });
  const from = r.by.referrer[0];
  if (from && from.visits >= 5) out.push({ area: "arriving", saw: `Most visitors who came from another site came from ${from.value} (${from.visits}).`, idea: "Look at what brought them there and greet them with it: a page that continues that conversation converts better than the front door." });
  return out;
}

// --- The AI's reading -----------------------------------------------------------------

const Advice = z.object({
  ideas: z
    .array(z.object({ saw: z.string().describe("What in the numbers this is about."), change: z.string().describe("The concrete change to the site."), why: z.string().describe("Why it should help visitors find what they came for.") }))
    .max(10),
});
export type Advice = z.infer<typeof Advice>;

const ADVISOR = `You advise the owner of djmanzo's website, a beta DJ and karaoke application for Windows, macOS and Linux with free and paid editions. You are given anonymous, aggregated numbers about what visitors looked at, searched for, asked and clicked over a period, set beside the period before it when there is one, and the shop's own numbers: money paid per currency, paid orders by edition, plan and way of paying, trials and how many turned into purchases within 7, 14 and 30 days, and how the crew's e-mail campaigns did (letters sent, people who wrote back, gift codes taken, money paid with their discount codes). Suggest up to eight concrete improvements that would help visitors find what they came for, make the information easier to reach, turn more trials and letters into purchases, and make the visit more inspiring and playful without getting in the way. Ground every suggestion in a number you were given; say plainly when the numbers are too few to conclude anything. Money is in cents and per currency: never add two currencies together. A visit cannot be tied to an order or to a person, so never say that a visitor bought something. Do not invent numbers, visitors or features. Write in plain English, briefly.`;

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
    visits: { ...r, daily: r.daily.slice(-30), paths: r.paths.slice(0, 10), searches: r.searches.slice(0, 25), asks: r.asks.slice(0, 25), clicks: r.clicks.slice(0, 25), heat: undefined, over: undefined },
    money: business.money ?? null,
    campaigns: business.campaigns?.slice(0, 10) ?? null,
  });
  const ask = `The numbers, for the last ${r.days} days:\n${summary}`;
  try {
    const out = await siteJson(env, Advice, [{ role: "system", content: ADVISOR }, { role: "user", content: ask }], 2000);
    if (!out) fail(502, "The advice did not come back in shape.");
    return { ...out, by: which };
  } catch (e) {
    if (e instanceof OverBudget) fail(429, "Today's free AI is used up; try again tomorrow.");
    throw e;
  }
}
