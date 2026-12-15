/**
 * The days Insights reads, as the crew chose them: a preset, this month, or
 * two days of their own, and whether to set them beside the period before.
 * Kept in the address (so a link opens the same view) and in this browser
 * (so the next visit does too); the address wins. Pure apart from the
 * storage handed in, so each rule is tested (`range.test.ts`).
 */

export const RANGES = ["7d", "30d", "90d", "month", "custom"] as const;
export type RangeId = (typeof RANGES)[number];

export interface RangeState {
  range: RangeId;
  /** Only for "custom": two UTC days, YYYY-MM-DD. */
  from?: string;
  to?: string;
  compare: boolean;
}

export const DEFAULT_RANGE: RangeState = { range: "30d", compare: true };
export const STORE_KEY = "djmanzo.insights.range";

const ISO = /^\d{4}-\d{2}-\d{2}$/;
const isDay = (s: unknown): s is string => typeof s === "string" && ISO.test(s) && !Number.isNaN(Date.parse(`${s}T00:00:00Z`));

/** A state from loose parts, or null when they do not make one. */
function make(range: unknown, from: unknown, to: unknown, compare: unknown): RangeState | null {
  if (!RANGES.includes(range as RangeId)) return null;
  const on = compare !== "0" && compare !== false;
  if (range === "custom") return isDay(from) && isDay(to) ? { range, from, to, compare: on } : null;
  return { range: range as RangeId, compare: on };
}

/** What the address asks for (`?range=30d&compare=1`, `&from=…&to=…`), or null when it asks for nothing usable. */
export function fromQuery(search: string | URLSearchParams): RangeState | null {
  const q = typeof search === "string" ? new URLSearchParams(search) : search;
  return make(q.get("range"), q.get("from"), q.get("to"), q.get("compare"));
}

/** What this browser kept, or null: storage may be missing, full of something else, or throw. */
export function fromStorage(storage: Pick<Storage, "getItem"> | null | undefined): RangeState | null {
  try {
    const raw = storage?.getItem(STORE_KEY);
    if (!raw) return null;
    const o = JSON.parse(raw) as Partial<RangeState>;
    return make(o.range, o.from, o.to, o.compare);
  } catch {
    return null;
  }
}

/** The address first, then this browser, then thirty days compared. */
export function readRange(search: string | URLSearchParams, storage: Pick<Storage, "getItem"> | null | undefined): RangeState {
  return fromQuery(search) ?? fromStorage(storage) ?? { ...DEFAULT_RANGE };
}

/** Kept for the next visit; a browser that will not keep it is left alone. */
export function saveRange(s: RangeState, storage: Pick<Storage, "setItem"> | null | undefined): void {
  try {
    storage?.setItem(STORE_KEY, JSON.stringify(s));
  } catch {
    /* private mode, or storage turned off: the address still carries it */
  }
}

/** The state as query parameters, set on a copy of `search` (other parameters kept). */
export function toQuery(s: RangeState, search: string | URLSearchParams = ""): URLSearchParams {
  const q = new URLSearchParams(search);
  q.set("range", s.range);
  if (s.range === "custom" && s.from && s.to) {
    q.set("from", s.from);
    q.set("to", s.to);
  } else {
    q.delete("from");
    q.delete("to");
  }
  q.set("compare", s.compare ? "1" : "0");
  return q;
}

/** What the Worker is asked: the state, and the crew's own offset from UTC (minutes east) for the hours. */
export function apiQuery(s: RangeState, tz: number): string {
  const q = toQuery(s);
  q.set("tz", String(Number.isInteger(tz) && Math.abs(tz) <= 840 ? tz : 0));
  return q.toString();
}

/** The offset as people write it: "UTC+1", "UTC−5:30", "UTC". */
export function offsetName(tz: number): string {
  if (!tz) return "UTC";
  const h = Math.floor(Math.abs(tz) / 60);
  const m = Math.abs(tz) % 60;
  return `UTC${tz > 0 ? "+" : "−"}${h}${m ? `:${String(m).padStart(2, "0")}` : ""}`;
}
