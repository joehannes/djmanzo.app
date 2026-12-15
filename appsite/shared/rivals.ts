/**
 * The comparison table's facts: djmanzo beside the software DJs already use.
 * Shared by the page (`src/v4/pages/Compare.svelte`) and the words a search
 * engine reads for it (`worker/seo.ts`), so the two cannot say different
 * things. Prices come from the catalogue's own references (`MARKET`, with
 * their sources) and djmanzo's own price list, never typed twice.
 */

import { BUY_ONCE, LIFETIME_FACTOR, MARKET } from "./catalog";

/** The table's columns, djmanzo first. */
export const COLS = ["djmanzo", "VirtualDJ", "Serato", "rekordbox", "Traktor", "djay", "Mixxx"] as const;
export type Col = (typeof COLS)[number];

/** Rivals with a page of their own beside djmanzo (`/compare/<slug>`), and the column each is. */
export const RIVAL_PAGES = { virtualdj: "VirtualDJ" } as const satisfies Record<string, Col>;
export type RivalSlug = keyof typeof RIVAL_PAGES;
export const isRivalSlug = (s: string | undefined): s is RivalSlug => !!s && Object.hasOwn(RIVAL_PAGES, s);

/** A cell that is a yes or a no, or a word in place of yes. */
export type Mark = boolean | "beta" | "notYet";
/** What it costs to own the most complete edition: paid once (for this version, or for life), by the month or the year, or free. */
export interface Price {
  once?: number;
  lifetime?: number;
  monthly?: number;
  yearly?: number;
  free?: true;
  /** Where the figure was read (a rival's); djmanzo's is its own price list. */
  source?: string;
}

const ref = (product: string) => {
  const r = MARKET.find((m) => m.product === product);
  if (!r) throw new Error(`no price reference for ${product}`);
  return r;
};
const vdj = ref("VirtualDJ Pro Infinity");
const serato = ref("Serato DJ Pro");
const rekordbox = ref("rekordbox Creative");
const traktor = ref("Traktor Pro 4");
const djay = ref("djay Pro");

/** Each column's price to own it all, in dollars. VirtualDJ's one-time licence (Pro Infinity) is a lifetime one. */
export const PRICES: Record<Col, Price> = {
  djmanzo: { once: BUY_ONCE.full / 100, lifetime: (BUY_ONCE.full * LIFETIME_FACTOR) / 100 },
  VirtualDJ: { lifetime: vdj.perpetual, monthly: vdj.monthly, source: vdj.source },
  Serato: { once: serato.perpetual, monthly: serato.monthly, source: serato.source },
  rekordbox: { monthly: rekordbox.monthly, source: rekordbox.source },
  Traktor: { once: traktor.perpetual, source: traktor.source },
  djay: { yearly: djay.yearly, source: djay.source },
  Mixxx: { free: true },
};

/**
 * Each row's cells, in `COLS`' order. "A free edition": VirtualDJ is free
 * for home use without a controller, Serato has DJ Lite, rekordbox a free
 * plan, djay a free tier, Mixxx is free; Traktor Pro 4 has a demo only.
 * djmanzo's Hobbyist edition is free for ever.
 */
export const MARKS: Record<"free" | "linux" | "windows" | "karaoke" | "streaming" | "gigs", Mark[]> = {
  free: [true, true, true, true, false, true, true],
  linux: [true, false, false, false, false, false, true],
  windows: ["beta", true, true, true, true, true, true],
  karaoke: [true, true, false, false, false, false, false],
  streaming: ["notYet", true, true, true, true, true, false],
  gigs: ["beta", true, true, true, true, true, true],
};

/** A price in dollars, as a reader expects it: no cents when there are none. */
export const dollars = (n: number) => `$${Number.isInteger(n) ? n : n.toFixed(2)}`;
