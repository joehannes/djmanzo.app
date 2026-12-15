import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { COLUMNS, NOTION_API, NOTION_VERSION, refresh } from "../worker/notion";
import { DATABASES, VERSION, client, pageId, parse, publish, setup, slugOf } from "../scripts/notion.mjs";
import { testEnv } from "./kv";
import { memoryR2 } from "./r2";

afterEach(() => vi.unstubAllGlobals());

const ROOT = "11112222333344445555666677778888";
const DASHED = "11112222-3333-4444-5555-666677778888";
const TYPES = new Set(["title", "rich_text", "number", "select", "multi_select", "date", "checkbox", "files", "url", "status"]);

type Json = Record<string, any>;

/** A PNG's first bytes, enough for its size to be read: 1600 × 1000. */
function png(extra = 0) {
  const b = new Uint8Array(33 + extra);
  b.set([137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 13, 73, 72, 68, 82]);
  new DataView(b.buffer).setUint32(16, 1600);
  new DataView(b.buffer).setUint32(20, 1000);
  return b;
}

const plain = (r: Json[] | undefined) => (r ?? []).map((x) => x.plain_text ?? "").join("");

/**
 * The owner's Notion, played here as it keeps what it is given: databases
 * made, rows written, files uploaded, rows sent to the trash. It refuses
 * what Notion refuses: a column a database does not have, a value of the
 * wrong kind, a file not sent, a parent that is not there.
 */
