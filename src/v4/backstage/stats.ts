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

/**
 * How a figure moved against the period before: a signed percentage for a
 * count, percentage points for a share, nothing when there was nothing to
 * move from.
 */
export function change(now: number | null | undefined, before: number | null | undefined, kind: "count" | "share" = "count"): string {
  if (now == null || before == null) return "";
  if (kind === "share") {
    const pts = Math.round((now - before) * 100);
    return pts === 0 ? "no change" : `${pts > 0 ? "+" : "−"}${Math.abs(pts)} pts`;
  }
  if (before === 0) return now === 0 ? "no change" : "new";
  const p = Math.round(((now - before) / before) * 100);
  return p === 0 ? "no change" : `${p > 0 ? "+" : "−"}${Math.abs(p)}%`;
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

/** An hour of the day as a UTC range: "09:00–10:00". */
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
  for (const m of [1, 2, 5, 10]) if (most <= m * p) return m * p;
  return 10 * p;
}

/** A visit count for a heat cell, as a shade from 0 (none) to 1 (the busiest hour). */
export const shade = (v: number, most: number) => (v > 0 && most > 0 ? 0.18 + 0.82 * (v / most) : 0);
