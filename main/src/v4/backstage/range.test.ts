import { describe, expect, it } from "vitest";
import { apiQuery, DEFAULT_RANGE, fromQuery, offsetName, readRange, saveRange, STORE_KEY, toQuery } from "./range";

const memory = (init: Record<string, string> = {}) => {
  const data = new Map(Object.entries(init));
  return { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v), data };
};
const broken = { getItem: () => { throw new Error("denied"); }, setItem: () => { throw new Error("denied"); } };

describe("the days Insights reads, kept in the address and in this browser", () => {
  it("goes round the address and back unchanged, keeping the other parameters", () => {
    for (const s of [{ range: "7d", compare: true }, { range: "month", compare: false }, { range: "custom", from: "2026-11-01", to: "2026-11-20", compare: true }] as const) {
      const q = toQuery(s, "panel=insights");
      expect(q.get("panel")).toBe("insights");
      expect(fromQuery(q)).toEqual(s);
    }
    // A custom range turned back into a preset leaves no dates behind.
    expect(toQuery({ range: "30d", compare: true }, "range=custom&from=2026-11-01&to=2026-11-20").toString()).toBe("range=30d&compare=1");
  });

  it("takes the address over this browser, this browser over the default, and the default when neither says anything usable", () => {
    const kept = memory({ [STORE_KEY]: JSON.stringify({ range: "90d", compare: false }) });
    expect(readRange("?range=7d&compare=1", kept)).toEqual({ range: "7d", compare: true });
    expect(readRange("", kept)).toEqual({ range: "90d", compare: false });
    expect(readRange("?range=fortnight", kept)).toEqual({ range: "90d", compare: false });
    // A custom range without its days is not one.
    expect(readRange("?range=custom&from=2026-11-01", memory())).toEqual(DEFAULT_RANGE);
    expect(readRange("?range=custom&from=2026-11-01&to=2026-13-40", memory())).toEqual(DEFAULT_RANGE);
    expect(readRange("", memory({ [STORE_KEY]: "not json" }))).toEqual(DEFAULT_RANGE);
    expect(readRange("", null)).toEqual(DEFAULT_RANGE);
  });

  it("carries on when the browser will not keep anything", () => {
    expect(readRange("", broken)).toEqual(DEFAULT_RANGE);
    expect(() => saveRange({ range: "7d", compare: true }, broken)).not.toThrow();
    const kept = memory();
    saveRange({ range: "7d", compare: false }, kept);
    expect(readRange("", kept)).toEqual({ range: "7d", compare: false });
  });

  it("asks the Worker with the crew's own offset, and only a real one", () => {
    expect(apiQuery({ range: "30d", compare: true }, 60)).toBe("range=30d&compare=1&tz=60");
    expect(apiQuery({ range: "7d", compare: false }, 9999)).toBe("range=7d&compare=0&tz=0");
    expect(offsetName(60)).toBe("UTC+1");
    expect(offsetName(-330)).toBe("UTC−5:30");
    expect(offsetName(0)).toBe("UTC");
  });
});