function keepingNotion() {
  const world = {
    sources: [] as Json[],
    rows: [] as Json[],
    uploads: new Map<string, { sent: boolean; bytes?: ArrayBuffer; type?: string }>(),
    asked: [] as { method: string; path: string; body: any; auth: string | null; version: string | null }[],
    refusePages: false,
    n: 0,
  };
  const id = (kind: string) => `${kind}-${++world.n}`;
  const signed = (up: string) => `https://prod-files-secure.s3.us-west-2.amazonaws.com/ws/${up}/picture.png?X-Amz-Signature=s${world.n}`;

  function typed(properties: Json): Json {
    const out: Json = {};
    for (const [name, def] of Object.entries(properties)) {
      const kinds = Object.keys(def as Json);
      if (kinds.length !== 1 || !TYPES.has(kinds[0])) throw new Error(`column ${name} is not a kind Notion has`);
      out[name] = { id: name, name, type: kinds[0], ...(def as Json) };
    }
    return out;
  }

  function stored(schema: Json, properties: Json): Json {
    const out: Json = {};
    for (const [name, value] of Object.entries(properties)) {
      const column = schema[name];
      if (!column) throw Object.assign(new Error(`${name} is not a property that exists.`), { status: 400 });
      const type = column.type as string;
      if (!(type in (value as Json))) throw Object.assign(new Error(`${name} is expected to be ${type}.`), { status: 400 });
      let v = (value as Json)[type];
      if (type === "title" || type === "rich_text") v = (v as Json[]).map((r) => ({ type: "text", plain_text: r.text.content, text: r.text }));
      if (type === "select" && v && !column.select?.options?.some((o: Json) => o.name === v.name)) column.select = { options: [...(column.select?.options ?? []), { name: v.name }] };
      if (type === "files")
        v = (v as Json[]).map((f) => {
          if (f.type !== "file_upload") return f;
          if (!world.uploads.get(f.file_upload.id)?.sent) throw Object.assign(new Error("The file upload was not sent."), { status: 400 });
          return { type: "file", name: f.name, file: { url: signed(f.file_upload.id), expiry_time: "2026-12-15T13:00:00.000Z" } };
        });
      out[name] = { id: name, type, [type]: v };
    }
    return out;
  }

  function matches(row: Json, f: Json | undefined): boolean {
    if (!f) return true;
    if (f.and) return f.and.every((g: Json) => matches(row, g));
    const p = row.properties[f.property];
    if (!p) return false;
    if (f.checkbox) return (p.checkbox === true) === f.checkbox.equals;
    if (f.rich_text) return plain(p.rich_text) === f.rich_text.equals;
    if (f.title) return plain(p.title) === f.title.equals;
    if (f.select) return (p.select?.name ?? null) === f.select.equals;
    throw new Error(`a filter not understood here: ${JSON.stringify(f)}`);
  }

  async function answer(input: string, init?: RequestInit): Promise<Response> {
    const url = String(input);
    const method = init?.method ?? "GET";
    const h = new Headers(init?.headers);
    if (url.startsWith("https://prod-files-secure.s3.")) {
      const up = url.split("/ws/")[1]?.split("/")[0] ?? "";
      const file = world.uploads.get(up);
      return file?.bytes ? new Response(file.bytes, { headers: { "Content-Type": file.type ?? "" } }) : new Response("gone", { status: 404 });
    }
    if (url.startsWith("https://pictures.example/")) return new Response(png(), { headers: { "Content-Type": "image/png" } });
    if (!url.startsWith(NOTION_API)) throw new Error(`unexpected fetch ${url}`);
    const path = url.slice(NOTION_API.length);
    const form = init?.body instanceof FormData ? init.body : null;
    const body = form ? null : init?.body ? JSON.parse(String(init.body)) : null;
    world.asked.push({ method, path, body, auth: h.get("authorization"), version: h.get("notion-version") });
    const bare = path.split("?")[0];

    if (bare === "/search" && method === "POST") return Response.json({ object: "list", results: world.sources, has_more: false, next_cursor: null });
    if (bare === "/databases" && method === "POST") {
      const ds = {
        object: "data_source",
        id: id("ds"),
        title: [{ type: "text", plain_text: body.title.map((t: Json) => t.text.content).join("") }],
        database_parent: { type: "page_id", page_id: body.parent.page_id },
        last_edited_time: "2026-12-15T10:00:00.000Z",
        properties: typed(body.initial_data_source.properties),
      };
      world.sources.push(ds);
      return Response.json({ object: "database", id: id("db"), data_sources: [{ id: ds.id }] });
    }
    const query = bare.match(/^\/data_sources\/([\w-]+)\/query$/);
    if (query && method === "POST") {
      const results = world.rows.filter((r) => r.source === query[1] && !r.in_trash && matches(r, body.filter));
      return Response.json({ object: "list", results, has_more: false, next_cursor: null });
    }
    if (bare === "/file_uploads" && method === "POST") {
      const up = id("up");
      world.uploads.set(up, { sent: false });
      return Response.json({ object: "file_upload", id: up, status: "pending", upload_url: `${NOTION_API}/file_uploads/${up}/send` });
    }
    const send = bare.match(/^\/file_uploads\/([\w-]+)\/send$/);
    if (send && method === "POST") {
      const file = form?.get("file");
      if (!(file instanceof Blob) || h.get("content-type")?.includes("json")) return Response.json({ message: "A file was expected, sent as a form." }, { status: 400 });
      world.uploads.set(send[1], { sent: true, bytes: await file.arrayBuffer(), type: file.type });
      return Response.json({ object: "file_upload", id: send[1], status: "uploaded" });
    }
    if (bare === "/pages" && method === "POST") {
      if (world.refusePages) return Response.json({ message: "Notion could not save the page." }, { status: 503 });
      const source = world.sources.find((s) => s.id === body.parent?.data_source_id);
      if (!source || body.parent.type !== "data_source_id") return Response.json({ message: "The parent was not found." }, { status: 404 });
      try {
        const row = { object: "page", id: id("page"), source: source.id, in_trash: false, last_edited_time: `2026-12-15T11:00:${String(world.n).padStart(2, "0")}.000Z`, properties: stored(source.properties, body.properties), markdown: body.markdown ?? "" };
        world.rows.push(row);
        return Response.json({ object: "page", id: row.id });
      } catch (e) {
        return Response.json({ message: (e as Error).message }, { status: 400 });
      }
    }
    const page = bare.match(/^\/pages\/([\w-]+)$/);
    if (page && method === "PATCH") {
      const row = world.rows.find((r) => r.id === page[1]);
      if (!row) return Response.json({ message: "Not found." }, { status: 404 });
      row.in_trash = body.in_trash === true;
      return Response.json({ object: "page", id: row.id, in_trash: row.in_trash });
    }
    const md = bare.match(/^\/pages\/([\w-]+)\/markdown$/);
    if (md && method === "GET") return Response.json({ object: "page_markdown", markdown: world.rows.find((r) => r.id === md[1])?.markdown ?? "", truncated: false, unknown_block_ids: [] });
    throw new Error(`unexpected Notion call ${method} ${path}`);
  }

  vi.stubGlobal("fetch", answer);
  return { world, notion: client({ fetch: answer, token: "secret-token" }) };
}

