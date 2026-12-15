import { afterEach, describe, expect, it, vi } from "vitest";
import { NOTION_API, NOTION_VERSION, askRefresh, content, copyPicture, forVisitor, media, pictureKey, refresh, type Entry } from "../worker/notion";
import { testEnv } from "./kv";
import { memoryR2 } from "./r2";

afterEach(() => vi.unstubAllGlobals());

const rich = (s: string) => [{ type: "text", plain_text: s, text: { content: s } }];
const title = (s: string) => ({ type: "title", title: rich(s) });
const textCol = (s: string) => ({ type: "rich_text", rich_text: rich(s) });
const select = (s: string) => ({ type: "select", select: { name: s } });
const checkbox = (b: boolean) => ({ type: "checkbox", checkbox: b });
const date = (s: string) => ({ type: "date", date: { start: s } });
const hosted = (url: string) => ({ type: "files", files: [{ type: "file", name: "shot.png", file: { url } }] });

const ROOT = "11111111-2222-3333-4444-555555555555";
/** Notion's signed address for a file: the same file, another hour, another query. */
const SIGNED = (hour: number) => `https://prod-files-secure.s3.us-west-2.amazonaws.com/ws/file-1/shot.png?X-Amz-Date=2026121${hour}&X-Amz-Signature=sig${hour}`;
const INLINE = "https://prod-files-secure.s3.us-west-2.amazonaws.com/ws/file-2/inline.webp?X-Amz-Signature=abc";
const PNG = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10, 0, 0]).buffer;

function source(id: string, name: string, extra: Record<string, unknown> = {}) {
  return {
    object: "data_source",
    id,
    title: rich(name),
    database_parent: { type: "page_id", page_id: ROOT },
    last_edited_time: "2026-12-15T10:00:00.000Z",
    properties: {
      Name: { type: "title" },
      Summary: { type: "rich_text" },
      Version: { type: "rich_text" },
      Date: { type: "date" },
      Language: { type: "select" },
      Published: { type: "checkbox" },
      Picture: { type: "files" },
      Category: { type: "select" },
      Screen: { type: "select" },
    },
    ...extra,
  };
}

function row(id: string, edited: string, props: Record<string, unknown>) {
  return { object: "page", id, last_edited_time: edited, properties: { Published: checkbox(true), ...props } };
}

