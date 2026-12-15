import { describe, expect, it } from "vitest";
import { kpis, takeaways, visitsCompared } from "./takeaways";
import type { Figures, Money, Report } from "./types";

const fig = (more: Partial<Figures> = {}): Figures => ({ visits: 0, views: 0, viewed: 0, single: 0, pages: 0, features: 0, pricing: 0, download: 0, trial: 0, checkout: 0, signin: 0, ...more });

/** A week ending on Monday 30 November 2026, recorded throughout, set beside the week before. */
function report(more: Partial<Report> = {}): Report {
  return {
    period: { range: "7d", from: "2026-11-24", to: "2026-11-30", days: 7, partial: true, tz: 60, before: { from: "2026-11-17", to: "2026-11-23", days: 7, cut: 0 }, why: null },
    coverage: { recorded: "2026-10-01", mode: "whole", nowDays: 7, beforeDays: 7, why: null },
    now: fig(),
    before: fig(),
    daily: [],
    hours: Array(24).fill(0),
    weekdays: Array(7).fill(0),
    sources: [],
    who: { country: [], lang: [], device: [], look: [] },
    pages: [],
    searches: [],
    asks: [],
    clicks: [],
    few: { searches: 0, asks: 0 },
    sections: [],
    homeVisits: 0,
    community: [],
    campaigns: [],
    ...more,
  };
}

function money(more: Partial<Money> = {}): Money {
  return {
    days: 7, since: "2026-11-24", to: "2026-11-30", currencies: [], daily: [], paid: 0, revenue: {}, refunded: { orders: 0, revenue: {} },
    by: { edition: [], plan: [], provider: [] }, trials: { started: 0, byEdition: [] }, gifts: { taken: 0 }, licencesBy: [],
    before: { from: "2026-11-17", to: "2026-11-23", paid: 0, revenue: {}, trials: 0, gifts: 0 },
    conversion: [], promos: [], vouchers: [], licences: [], test: { orders: 0, revenue: {} }, capped: { orders: false, promos: false, vouchers: false, licences: false },
    ...more,
  };
}

