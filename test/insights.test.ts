import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import { coverage, fold, periods, rangeOf, record, report, suggest, type Report } from "../worker/insights";
import { browser, crew, openSite, person } from "./people";

const CHROME = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36";
const PHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1";
const visitor = (env: never, ip: string, ua = CHROME, more: Record<string, string> = {}) => browser(env, "", { "user-agent": ua, "cf-connecting-ip": ip, ...more });
const hit = (events: unknown[], extra: Record<string, unknown> = {}) => ({ method: "POST", json: { events, lang: "de", look: "studio", ...extra } });

describe("insights", () => {
  it("keep what visitors look at and look for without an address, a cookie or anyone's own words about themselves", async () => {
    const env = openSite();
    const db = (env as unknown as { DB: { sqlite: { prepare(s: string): { all(): Record<string, unknown>[] } } } }).DB.sqlite;
    const events = [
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
    ];
    // Three visitors from reddit read the same three pages; nothing of fewer than three is shown.
    const one = visitor(env, "203.0.113.5");
    const sent = await one("/api/hit", hit(events, { ref: "https://www.reddit.com/r/DJs/" }));
    expect(sent.status).toBe(204);
    expect(sent.res.headers.get("set-cookie")).toBeNull();
    for (const ip of ["203.0.113.6", "203.0.113.8"]) await visitor(env, ip)("/api/hit", hit(events, { ref: "https://www.reddit.com/r/DJs/" }));
    // A fourth visitor, on a phone, who sees the home page and goes.
    await visitor(env, "198.51.100.7", PHONE)("/api/hit", hit([{ k: "view", p: "/", s: 0 }]));
    // Not counted: a robot, a browser asking not to be followed, a body out of shape.
    await visitor(env, "192.0.2.1", "Googlebot/2.1 (+http://www.google.com/bot.html)")("/api/hit", hit([{ k: "view", p: "/", s: 0 }]));
    await visitor(env, "192.0.2.2", CHROME, { "sec-gpc": "1" })("/api/hit", hit([{ k: "view", p: "/", s: 0 }]));
    await visitor(env, "192.0.2.3", CHROME, { dnt: "1" })("/api/hit", hit([{ k: "view", p: "/", s: 0 }]));
    expect((await visitor(env, "192.0.2.4")("/api/hit", hit([{ k: "nonsense", p: "/", s: 0 }]))).status).toBe(204);

    const rows = db.prepare("SELECT * FROM hits").all();
    expect(rows).toHaveLength(31);
    const stored = JSON.stringify(rows);
    for (const secret of ["203.0.113.5", "198.51.100.7", "dj.someone@example.org", "1234567", "utm"]) expect(stored).not.toContain(secret);
    expect(new Set(rows.map((r) => r.visit)).size).toBe(4);
    expect(rows.find((r) => r.kind === "view" && r.path === "/" && r.referrer)?.referrer).toBe("reddit.com");

    const r = (await crew(env)("/api/admin/insights?days=7")).data.report as Report;
    expect(r.now).toMatchObject({ visits: 4, views: 10, viewed: 4, single: 1, pages: 10, features: 3, pricing: 3, checkout: 3 });
    expect(r.pages.find((p) => p.path === "/")).toMatchObject({ views: 4, visits: 4, seconds: 30, entries: 4, exits: null });
    expect(r.pages.find((p) => p.path === "/pricing")).toMatchObject({ visits: 3, entries: 0, exits: 3 });
    expect(r.pages.find((p) => p.path === "/features")).toMatchObject({ views: 3, seconds: 12 });
    expect(r.searches).toEqual(expect.arrayContaining([expect.objectContaining({ words: "serato import", found: 0, visits: 3 }), expect.objectContaining({ words: "midi clock", found: 3 })]));
    expect(r.asks[0].words).toBe("Does it run on Windows? write me at [address] or [number]");
    expect(r.sections).toEqual([{ section: "stems", visits: 3, share: 0.75 }]);
    // One phone is fewer than three: not shown, and an "Other" of one is not shown either.
    expect(r.who.device).toEqual([{ value: "computer", visits: 3 }]);
    expect(r.who.lang).toEqual([{ value: "de", visits: 4 }]);
    expect(r.sources).toEqual([{ value: "reddit.com", visits: 3, before: null, download: 0 }]);
    expect(r.clicks).toEqual([{ what: "checkout", times: 3, visits: 3 }]);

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
    expect(r.now.visits).toBe(2);
    expect(r.now.single).toBe(1);
  });

  it("offer starting points once there is enough to read, and say when there is not", async () => {
    const empty = await report(openSite(), 30, Date.parse("2026-10-30T12:00:00Z"));
    const base: Report = { ...empty, now: { ...empty.now, visits: 5, views: 6, viewed: 5, single: 4, pages: 6 }, searches: [{ where: "/features", words: "serato import", times: 3, visits: 3, found: 0 }] };
    const few = suggest(base);
    expect(few[0].area).toBe("too early");
    expect(few.some((i) => i.saw.includes("serato import"))).toBe(true);
    expect(suggest(empty)).toEqual([expect.objectContaining({ area: "too early", saw: "0 visits in 30 days." })]);
    const busy: Report = {
      ...base,
      now: { ...base.now, visits: 200, views: 260, viewed: 200, single: 160, pages: 240 },
      pages: [{ path: "/", views: 200, visits: 200, seconds: 20, before: null, entries: 190, exits: 150 }],
      who: { ...base.who, device: [{ value: "phone", visits: 120 }] },
    };
    const many = suggest(busy);
    expect(many.map((i) => i.area)).toEqual(expect.arrayContaining(["first look", "finding", "devices"]));
    expect(many.find((i) => i.area === "first look")?.saw).toBe("80% of visits see one page and go; most visits come in on /.");
    // Words searched on two pages are said once, their counts added, most first.
    const twice = suggest({
      ...busy,
      searches: [
        { where: "/hardware", words: "ddj-400", times: 10, visits: 6, found: 2 },
        { where: "/hardware", words: "ddj-flx4", times: 9, visits: 5, found: 2 },
        { where: "/features", words: "karaoke", times: 4, visits: 3, found: 4 },
        { where: "/features", words: "ddj-flx4", times: 4, visits: 3, found: 4 },
      ],
    });
    expect(twice.find((i) => i.saw.startsWith("Most looked for"))?.saw).toBe("Most looked for: “ddj-flx4” (13), “ddj-400” (10), “karaoke” (4).");
  });

  it("say “most” of where visits come from and come in only when it is more than half, and a language by its name", async () => {
    const empty = await report(openSite(), 30, Date.parse("2026-10-30T12:00:00Z"));
    const page = (path: string, entries: number) => ({ path, views: entries, visits: entries, seconds: 30, before: null, entries, exits: 0 });
    // 119 visits from other sites, google.com the most of them but not most: 45 is under half.
    const r: Report = {
      ...empty,
      now: { ...empty.now, visits: 280, views: 300, viewed: 280, single: 200, pages: 300 },
      sources: [
        { value: "", visits: 161, before: null, download: 16 },
        { value: "google.com", visits: 45, before: null, download: 7 },
        { value: "youtube.com", visits: 22, before: null, download: 3 },
        { value: "reddit.com", visits: 16, before: null, download: null },
        { value: "github.com", visits: 14, before: null, download: null },
        { value: "duckduckgo.com", visits: 12, before: null, download: 0 },
        { value: "bing.com", visits: 7, before: null, download: null },
        { value: null, visits: 3, before: null, download: null },
      ],
      pages: [page("/", 120), page("/pricing", 100), page("/features", 60)],
      who: { ...empty.who, lang: [{ value: "de", visits: 140 }, { value: "en", visits: 130 }, { value: "xx", visits: 10 }] },
    };
    const said = (x: Report, area: string) => suggest(x).find((i) => i.area === area)?.saw;
    expect(said(r, "arriving")).toBe("More visits came from google.com than from any other site (45 of the 119 that came from one).");
    expect(said(r, "first look")).toBe("71% of visits see one page and go; more visits come in on / than on any other page.");
    expect(said(r, "languages")).toBe("50% of visits read in German.");
    // More than half is most; exactly half is not; two sites level are neither "most" nor "more than any other".
    const sent = (direct: number, google: number, youtube: number): Report => ({ ...r, sources: [{ ...r.sources[0], visits: direct }, { ...r.sources[1], visits: google }, { ...r.sources[2], visits: youtube }] });
    expect(said(sent(161, 60, 59), "arriving")).toBe("Most visits from other sites came from google.com (60 of the 119 that came from one).");
    expect(said(sent(160, 60, 59), "arriving")).toBe("More visits came from google.com than from any other site (60 of the 120 that came from one).");
    expect(said(sent(160, 60, 60), "arriving")).toBeUndefined();
    // The same for the page visits come in on.
    expect(said({ ...r, pages: [page("/", 141), page("/pricing", 100)] }, "first look")).toBe("71% of visits see one page and go; most visits come in on /.");
    expect(said({ ...r, pages: [page("/", 140), page("/pricing", 100)] }, "first look")).toBe("71% of visits see one page and go; more visits come in on / than on any other page.");
    expect(said({ ...r, pages: [page("/", 140), page("/pricing", 140)] }, "first look")).toBe("71% of visits see one page and go.");
    // A language the site does not speak itself is said as its code, never as a wrong name.
    expect(said({ ...r, who: { ...r.who, lang: [{ value: "sw", visits: 100 }, { value: "en", visits: 180 }] } }, "languages")).toBe("36% of visits read in “sw”.");
  });
});

