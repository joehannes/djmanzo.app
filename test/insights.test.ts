import { describe, expect, it, vi } from "vitest";
import { record, report, suggest, type Report } from "../worker/insights";
import { browser, crew, openSite, person } from "./people";

const CHROME = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36";
const PHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1";
const visitor = (env: never, ip: string, ua = CHROME, more: Record<string, string> = {}) => browser(env, "", { "user-agent": ua, "cf-connecting-ip": ip, ...more });
const hit = (events: unknown[], extra: Record<string, unknown> = {}) => ({ method: "POST", json: { events, lang: "de", look: "studio", ...extra } });

describe("insights", () => {
  it("keep what visitors look at and look for without an address, a cookie or anyone's own words about themselves", async () => {
    const env = openSite();
    const db = (env as unknown as { DB: { sqlite: { prepare(s: string): { all(): Record<string, unknown>[] } } } }).DB.sqlite;
    const one = visitor(env, "203.0.113.5");
    const sent = await one(
      "/api/hit",
      hit(
        [
          { k: "view", p: "/?utm=x", s: 0 },
          { k: "section", p: "/", d: "stems", s: 1 },
          { k: "leave", p: "/", n: 30000, s: 2 },
          { k: "view", p: "/features", s: 3 },
          { k: "search", p: "/features", d: "MIDI clock", n: 3, s: 4 },
          { k: "search", p: "/features", d: "serato import", n: 0, s: 5 },
          { k: "leave", p: "/features", n: 12000, s: 6 },
          { k: "view", p: "/pricing", s: 7 },
          { k: "click", p: "/pricing", d: "checkout", s: 8 },
          { k: "ask", p: "/pricing", d: "Does it run on Windows? write me at dj.someone@example.org or +43 660 1234567", s: 9 },
        ],
        { ref: "https://www.reddit.com/r/DJs/" },
      ),
    );
    expect(sent.status).toBe(204);
    expect(sent.res.headers.get("set-cookie")).toBeNull();
    // A second visitor, on a phone, who sees the home page and goes.
    await visitor(env, "198.51.100.7", PHONE)("/api/hit", hit([{ k: "view", p: "/", s: 0 }]));
    // Not counted: a robot, a browser asking not to be followed, a body out of shape.
    await visitor(env, "192.0.2.1", "Googlebot/2.1 (+http://www.google.com/bot.html)")("/api/hit", hit([{ k: "view", p: "/", s: 0 }]));
    await visitor(env, "192.0.2.2", CHROME, { "sec-gpc": "1" })("/api/hit", hit([{ k: "view", p: "/", s: 0 }]));
    await visitor(env, "192.0.2.3", CHROME, { dnt: "1" })("/api/hit", hit([{ k: "view", p: "/", s: 0 }]));
    expect((await visitor(env, "192.0.2.4")("/api/hit", hit([{ k: "nonsense", p: "/", s: 0 }]))).status).toBe(204);

    const rows = db.prepare("SELECT * FROM hits").all();
    expect(rows).toHaveLength(11);
    const stored = JSON.stringify(rows);
    for (const secret of ["203.0.113.5", "198.51.100.7", "dj.someone@example.org", "1234567", "utm"]) expect(stored).not.toContain(secret);
    expect(new Set(rows.map((r) => r.visit)).size).toBe(2);
    expect(rows.find((r) => r.kind === "view" && r.path === "/" && r.referrer)?.referrer).toBe("reddit.com");

    const r = (await crew(env)("/api/admin/insights?days=7")).data.report as Report;
    expect(r).toMatchObject({ visits: 2, views: 4, bounce: 0.5, pagesPerVisit: 2 });
    expect(r.pages.find((p) => p.path === "/")).toMatchObject({ views: 2, visits: 2, seconds: 30, entries: 2, exits: 1 });
    expect(r.pages.find((p) => p.path === "/features")).toMatchObject({ views: 1, seconds: 12 });
    expect(r.paths.map((p) => p.path)).toEqual(expect.arrayContaining(["/ → /features → /pricing", "/"]));
    expect(r.searches).toEqual(expect.arrayContaining([expect.objectContaining({ words: "serato import", found: 0 }), expect.objectContaining({ words: "midi clock", found: 3 })]));
    expect(r.asks[0].words).toBe("Does it run on Windows? write me at [address] or [number]");
    expect(r.sections).toEqual([expect.objectContaining({ path: "/", section: "stems", visits: 1, share: 0.5 })]);
    expect(r.by.device).toEqual(expect.arrayContaining([{ value: "computer", visits: 1 }, { value: "phone", visits: 1 }]));
    expect(r.by.lang).toEqual([{ value: "de", visits: 2 }]);
    expect(r.funnel.find((f) => f.step === "looked at the prices")?.visits).toBe(1);
    expect(r.funnel.find((f) => f.step === "started a checkout")?.visits).toBe(1);

    // Only the crew reads it.
    expect((await (await person(env, "Lena")).call("/api/admin/insights")).status).toBe(404);
    expect((await one("/api/admin/insights")).status).toBe(404);
  });

  it("never keep Backstage: not its pages, presses or searches, even from a browser that still sends them", async () => {
    const env = openSite();
    const db = (env as unknown as { DB: { sqlite: { prepare(s: string): { all(): Record<string, unknown>[] } } } }).DB.sqlite;
    const one = visitor(env, "203.0.113.6");
    await one(
      "/api/hit",
      hit([
        { k: "view", p: "/backstage", s: 0 },
        { k: "click", p: "/backstage", d: "people", s: 1 },
        { k: "search", p: "/backstage?x=1", d: "lena", n: 1, s: 2 },
        { k: "leave", p: "/backstage/", n: 9000, s: 3 },
        { k: "view", p: "/features", s: 4 },
      ]),
    );
    await one("/api/hit", hit([{ k: "view", p: "/backstage", s: 0 }]));
    // A page whose name only starts the same is counted as any other.
    await one("/api/hit", hit([{ k: "view", p: "/backstages", s: 0 }]));
    expect(db.prepare("SELECT path FROM hits ORDER BY seq").all().map((r) => r.path)).toEqual(["/backstages", "/features"]);
  });

  it("are not sent from Backstage by the page itself", async () => {
    vi.resetModules();
    const sent: { events: { k: string; p: string }[] }[] = [];
    vi.stubGlobal("fetch", async (_url: string, init: RequestInit) => {
      sent.push(JSON.parse(String(init.body)));
      return new Response(null, { status: 204 });
    });
    try {
      const beacon = await import("../src/v4/insights");
      beacon.view("/features");
      beacon.view("/backstage");
      beacon.track("click", "people");
      beacon.view("/pricing");
      beacon.flush();
      expect(sent.flatMap((b) => b.events.map((e) => `${e.k} ${e.p}`))).toEqual(["view /features", "leave /features", "view /pricing"]);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("make a visit of one day only: the same browser tomorrow is someone new", async () => {
    const env = openSite();
    const req = () => new Request("https://djmanzo.test/api/hit", { method: "POST", headers: { "user-agent": CHROME, "cf-connecting-ip": "203.0.113.9" } });
    const day = Date.parse("2026-10-20T12:00:00Z");
    await record(env, req(), { events: [{ k: "view", p: "/", s: 0 }] }, day);
    await record(env, req(), { events: [{ k: "view", p: "/pricing", s: 0 }] }, day + 3_600_000);
    await record(env, req(), { events: [{ k: "view", p: "/", s: 0 }] }, day + 86_400_000);
    const r = await report(env, 30, day + 86_400_000);
    expect(r.visits).toBe(2);
    expect(r.paths.map((p) => p.path).sort()).toEqual(["/", "/ → /pricing"]);
  });

  it("offer starting points once there is enough to read, and say when there is not", () => {
    const base: Report = {
      days: 30, since: "2026-10-01", visits: 5, views: 6, daily: [], pages: [], bounce: 0.8, pagesPerVisit: 1.2, paths: [],
      searches: [{ where: "/features", words: "serato import", times: 3, visits: 3, found: 0 }], asks: [], clicks: [], sections: [],
      by: { lang: [], look: [], country: [], device: [], referrer: [] }, funnel: [], paid: 0,
    };
    const few = suggest(base);
    expect(few[0].area).toBe("too early");
    expect(few.some((i) => i.saw.includes("serato import"))).toBe(true);
    const many = suggest({ ...base, visits: 200, views: 260, pages: [{ path: "/", views: 200, visits: 200, seconds: 20, entries: 190, exits: 150 }], by: { ...base.by, device: [{ value: "phone", visits: 120 }] } });
    expect(many.map((i) => i.area)).toEqual(expect.arrayContaining(["first look", "finding", "devices"]));
    expect(many.find((i) => i.area === "first look")?.saw).toContain("80%");
  });
});

/** A visit's rows as they are kept, written straight into D1: what the report reads, with the day and time chosen. */
type Row = { at: string; visit: string; kind: string; path: string; detail?: string | null; n?: number | null; country?: string | null; referrer?: string | null };
function seed(env: never, rows: Row[]) {
  const db = (env as unknown as { DB: { sqlite: { prepare(s: string): { run(...a: unknown[]): unknown } } } }).DB.sqlite;
  const insert = db.prepare("INSERT INTO hits (day, at, visit, seq, kind, path, detail, n, lang, look, country, device, referrer) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'en', 'studio', ?, 'computer', ?)");
  rows.forEach((r, i) => insert.run(r.at.slice(0, 10), Date.parse(r.at), r.visit, i, r.kind, r.path, r.detail ?? null, r.n ?? null, r.country ?? null, r.referrer ?? null));
}
const order = (env: never, id: string, metadata: Record<string, unknown>) => (env as unknown as { KV: KVNamespace }).KV.put(`order:${id}`, "{}", { metadata });

describe("insights against the period before, by hour, and over time", () => {
  // Monday 30 November 2026, noon UTC: a week back starts on Tuesday the 24th, the week before on the 17th.
  const NOW = Date.parse("2026-11-30T12:00:00Z");
  const DAY = 86_400_000;
  const week = (env: never) => {
    seed(env, [
      // This week. A: three pages, two download buttons, a checkout, two searches; from reddit, in Austria.
      { at: "2026-11-30T10:15:00Z", visit: "a", kind: "view", path: "/", country: "AT", referrer: "reddit.com" },
      { at: "2026-11-30T10:15:01Z", visit: "a", kind: "view", path: "/features", country: "AT", referrer: "reddit.com" },
      { at: "2026-11-30T10:15:02Z", visit: "a", kind: "search", path: "/features", detail: "midi", n: 3, country: "AT" },
      { at: "2026-11-30T10:15:03Z", visit: "a", kind: "search", path: "/features", detail: "serato", n: 0, country: "AT" },
      { at: "2026-11-30T10:15:04Z", visit: "a", kind: "view", path: "/pricing", country: "AT", referrer: "reddit.com" },
      { at: "2026-11-30T10:15:05Z", visit: "a", kind: "click", path: "/pricing", detail: "download:windows", country: "AT" },
      { at: "2026-11-30T10:15:06Z", visit: "a", kind: "click", path: "/pricing", detail: "download:menu", country: "AT" },
      { at: "2026-11-30T10:15:07Z", visit: "a", kind: "click", path: "/pricing", detail: "checkout:card", country: "AT" },
      // B: the home page and a download, from reddit, in Germany, the same hour.
      { at: "2026-11-30T10:40:00Z", visit: "b", kind: "view", path: "/", country: "DE", referrer: "reddit.com" },
      { at: "2026-11-30T10:40:05Z", visit: "b", kind: "click", path: "/", detail: "download:linux", country: "DE" },
      // C: Saturday night, the home page twice in a row (one step), and two hardware searches.
      { at: "2026-11-28T22:05:00Z", visit: "c", kind: "view", path: "/", country: "AT" },
      { at: "2026-11-28T22:05:30Z", visit: "c", kind: "view", path: "/", country: "AT" },
      { at: "2026-11-28T22:06:00Z", visit: "c", kind: "search", path: "/hardware", detail: "pioneer", n: 0, country: "AT" },
      { at: "2026-11-28T22:06:10Z", visit: "c", kind: "search", path: "/hardware", detail: "xdj", n: 2, country: "AT" },
      { at: "2026-11-28T22:07:00Z", visit: "c", kind: "search", path: "/wishes", detail: "stems", n: null, country: "AT" },
      // The week before: D reads two pages, E and F one each.
      { at: "2026-11-20T09:00:00Z", visit: "d", kind: "view", path: "/", country: "AT" },
      { at: "2026-11-20T09:00:10Z", visit: "d", kind: "view", path: "/features", country: "AT" },
      { at: "2026-11-18T09:00:00Z", visit: "e", kind: "view", path: "/", country: "AT" },
      { at: "2026-11-17T08:00:00Z", visit: "f", kind: "view", path: "/", country: "AT" },
      // Before that, out of both weeks.
      { at: "2026-11-16T08:00:00Z", visit: "g", kind: "view", path: "/", country: "AT" },
    ]);
  };

  it("compares a week with the week before: visits, pages, bounce, pages a visit, paid orders and money per currency", async () => {
    const env = openSite();
    week(env);
    await order(env, "o1", { s: "paid", t: 1900, c: "EUR", v: "stripe", at: NOW - DAY, pa: NOW - DAY });
    await order(env, "o2", { s: "paid", t: 2500, c: "USD", v: "paypal", at: NOW - 2 * DAY });
    await order(env, "o3", { s: "paid", t: 1900, c: "EUR", v: "dodo", at: NOW - DAY, pa: NOW - DAY, x: 1 });
    await order(env, "o4", { s: "paid", t: 900, c: "EUR", v: "stripe", at: NOW - 9 * DAY, pa: NOW - 9 * DAY });
    await order(env, "o5", { s: "paid", t: 0, c: "EUR", v: "trial", at: NOW - DAY });
    // Placed the week before by bank transfer, paid this week: it counts when it was paid.
    await order(env, "o6", { s: "paid", t: 4900, c: "EUR", v: "transfer", at: NOW - 8 * DAY, pa: NOW - DAY });
    const r = await report(env, 7, NOW);
    expect(r).toMatchObject({ since: "2026-11-24", visits: 3, views: 6, paid: 3, revenue: { EUR: 6800, USD: 2500 } });
    expect(r.bounce).toBeCloseTo(2 / 3);
    expect(r.pagesPerVisit).toBeCloseTo(5 / 3);
    expect(r.before).toMatchObject({ since: "2026-11-17", visits: 3, views: 4, paid: 1, revenue: { EUR: 900 } });
    expect(r.before!.bounce).toBeCloseTo(2 / 3);
    expect(r.before!.pagesPerVisit).toBeCloseTo(4 / 3);
    expect(r.capped).toEqual({ views: false, orders: false });
    // Ninety days cannot be compared: the ninety before them are gone.
    expect((await report(env, 90, NOW)).before).toBeNull();
    expect((await report(env, 45, NOW)).before?.since).toBe("2026-09-02");
  });

  it("counts each funnel step once a visit, however many of its buttons were pressed", async () => {
    const env = openSite();
    week(env);
    const r = await report(env, 7, NOW);
    expect(Object.fromEntries(r.funnel.map((f) => [f.step, f.visits]))).toEqual({
      came: 3,
      "looked at the features": 1,
      "looked at the prices": 1,
      "pressed download": 2,
      "started a checkout": 1,
      "started signing in": 0,
    });
  });

  it("puts visits in their UTC weekday and hour, and draws the top sites and countries day by day", async () => {
    const env = openSite();
    week(env);
    const r = await report(env, 7, NOW);
    expect(r.heat).toEqual([
      { weekday: 0, hour: 10, visits: 2 },
      { weekday: 5, hour: 22, visits: 1 },
    ]);
    expect(r.daily.map((d) => d.day)).toEqual(["2026-11-24", "2026-11-25", "2026-11-26", "2026-11-27", "2026-11-28", "2026-11-29", "2026-11-30"]);
    expect(r.over.referrer).toEqual([{ value: "reddit.com", visits: 2, daily: [0, 0, 0, 0, 0, 0, 2] }]);
    expect(r.over.country).toEqual([
      { value: "AT", visits: 2, daily: [0, 0, 0, 0, 1, 0, 1] },
      { value: "DE", visits: 1, daily: [0, 0, 0, 0, 0, 0, 1] },
    ]);
  });

  it("says how often each search box found nothing, of the searches that said what they found", async () => {
    const env = openSite();
    week(env);
    const r = await report(env, 7, NOW);
    expect(r.finding).toEqual(
      expect.arrayContaining([
        { where: "/features", searches: 2, counted: 2, none: 1, visits: 1 },
        { where: "/hardware", searches: 2, counted: 2, none: 1, visits: 1 },
        { where: "/wishes", searches: 1, counted: 0, none: 0, visits: 1 },
      ]),
    );
    expect(r.finding).toHaveLength(3);
  });
});
