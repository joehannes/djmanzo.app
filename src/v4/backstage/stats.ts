/**
 * The words and numbers Backstage's statistics are written in: shares,
 * changes against the period before, money per currency, spans of time,
 * and the scales the charts are drawn to. Pure, so each is tested
 * (`src/v4/backstage/stats.test.ts`).
 */

import { money, type Currency } from "../../../shared/catalog";

export const WEEKDAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"] as const;

/** A share as a whole percentage, or a dash when there is nothing to take it of. */
export function share(n: number | null | undefined, of?: number): string {
  const x = of === undefined ? n : of ? (n ?? 0) / of : null;
  return x == null || !Number.isFinite(x) ? "—" : `${Math.round(x * 100)}%`;
}

/** Money per currency, each in its own, never added together: "19 € · $25.00". */
export function amounts(cents: Record<string, number> | null | undefined): string {
  const parts = Object.entries(cents ?? {})
    .filter(([, v]) => v)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([c, v]) => money(v, c as Currency));
  return parts.join(" · ") || "—";
}

/** A span of seconds in the unit it reads best in: "40 s", "12 min", "3.5 h", "2.1 days". */
export function span(seconds: number | null | undefined): string {
  if (seconds == null || !Number.isFinite(seconds)) return "—";
  const s = Math.max(0, seconds);
  if (s < 90) return `${Math.round(s)} s`;
  if (s < 90 * 60) return `${Math.round(s / 60)} min`;
  if (s < 36 * 3600) return `${Math.round(s / 360) / 10} h`;
  return `${Math.round(s / 8640) / 10} days`;
}

/** An hour of the day as a range, in whatever time the hours were read in: "09:00–10:00". */
export const hourRange = (h: number) => `${String(h).padStart(2, "0")}:00–${String((h + 1) % 24).padStart(2, "0")}:00`;

/** A short day for an axis: "24 Nov". */
export function shortDay(day: string): string {
  const d = new Date(`${day}T00:00:00Z`);
  return Number.isNaN(d.getTime()) ? day : `${d.getUTCDate()} ${d.toLocaleString("en-GB", { month: "short", timeZone: "UTC" })}`;
}

/** The top of a chart's scale: the largest value rounded up to a clean number (1, 2, 5 × 10ⁿ), never below 1. */
export function niceMax(values: readonly number[]): number {
  const most = Math.max(0, ...values.filter((v) => Number.isFinite(v)));
  if (most <= 1) return 1;
  const p = 10 ** Math.floor(Math.log10(most));
  // Close above the largest, so the columns fill the chart; even, so the middle tick is a whole number.
  for (const m of [1, 2, 3, 4, 5, 6, 8, 10]) if (most <= m * p && (m * p) % 2 === 0) return m * p;
  return 10 * p;
}

/**
 * A share as a CSS width, always "0%" to "100%": nothing of nothing is an
 * empty bar, never a full one (a dash is not a width, and the bar filled).
 */
export function pct(n: number | null | undefined, of: number | null | undefined): string {
  const x = of && n ? n / of : 0;
  return `${Math.round(Math.min(1, Math.max(0, Number.isFinite(x) ? x : 0)) * 1000) / 10}%`;
}

/** A rate in words: "3 of 12" while there are fewer than twenty to take it of, "38%" from twenty on, "none" of nothing. */
export function rate(n: number | null | undefined, of: number | null | undefined): string {
  if (n == null || of == null) return "—";
  if (!of) return "none";
  return of < 20 ? `${n} of ${of}` : `${Math.round((n / of) * 100)}%`;
}

/**
 * A part of the visits as a line says it: "17% of visits", or "3 of 12 visits" while there
 * are fewer than twenty (never "3 of 12 of visits"); "none" of nothing.
 */
export function ofVisits(n: number, of: number): string {
  if (!of) return "none";
  return of < 20 ? `${n} of ${plural(of, "visit")}` : `${Math.round((n / of) * 100)}% of visits`;
}

/** A count beside its share, without saying the count twice: "38 · 41%", or "3 of 12" while there are fewer than twenty. */
export function countAnd(n: number, of: number): string {
  return of < 20 ? rate(n, of) : `${n.toLocaleString("en-GB")} · ${Math.round((n / of) * 100)}%`;
}

/** A count as a tile or an axis shows it: in full under ten thousand, then 12.9K, 4.2M, so it never breaks across lines. */
export function compact(n: number): string {
  const a = Math.abs(n);
  if (a < 10_000) return Math.round(n).toLocaleString("en-GB");
  // Rounded first, then sized: 999,950 is "1M", never "1000K".
  const k = Math.round(n / 100) / 10;
  if (Math.abs(k) < 1000) return `${k}K`;
  return `${Math.round(n / 100_000) / 10}M`;
}

