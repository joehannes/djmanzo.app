import { describe, expect, it } from "vitest";
import { amounts, change, hourRange, niceMax, shade, share, shortDay, span } from "./stats";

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

  it("draws to clean scales and shades heat by the busiest hour", () => {
    expect(niceMax([0, 0])).toBe(1);
    expect(niceMax([3])).toBe(5);
    expect(niceMax([17])).toBe(20);
    expect(niceMax([1900, 2500])).toBe(5000);
    expect(shade(0, 9)).toBe(0);
    expect(shade(9, 9)).toBe(1);
    expect(shade(1, 9)).toBeGreaterThan(0.18);
    expect(share(1, 4)).toBe("25%");
    expect(share(1, 0)).toBe("—");
    expect(share(0.5)).toBe("50%");
    expect(hourRange(23)).toBe("23:00–00:00");
    expect(shortDay("2026-11-24")).toBe("24 Nov");
  });
});