/** The owner's Notion, played here: what it holds, what was asked of it, and how often. */
function notionWorld() {
  const world = {
    sources: [
      source("ds-news", "News"),
      source("ds-features", "Features"),
      source("ds-handbook", "Handbook"),
      source("ds-shots", "Screenshots"),
      source("ds-tasks", "Tasks"),
    ] as Record<string, unknown>[],
    rows: {
      "ds-news": [row("n1", "2026-12-15T09:00:00.000Z", { Name: title("The first build for every Mac"), Summary: textCol("Apple silicon and Intel."), Date: date("2026-12-15") })],
      "ds-features": [
        row("f1", "2026-12-15T09:00:00.000Z", { Name: title("Focus"), Summary: textCol("Holds the other windows' sound."), Version: textCol("0.99.0"), Picture: hosted(SIGNED(1)) }),
        row("f1-de", "2026-12-15T09:00:00.000Z", { Name: title("Fokus"), Summary: textCol("Hält den Ton der anderen Fenster."), Version: textCol("0.99.0"), Language: select("de"), Slug: textCol("focus") }),
      ],
      "ds-handbook": [row("h1", "2026-12-15T09:00:00.000Z", { Name: title("Loading a record"), Category: select("First steps") })],
      "ds-shots": [row("s1", "2026-12-15T09:00:00.000Z", { Name: title("Dig in Caribbean"), Screen: select("dig"), Picture: hosted(SIGNED(1)) })],
      "ds-tasks": [row("t1", "2026-12-15T09:00:00.000Z", { Name: title("Not for the site") })],
    } as Record<string, unknown[]>,
    markdown: {
      n1: "Both Macs now get **the same** build.",
      f1: "# Why\nThe room stays quiet.",
      "f1-de": "Der Raum bleibt still.",
      h1: `# Before you start\n![The deck, loaded](${INLINE})\n<callout icon="💡">Drag a track onto a deck.</callout>`,
    } as Record<string, string>,
    refuse: 0,
    asked: [] as { method: string; url: string; body: unknown; auth: string | null; version: string | null }[],
  };
  vi.stubGlobal("fetch", async (input: string, init?: RequestInit) => {
    const url = String(input);
    const method = init?.method ?? "GET";
    const h = new Headers(init?.headers);
    const body = init?.body ? JSON.parse(String(init.body)) : null;
    world.asked.push({ method, url, body, auth: h.get("authorization"), version: h.get("notion-version") });
    if (url.startsWith("https://prod-files-secure.s3.")) {
      return new Response(PNG, { headers: { "Content-Type": url.includes(".webp") ? "image/webp" : "image/png" } });
    }
    if (!url.startsWith(NOTION_API)) throw new Error(`unexpected fetch ${url}`);
    if (world.refuse) return Response.json({ object: "error", status: world.refuse, message: "API token is invalid." }, { status: world.refuse });
    const path = url.slice(NOTION_API.length);
    if (path === "/search" && method === "POST") return Response.json({ object: "list", results: world.sources, has_more: false, next_cursor: null });
    const query = path.match(/^\/data_sources\/([\w-]+)\/query\?/);
    if (query && method === "POST") return Response.json({ object: "list", results: world.rows[query[1]] ?? [], has_more: false, next_cursor: null });
    const md = path.match(/^\/pages\/([\w-]+)\/markdown$/);
    if (md && method === "GET") return Response.json({ object: "page_markdown", markdown: world.markdown[md[1]] ?? "", truncated: false, unknown_block_ids: [] });
    throw new Error(`unexpected Notion call ${method} ${path}`);
  });
  return world;
}

const env = (extra: Record<string, unknown> = {}) => testEnv({ NOTION_TOKEN: "secret-token", MEDIA: memoryR2(), ...extra }) as unknown as Parameters<typeof refresh>[0] & { MEDIA: ReturnType<typeof memoryR2> };

