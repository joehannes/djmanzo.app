import { describe, expect, it } from "vitest";
import { amounts, change, compact, delta, hourRange, niceMax, pct, rate, share, shortDay, span } from "./stats";

describe("Backstage's statistics in words", () => {
  it("says a change as a percentage of a count and in points of a share, and nothing without a period before", () => {
    expect(change(120, 100)).toBe("+20%");
    expect(change(80, 100)).toBe("−20%");
    expect(change(5, 0)).toBe("new");
    expect(change(0, 0)).toBe("no change");
    expect(change(0.62, 0.5, "share")).toBe("+12 pts");
    expect(change(0.4, 0.5, "share")).toBe("−10 pts");
    expect(change(10, null)).toBe("");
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
  });

  it("says a change against the period before by the rules: absolute under ten, a percentage from ten, points for a share", () => {
    // Nothing to set beside it.
    expect(delta(12, null)).toEqual({ text: "—", dir: null, said: "not comparable" });
    // Under ten before: the difference itself.
    expect(delta(5, 2)).toEqual({ text: "+3", dir: "up", said: "up 3 against the days before" });
    expect(delta(1, 3)).toMatchObject({ text: "−2", dir: "down" });
    expect(delta(4, 4)).toEqual({ text: "same as before", dir: null, said: "no change against the days before" });
    expect(delta(0, 0).text).toBe("same as before");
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
});