describe("what stands out, in plain sentences", () => {
  it("makes no claims from nothing", () => {
    expect(takeaways(report(), null).map((t) => t.text)).toEqual(["No visits in these days."]);
    expect(takeaways(report(), money()).map((t) => t.text)).toEqual(["No visits in these days.", "Nothing paid in these days."]);
  });

  it("reads traffic only from twenty visits, and a change only from twenty before", () => {
    const sources = [{ value: "youtube.com", visits: 12, before: 2, download: 3 }, { value: "", visits: 7, before: 10, download: 0 }];
    const nineteen = takeaways(report({ now: fig({ visits: 19 }), before: fig({ visits: 30 }), sources }), null);
    expect(nineteen[0].text).toBe("Only 19 visits in these days: too few to read much into.");
    expect(nineteen.some((t) => t.text.startsWith("Visits rose") || t.text.startsWith("Visits fell"))).toBe(false);
    // Twenty against twenty-nine: a fall of 31%, the biggest mover in the same direction named.
    const twenty = takeaways(report({ now: fig({ visits: 20 }), before: fig({ visits: 29 }), sources: [{ value: "youtube.com", visits: 13, before: 12, download: 3 }, { value: "", visits: 7, before: 17, download: 0 }] }), null);
    expect(twenty[0].text).toBe("Visits fell 31% against the 7 days before, most of it from direct visits (−10).");
    // Nineteen before is too few to compare.
    expect(takeaways(report({ now: fig({ visits: 40 }), before: fig({ visits: 19 }) }), null).some((t) => t.text.startsWith("Visits"))).toBe(false);
    // A change under 15% is not news.
    expect(takeaways(report({ now: fig({ visits: 114 }), before: fig({ visits: 100 }) }), null).some((t) => t.text.startsWith("Visits"))).toBe(false);
  });

  it("names a driver only when it moved by three or more, and sets a part-recorded period beside these a day at a time", () => {
    const small = takeaways(report({ now: fig({ visits: 60 }), before: fig({ visits: 30 }), sources: [{ value: "reddit.com", visits: 5, before: 3, download: null }] }), null);
    expect(small[0].text).toBe("Visits rose 100% against the 7 days before.");
    const r = report({ coverage: { recorded: "2026-11-20", mode: "per-day", nowDays: 7, beforeDays: 4, why: null }, now: fig({ visits: 70 }), before: fig({ visits: 24 }) });
    expect(visitsCompared(r)).toEqual({ now: 10, before: 6, perDay: true });
    const said = takeaways(r, null).map((t) => t.text);
    expect(said[0]).toBe("Visits rose 67% a day against the 7 days before.");
    // The line under the tiles says how it was compared; the takeaways do not say it again.
    expect(said.some((t) => t.startsWith("Visits were first recorded"))).toBe(false);
  });

  it("says “most of it” only of a site that made half the change or more, counting one that sent fewer than three before", () => {
    // 71 → 94 (+23, 32%): google.com +6 is a quarter of it; youtube.com sent 1 or 2 before (null), so at least +23.
    const sources = [
      { value: "", visits: 46, before: 44, download: 7 },
      { value: "youtube.com", visits: 25, before: null, download: 5 },
      { value: "google.com", visits: 15, before: 9, download: 4 },
      { value: null, visits: 8, before: 16, download: 0 },
    ];
    const r = report({ now: fig({ visits: 94 }), before: fig({ visits: 71 }), sources });
    expect(takeaways(r, null)[0].text).toBe("Visits rose 32% against the 7 days before, most of it from youtube.com (25, up from fewer than 3).");
    // 62 → 78 (+16): google.com +6 is under half of it, and "Other" (+8, sites of fewer than 3 each) is never named.
    const rest = report({
      now: fig({ visits: 78 }),
      before: fig({ visits: 62 }),
      sources: [
        { value: "", visits: 46, before: 44, download: 7 },
        { value: "google.com", visits: 15, before: 9, download: 4 },
        { value: null, visits: 17, before: 9, download: 0 },
      ],
    });
    expect(takeaways(rest, null)[0].text).toBe("Visits rose 26% against the 7 days before; the biggest rise was google.com (+6).");
    // A fall is never put down to a site whose period before is unknown.
    const fall = report({ now: fig({ visits: 50 }), before: fig({ visits: 71 }), sources: [{ value: "youtube.com", visits: 25, before: null, download: 5 }, { value: "google.com", visits: 15, before: 20, download: 4 }] });
    expect(takeaways(fall, null)[0].text).toBe("Visits fell 30% against the 7 days before.");
  });

  it("calls a rise the biggest only when no other site can have risen as far", () => {
    // 60 → 100 (+40): google.com +12; youtube.com sent 14 now and one or two before, so +12 or +13, and may be the bigger.
    const sources = (google: [number, number], other: { value: string; visits: number; before: number | null }, direct: number) => [
      { value: "", visits: direct, before: 40, download: 5 },
      { value: "google.com", visits: google[0], before: google[1], download: 2 },
      { ...other, download: 1 },
      { value: null, visits: 100 - direct - google[0] - other.visits, before: 14, download: 0 },
    ];
    const r = (s: Report["sources"]) => takeaways(report({ now: fig({ visits: 100 }), before: fig({ visits: 60 }), sources: s }), null)[0].text;
    expect(r(sources([16, 4], { value: "youtube.com", visits: 14, before: null }, 50))).toBe("Visits rose 67% against the 7 days before.");
    // google.com +13 against youtube.com's +12 or +13: still not surely the biggest.
    expect(r(sources([17, 4], { value: "youtube.com", visits: 14, before: null }, 49))).toBe("Visits rose 67% against the 7 days before.");
    // Level with another site: neither is the biggest.
    expect(r(sources([16, 4], { value: "reddit.com", visits: 20, before: 8 }, 50))).toBe("Visits rose 67% against the 7 days before.");
    // Clear of the most any other may have risen: the biggest.
    expect(r(sources([18, 4], { value: "youtube.com", visits: 14, before: null }, 48))).toBe("Visits rose 67% against the 7 days before; the biggest rise was google.com (+14).");
  });

  it("never calls a fall the biggest: a site that sent many before and under three now is not listed at all", () => {
    // The week after a video: youtube.com sent 30 before and 1 now, so the Worker lists it nowhere. 71 → 42 (−29).
    // google.com's −5 is the biggest fall the page can see, and saying so would blame the wrong site.
    const after = report({
      now: fig({ visits: 42 }),
      before: fig({ visits: 71 }),
      sources: [
        { value: "", visits: 26, before: 21, download: 3 },
        { value: "google.com", visits: 15, before: 20, download: 4 },
      ],
    });
    const said = takeaways(after, null)[0].text;
    expect(said).toBe("Visits fell 41% against the 7 days before.");
    expect(said).not.toContain("google.com");
    // A site that made more than half of the fall is still named: that is true whatever the others did.
    const most = report({ now: fig({ visits: 50 }), before: fig({ visits: 71 }), sources: [{ value: "google.com", visits: 5, before: 20, download: 0 }] });
    expect(takeaways(most, null)[0].text).toBe("Visits fell 30% against the 7 days before, most of it from google.com (−15).");
    // Exactly half is not "most of it".
    const half = report({ now: fig({ visits: 50 }), before: fig({ visits: 70 }), sources: [{ value: "google.com", visits: 10, before: 20, download: 0 }] });
    expect(takeaways(half, null)[0].text).toBe("Visits fell 29% against the 7 days before.");
  });

  it("says a new site, the site whose visits press download most, and a search that found nothing", () => {
    const r = report({
      now: fig({ visits: 100, download: 10 }),
      before: fig({ visits: 90 }),
      sources: [
        { value: "reddit.com", visits: 12, before: 0, download: null },
        { value: "youtube.com", visits: 30, before: 28, download: 9 },
        { value: "", visits: 58, before: 62, download: 1 },
      ],
      searches: [{ where: "/hardware", words: "ddj-400", times: 10, visits: 4, found: 0 }],
    });
    const said = takeaways(r, null).map((t) => t.text);
    expect(said).toContain("New: 12 visits came from reddit.com.");
    expect(said).toContain("Visits from youtube.com pressed download 3× as often as the average visit (30% against 10%).");
    expect(said).toContain("10 searches on /hardware found nothing: “ddj-400”.");
    // A site of fewer than twenty visits has its share said as a count.
    const few = takeaways(report({ now: fig({ visits: 100, download: 10 }), sources: [{ value: "google.com", visits: 15, before: 15, download: 6 }] }), null).map((t) => t.text);
    expect(few).toContain("Visits from google.com pressed download 4× as often as the average visit (6 of 15 against 10%).");
    // Three presses where two were to be expected is chance, not a finding: under five presses from a site nothing is said.
    const chance = takeaways(report({ now: fig({ visits: 98, download: 12 }), sources: [{ value: "google.com", visits: 16, before: 4, download: 3 }, { value: "youtube.com", visits: 17, before: null, download: 3 }] }), null);
    expect(chance.some((t) => t.text.includes("as often as the average visit"))).toBe(false);
  });

  it("says money per currency and never adds two together, and a campaign of these days", () => {
    const m = money({ paid: 2, revenue: { EUR: 1900, USD: 2500 }, trials: { started: 3, byEdition: [] }, vouchers: [{ campaign: "camp_1", name: "Vienna", given: 10, taken: 3, allowed: 10, passedOn: 0, withdrawn: 0 }] });
    const r = report({ now: fig({ visits: 25 }), campaigns: [{ id: "camp_1", name: "Vienna venues", created: 0, percent: 100, contacts: 9, sent: 8, failed: 1, queued: 0, wroteBack: 2, lastSent: Date.parse("2026-11-27T10:00:00Z") }] });
    const said = takeaways(r, m).map((t) => t.text);
    const cash = said.find((t) => t.includes("paid order"))!;
    expect(cash.replace(/\s/g, " ")).toBe("19 € · $25 from 2 paid orders (was nothing).");
    expect(cash).toContain("(was nothing)");
    expect(cash).not.toMatch(/44/);
    expect(said).toContain("“Vienna venues”: 8 sent, 2 wrote back, 3 gifts taken.");
    // A campaign of discount codes: its takes are codes, not gifts.
    const school = report({ now: fig({ visits: 25 }), campaigns: [{ id: "camp_1", name: "DJ schools", created: 0, percent: 20, contacts: 9, sent: 8, failed: 1, queued: 0, wroteBack: 2, lastSent: Date.parse("2026-11-27T10:00:00Z") }] });
    expect(takeaways(school, money({ vouchers: [{ campaign: "camp_1", name: "DJ schools", given: 10, taken: 1, allowed: 10, passedOn: 0, withdrawn: 0 }] })).map((t) => t.text)).toContain("“DJ schools”: 8 sent, 2 wrote back, 1 discount code taken.");
    // Nothing paid: said so, with what did happen.
    expect(takeaways(report({ now: fig({ visits: 25 }) }), money({ trials: { started: 3, byEdition: [] }, gifts: { taken: 1 } })).map((t) => t.text)).toContain("Nothing paid in these days; 3 trials started, 1 gift taken.");
  });

  it("keeps the four most telling", () => {
    const r = report({
      now: fig({ visits: 10 }),
      searches: [{ where: "/hardware", words: "ddj", times: 3, visits: 3, found: 0 }],
      campaigns: [{ id: "c", name: "C", created: 0, percent: 100, contacts: 1, sent: 1, failed: 0, queued: 0, wroteBack: 0, lastSent: Date.parse("2026-11-29T00:00:00Z") }],
      coverage: { recorded: "2026-11-22", mode: "none", nowDays: 7, beforeDays: 2, why: "too-little" },
    });
    const m = money({ conversion: [{ edition: "every edition", windows: [{ days: 30, trials: 5, paid: 1 }] }] });
    const said = takeaways(r, m);
    expect(said).toHaveLength(4);
    expect(said.map((t) => t.anchor)).toEqual(["ins-traffic", "ins-behaviour", "ins-money", "ins-campaigns"]);
    expect(said[2].text).toBe("1 of 5 trials at least 30 days old was bought within 30 days (20%).");
  });
});