describe("the site's words and pictures, read from the owner's Notion", () => {
  it("reads nothing without a token, and says it is not configured", async () => {
    const world = notionWorld();
    const got = await refresh(env({ NOTION_TOKEN: "" }));
    expect(got).toEqual({ at: null, configured: false, entries: [], problems: [] });
    expect(world.asked).toEqual([]);
  });

  it("reads the four databases by name, only published rows, with the version and the token on every call", async () => {
    const world = notionWorld();
    const e = env();
    const got = await refresh(e);
    expect(got.configured).toBe(true);
    expect(got.problems).toEqual([]);
    expect(got.entries.map((x) => `${x.section}/${x.slug}/${x.lang}`).sort()).toEqual([
      "features/focus/de",
      "features/focus/en",
      "handbook/loading-a-record/en",
      "news/the-first-build-for-every-mac/en",
      "screenshots/dig-in-caribbean/en",
    ]);
    // A database called anything else is not the site's.
    expect(world.asked.some((a) => a.url.includes("ds-tasks"))).toBe(false);
    for (const a of world.asked.filter((x) => x.url.startsWith(NOTION_API))) {
      expect(a.auth, a.url).toBe("Bearer secret-token");
      expect(a.version, a.url).toBe(NOTION_VERSION);
    }
    // Data sources are searched for, and each query asks for the columns the site reads, published rows only.
    expect(world.asked.find((a) => a.url.endsWith("/search"))?.body).toMatchObject({ filter: { property: "object", value: "data_source" } });
    const q = world.asked.find((a) => a.url.includes("/data_sources/ds-features/query"))!;
    expect(q.url).toContain("filter_properties=Name");
    expect(q.url).toContain("filter_properties=Summary");
    expect(q.url).toContain("filter_properties=Published");
    expect(q.body).toMatchObject({ filter: { property: "Published", checkbox: { equals: true } } });
  });

  it("makes each page safe HTML and copies its pictures for good, never linking Notion's hour-long addresses", async () => {
    notionWorld();
    const e = env();
    const got = await refresh(e);
    const chapter = got.entries.find((x) => x.slug === "loading-a-record")!;
    expect(chapter.category).toBe("First steps");
    expect(chapter.html).toContain("<h2>Before you start</h2>");
    expect(chapter.html).toContain('<aside class="callout">');
    expect(chapter.html).toMatch(/<img src="\/media\/notion\/[0-9a-f]{32}\.webp" alt="The deck, loaded"/);
    const focus = got.entries.find((x) => x.id === "f1")!;
    expect(focus.picture?.src).toMatch(/^\/media\/notion\/[0-9a-f]{32}\.png$/);
    expect(focus.version).toBe("0.99.0");
    expect(JSON.stringify(got)).not.toContain("amazonaws");
    expect(JSON.stringify(got)).not.toContain("X-Amz");
    // The feature's picture and the screenshot are one file in Notion: one copy.
    const shot = got.entries.find((x) => x.section === "screenshots")!;
    expect(shot.picture?.src).toBe(focus.picture?.src);
    expect(shot.html).toBe("");
    expect(shot.screen).toBe("dig");
    expect(e.MEDIA.files.size).toBe(2);
  });

  it("reads a page again only when Notion says it changed", async () => {
    const world = notionWorld();
    const e = env();
    await refresh(e);
    const pages = () => world.asked.filter((a) => a.url.endsWith("/markdown")).length;
    const pictures = () => world.asked.filter((a) => a.url.startsWith("https://prod-files-secure")).length;
    expect(pages()).toBe(4);
    const shotsBefore = pictures();

    await refresh(e);
    expect(pages()).toBe(4);
    expect(pictures()).toBe(shotsBefore);

    // An hour on, the same file has another address; the edit is what makes the page be read again.
    (world.rows["ds-features"][0] as { last_edited_time: string; properties: Record<string, unknown> }).last_edited_time = "2026-12-15T11:00:00.000Z";
    (world.rows["ds-features"][0] as { properties: Record<string, unknown> }).properties.Picture = hosted(SIGNED(2));
    world.markdown.f1 = "# Why\nThe room stays quieter.";
    const got = await refresh(e);
    expect(pages()).toBe(5);
    // The same file under a new signature is not fetched again.
    expect(pictures()).toBe(shotsBefore);
    expect(got.entries.find((x) => x.id === "f1")!.html).toContain("quieter");
  });

  it("keeps the last good words when Notion refuses, and says why", async () => {
    const world = notionWorld();
    const e = env();
    const good = await refresh(e);
    world.refuse = 401;
    const got = await refresh(e);
    expect(got.entries).toEqual(good.entries);
    expect(got.at).toBe(good.at);
    expect(got.problems).toEqual(["Notion answered 401: API token is invalid."]);
  });

  it("names a database that is missing, and reads only the shared page's databases when one is named", async () => {
    const world = notionWorld();
    world.sources = world.sources.filter((s) => s.id !== "ds-shots");
    world.sources.push(source("ds-other-news", "News", { database_parent: { type: "page_id", page_id: "99999999-9999-9999-9999-999999999999" } }));
    const got = await refresh(env({ NOTION_ROOT: ROOT.replace(/-/g, "") }));
    expect(got.problems).toEqual(["No database called Screenshots is shared with the site's Notion connection."]);
    expect(world.asked.some((a) => a.url.includes("ds-other-news"))).toBe(false);
  });

  it("reads the newest of two databases with one name, and says there are two", async () => {
    const world = notionWorld();
    world.sources.push(source("ds-news-2", "News", { last_edited_time: "2026-12-15T12:00:00.000Z" }));
    world.rows["ds-news-2"] = [row("n2", "2026-12-15T12:00:00.000Z", { Name: title("From the newer one") })];
    const got = await refresh(env());
    expect(got.problems).toEqual(["Two databases are called news; the one edited last is read. Rename or unshare the other."]);
    expect(got.entries.filter((x) => x.section === "news").map((x) => x.title)).toEqual(["From the newer one"]);
  });
});