/** How a figure moved, as a tile and a screen reader say it. */
export interface Delta {
  /** "▲"-free text: "+41%", "−2", "+4 pts", "steady", "same as before", "—". */
  text: string;
  /** Which way, for the icon: none when steady, the same, or not comparable. */
  dir: "up" | "down" | null;
  /** The whole of it in words, for a screen reader: "up 41% against the days before". */
  said: string;
}

/**
 * A figure against the period before (the rules of the redesign, section 4):
 * - nothing to set beside it: "—", not comparable;
 * - a count that was under ten: the signed difference ("+3", "−2");
 * - a count of ten or more: a percentage, "steady" within ±3%;
 * - a share: percentage points, "steady" within ±1 point;
 * - a day at a time (`perDay`): the same, on the daily averages, "a day" after it.
 */
export function delta(now: number | null | undefined, before: number | null | undefined, opts: { kind?: "count" | "share"; perDay?: boolean; against?: string } = {}): Delta {
  const against = opts.against ?? "the days before";
  if (now == null || before == null || !Number.isFinite(now) || !Number.isFinite(before)) return { text: "—", dir: null, said: "not comparable" };
  const day = opts.perDay ? " a day" : "";
  const sign = (x: number) => (x > 0 ? "+" : "−");
  if (opts.kind === "share") {
    const pts = Math.round((now - before) * 100);
    if (Math.abs(pts) < 1) return { text: "steady", dir: null, said: `steady against ${against}` };
    const text = `${sign(pts)}${Math.abs(pts)} pt${Math.abs(pts) === 1 ? "" : "s"}`;
    return { text, dir: pts > 0 ? "up" : "down", said: `${pts > 0 ? "up" : "down"} ${Math.abs(pts)} points against ${against}` };
  }
  if (before < 10) {
    const d = opts.perDay ? Math.round((now - before) * 10) / 10 : Math.round(now - before);
    if (d === 0) return { text: "same as before", dir: null, said: `no change against ${against}` };
    const n = Math.abs(d).toLocaleString("en-GB");
    // From almost nothing to a great deal: "+2.8M" on a tile, the full count for a screen reader.
    const short = Math.abs(d) >= 10_000 ? compact(Math.abs(d)) : n;
    return { text: `${sign(d)}${short}${day}`, dir: d > 0 ? "up" : "down", said: `${d > 0 ? "up" : "down"} ${n}${day} against ${against}` };
  }
  const p = Math.round(((now - before) / before) * 100);
  if (Math.abs(p) < 3) return { text: "steady", dir: null, said: `steady against ${against}` };
  return { text: `${sign(p)}${Math.abs(p)}%${day}`, dir: p > 0 ? "up" : "down", said: `${p > 0 ? "up" : "down"} ${Math.abs(p)}%${day} against ${against}` };
}

/** A count and its noun, singular for one: "1 visit", "1,204 visits". */
export const plural = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString("en-GB")} ${n === 1 ? one : many}`;

/**
 * Trials beside downloads in the same days, as a ratio that reads: "1 for
 * every 8 downloads", or "3 trials for 2 downloads" when there are not two
 * downloads to each trial (it would round to "1 for every 0"). Nothing when
 * either is none. Not followed person by person: the same days, side by side.
 */
export function trialsBeside(trials: number, downloads: number): string | null {
  if (!trials || !downloads) return null;
  const every = downloads / trials;
  return every >= 2 ? `1 for every ${Math.round(every).toLocaleString("en-GB")} downloads` : `${plural(trials, "trial")} for ${plural(downloads, "download")}`;
}

/**
 * Why trials turned into purchases cannot be read yet: there are none at
 * all (the site's normal case at first), or none a week old. The first row
 * is every edition together; a row per edition follows only when there are
 * trials (`worker/sales.ts`: `conversion`).
 */
export function noConversion(rows: readonly { edition: string; windows: readonly { days: number; trials: number; paid: number }[] }[]): string {
  return rows.length > 1 ? "No trial is a week old yet." : "No trials yet.";
}

/**
 * How wide a chart's left axis must be for its tick labels, at 11 px: never
 * narrower than 34 px, and wide enough that "3M" or "1.500 €" stays inside
 * the chart instead of running off its left edge.
 */
export function axisWidth(labels: readonly string[]): number {
  const longest = Math.max(0, ...labels.map((l) => l.length));
  return Math.max(34, Math.ceil(longest * 6.6) + 8);
}
