/**
 * The first things Insights says: five headline figures, each set beside
 * the period before by the comparison's own rules (`kpis`), and up to four
 * plain sentences about what stands out (`takeaways`). Computed here from
 * the numbers the Worker sent, never by an AI, and every rule has a floor,
 * so a handful of visits never makes a claim. Pure, and tested
 * (`takeaways.test.ts`).
 */

import { amounts, compact, delta, ofVisits, plural, rate, type Delta } from "./stats";
import { sourceName } from "./labels";
import type { Money, Report } from "./types";

/** The fewest visits the traffic and source rules read anything into. */
export const ENOUGH = 20;
/** The fewest downloads pressed from one site before it is said to press download more often than the rest. */
export const PRESSES = 5;

/** What the period before is, in words: "the 7 days before", "the same days of last month". */
export function againstName(r: Report): string {
  const p = r.period;
  if (!p.before) return "the days before";
  if (p.range === "month") return "the same days of last month";
  return `the ${p.days === 1 ? "day" : `${p.days} days`} before`;
}

/** Visits now and before, as far as they can be set side by side: whole, a day at a time, or not at all. */
export function visitsCompared(r: Report): { now: number; before: number | null; perDay: boolean } {
  const c = r.coverage;
  if (!r.before || c.mode === "none") return { now: r.now.visits, before: null, perDay: false };
  if (c.mode === "per-day") return { now: c.nowDays ? r.now.visits / c.nowDays : 0, before: c.beforeDays ? r.before.visits / c.beforeDays : null, perDay: true };
  return { now: r.now.visits, before: r.before.visits, perDay: false };
}

export interface Kpi {
  id: "visits" | "download" | "trials" | "paid" | "gifts";
  label: string;
  value: string;
  /** A second line under the value: the share or the money. */
  sub: string | null;
  delta: Delta;
  /** "was 27", "was 9.6 a day"; null when there is nothing to set beside. */
  was: string | null;
  spark: number[];
  anchor: string;
}

const one = (n: number) => (Math.round(n * 10) / 10).toLocaleString("en-GB");
// Every figure through `compact`, so 9,481,440 is "9.5M" and never breaks across two lines of a narrow tile.
const big = compact;

/** No change said at all: the crew switched the comparison off, so "not comparable" would be noise on every tile. */
const UNASKED: Delta = { text: "", dir: null, said: "" };

export function kpis(r: Report, m: Money | null): Kpi[] {
  const tiles = figures(r, m);
  return r.period.why === "off" ? tiles.map((k) => ({ ...k, delta: UNASKED })) : tiles;
}

function figures(r: Report, m: Money | null): Kpi[] {
  const against = againstName(r);
  const v = visitsCompared(r);
  const share = (n: number, of: number) => (of ? n / of : null);
  const nowShare = share(r.now.download, r.now.visits);
  const beforeShare = r.before && r.coverage.mode !== "none" ? share(r.before.download, r.before.visits) : null;
  const shop = m?.before ?? null;
  return [
    {
      id: "visits",
      label: "Visits",
      value: big(r.now.visits),
      sub: null,
      delta: delta(v.now, v.before, { perDay: v.perDay, against }),
      was: v.before == null ? null : v.perDay ? `was ${one(v.before)} a day` : `was ${big(v.before)}`,
      spark: r.daily.map((d) => d.visits),
      anchor: "ins-traffic",
    },
    {
      id: "download",
      label: "Pressed download",
      value: big(r.now.download),
      sub: r.now.visits ? ofVisits(r.now.download, r.now.visits) : null,
      delta: delta(nowShare, beforeShare, { kind: "share", against }),
      was: beforeShare == null || !r.before ? null : `was ${rate(r.before.download, r.before.visits)}`,
      spark: r.daily.map((d) => d.download),
      anchor: "ins-behaviour",
    },
    {
      id: "trials",
      label: "Trials started",
      value: big(m?.trials.started ?? 0),
      sub: null,
      delta: delta(m?.trials.started ?? 0, shop?.trials, { against }),
      was: shop ? `was ${big(shop.trials)}` : null,
      spark: m?.daily.map((d) => d.trials) ?? [],
      anchor: "ins-money",
    },
    {
      id: "paid",
      label: "Paid orders",
      value: big(m?.paid ?? 0),
      sub: m?.paid ? amounts(m.revenue) : null,
      delta: delta(m?.paid ?? 0, shop?.paid, { against }),
      was: shop ? `was ${big(shop.paid)}${shop.paid ? ` · ${amounts(shop.revenue)}` : ""}` : null,
      spark: m?.daily.map((d) => d.paid) ?? [],
      anchor: "ins-money",
    },
    {
      id: "gifts",
      label: "Gifts taken",
      value: big(m?.gifts.taken ?? 0),
      sub: null,
      delta: delta(m?.gifts.taken ?? 0, shop?.gifts, { against }),
      was: shop ? `was ${big(shop.gifts)}` : null,
      spark: m?.daily.map((d) => d.gifts) ?? [],
      anchor: "ins-money",
    },
  ];
}