/** A visit's rows as they are kept, written straight into D1: what the report reads, with the day and time chosen. */
type Row = { at: string; visit: string; kind: string; path: string; detail?: string | null; n?: number | null; country?: string | null; referrer?: string | null; device?: string; seq?: number };
const sqlite = (env: never) => (env as unknown as { DB: { sqlite: { prepare(s: string): { run(...a: unknown[]): unknown } } } }).DB.sqlite;
function seed(env: never, rows: Row[]) {
  const insert = sqlite(env).prepare("INSERT INTO hits (day, at, visit, seq, kind, path, detail, n, lang, look, country, device, referrer) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'en', 'studio', ?, ?, ?)");
  rows.forEach((r, i) => insert.run(r.at.slice(0, 10), Date.parse(r.at), r.visit, r.seq ?? i, r.kind, r.path, r.detail ?? null, r.n ?? null, r.country ?? null, r.device ?? "computer", r.referrer ?? null));
}
const view = (visit: string, at: string, path = "/", more: Partial<Row> = {}): Row => ({ at, visit, kind: "view", path, ...more });
const ms = (iso: string) => Date.parse(iso);

describe("the days read and the days set beside them", () => {
  // Monday 30 November 2026, noon UTC.
  const NOW = ms("2026-11-30T12:00:00Z");

  it("ends a preset today, counted so far, and cuts the equal span before it at the same time of day", () => {
    expect(periods({ range: "7d" }, NOW)).toEqual({
      range: "7d",
      from: "2026-11-24",
      to: "2026-11-30",
      days: 7,
      partial: true,
      tz: 0,
      before: { from: "2026-11-17", to: "2026-11-23", days: 7, cut: ms("2026-11-23T12:00:00Z") },
      why: null,
    });
    expect(periods({ range: "30d" }, NOW)).toMatchObject({ from: "2026-11-01", days: 30, before: { from: "2026-10-02", to: "2026-10-31", days: 30, cut: ms("2026-10-31T12:00:00Z") } });
    // Forty-five days still have a whole forty-five before them inside the ninety kept; forty-six and ninety do not.
    expect(periods({ range: "45d" }, NOW).before).toMatchObject({ from: "2026-09-02", to: "2026-10-16", days: 45 });
    expect(periods({ range: "46d" }, NOW)).toMatchObject({ before: null, why: "too-long" });
    expect(periods({ range: "90d" }, NOW)).toMatchObject({ from: "2026-09-02", days: 90, before: null, why: "too-long" });
    expect(periods({ range: "7d", compare: false }, NOW)).toMatchObject({ before: null, why: "off" });
    // Anything else asked for is thirty days.
    expect(periods({ range: "fortnight" }, NOW)).toMatchObject({ range: "30d", days: 30 });
  });

  it("sets this month beside the same days of the month before, as far as that month has them", () => {
    expect(periods({ range: "month" }, ms("2026-12-13T09:00:00Z"))).toMatchObject({
      from: "2026-12-01",
      to: "2026-12-13",
      days: 13,
      before: { from: "2026-11-01", to: "2026-11-13", days: 13, cut: ms("2026-11-13T09:00:00Z") },
    });
    // The 31st after a month of thirty, and of twenty-eight: the month before is cut to its own length.
    expect(periods({ range: "month" }, ms("2026-12-31T20:00:00Z")).before).toMatchObject({ from: "2026-11-01", to: "2026-11-30", days: 30, cut: ms("2026-11-30T20:00:00Z") });
    expect(periods({ range: "month" }, ms("2026-03-31T20:00:00Z")).before).toMatchObject({ from: "2026-02-01", to: "2026-02-28", days: 28 });
    // On the first, one morning against the first morning of the month before.
    expect(periods({ range: "month" }, ms("2026-12-01T08:00:00Z"))).toMatchObject({ from: "2026-12-01", to: "2026-12-01", days: 1, before: { from: "2026-11-01", to: "2026-11-01", cut: ms("2026-11-01T08:00:00Z") } });
    // In January, the December before.
    expect(periods({ range: "month" }, ms("2027-01-05T10:00:00Z")).before).toMatchObject({ from: "2026-12-01", to: "2026-12-05" });
  });

  it("takes two days of the crew's own, either way round, inside the ninety kept, and compares whole days when they are past", () => {
    const p = periods({ range: "custom", from: "2026-11-20", to: "2026-11-10" }, NOW);
    expect(p).toMatchObject({ range: "custom", from: "2026-11-10", to: "2026-11-20", days: 11, partial: false });
    expect(p.before).toEqual({ from: "2026-10-30", to: "2026-11-09", days: 11, cut: ms("2026-11-10T00:00:00Z") });
    expect(periods({ range: "custom", from: "2026-01-01", to: "2027-03-01" }, NOW)).toMatchObject({ from: "2026-09-02", to: "2026-11-30", days: 90, partial: true, before: null });
    expect(periods({ range: "custom", from: "2026-11-30", to: "2026-11-30" }, NOW)).toMatchObject({ days: 1, before: { from: "2026-11-29", to: "2026-11-29", cut: ms("2026-11-29T12:00:00Z") } });
    // Days that are not days fall back to thirty.
    expect(periods({ range: "custom", from: "2026-13-45", to: "2026-11-30" }, NOW)).toMatchObject({ range: "30d" });
  });

  it("reads the query string, the older ?days= too, and keeps the crew's offset only when it is one", () => {
    const q = (s: string) => rangeOf(new URLSearchParams(s));
    expect(q("days=7")).toMatchObject({ range: "7d", compare: true, tz: 0 });
    expect(q("range=month&compare=0&tz=60")).toMatchObject({ range: "month", compare: false, tz: 60 });
    expect(q("range=custom&from=2026-11-01&to=2026-11-05&tz=-300")).toMatchObject({ range: "custom", from: "2026-11-01", to: "2026-11-05", tz: -300 });
    expect(q("tz=900").tz).toBe(0);
    expect(q("tz=abc").tz).toBe(0);
    expect(q("tz=1.5").tz).toBe(0);
    expect(q("").range).toBe("30d");
  });

  it("compares whole periods only when the one before was recorded throughout, a day at a time from a week of it, and not at all with less", () => {
    const p30 = periods({ range: "30d" }, NOW);
    expect(coverage(p30, "2026-09-01")).toEqual({ recorded: "2026-09-01", mode: "whole", nowDays: 30, beforeDays: 30, why: null });
    expect(coverage(p30, "2026-10-02").mode).toBe("whole");
    // Recording began three days into the thirty before: 27 of them are set beside these a day at a time.
    expect(coverage(p30, "2026-10-05")).toEqual({ recorded: "2026-10-05", mode: "per-day", nowDays: 30, beforeDays: 27, why: null });
    const p7 = periods({ range: "7d" }, NOW);
    expect(coverage(p7, "2026-11-22")).toEqual({ recorded: "2026-11-22", mode: "none", nowDays: 7, beforeDays: 2, why: "too-little" });
    expect(coverage(p7, "2026-11-27")).toMatchObject({ mode: "none", nowDays: 4, beforeDays: 0, why: "too-little" });
    expect(coverage(p7, null)).toMatchObject({ mode: "none", nowDays: 0, why: "nothing" });
    // A 31st beside a month of thirty days: not the same length, so a day at a time.
    expect(coverage(periods({ range: "month" }, ms("2026-12-31T20:00:00Z")), "2026-01-01").mode).toBe("per-day");
    expect(coverage(periods({ range: "90d" }, NOW), "2026-11-10")).toMatchObject({ mode: "none", nowDays: 21, why: "too-long" });
  });
});