const entry = (over: Partial<Entry>): Entry => ({
  id: "x",
  section: "features",
  slug: "x",
  title: "X",
  summary: "",
  category: null,
  kind: null,
  version: null,
  date: null,
  order: null,
  lang: "en",
  highlight: false,
  picture: null,
  screen: null,
  theme: null,
  skin: null,
  html: "",
  edited: "",
  ...over,
});

describe("what a visitor reads", () => {
  it("one entry per address: the visitor's language, else English, else any", () => {
    const all = [
      entry({ id: "1", slug: "focus", lang: "en", title: "Focus" }),
      entry({ id: "2", slug: "focus", lang: "de", title: "Fokus" }),
      entry({ id: "3", slug: "only-ja", lang: "ja", title: "日本語だけ" }),
    ];
    expect(forVisitor(all, "features", "de").map((e) => e.title)).toEqual(["Fokus", "日本語だけ"]);
    expect(forVisitor(all, "features", "fr").map((e) => e.title)).toEqual(["Focus", "日本語だけ"]);
  });

  it("in the order the owner gave, then newest first, then by title", () => {
    const all = [
      entry({ id: "a", slug: "a", title: "Older", date: "2026-12-01" }),
      entry({ id: "b", slug: "b", title: "Newer", date: "2026-12-14" }),
      entry({ id: "c", slug: "c", title: "Pinned second", order: 2 }),
      entry({ id: "d", slug: "d", title: "Pinned first", order: 1 }),
      entry({ id: "e", slug: "e", title: "Also undated" }),
    ];
    expect(forVisitor(all, null, "en").map((e) => e.title)).toEqual(["Pinned first", "Pinned second", "Newer", "Older", "Also undated"]);
  });

  it("answers a section, one entry by its address, and not what is not there", async () => {
    notionWorld();
    const e = env();
    await refresh(e);
    const list = (await (await content(e, new URL("https://djmanzo.app/api/content?section=features&lang=de"))).json()) as { configured: boolean; entries: Entry[] };
    expect(list.configured).toBe(true);
    expect(list.entries.map((x) => x.title)).toEqual(["Fokus"]);
    const one = await content(e, new URL("https://djmanzo.app/api/content/handbook/loading-a-record"), "loading-a-record");
    expect(((await one.json()) as Entry).title).toBe("Loading a record");
    expect((await content(e, new URL("https://djmanzo.app/api/content/handbook/nothing"), "nothing")).status).toBe(404);
  });

  it("reads Notion at once when asked, once a minute at most", async () => {
    notionWorld();
    const e = env();
    const waits: Promise<unknown>[] = [];
    const ctx = { waitUntil: (p: Promise<unknown>) => waits.push(p), passThroughOnException() {} } as unknown as ExecutionContext;
    expect((await askRefresh(e, ctx)).status).toBe(200);
    await Promise.all(waits);
    expect((await askRefresh(e, ctx)).status).toBe(429);
    expect(waits).toHaveLength(1);
  });
});

