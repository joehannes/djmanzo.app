import { describe, expect, it } from "vitest";
import { amounts, axisWidth, compact, countAnd, delta, hourRange, niceMax, noConversion, ofVisits, pct, plural, rate, share, shortDay, span, trialsBeside } from "./stats";

describe("Backstage's statistics in words", () => {
  it("says there are no trials when there are none, and none a week old when there are some", () => {
    // The Worker sends every edition together first, then a row per edition that had a trial (test/sales.test.ts holds it to that).
    const windows = [7, 14, 30].map((days) => ({ days, trials: 0, paid: 0 }));
    expect(noConversion([{ edition: "every edition", windows }])).toBe("No trials yet.");
    expect(noConversion([{ edition: "every edition", windows }, { edition: "pro", windows }])).toBe("No trial is a week old yet.");
  });

  it("writes money per currency and never adds two currencies", () => {
    const said = amounts({ USD: 2500, EUR: 1900 });
    expect(said).toContain("$25");
    expect(said).toContain("19");
    expect(said.split(" · ")).toHaveLength(2);
    expect(amounts({})).toBe("—");
  });

  it("reads seconds in the unit that suits them", () => {
    expect(span(40)).toBe("40 s");
    expect(span(600)).toBe("10 min");
    expect(span(2700)).toBe("45 min");
    expect(span(7200)).toBe("2 h");
    expect(span(86400 * 2)).toBe("2 days");
    expect(span(null)).toBe("—");
  });

  it("draws to clean scales", () => {
    expect(niceMax([0, 0])).toBe(1);
    expect(niceMax([3])).toBe(4);
    expect(niceMax([17])).toBe(20);
    expect(niceMax([28])).toBe(30);
    expect(niceMax([1900, 2500])).toBe(3000);
    expect(share(1, 4)).toBe("25%");
    expect(share(1, 0)).toBe("—");
    expect(share(0.5)).toBe("50%");
    expect(hourRange(23)).toBe("23:00–00:00");
    expect(shortDay("2026-11-24")).toBe("24 Nov");
  });

  it("draws a bar of nothing as empty, never as full", () => {
    expect(pct(0, 0)).toBe("0%");
    expect(pct(3, 0)).toBe("0%");
    expect(pct(null, 10)).toBe("0%");
    expect(pct(1, 4)).toBe("25%");
    expect(pct(5, 4)).toBe("100%");
    expect(pct(1, 3)).toBe("33.3%");
  });

  it("says a rate as n of d while there are fewer than twenty, then as a percentage", () => {
    expect(rate(3, 12)).toBe("3 of 12");
    expect(rate(3, 19)).toBe("3 of 19");
    expect(rate(5, 20)).toBe("25%");
    expect(rate(0, 0)).toBe("none");
    expect(rate(null, 10)).toBe("—");
  });

  it("writes tile values in full under ten thousand and short above", () => {
    expect(compact(1284)).toBe("1,284");
    expect(compact(12_900)).toBe("12.9K");
    expect(compact(20_000)).toBe("20K");
    expect(compact(4_200_000)).toBe("4.2M");
    // Rounded first, then sized: just under a million is "1M", never "1000K".
    expect(compact(999_949)).toBe("999.9K");
    expect(compact(999_950)).toBe("1M");
  });

  it("says a change against the period before by the rules: absolute under ten, a percentage from ten, points for a share", () => {
    // Nothing to set beside it.
    expect(delta(12, null)).toEqual({ text: "—", dir: null, said: "not comparable" });
    // Under ten before: the difference itself.
    expect(delta(5, 2)).toEqual({ text: "+3", dir: "up", said: "up 3 against the days before" });
    expect(delta(1, 3)).toMatchObject({ text: "−2", dir: "down" });
    expect(delta(4, 4)).toEqual({ text: "same as before", dir: null, said: "no change against the days before" });
    expect(delta(0, 0).text).toBe("same as before");
    // From almost nothing to a great deal: short enough for a phone's tile, in full for a screen reader.
    expect(delta(2_765_420, 0)).toEqual({ text: "+2.8M", dir: "up", said: "up 2,765,420 against the days before" });
    expect(delta(9_999, 3).text).toBe("+9,996");
    // From ten on: a percentage, steady within three.
    expect(delta(141, 100)).toMatchObject({ text: "+41%", dir: "up" });
    expect(delta(88, 100)).toMatchObject({ text: "−12%", dir: "down" });
    expect(delta(102, 100)).toEqual({ text: "steady", dir: null, said: "steady against the days before" });
    expect(delta(10, 10).text).toBe("steady");
    expect(delta(13, 10).text).toBe("+30%");
    // A share, in points, steady within one.
    expect(delta(0.14, 0.1, { kind: "share" })).toMatchObject({ text: "+4 pts", dir: "up" });
    expect(delta(0.09, 0.1, { kind: "share" })).toMatchObject({ text: "−1 pt", dir: "down" });
    expect(delta(0.104, 0.1, { kind: "share" }).text).toBe("steady");
    // A day at a time, named so.
    expect(delta(13.5, 9.6, { perDay: true })).toMatchObject({ text: "+3.9 a day", dir: "up" });
    expect(delta(14.1, 10, { perDay: true, against: "the 30 days before" })).toEqual({ text: "+41% a day", dir: "up", said: "up 41% a day against the 30 days before" });
  });

  it("sets trials beside downloads as a ratio that reads, never “1 for every 0”", () => {
    expect(trialsBeside(2, 16)).toBe("1 for every 8 downloads");
    expect(trialsBeside(1, 2)).toBe("1 for every 2 downloads");
    // More trials than downloads (a trial can start without a download on this site): both counts, not a ratio of nothing.
    expect(trialsBeside(3, 1)).toBe("3 trials for 1 download");
    expect(trialsBeside(2, 3)).toBe("2 trials for 3 downloads");
    expect(trialsBeside(0, 5)).toBeNull();
    expect(trialsBeside(4, 0)).toBeNull();
    expect(plural(1, "visit")).toBe("1 visit");
    expect(plural(1204, "visit")).toBe("1,204 visits");
  });

  it("says a part of the visits once: a count while there are fewer than twenty, a share from twenty on", () => {
    expect(ofVisits(3, 12)).toBe("3 of 12 visits");
    expect(ofVisits(1, 1)).toBe("1 of 1 visit");
    expect(ofVisits(16, 96)).toBe("17% of visits");
    expect(ofVisits(0, 0)).toBe("none");
    expect(countAnd(3, 12)).toBe("3 of 12");
    expect(countAnd(1204, 2936)).toBe("1,204 · 41%");
  });

  it("makes a chart's axis wide enough for its longest tick", () => {
    expect(axisWidth(["0", "15", "30"])).toBe(34);
    expect(axisWidth(["0", "1.5M", "3M"])).toBeLessThanOrEqual(36);
    // A count in full would need three times the room; money in its own currency is as wide as it is.
    expect(axisWidth(["0", "1,500,000", "3,000,000"])).toBeGreaterThanOrEqual(66);
    expect(axisWidth(["0 €", "5.000 €", "10.000 €"])).toBeGreaterThanOrEqual(60);
    expect(axisWidth([])).toBe(34);
  });
});