describe("privacy: no slice of fewer than three visits", () => {
  it("folds slices of one and two visits into Other, and leaves Other out when it is under three itself", () => {
    const other = (rest: { value: string | null; visits: number }[]) => ({ value: null, visits: rest.reduce((a, r) => a + r.visits, 0) });
    expect(fold([{ value: "a", visits: 5 }, { value: "b", visits: 2 }, { value: "c", visits: 1 }], other)).toEqual({ rows: [{ value: "a", visits: 5 }, { value: null, visits: 3 }], dropped: 0 });
    expect(fold([{ value: "a", visits: 3 }, { value: "b", visits: 1 }, { value: "c", visits: 1 }], other)).toEqual({ rows: [{ value: "a", visits: 3 }], dropped: 2 });
    expect(fold([], other)).toEqual({ rows: [], dropped: 0 });
  });

  it("says searches, questions, presses and home page sections only when three visits or more made them", async () => {
    const env = openSite();
    const NOW = ms("2026-11-30T12:00:00Z");
    const rows: Row[] = [];
    for (const v of ["a", "b", "c"]) {
      rows.push(view(v, "2026-11-30T10:00:00Z"), { at: "2026-11-30T10:00:01Z", visit: v, kind: "search", path: "/features", detail: "Serato", n: 0 });
      rows.push({ at: "2026-11-30T10:00:02Z", visit: v, kind: "search", path: "/hardware", detail: "pioneer", n: null });
      rows.push({ at: "2026-11-30T10:00:03Z", visit: v, kind: "ask", path: "/", detail: "Does it run on Linux?" });
      rows.push({ at: "2026-11-30T10:00:04Z", visit: v, kind: "click", path: "/", detail: "download:windows" });
      rows.push({ at: "2026-11-30T10:00:05Z", visit: v, kind: "section", path: "/", detail: "stems" });
    }
    for (const v of ["a", "b"]) rows.push({ at: "2026-11-30T10:00:06Z", visit: v, kind: "search", path: "/features", detail: "midi" });
    rows.push({ at: "2026-11-30T10:00:07Z", visit: "a", kind: "ask", path: "/", detail: "what does it cost" });
    for (const [v, what] of [["a", "look:neon"], ["b", "language:de"], ["c", "trial"]]) rows.push({ at: "2026-11-30T10:00:08Z", visit: v, kind: "click", path: "/", detail: what });
    rows.push({ at: "2026-11-30T10:00:09Z", visit: "a", kind: "section", path: "/", detail: "tour" });
    seed(env, rows);
    const r = await report(env, 7, NOW);
    expect(r.searches).toEqual([
      { where: "/features", words: "serato", times: 3, visits: 3, found: 0 },
      { where: "/hardware", words: "pioneer", times: 3, visits: 3, found: null },
    ]);
    expect(r.asks).toEqual([{ words: "Does it run on Linux?", times: 3, visits: 3 }]);
    expect(r.few).toEqual({ searches: 1, asks: 1 });
    expect(r.clicks).toEqual([
      { what: "download:windows", times: 3, visits: 3 },
      { what: null, times: 3, visits: 3 },
    ]);
    expect(r.homeVisits).toBe(3);
    // A section's name is sent by the visitor's browser: one reached by a single visit is not said, not even as "fewer than 3".
    expect(r.sections).toEqual([{ section: "stems", visits: 3, share: 1 }]);
    expect(JSON.stringify(r)).not.toContain("tour");
    // Nothing searched for nothing is said to have found nothing: only a box that said "0".
    expect(suggest(r).find((i) => i.saw.startsWith("Searched for and not found"))?.saw).toBe("Searched for and not found: “serato”.");
  });

  it("counts each visit once in Other pages and Other presses, and shows neither when one curious visit made it", async () => {
    const env = openSite();
    const NOW = ms("2026-11-30T12:00:00Z");
    const rows: Row[] = [];
    // Three visits open the home page and press download for Windows: both shown by name.
    for (const v of ["a", "b", "c"]) rows.push(view(v, "2026-11-30T09:00:00Z"), { at: "2026-11-30T09:00:01Z", visit: v, kind: "click", path: "/", detail: "download:windows" });
    // One visit, and only one, opens three pages nobody else opens and presses three things nobody else presses.
    for (const [i, p] of ["/blog/a", "/blog/b", "/blog/c"].entries()) rows.push(view("a", `2026-11-30T09:0${i + 1}:00Z`, p));
    for (const what of ["look:neon", "language:de", "deck:play"]) rows.push({ at: "2026-11-30T09:05:00Z", visit: "a", kind: "click", path: "/", detail: what });
    seed(env, rows);
    let r = await report(env, 7, NOW);
    // Added up slice by slice they would be three "visits" each; it is one visit, so no Other is shown at all.
    expect(r.pages.map((p) => p.path)).toEqual(["/"]);
    expect(r.clicks).toEqual([{ what: "download:windows", times: 3, visits: 3 }]);

    // Two more visits each open one of those pages and press one of those things: Other is now three visits, not five.
    seed(env, [view("d", "2026-11-30T10:00:00Z", "/blog/a"), view("e", "2026-11-30T10:00:00Z", "/blog/b")]);
    seed(env, [{ at: "2026-11-30T10:00:01Z", visit: "d", kind: "click", path: "/", detail: "look:neon" }, { at: "2026-11-30T10:00:01Z", visit: "e", kind: "click", path: "/", detail: "language:de" }]);
    r = await report(env, 7, NOW);
    expect(r.pages.find((p) => p.path === null)).toMatchObject({ visits: 3, views: 5 });
    expect(r.clicks.find((c) => c.what === null)).toEqual({ what: null, times: 5, visits: 3 });
  });
});