describe("the pictures' copies", () => {
  it("takes only a picture: never a drawing, a page, or a file too big", async () => {
    const e = env();
    const asked: string[] = [];
    vi.stubGlobal("fetch", async (url: string) => {
      asked.push(url);
      if (url.includes("page")) return new Response("<html>", { headers: { "Content-Type": "text/html" } });
      if (url.includes("huge")) return new Response(new Uint8Array(16 * 1024 * 1024), { headers: { "Content-Type": "image/png" } });
      return new Response(PNG, { headers: { "Content-Type": "image/png" } });
    });
    expect(await copyPicture(e, "https://example.com/drawing.svg")).toBeNull();
    expect(asked).toEqual([]);
    expect(await copyPicture(e, "http://example.com/plain.png")).toBeNull();
    expect(await copyPicture(e, "https://example.com/page.png")).toBeNull();
    expect(await copyPicture(e, "https://example.com/huge.png")).toBeNull();
    expect(e.MEDIA.files.size).toBe(0);
    expect((await copyPicture(e, "https://example.com/fine.png"))?.src).toMatch(/^\/media\/notion\/[0-9a-f]{32}\.png$/);
  });

  it("keeps one copy of a Notion file whatever the hour's signature, but tells other sites' addresses apart by their query", async () => {
    expect(await pictureKey(SIGNED(1))).toBe(await pictureKey(SIGNED(2)));
    expect(await pictureKey("https://example.com/a.png?v=1")).not.toBe(await pictureKey("https://example.com/a.png?v=2"));
  });

  it("serves a copy for good, and nothing that is not one", async () => {
    const e = env();
    await e.MEDIA.put("notion/0123456789abcdef0123456789abcdef.png", PNG, { httpMetadata: { contentType: "image/png" } });
    const r = await media(e, "notion/0123456789abcdef0123456789abcdef.png");
    expect(r.status).toBe(200);
    expect(r.headers.get("Content-Type")).toBe("image/png");
    expect(r.headers.get("Cache-Control")).toBe("public, max-age=31536000, immutable");
    expect(r.headers.get("X-Content-Type-Options")).toBe("nosniff");
    expect((await media(e, "notion/../secrets.png")).status).toBe(404);
    expect((await media(e, "notion/0123456789abcdef0123456789abcdef.svg")).status).toBe(404);
    expect((await media(e, "notion/ffffffffffffffffffffffffffffffff.png")).status).toBe(404);
  });
});

describe("the owner's screenshots, beside the site's own", () => {
  it("reads a picture's size from the first bytes of a PNG, a GIF, a WebP and a JPEG", async () => {
    const { dimensions } = await import("../worker/notion");
    const png = new Uint8Array(24);
    png.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52]);
    png.set([0, 0, 0x0c, 0x80, 0, 0, 0x07, 0x08], 16); // 3200 × 1800
    expect(dimensions(png)).toEqual({ width: 3200, height: 1800 });
    const gif = new Uint8Array([0x47, 0x49, 0x46, 0x38, 0x39, 0x61, 0x40, 0x06, 0x84, 0x03]); // 1600 × 900
    expect(dimensions(gif)).toEqual({ width: 1600, height: 900 });
    const riff = (chunk: string, body: number[]) => new Uint8Array([...new TextEncoder().encode(`RIFF\0\0\0\0WEBP${chunk}`), ...body]);
    // VP8X: 24-bit width − 1 and height − 1 from byte 24.
    expect(dimensions(riff("VP8X", [0, 0, 0, 0, 0, 0, 0, 0, 0x3f, 0x06, 0, 0x83, 0x03, 0]))).toEqual({ width: 1600, height: 900 });
    // VP8 (lossy): 14-bit width and height at bytes 26 and 28.
    expect(dimensions(riff("VP8 ", [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0x40, 0x06, 0x84, 0x03]))).toEqual({ width: 1600, height: 900 });
    // VP8L (lossless): width − 1 and height − 1 in 14 bits each from byte 21.
    const bits = (1600 - 1) | ((900 - 1) << 14);
    expect(dimensions(riff("VP8L", [0, 0, 0, 0, 0x2f, bits & 0xff, (bits >> 8) & 0xff, (bits >> 16) & 0xff, (bits >>> 24) & 0xff]))).toEqual({ width: 1600, height: 900 });
    // JPEG: past an APP0 segment to the frame header.
    const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x04, 0, 0, 0xff, 0xc0, 0x00, 0x11, 0x08, 0x03, 0x84, 0x06, 0x40, 0x03, 0, 0, 0, 0]);
    expect(dimensions(jpeg)).toEqual({ width: 1600, height: 900 });
    expect(dimensions(new TextEncoder().encode("<svg width='9'/>"))).toBeNull();
    expect(dimensions(new Uint8Array(0))).toBeNull();
  });

  it("keeps the size with the copy, so a picture met again is not fetched to be measured", async () => {
    const e = env();
    const gif = new Uint8Array([0x47, 0x49, 0x46, 0x38, 0x39, 0x61, 0x40, 0x06, 0x84, 0x03, 0, 0]);
    let fetched = 0;
    vi.stubGlobal("fetch", async () => (fetched++, new Response(gif, { headers: { "Content-Type": "image/gif" } })));
    const first = await copyPicture(e, "https://example.com/wide.gif");
    expect(first).toMatchObject({ width: 1600, height: 900 });
    expect(await copyPicture(e, "https://example.com/wide.gif")).toEqual(first);
    expect(fetched).toBe(1);
  });

  it("puts the owner's screenshot first for its screen and theme, and leaves the rest to the site's own", async () => {
    const { asShot, fromNotion } = await import("../src/v4/notionshots.svelte");
    const { pick } = await import("../src/v4/shots");
    const { SHOTS } = await import("../src/signal/shots");
    const mine = asShot({ title: "Dig, fresh", summary: "", screen: "Dig", theme: "Caribbean", skin: null, picture: { src: "/media/notion/0123456789abcdef0123456789abcdef.png", alt: "", width: 2400, height: 1350 } })!;
    expect(mine).toMatchObject({ screen: "dig", theme: "Caribbean", width: 2400, height: 1350 });
    expect(pick("dig", ["Caribbean"], [mine, ...SHOTS])?.src).toBe(mine.src);
    // Another screen, or another look, keeps the site's own picture.
    expect(pick("perform", ["Caribbean"], [mine, ...SHOTS])?.src).toBe(pick("perform", ["Caribbean"])?.src);
    expect(pick("dig", ["Club"], [mine, ...SHOTS])?.src).toBe(pick("dig", ["Club"])?.src);
    // Once read, the page's own picker takes them without being told.
    fromNotion.list = [mine];
    expect(pick("dig", ["Caribbean"])?.src).toBe(mine.src);
    fromNotion.list = [];
    expect(pick("dig", ["Caribbean"])?.src).not.toBe(mine.src);
    // An entry that does not say its screen and theme is not a screenshot.
    expect(asShot({ title: "x", summary: "", screen: "dig", theme: null, skin: null, picture: mine && { src: mine.src, alt: "", width: null, height: null } })).toBeNull();
  });
});

