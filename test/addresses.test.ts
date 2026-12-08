import { describe, expect, it, vi } from "vitest";
import { check, didYouMean, distance } from "../worker/addresses";

/** DNS answers, without the network: a domain either has records or it does not. */
function dns(takes: Record<string, "mx" | "web-only" | "none" | "unreachable">) {
  return vi.fn(async (url: string | URL) => {
    const u = new URL(String(url));
    const name = u.searchParams.get("name") ?? "";
    const type = u.searchParams.get("type") ?? "MX";
    const state = takes[name];
    if (state === "unreachable") return { ok: false } as Response;
    const has = type === "MX" ? state === "mx" : state === "web-only";
    return { ok: true, json: async () => ({ Answer: has ? [{ type: 15 }] : [] }) } as unknown as Response;
  });
}

describe("reading a list before writing to it", () => {
  it("counts the edits between two domains", () => {
    expect(distance("gmail.com", "gmail.com")).toBe(0);
    expect(distance("gmial.com", "gmail.com")).toBe(2);
    expect(distance("example.org", "gmail.com")).toBeGreaterThan(2);
  });

  it("spots a near-miss of a common domain, and leaves a real one alone", () => {
    expect(didYouMean("gmial.com")).toBe("gmail.com");
    expect(didYouMean("hotmial.com")).toBe("hotmail.com");
    expect(didYouMean("gmail.com")).toBeUndefined();
    expect(didYouMean("djmanzo.app")).toBeUndefined();
  });

  it("calls a domain that cannot receive mail bad, and says what was probably meant", async () => {
    vi.stubGlobal("fetch", dns({ "gmial.com": "none" }));
    const [r] = await check(["ana@gmial.com"]);
    expect(r.verdict).toBe("bad");
    expect(r.meant).toBe("ana@gmail.com");
    vi.unstubAllGlobals();
  });

  it("never calls an address bad because DNS was unreachable", async () => {
    vi.stubGlobal("fetch", dns({ "example.com": "unreachable" }));
    const [r] = await check(["ana@example.com"]);
    expect(r.verdict).toBe("unknown");
    vi.unstubAllGlobals();
  });

  it("marks a throwaway mailbox and a desk address risky, not bad", async () => {
    vi.stubGlobal("fetch", dns({ "mailinator.com": "mx", "djmanzo.app": "mx" }));
    const got = await check(["ana@mailinator.com", "sales@djmanzo.app"]);
    expect(got.map((g) => g.verdict)).toEqual(["risky", "risky"]);
    vi.unstubAllGlobals();
  });

  it("passes an ordinary address, and asks DNS once for a domain however many share it", async () => {
    const f = dns({ "gmail.com": "mx" });
    vi.stubGlobal("fetch", f);
    const got = await check(["ana@gmail.com", "ben@gmail.com", "carla@gmail.com"]);
    expect(got.every((g) => g.verdict === "ok")).toBe(true);
    // One MX question for the one domain, not three.
    expect(f).toHaveBeenCalledTimes(1);
    vi.unstubAllGlobals();
  });

  it("calls a website with no mail server doubtful, not fine: that is what a squatted typo domain looks like", async () => {
    vi.stubGlobal("fetch", dns({ "gmial.com": "web-only" }));
    const [r] = await check(["ana@gmial.com"]);
    expect(r.verdict).toBe("risky");
    expect(r.why).toContain("no mail server");
    expect(r.meant).toBe("ana@gmail.com");
    vi.unstubAllGlobals();
  });

  it("rejects something that is not an address at all", async () => {
    vi.stubGlobal("fetch", dns({}));
    const [r] = await check(["not-an-address"]);
    expect(r.verdict).toBe("bad");
    vi.unstubAllGlobals();
  });
});