describe("the five headline figures", () => {
  it("sets each beside the period before by its own rule", () => {
    const r = report({ now: fig({ visits: 141, download: 14 }), before: fig({ visits: 100, download: 10 }), daily: [{ day: "2026-11-30", visits: 141, views: 0, download: 14, before: 100 }] });
    const m = money({ paid: 1, revenue: { EUR: 2900 }, trials: { started: 3, byEdition: [] }, gifts: { taken: 3 }, before: { from: "", to: "", paid: 0, revenue: {}, trials: 1, gifts: 0 } });
    const k = Object.fromEntries(kpis(r, m).map((x) => [x.id, x]));
    expect(k.visits).toMatchObject({ value: "141", was: "was 100", delta: { text: "+41%", dir: "up" } });
    expect(k.download).toMatchObject({ value: "14", sub: "10% of visits", was: "was 10%", delta: { text: "steady" } });
    expect(k.trials).toMatchObject({ value: "3", was: "was 1", delta: { text: "+2" } });
    expect(k.paid).toMatchObject({ label: "Paid orders", value: "1", was: "was 0", delta: { text: "+1" } });
    expect(k.paid.sub?.replace(/\s/g, " ")).toBe("29 €");
    expect(k.gifts).toMatchObject({ value: "3", was: "was 0", delta: { text: "+3" } });
  });

  it("keeps every figure on one line of a narrow tile: big counts shortened, thousands marked", () => {
    const r = report({ now: fig({ visits: 9_481_440, download: 1_580_240 }), before: fig({ visits: 7_012_315, download: 1_000_000 }) });
    const m = money({ paid: 2468, trials: { started: 12_900, byEdition: [] }, gifts: { taken: 999 }, before: { from: "", to: "", paid: 2468, revenue: { EUR: 2900 }, trials: 25_000, gifts: 1000 } });
    const k = Object.fromEntries(kpis(r, m).map((x) => [x.id, x]));
    expect(k.visits).toMatchObject({ value: "9.5M", was: "was 7M" });
    expect(k.download.value).toBe("1.6M");
    expect(k.trials).toMatchObject({ value: "12.9K", was: "was 25K" });
    expect(k.paid.value).toBe("2,468");
    expect(k.paid.was).toMatch(/^was 2,468 · 29/);
    expect(k.gifts).toMatchObject({ value: "999", was: "was 1,000" });
  });

  it("says a small share in counts once, and nothing of a change when the crew switched the comparison off", () => {
    const few = kpis(report({ now: fig({ visits: 12, download: 3 }), before: fig({ visits: 9, download: 1 }) }), money());
    // Under twenty visits the share is a count, said once: never "3 of 12 of visits".
    expect(few[1]).toMatchObject({ id: "download", sub: "3 of 12 visits" });
    const off = report({ period: { ...report().period, before: null, why: "off" }, coverage: { recorded: "2026-10-01", mode: "none", nowDays: 7, beforeDays: 0, why: "off" }, now: fig({ visits: 40 }), before: null });
    const k = kpis(off, money({ before: null }));
    // Not five "— not comparable"s: the crew asked for no comparison, so none is said.
    expect(k.map((x) => x.delta)).toEqual(Array(5).fill({ text: "", dir: null, said: "" }));
    expect(k.every((x) => x.was === null)).toBe(true);
    // A comparison that cannot be made is still said to be one.
    const long = report({ period: { ...report().period, range: "90d", days: 90, before: null, why: "too-long" }, coverage: { recorded: "2026-10-01", mode: "none", nowDays: 75, beforeDays: 0, why: "too-long" }, now: fig({ visits: 40 }), before: null });
    expect(kpis(long, money({ before: null })).every((x) => x.delta.text === "—")).toBe(true);
  });

  it("says nothing was there to compare, rather than inventing growth", () => {
    const none = report({ coverage: { recorded: "2026-11-22", mode: "none", nowDays: 7, beforeDays: 2, why: "too-little" }, now: fig({ visits: 285 }), before: null });
    const k = kpis(none, money({ before: null }));
    expect(k.every((x) => x.delta.text === "—" && x.was === null)).toBe(true);
    const perDay = report({ coverage: { recorded: "2026-11-20", mode: "per-day", nowDays: 7, beforeDays: 4, why: null }, now: fig({ visits: 70 }), before: fig({ visits: 24 }) });
    expect(kpis(perDay, null)[0]).toMatchObject({ was: "was 6 a day", delta: { text: "+4 a day" } });
  });
});