describe("what the reading costs", () => {
  it("writes the reading only when it says something new, or an hour after the last", async () => {
    const world = notionWorld();
    const e = env();
    const kv = (e as unknown as { KV: { put: (k: string, v: string, o?: unknown) => Promise<void> } }).KV;
    const put = kv.put.bind(kv);
    const writes: string[] = [];
    kv.put = async (k, v, o) => (writes.push(k), put(k, v, o));
    vi.useFakeTimers({ toFake: ["Date"] });
    try {
      vi.setSystemTime(new Date("2026-12-15T10:00:00Z"));
      await refresh(e);
      const first = writes.filter((k) => k === "notion:content").length;
      expect(first).toBe(1);
      // Ten minutes on, nothing changed: nothing written.
      vi.setSystemTime(new Date("2026-12-15T10:10:00Z"));
      await refresh(e);
      expect(writes.filter((k) => k === "notion:content")).toHaveLength(1);
      // A change is written at once.
      world.rows["ds-news"].push(row("n9", "2026-12-15T10:15:00.000Z", { Name: title("Something new") }));
      vi.setSystemTime(new Date("2026-12-15T10:20:00Z"));
      expect((await refresh(e)).entries.some((x) => x.title === "Something new")).toBe(true);
      expect(writes.filter((k) => k === "notion:content")).toHaveLength(2);
      // An hour after the last write, the same reading again, so its time stays true.
      vi.setSystemTime(new Date("2026-12-15T11:25:00Z"));
      expect((await refresh(e)).at).toBe("2026-12-15T11:25:00.000Z");
      expect(writes.filter((k) => k === "notion:content")).toHaveLength(3);
    } finally {
      vi.useRealTimers();
    }
  });

  it("without a token, writes nothing every ten minutes", async () => {
    notionWorld();
    const e = env({ NOTION_TOKEN: "" });
    const kv = (e as unknown as { KV: { put: (k: string, v: string) => Promise<void> } }).KV;
    let writes = 0;
    const put = kv.put.bind(kv);
    kv.put = async (k, v) => (writes++, put(k, v));
    await refresh(e);
    await refresh(e);
    await refresh(e);
    expect(writes).toBeLessThanOrEqual(1);
  });
});