export interface Takeaway {
  text: string;
  /** The section it is about, and what the link says. */
  anchor: string;
  section: string;
  weight: number;
}

const TRAFFIC = { anchor: "ins-traffic", section: "Traffic" };
const SOURCES = { anchor: "ins-sources", section: "Where they come from" };
const BEHAVIOUR = { anchor: "ins-behaviour", section: "What they do" };
const MONEY = { anchor: "ins-money", section: "Money" };
const CAMPAIGNS = { anchor: "ins-campaigns", section: "Campaigns" };

/**
 * The site that moved visits most, in the direction they moved, as the end of the sentence
 * that says how visits moved: "most of it from youtube.com (+23)" only when it is more than
 * half the change, which is true whatever the sites not listed did. Otherwise a rise names
 * "the biggest rise", which a site not listed cannot beat (it sent fewer than three now, so it
 * rose by two at most), and only when no listed site is level with it or may have risen as
 * far; a fall names none, since a site that sent many before and fewer than three now is not
 * listed at all and may have fallen furthest. A site that sent fewer than
 * three the period before (the Worker says only that) counts as having risen by its visits
 * less two, the least it can have; "Other" is never named. Sites are compared only over a
 * period before recorded throughout, so `total` is a change in whole visits.
 */
function mover(r: Report, total: number): string {
  if (r.coverage.mode !== "whole" || !total) return "";
  // Each listed site's change at least (`d`) and at most (`most`): one or two before is a rise of its visits less two to less one.
  const all = r.sources.filter((s) => s.value != null).map((s) => (s.before == null ? { s, d: s.visits - 2, most: s.visits - 1, under: true } : { s, d: s.visits - s.before, most: s.visits - s.before, under: false }));
  const moved = all
    // An unknown "before" can only make a rise (visits less two is at least 1), never a fall.
    .filter((x) => Math.sign(x.d) === Math.sign(total) && Math.abs(x.d) >= 3)
    .sort((a, b) => Math.abs(b.d) - Math.abs(a.d) || b.s.visits - a.s.visits)[0];
  if (!moved) return "";
  const name = moved.s.value === "" ? "direct visits" : sourceName(moved.s.value);
  const by = moved.under ? `${moved.s.visits.toLocaleString("en-GB")}, up from fewer than 3` : `${moved.d > 0 ? "+" : "−"}${Math.abs(moved.d).toLocaleString("en-GB")}`;
  if (Math.abs(moved.d) * 2 > Math.abs(total)) return `, most of it from ${name} (${by})`;
  // "The biggest" only when no other site can have risen as far: not level with one, nor below what one under three may have done.
  const rival = Math.max(0, ...all.filter((x) => x !== moved).map((x) => x.most));
  return total > 0 && moved.d > rival ? `; the biggest rise was ${name} (${by})` : "";
}