/** Files to publish, in a folder of their own, with a picture beside them. */
function folder(files: Record<string, string | Uint8Array>) {
  const dir = mkdtempSync(join(tmpdir(), "notion-publish-"));
  for (const [name, body] of Object.entries(files)) writeFileSync(join(dir, name), body);
  return (name: string) => join(dir, name);
}

const site = () => testEnv({ NOTION_TOKEN: "secret-token", NOTION_ROOT: DASHED, MEDIA: memoryR2() }) as unknown as Parameters<typeof refresh>[0];

const FEATURE = `---
section: features
title: Café mélange: a crate in words
summary: Say what you want, and the crate fills itself.
version: 0.95.0
date: 2026-12-12
category: Library
picture: crate.png
order: 2
highlight: yes
---
# Why
The crate fills itself from the words.
`;

const GERMAN = `---
section: Features
title: Café mélange: eine Kiste in Worten
summary: Sag, was du willst.
version: 0.95.0
language: de
slug: cafe-melange-a-crate-in-words
---
Die Kiste füllt sich selbst.
`;

describe("the site's Notion page, set up and filled from a session (scripts/notion.mjs)", () => {
  it("sets up the four databases under the page, with only columns the site reads, and none twice", async () => {
    const { world, notion } = keepingNotion();
    // A database of the same name under another page is not the site's.
    world.sources.push({ object: "data_source", id: "elsewhere", title: [{ plain_text: "News" }], database_parent: { page_id: "99990000999900009999000099990000" }, properties: {} });
    expect(await setup(notion, `https://www.notion.so/djmanzo-site-${ROOT}?pvs=4`)).toEqual(["News", "Features", "Handbook", "Screenshots"]);
    const made = world.asked.filter((a) => a.path === "/databases");
    expect(made.map((a) => a.body.parent)).toEqual(Array(4).fill({ type: "page_id", page_id: ROOT }));
    expect(world.asked.every((a) => a.auth === "Bearer secret-token" && a.version === VERSION)).toBe(true);
    expect(VERSION).toBe(NOTION_VERSION);
    for (const [name, columns] of Object.entries(DATABASES as Record<string, Json>)) {
      const read = Object.keys(columns).filter((c) => (columns[c] as Json).title === undefined);
      expect(read.filter((c) => !COLUMNS.includes(c)), `${name} has a column the site does not read`).toEqual([]);
      expect(Object.keys(columns).filter((c) => (columns[c] as Json).title !== undefined), `${name} has one title`).toHaveLength(1);
    }
    expect(Object.keys(DATABASES.Features)).toEqual(expect.arrayContaining(["Summary", "Version", "Date", "Category", "Picture", "Language", "Slug", "Order", "Highlight", "Published"]));
    expect(Object.keys(DATABASES.Screenshots)).toEqual(expect.arrayContaining(["Screen", "Theme", "Skin", "Picture", "Published"]));
    // Run again, and with the names written another way by hand: nothing more is made.
    world.sources.find((s) => plain(s.title) === "Handbook" && s.id !== "elsewhere")!.title = [{ plain_text: "handbook" }];
    expect(await setup(notion, DASHED)).toEqual([]);
    expect(world.asked.filter((a) => a.path === "/databases")).toHaveLength(4);
  });

  it("a file published here is on the site at its next reading: its columns, the slug the site makes, its picture and its words", async () => {
    const { world, notion } = keepingNotion();
    await setup(notion, ROOT);
    const at = folder({ "feature.md": FEATURE, "feature.de.md": GERMAN, "crate.png": png() });
    const en = await publish(notion, at("feature.md"), { root: ROOT });
    const de = await publish(notion, at("feature.de.md"), { root: ROOT });
    expect(en).toMatchObject({ section: "Features", slug: "cafe-melange-a-crate-in-words", replaced: 0 });
    expect(de).toMatchObject({ slug: "cafe-melange-a-crate-in-words", replaced: 0 });
    // The picture went up as a file of the page, not as an address.
    expect(world.asked.filter((a) => a.path.startsWith("/file_uploads"))).toHaveLength(2);

    const got = await refresh(site());
    expect(got.problems).toEqual([]);
    const features = got.entries.filter((e) => e.section === "features");
    expect(features.map((e) => `${e.slug}/${e.lang}`).sort()).toEqual(["cafe-melange-a-crate-in-words/de", "cafe-melange-a-crate-in-words/en"]);
    const english = features.find((e) => e.lang === "en")!;
    expect(english).toMatchObject({
      title: "Café mélange: a crate in words",
      summary: "Say what you want, and the crate fills itself.",
      version: "0.95.0",
      date: "2026-12-12",
      category: "Library",
      order: 2,
      highlight: true,
    });
    expect(english.picture).toMatchObject({ width: 1600, height: 1000, alt: "Say what you want, and the crate fills itself." });
    expect(english.picture!.src).toMatch(/^\/media\/notion\/[0-9a-f]{32}\.png$/);
    expect(english.html).toContain("The crate fills itself from the words.");
    expect(english.html).toMatch(/<h2[^>]*>Why<\/h2>/);
    expect(features.find((e) => e.lang === "de")!.html).toContain("Die Kiste füllt sich selbst.");
  });

  it("published again, it replaces its own row in its own language, and the old row goes only once the new one stands", async () => {
    const { world, notion } = keepingNotion();
    await setup(notion, ROOT);
    const at = folder({
      "feature.md": FEATURE,
      "feature.de.md": GERMAN,
      "again.md": FEATURE.replace("Say what you want, and the crate fills itself.", "Words in, records out."),
      "crate.png": png(),
    });
    await publish(notion, at("feature.md"));
    await publish(notion, at("feature.de.md"));
    const firstEnglish = world.rows.find((r) => plain(r.properties.Summary.rich_text).startsWith("Say what"))!;

    // Notion cannot save the new row: the old one stays where it was.
    world.refusePages = true;
    await expect(publish(notion, at("again.md"))).rejects.toThrow(/Notion answered 503/);
    expect(firstEnglish.in_trash).toBe(false);

    world.refusePages = false;
    const asked = world.asked.length;
    expect(await publish(notion, at("again.md"))).toMatchObject({ replaced: 1 });
    const calls = world.asked.slice(asked).map((a) => `${a.method} ${a.path.split("?")[0]}`);
    expect(calls.indexOf("POST /pages")).toBeLessThan(calls.indexOf(`PATCH /pages/${firstEnglish.id}`));
    expect(firstEnglish.in_trash).toBe(true);

    const got = await refresh(site());
    const features = got.entries.filter((e) => e.section === "features");
    expect(features.map((e) => `${e.lang}: ${e.summary}`).sort()).toEqual(["de: Sag, was du willst.", "en: Words in, records out."]);
  });

  it("a screenshot, which has no slug or language, is replaced by its name; an address is kept as an address", async () => {
    const { world, notion } = keepingNotion();
    await setup(notion, ROOT);
    const shot = (summary: string) => `---\nsection: screenshots\ntitle: Dig in Caribbean\nsummary: ${summary}\nscreen: dig\ntheme: Caribbean\npicture: https://pictures.example/dig.png\n---\n`;
    const at = folder({ "one.md": shot("The library, by daylight."), "two.md": shot("The library, at dusk.") });
    await publish(notion, at("one.md"));
    expect(await publish(notion, at("two.md"))).toMatchObject({ replaced: 1 });
    expect(world.asked.some((a) => a.path.startsWith("/file_uploads"))).toBe(false);
    const live = world.rows.filter((r) => !r.in_trash);
    expect(live).toHaveLength(1);
    expect(live[0].properties.Picture.files).toEqual([{ type: "external", name: "dig.png", external: { url: "https://pictures.example/dig.png" } }]);
    expect(live[0].properties.Language).toBeUndefined();

    const got = await refresh(site());
    const shots = got.entries.filter((e) => e.section === "screenshots");
    expect(shots).toHaveLength(1);
    expect(shots[0]).toMatchObject({ screen: "dig", theme: "Caribbean", summary: "The library, at dusk." });
    expect(shots[0].picture!.src).toMatch(/^\/media\/notion\//);
  });

  it("refuses, before anything is written: a section the site has not, no title, a picture too large or of a kind Notion does not take, no database", async () => {
    const { world, notion } = keepingNotion();
    await setup(notion, ROOT);
    const at = folder({
      "where.md": "---\nsection: blog\ntitle: A\n---\n",
      "untitled.md": "---\nsection: news\n---\nWords.\n",
      "large.md": "---\nsection: news\ntitle: Large\npicture: large.png\n---\n",
      "drawing.md": "---\nsection: news\ntitle: Drawing\npicture: drawing.svg\n---\n",
      "bare.md": "No lines of its own.",
      "large.png": png(5 * 1024 * 1024),
      "drawing.svg": "<svg/>",
    });
    await expect(publish(notion, at("where.md"))).rejects.toThrow(/section must be one of news, features, handbook, screenshots/);
    await expect(publish(notion, at("untitled.md"))).rejects.toThrow(/needs a title/);
    await expect(publish(notion, at("large.md"))).rejects.toThrow(/over 5 MiB/);
    await expect(publish(notion, at("drawing.md"))).rejects.toThrow(/Not a picture Notion takes/);
    await expect(publish(notion, at("bare.md"))).rejects.toThrow(/no lines of its own/);
    expect(world.asked.filter((a) => a.path === "/pages" || a.path.startsWith("/file_uploads"))).toEqual([]);

    world.sources = world.sources.filter((s) => plain(s.title) !== "News");
    await expect(publish(notion, at("large.md"))).rejects.toThrow(/No database called News/);
  });

  it("reads a page from its address or its id, and the lines on top of a file however they were saved", () => {
    expect(pageId(`https://www.notion.so/me/Site-${ROOT}`)).toBe(ROOT);
    expect(pageId(`https://www.notion.so/me/Site-${ROOT}?pvs=4`)).toBe(ROOT);
    expect(pageId(DASHED.toUpperCase())).toBe(ROOT);
    expect(() => pageId("djmanzo site")).toThrow(/Not a Notion page/);
    expect(parse('---\r\ntitle: "Quoted: yes"\r\nsection: news\r\n---\r\nWords.\r\n')).toEqual({ meta: { title: "Quoted: yes", section: "news" }, body: "Words." });
    expect(slugOf("Où sont les platines ?")).toBe("ou-sont-les-platines");
    expect(slugOf("…")).toBe("entry");
  });
});