describe("the report, read from every visit once", () => {
  // Monday 30 November 2026, noon UTC; the crew one hour east.
  const NOW = ms("2026-11-30T12:00:00Z");

  it("adds up visits, pages, one-page visits and the steps a visit took, each counted once a visit", async () => {
    const env = openSite();
    seed(env, [
      // Three visits on Monday morning that open two pages in the same millisecond: /zebra first (seq 0), then /apple.
      ...["z1", "z2", "z3"].flatMap((v) => [view(v, "2026-11-30T10:00:00Z", "/zebra", { seq: 0 }), view(v, "2026-11-30T10:00:00Z", "/apple", { seq: 1 })]),
      // One of them presses download twice and starts a checkout.
      { at: "2026-11-30T10:00:01Z", visit: "z1", kind: "click", path: "/apple", detail: "download:windows", seq: 2 },
      { at: "2026-11-30T10:00:02Z", visit: "z1", kind: "click", path: "/apple", detail: "download:menu", seq: 3 },
      { at: "2026-11-30T10:00:03Z", visit: "z1", kind: "click", path: "/apple", detail: "checkout:card", seq: 4 },
      // Sunday 23:30 UTC is Monday 00:30 an hour east; it came from reddit, alone.
      view("s1", "2026-11-29T23:30:00Z", "/", { referrer: "reddit.com" }),
      // Three on Saturday afternoon from youtube.com; one of them goes on to the features.
      ...["y1", "y2", "y3"].map((v) => view(v, "2026-11-28T15:00:00Z", "/", { referrer: "youtube.com", device: "phone" })),
      view("y1", "2026-11-28T15:01:00Z", "/features"),
    ]);
    const r = await report(env, { range: "7d", tz: 60 }, NOW);
    expect(r.now).toEqual({ visits: 7, views: 11, viewed: 7, single: 3, pages: 11, features: 1, pricing: 0, download: 1, trial: 0, checkout: 1, signin: 0 });
    // Where they came in and left, by time and then by the order sent, never by the page's name.
    expect(r.pages.find((p) => p.path === "/zebra")).toMatchObject({ visits: 3, entries: 3, exits: 0 });
    expect(r.pages.find((p) => p.path === "/apple")).toMatchObject({ visits: 3, entries: 0, exits: 3 });
    expect(r.pages.find((p) => p.path === "/")).toMatchObject({ visits: 4, views: 4 });
    // /features had one visit: folded, and its "Other" is under three, so it is not there at all.
    expect(r.pages.map((p) => p.path)).not.toContain("/features");
    expect(r.pages.map((p) => p.path)).not.toContain(null);
    // Visits that said no site are a source of their own; one from reddit is not shown.
    expect(r.sources).toEqual([
      { value: "", visits: 3, before: null, download: null },
      { value: "youtube.com", visits: 3, before: null, download: 0 },
    ]);
    expect(r.who.device).toEqual([
      { value: "computer", visits: 4 },
      { value: "phone", visits: 3 },
    ]);
    // In the crew's own time: Monday 11:00 for the three, Monday 00:30 for the one from reddit, Saturday 16:00 for youtube's.
    expect(r.weekdays).toEqual([4, 0, 0, 0, 0, 3, 0]);
    expect(r.hours[11]).toBe(3);
    expect(r.hours[0]).toBe(1);
    expect(r.hours[16]).toBe(3);
    expect(r.hours.reduce((a, b) => a + b, 0)).toBe(7);
    // Days stay UTC days.
    expect(r.daily.map((d) => [d.day, d.visits])).toEqual([
      ["2026-11-24", 0],
      ["2026-11-25", 0],
      ["2026-11-26", 0],
      ["2026-11-27", 0],
      ["2026-11-28", 3],
      ["2026-11-29", 1],
      ["2026-11-30", 3],
    ]);
    expect(r.daily[6].download).toBe(1);
    // Recording began on the 28th: nothing before it to set beside these.
    expect(r.coverage).toMatchObject({ recorded: "2026-11-28", mode: "none", why: "too-little" });
    expect(r.before).toBeNull();
    expect(r.daily.every((d) => d.before === null)).toBe(true);
  });

  it("sets this morning beside the same morning a week ago, not beside the whole day", async () => {
    const env = openSite();
    const MORNING = ms("2026-11-30T09:00:00Z");
    seed(env, [
      // Recorded since the 10th, so the week before is whole.
      view("old", "2026-11-10T08:00:00Z"),
      view("n1", "2026-11-30T08:00:00Z"),
      view("n2", "2026-11-28T15:00:00Z"),
      view("n3", "2026-11-25T15:00:00Z"),
      // The week before: a visit at 08:00 on its last day counts, one at 10:00 has not happened yet at this time of day.
      view("b1", "2026-11-23T08:00:00Z"),
      view("b2", "2026-11-23T10:00:00Z"),
      view("b3", "2026-11-20T12:00:00Z"),
      view("b4", "2026-11-21T12:00:00Z"),
    ]);
    const r = await report(env, 7, MORNING);
    expect(r.coverage.mode).toBe("whole");
    expect(r.now.visits).toBe(3);
    expect(r.before?.visits).toBe(3);
    expect(r.daily[6]).toMatchObject({ day: "2026-11-30", visits: 1, before: 1 });
    expect(r.daily[3]).toMatchObject({ day: "2026-11-27", before: 1 });
    expect(r.pages.find((p) => p.path === "/")).toMatchObject({ visits: 3, before: 3 });
    // Later in the day, the 10:00 visit a week ago has come round.
    expect((await report(env, 7, ms("2026-11-30T23:00:00Z"))).before?.visits).toBe(4);
  });

  it("sets a partly recorded period before beside these a day at a time, and leaves out what was not recorded", async () => {
    const env = openSite();
    seed(env, [view("r1", "2026-10-20T10:00:00Z"), ...["a", "b", "c"].map((v) => view(v, "2026-11-29T10:00:00Z", "/", { referrer: "youtube.com" }))]);
    const r = await report(env, 30, NOW);
    expect(r.coverage).toEqual({ recorded: "2026-10-20", mode: "per-day", nowDays: 30, beforeDays: 12, why: null });
    expect(r.before?.visits).toBe(1);
    // Days before the 20th October were not recorded; from it on they were.
    expect(r.daily[0].before).toBeNull();
    expect(r.daily[17].before).toBeNull();
    expect(r.daily[18].before).toBe(1);
    // Per site, only a whole period before is set beside: a part of one says nothing about a site.
    expect(r.sources[0]).toMatchObject({ value: "youtube.com", visits: 3, before: null });
  });

  it("lists the sources with the most visits first, the folded Other always last", async () => {
    const env = openSite();
    const from = (site: string | null, n: number, tag: string) => Array.from({ length: n }, (_, i) => view(`${tag}${i}`, "2026-11-29T10:00:00Z", "/", { referrer: site }));
    // Alphabetically these would come a, b, (direct), youtube; by visits it is youtube 5, direct 4, b 3, a 3, then the three single sites as Other.
    seed(env, [...from("a.example", 3, "a"), ...from("b.example", 3, "b"), ...from(null, 4, "d"), ...from("youtube.com", 5, "y"), ...from("x.example", 1, "x"), ...from("y.example", 1, "w"), ...from("z.example", 1, "z")]);
    const r = await report(env, 7, NOW);
    expect(r.sources.map((s) => [s.value, s.visits])).toEqual([
      ["youtube.com", 5],
      ["", 4],
      ["a.example", 3],
      ["b.example", 3],
      [null, 3],
    ]);
  });

  it("counts Outboard and Talkback in both periods, cut at the same time of day", async () => {
    const env = openSite();
    const db = sqlite(env);
    const post = (id: string, iso: string) => db.prepare("INSERT INTO posts (id, community, uid, author, title, body, created) VALUES (?, 'help', 'u', 'DJ', 'T', 'B', ?)").run(id, ms(iso));
    post("p1", "2026-11-29T10:00:00Z");
    post("p2", "2026-11-23T11:00:00Z");
    post("p3", "2026-11-23T13:00:00Z");
    post("p4", "2026-11-10T10:00:00Z");
    db.prepare("INSERT INTO comments (id, post, uid, author, body, created) VALUES ('c1', 'p1', 'u', 'DJ', 'B', ?)").run(ms("2026-11-30T11:00:00Z"));
    db.prepare("INSERT INTO downloads (item, uid, at) VALUES ('i1', 'u', ?)").run(ms("2026-11-18T11:00:00Z"));
    const r = await report(env, 7, NOW);
    expect(Object.fromEntries(r.community.map((c) => [c.what, [c.now, c.before]]))).toEqual({ posts: [1, 1], comments: [1, 0], packs: [0, 0], ratings: [0, 0], "pack downloads": [0, 1] });
    expect((await report(env, { range: "7d", compare: false }, NOW)).community[0]).toEqual({ what: "posts", now: 1, before: null });
  });

  it("says how the latest campaigns did, counting a person who wrote back twice once, and whether their codes are gifts", async () => {
    const env = openSite();
    const db = sqlite(env);
    db.prepare("INSERT INTO outreach_campaign (id, name, subject, body, created) VALUES ('camp_1', 'Vienna venues', 'S', 'B', 1700000000)").run();
    for (const [id, status, sent] of [["k1", "sent", 1700000100], ["k2", "sent", 1700000200], ["k3", "sent", 1700000300], ["k4", "failed", null], ["k5", "queued", null]] as const)
      db.prepare("INSERT INTO outreach_contact (id, campaign, email, status, sent) VALUES (?, 'camp_1', ?, ?, ?)").run(id, `${id}@example.test`, status, sent);
    for (const [id, email] of [["r1", "Ana@example.test"], ["r2", "ana@example.test"], ["r3", "bo@example.test"]]) db.prepare("INSERT INTO outreach_reply (id, campaign, email, at) VALUES (?, 'camp_1', ?, 1700000400)").run(id, email);
    // A campaign of discount codes, not gifts: what its codes take off is said, so its takes are not called gifts.
    db.prepare("INSERT INTO outreach_campaign (id, name, subject, body, created, percent) VALUES ('camp_2', 'DJ schools', 'S', 'B', 1700000500, 20)").run();
    const r = await report(env, 7, NOW);
    expect(r.campaigns).toEqual([
      { id: "camp_2", name: "DJ schools", created: 1700000500000, percent: 20, contacts: 0, sent: 0, failed: 0, queued: 0, wroteBack: 0, lastSent: null },
      { id: "camp_1", name: "Vienna venues", created: 1700000000000, percent: 100, contacts: 5, sent: 3, failed: 1, queued: 1, wroteBack: 2, lastSent: 1700000300000 },
    ]);
  });

  it("never sorts by locale on the way: a cold Worker would spend half its time setting up a collator", () => {
    // Measured locally: the first localeCompare in a fresh isolate cost about 5 ms of the 10 ms a request has.
    for (const file of ["../worker/insights.ts", "../worker/sales.ts"]) {
      const code = readFileSync(new URL(file, import.meta.url), "utf8").replace(/\/\/.*$|\/\*[\s\S]*?\*\//gm, "");
      expect(code, file).not.toMatch(/\.localeCompare\(|\bIntl\.|\.toLocale[A-Za-z]*String\(/);
    }
  });

  it("is read in seven statements at most, whatever is asked", async () => {
    const env = openSite();
    const kv = (env as unknown as { KV: KVNamespace }).KV;
    // A voucher of a campaign: the money view then asks for the campaign's name too.
    sqlite(env).prepare("INSERT INTO outreach_campaign (id, name, subject, body, created) VALUES ('camp_1', 'Beta thanks', 'S', 'B', 0)").run();
    await kv.put("voucher:V1", "{}", { metadata: { e: "pro", p: 100, t: 1, r: false, c: "camp_1" } });
    seed(env, [view("a", new Date(Date.now() - 3600_000).toISOString())]);
    const db = (env as unknown as { DB: { prepare(sql: string): unknown; batch(s: unknown[]): unknown } }).DB;
    const real = db.prepare.bind(db);
    const asked: string[] = [];
    db.prepare = (sql: string) => {
      asked.push(sql.slice(0, 40));
      return real(sql);
    };
    for (const q of ["days=7", "range=30d&tz=60", "range=90d", "range=month", "range=custom&from=2026-11-01&to=2026-11-03&compare=0"]) {
      asked.length = 0;
      const got = await crew(env)(`/api/admin/insights?${q}`);
      expect(got.status, q).toBe(200);
      expect(asked.length, `${q}: ${asked.join(" | ")}`).toBeLessThanOrEqual(7);
    }
  });
});

describe("the cost of a load stays with the days asked for", () => {
  it("never reads a whole table of visits or of the community: each is searched by its date", async () => {
    const env = openSite();
    seed(env, [view("a", new Date(Date.now() - 3600_000).toISOString())]);
    const db = (env as unknown as { DB: { prepare(sql: string): unknown } }).DB;
    const real = db.prepare.bind(db);
    const asked: string[] = [];
    db.prepare = (sql: string) => {
      asked.push(sql);
      return real(sql);
    };
    for (const q of ["range=7d", "range=month", "range=90d"]) expect((await crew(env)(`/api/admin/insights?${q}`)).status).toBe(200);
    // Every statement as SQLite would run it: a table read from end to end costs every row it ever had, each load.
    // (The campaigns are read whole on purpose: a handful of rows, one per letter written.)
    const whole = [...new Set(asked)].flatMap((sql) =>
      sqlite(env)
        .prepare(`EXPLAIN QUERY PLAN ${sql}`)
        .all()
        .map((p) => String((p as { detail: string }).detail))
        .filter((d) => /^SCAN (hits|posts|comments|items|ratings|downloads|outreach_contact|outreach_reply)\b/.test(d))
        .map((d) => `${d} in ${sql.slice(0, 60)}`),
    );
    expect(whole).toEqual([]);
  });
});

describe("the overview: what waits for the crew, and the licences that stand", () => {
  it("counts unread replies, packs waiting and open reports once a target, and licences that stand as Money does", async () => {
    const env = openSite();
    const db = sqlite(env);
    for (const [id, seen] of [["r1", 0], ["r2", 0], ["r3", 1]] as const) db.prepare("INSERT INTO outreach_reply (id, email, at, seen) VALUES (?, 'a@example.test', 1, ?)").run(id, seen);
    db.prepare("INSERT INTO items (id, kind, name, fingerprint, owner, author, licence, created, updated) VALUES ('i1', 'theme', 'Pack', 'f', 'u1', 'DJ', 'CC-BY-4.0', 1, 1)").run();
    for (const [v, status] of [["1.0", "pending"], ["1.1", "listed"]]) db.prepare("INSERT INTO versions (item, version, sha256, size, manifest, status, created) VALUES ('i1', ?, 'x', 1, '{}', ?, 1)").run(v, status);
    for (const [id, target, uid, state] of [["x1", "p1", "u1", "open"], ["x2", "p1", "u2", "open"], ["x3", "p2", "u1", "open"], ["x4", "p3", "u1", "done"]])
      db.prepare("INSERT INTO reports (id, kind, target, uid, reason, state, created) VALUES (?, 'post', ?, ?, 'spam', ?, 1)").run(id, target, uid, state);
    const kv = (env as unknown as { KV: KVNamespace }).KV;
    await kv.put("licence:L1", "{}", { metadata: { e: "pro", s: "active", d: false } });
    await kv.put("licence:L2", "{}", { metadata: { e: "pro", s: "active", d: true } });
    await kv.put("licence:L3", "{}", { metadata: { e: "pro", s: "revoked", d: false } });
    const o = (await crew(env)("/api/admin/overview")).data;
    expect(o.needs).toEqual({ unread: 2, packs: 1, reports: 2 });
    expect(o.standing).toBe(1);
    expect(o.licences).toBe(3);
  });
});