/** Up to four sentences on what stands out, most telling first. */
export function takeaways(r: Report, m: Money | null): Takeaway[] {
  const out: Takeaway[] = [];
  const visits = r.now.visits;
  const against = againstName(r);
  const enough = visits >= ENOUGH;

  // Too few to read into: said first, and the traffic and source rules keep quiet.
  if (!enough) out.push({ text: visits ? `Only ${plural(visits, "visit")} in these days: too few to read much into.` : "No visits in these days.", ...TRAFFIC, weight: 100 });

  // How visits moved, and which site moved them.
  const v = visitsCompared(r);
  if (enough && r.before && v.before != null && r.before.visits >= ENOUGH && v.before > 0) {
    const change = (v.now - v.before) / v.before;
    if (Math.abs(change) >= 0.15) {
      const p = Math.round(Math.abs(change) * 100);
      const driver = v.perDay ? "" : mover(r, v.now - v.before);
      out.push({ text: `Visits ${change > 0 ? "rose" : "fell"} ${p}%${v.perDay ? " a day" : ""} against ${against}${driver}.`, ...TRAFFIC, weight: 90 });
    }
  }

  // A site that sent nobody before.
  const fresh = enough ? r.sources.filter((s) => s.value && s.before === 0 && s.visits >= 5).sort((a, b) => b.visits - a.visits)[0] : undefined;
  if (fresh) out.push({ text: `New: ${plural(fresh.visits, "visit")} came from ${fresh.value}.`, ...SOURCES, weight: 75 });

  // The site whose visitors press download most, from five presses at least: three where two were to be expected is chance.
  const siteRate = visits ? r.now.download / visits : 0;
  const best = enough && siteRate > 0 ? r.sources.filter((s) => s.value != null && s.visits >= 10 && (s.download ?? 0) >= PRESSES).map((s) => ({ s, rate: s.download! / s.visits })).sort((a, b) => b.rate - a.rate)[0] : undefined;
  if (best && best.rate >= siteRate * 1.5) {
    const times = Math.round((best.rate / siteRate) * 10) / 10;
    // Under twenty visits a share is said as "6 of 15", as everywhere on the page.
    out.push({ text: `Visits from ${sourceName(best.s.value)} pressed download ${times}× as often as the average visit (${rate(best.s.download, best.s.visits)} against ${rate(r.now.download, visits)}).`, ...SOURCES, weight: 65 });
  }

  // Words searched for and not found, by three visits or more (the Worker sends no fewer).
  const missed = r.searches.filter((s) => s.found === 0 && s.visits >= 3).sort((a, b) => b.times - a.times)[0];
  if (missed) out.push({ text: `${plural(missed.times, "search", "searches")} on ${missed.where} found nothing: “${missed.words}”.`, ...BEHAVIOUR, weight: 80 });

  // Money, always in its own currency.
  if (m) {
    const was = m.before ? (m.before.paid ? ` (was ${amounts(m.before.revenue)})` : " (was nothing)") : "";
    if (m.paid) out.push({ text: `${amounts(m.revenue)} from ${plural(m.paid, "paid order")}${was}.`, ...MONEY, weight: 70 });
    else {
      const also = [m.trials.started ? plural(m.trials.started, "trial") + " started" : "", m.gifts.taken ? plural(m.gifts.taken, "gift") + " taken" : ""].filter(Boolean).join(", ");
      out.push({ text: `Nothing paid in these days${also ? `; ${also}` : ""}.`, ...MONEY, weight: 45 });
    }
    // Trials turned into purchases, person by person, once there are five old enough.
    const month = m.conversion[0]?.windows.find((w) => w.days === 30);
    if (month && month.trials >= 5) out.push({ text: `${month.paid} of ${month.trials} trials at least 30 days old ${month.paid === 1 ? "was" : "were"} bought within 30 days (${Math.round((month.paid / month.trials) * 100)}%).`, ...MONEY, weight: 55 });
  }

  // A campaign written to in these days.
  const from = Date.parse(`${r.period.from}T00:00:00Z`);
  const camp = r.campaigns.find((c) => c.lastSent != null && c.lastSent >= from);
  if (camp) {
    const gifts = m?.vouchers.filter((x) => x.campaign === camp.id).reduce((a, x) => a + x.taken, 0) ?? 0;
    // Its codes are gifts when they give the edition, discount codes when they take part of the price off.
    out.push({ text: `“${camp.name}”: ${camp.sent} sent, ${camp.wroteBack} wrote back${gifts ? `, ${plural(gifts, camp.percent >= 100 ? "gift" : "discount code")} taken` : ""}.`, ...CAMPAIGNS, weight: 50 });
  }

  // The page most visits left the site from.
  const leaky = enough ? r.pages.filter((p) => p.path && p.path !== "/" && p.visits >= 20 && p.exits != null && p.exits / p.visits >= 0.6).sort((a, b) => b.exits! / b.visits - a.exits! / a.visits)[0] : undefined;
  if (leaky) out.push({ text: `${Math.round((leaky.exits! / leaky.visits) * 10)} in 10 visits that reached ${leaky.path} left the site from it.`, ...BEHAVIOUR, weight: 60 });

  // When the days before were not all recorded, the line under the tiles says so; it is not said twice.
  return out.sort((a, b) => b.weight - a.weight).slice(0, 4);
}
