/**
 * The site's news, features, handbook and pictures, read from the owner's
 * Notion page (the owner's word, 15 December: "use a notion page that gets
 * read by the website ... add pictures and descriptions and feature news and
 * declarations and explanations ... and introductions to a handbook with
 * different categories to notion and auto-read that to different parts in
 * the website").
 *
 * Under one page the owner shares with the site's Notion connection sit four
 * databases, found by their names: **News**, **Features**, **Handbook** and
 * **Screenshots**. A row is shown once its *Published* box is ticked. What a
 * row's columns mean is in `docs/WEBSITE.md` ("Words and pictures from
 * Notion"); a column a database lacks is simply empty here.
 *
 * Every ten minutes (`scheduled`, and at once when `/api/content/refresh` is
 * called) the rows are read again and kept in KV as one document the pages
 * read (`/api/content`). A row's page is read as Markdown and made into HTML
 * by `shared/notionmd.ts` only when Notion says it changed. Notion's own
 * file addresses last an hour, so every picture is copied into R2 once and
 * served from `/media/notion/…` for good.
 *
 * Without `NOTION_TOKEN` nothing is read and the pages show what they showed
 * before; a refusal or an outage keeps the last good document.
 */

import { notionHtml, picturesIn } from "../shared/notionmd";
import type { AppEnv } from "./env";
import { json } from "./http";
import { get, put } from "./store";

export const NOTION_API = "https://api.notion.com/v1";
/** The API version every request names (the newest, 1 December 2026). */
export const NOTION_VERSION = "2026-12-01";

export const SECTIONS = ["news", "features", "handbook", "screenshots"] as const;
export type Section = (typeof SECTIONS)[number];

/** A picture as the site shows it: its own copy, never Notion's hour-long address. */
export interface Picture {
  src: string;
  alt: string;
  /** Its size in pixels, read from the file as it was copied; null for a kind not read (AVIF). */
  width: number | null;
  height: number | null;
}

/** A picture's copy: where the site serves it, and its size. */
export interface Copy {
  src: string;
  width: number | null;
  height: number | null;
}

/** One published row. */
export interface Entry {
  id: string;
  section: Section;
  slug: string;
  title: string;
  summary: string;
  category: string | null;
  kind: string | null;
  version: string | null;
  date: string | null;
  order: number | null;
  lang: string;
  highlight: boolean;
  picture: Picture | null;
  /** Screenshots: what is on screen, the theme and the skin, as `docs/screenshots/` names them. */
  screen: string | null;
  theme: string | null;
  skin: string | null;
  /** The page's words as HTML (`shared/notionmd.ts`); empty for a picture. */
  html: string;
  edited: string;
}

export interface Content {
  /** When Notion was last read with success, or null if it never was. */
  at: string | null;
  configured: boolean;
  entries: Entry[];
  /** What could not be read, said plainly for Backstage. */
  problems: string[];
}

const KEY = "notion:content";
const LAST_ASKED = "notion:asked";
/** A row's words, kept until Notion says the row changed. */
const rowKey = (id: string) => `notion:row:${id}`;
/** At most this many pages read as Markdown in one go; the rest wait for the next run. */
const PAGES_PER_RUN = 40;
/** A refresh asked for from outside at most once a minute. */
const ASK_EVERY_MS = 60_000;
/** An unchanged reading is written again only this often, to keep its time true (KV's free writes are 1,000 a day). */
const REWRITE_MS = 60 * 60_000;
/** The largest picture copied; Notion's free plan takes 5 MiB, so this is room to spare. */
const LARGEST_PICTURE = 15 * 1024 * 1024;

/** The columns read from each database, by name; the title is read by its type. */
export const COLUMNS = ["Summary", "Category", "Kind", "Version", "Date", "Order", "Language", "Published", "Highlight", "Slug", "Picture", "Screen", "Theme", "Skin"];

type Json = Record<string, unknown>;

export class NotionError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

/** One call to Notion, with the version and the token; a 429 or 529 waits as asked, twice at most. */
export async function notion(env: AppEnv, path: string, init: { method?: string; body?: unknown } = {}): Promise<Json> {
  for (let attempt = 0; ; attempt++) {
    const r = await fetch(`${NOTION_API}${path}`, {
      method: init.method ?? (init.body ? "POST" : "GET"),
      headers: {
        Authorization: `Bearer ${env.NOTION_TOKEN}`,
        "Notion-Version": NOTION_VERSION,
        ...(init.body ? { "Content-Type": "application/json" } : {}),
      },
      body: init.body ? JSON.stringify(init.body) : undefined,
    });
    if ((r.status === 429 || r.status === 529) && attempt < 2) {
      const wait = Math.min(Number(r.headers.get("Retry-After") ?? "1") || 1, 10);
      await new Promise((ok) => setTimeout(ok, wait * 1000));
      continue;
    }
    const body = (await r.json().catch(() => ({}))) as Json;
    if (!r.ok) throw new NotionError(r.status, String(body.message ?? `Notion answered ${r.status}`));
    return body;
  }
}

/** The plain words of a rich-text array. */
export const words = (rich: unknown): string =>
  Array.isArray(rich) ? rich.map((r) => String((r as Json).plain_text ?? ((r as Json).text as Json | undefined)?.content ?? "")).join("") : "";

/** A Notion id without its dashes, for comparing. */
const bare = (id: string | undefined | null) => (id ?? "").replace(/-/g, "").toLowerCase();

/** A row's column by name, whatever its case. */
function column(props: Json, name: string): Json | null {
  const key = Object.keys(props).find((k) => k.toLowerCase() === name.toLowerCase());
  return key ? (props[key] as Json) : null;
}

/** A column's value as plain text: title, text, select, a number, a date, a link. */
export function text(p: Json | null): string {
  if (!p) return "";
  switch (p.type) {
    case "title":
    case "rich_text":
      return words(p[p.type as string]).trim();
    case "select":
    case "status":
      return String((p[p.type as string] as Json | null)?.name ?? "");
    case "multi_select":
      return ((p.multi_select as Json[]) ?? []).map((o) => String(o.name)).join(", ");
    case "number":
      return p.number == null ? "" : String(p.number);
    case "date":
      return String((p.date as Json | null)?.start ?? "");
    case "url":
    case "email":
      return String(p[p.type as string] ?? "");
    case "checkbox":
      return p.checkbox ? "yes" : "";
    default:
      return "";
  }
}

/** The first file of a files column: its address and whether it is Notion's own (an hour-long address). */
export function firstFile(p: Json | null): { url: string; hosted: boolean; name: string } | null {
  const files = p?.type === "files" ? ((p.files as Json[]) ?? []) : [];
  for (const f of files) {
    if (f.type === "file" && (f.file as Json)?.url) return { url: String((f.file as Json).url), hosted: true, name: String(f.name ?? "") };
    if (f.type === "external" && (f.external as Json)?.url) return { url: String((f.external as Json).url), hosted: false, name: String(f.name ?? "") };
  }
  return null;
}

/** A short address word: "Loading a record" → "loading-a-record". */
export function slugOf(s: string): string {
  return (
    s
      .normalize("NFKD")
      .replace(/[̀-ͯ]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 80) || "entry"
  );
}

/** Where a picture's copy lives: the same file always lands on the same key, whatever its hour's signature. */
export async function pictureKey(url: string): Promise<string> {
  let stable = url;
  try {
    const u = new URL(url);
    // Notion's signed address differs every hour only in its query; the file is its path.
    stable = /amazonaws\.com$|notion-static\.com$|notion\.so$/.test(u.hostname) ? `${u.origin}${u.pathname}` : u.toString();
  } catch {
    // Not an address: the key of the words themselves.
  }
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(stable));
  const hex = [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
  const ext = (stable.match(/\.(png|jpe?g|webp|gif|avif|svg)(?:$|[?#])/i)?.[1] ?? "img").toLowerCase().replace("jpeg", "jpg");
  return `notion/${hex.slice(0, 32)}.${ext}`;
}

const TYPES: Record<string, string> = { png: "image/png", jpg: "image/jpeg", webp: "image/webp", gif: "image/gif", avif: "image/avif" };

/**
 * A picture's width and height from the first bytes of its file: PNG, GIF,
 * WebP and JPEG. A screenshot is laid out at its own shape before it has
 * loaded, so the page does not jump when it arrives.
 */
export function dimensions(bytes: Uint8Array): { width: number; height: number } | null {
  const b = bytes;
  const at = (i: number) => b[i] ?? 0;
  const be16 = (i: number) => (at(i) << 8) | at(i + 1);
  const le16 = (i: number) => at(i) | (at(i + 1) << 8);
  const le24 = (i: number) => at(i) | (at(i + 1) << 8) | (at(i + 2) << 16);
  const be32 = (i: number) => ((at(i) << 24) >>> 0) + ((at(i + 1) << 16) | (at(i + 2) << 8) | at(i + 3));
  const ascii = (i: number, n: number) => String.fromCharCode(...b.subarray(i, i + n));
  let size: { width: number; height: number } | null = null;
  if (ascii(1, 3) === "PNG" && ascii(12, 4) === "IHDR") size = { width: be32(16), height: be32(20) };
  else if (ascii(0, 4) === "GIF8") size = { width: le16(6), height: le16(8) };
  else if (ascii(0, 4) === "RIFF" && ascii(8, 4) === "WEBP") {
    const chunk = ascii(12, 4);
    if (chunk === "VP8X") size = { width: le24(24) + 1, height: le24(27) + 1 };
    else if (chunk === "VP8 ") size = { width: le16(26) & 0x3fff, height: le16(28) & 0x3fff };
    else if (chunk === "VP8L") {
      const bits = at(21) | (at(22) << 8) | (at(23) << 16) | (at(24) << 24);
      size = { width: (bits & 0x3fff) + 1, height: ((bits >>> 14) & 0x3fff) + 1 };
    }
  } else if (at(0) === 0xff && at(1) === 0xd8) {
    // JPEG: the frame header (SOF0–SOF15, not DHT, JPG or DAC) carries the size.
    let i = 2;
    while (i + 9 < b.length && at(i) === 0xff) {
      const marker = at(i + 1);
      if (marker === 0xff) {
        i++;
        continue;
      }
      if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
        size = { width: be16(i + 7), height: be16(i + 5) };
        break;
      }
      i += 2 + be16(i + 2);
    }
  }
  return size && size.width > 0 && size.height > 0 ? size : null;
}

/** A picture copied into R2 once, the site's address for it and its size; null when it cannot be had. */
export async function copyPicture(env: AppEnv, url: string): Promise<Copy | null> {
  if (!env.MEDIA || !/^https:\/\//.test(url)) return null;
  const key = await pictureKey(url);
  if (key.endsWith(".svg")) return null; // a drawing can carry script: not taken
  const sized = (m: Record<string, string> | undefined) => ({ width: Number(m?.width) || null, height: Number(m?.height) || null });
  const kept = await env.MEDIA.head(key);
  if (kept) return { src: `/media/${key}`, ...sized(kept.customMetadata) };
  const r = await fetch(url).catch(() => null);
  if (!r?.ok) return null;
  const type = (r.headers.get("Content-Type") ?? "").split(";")[0].trim().toLowerCase();
  if (!/^image\/(png|jpeg|webp|gif|avif)$/.test(type)) return null;
  const bytes = await r.arrayBuffer();
  if (bytes.byteLength > LARGEST_PICTURE) return null;
  const size = dimensions(new Uint8Array(bytes, 0, Math.min(bytes.byteLength, 64 * 1024)));
  const meta = size ? { width: String(size.width), height: String(size.height) } : undefined;
  await env.MEDIA.put(key, bytes, { httpMetadata: { contentType: type }, ...(meta ? { customMetadata: meta } : {}) });
  return { src: `/media/${key}`, ...sized(meta) };
}

/** The four databases under the shared page, by section. */
export async function findSources(env: AppEnv): Promise<{ found: Partial<Record<Section, Json>>; problems: string[] }> {
  const found: Partial<Record<Section, Json>> = {};
  const problems: string[] = [];
  const root = bare(env.NOTION_ROOT);
  let cursor: string | undefined;
  do {
    const page = await notion(env, "/search", {
      body: { filter: { property: "object", value: "data_source" }, page_size: 100, ...(cursor ? { start_cursor: cursor } : {}) },
    });
    for (const s of (page.results as Json[]) ?? []) {
      if (s.object !== "data_source" || s.in_trash) continue;
      const name = words(s.title).trim().toLowerCase() as Section;
      if (!SECTIONS.includes(name)) continue;
      const parent = (s.database_parent as Json | undefined) ?? {};
      if (root && bare(String(parent.page_id ?? "")) !== root) continue;
      if (found[name]) {
        problems.push(`Two databases are called ${name}; the one edited last is read. Rename or unshare the other.`);
        if (String(s.last_edited_time) <= String(found[name]!.last_edited_time)) continue;
      }
      found[name] = s;
    }
    cursor = page.has_more ? String(page.next_cursor) : undefined;
  } while (cursor);
  return { found, problems };
}

/** A database's published rows (all of them, if it has no Published column). */
export async function rows(env: AppEnv, source: Json): Promise<Json[]> {
  const schema = (source.properties as Json) ?? {};
  const has = (name: string) => Object.keys(schema).find((k) => k.toLowerCase() === name.toLowerCase());
  const titleName = Object.entries(schema).find(([, v]) => (v as Json).type === "title")?.[0];
  const wanted = [titleName ?? "title", ...COLUMNS.map(has).filter((k): k is string => !!k)];
  const query = wanted.map((k) => `filter_properties=${encodeURIComponent(k)}`).join("&");
  const published = has("Published");
  const out: Json[] = [];
  let cursor: string | undefined;
  do {
    const page = await notion(env, `/data_sources/${source.id}/query?${query}`, {
      body: {
        page_size: 100,
        ...(published ? { filter: { property: published, checkbox: { equals: true } } } : {}),
        ...(cursor ? { start_cursor: cursor } : {}),
      },
    });
    out.push(...((page.results as Json[]) ?? []).filter((r) => r.object === "page" && !r.in_trash));
    cursor = page.has_more ? String(page.next_cursor) : undefined;
  } while (cursor);
  return out;
}

/** A row as an entry, its words and pictures not yet read. */
export function entryOf(section: Section, row: Json): Omit<Entry, "html" | "picture"> & { file: { url: string; hosted: boolean } | null } {
  const props = (row.properties as Json) ?? {};
  const title = text(Object.values(props).find((p) => (p as Json).type === "title") as Json) || "Untitled";
  const order = Number(text(column(props, "Order")));
  const lang = text(column(props, "Language")).toLowerCase().slice(0, 5) || "en";
  const file = firstFile(column(props, "Picture"));
  return {
    id: String(row.id),
    section,
    slug: slugOf(text(column(props, "Slug")) || title),
    title,
    summary: text(column(props, "Summary")),
    category: text(column(props, "Category")) || null,
    kind: text(column(props, "Kind")) || null,
    version: text(column(props, "Version")) || null,
    date: text(column(props, "Date")) || null,
    order: Number.isFinite(order) && text(column(props, "Order")) !== "" ? order : null,
    lang,
    highlight: text(column(props, "Highlight")) === "yes",
    screen: text(column(props, "Screen")) || null,
    theme: text(column(props, "Theme")) || null,
    skin: text(column(props, "Skin")) || null,
    edited: String(row.last_edited_time ?? ""),
    file,
  };
}

/** A row's page as HTML, with its pictures copied; kept until the row changes. */
async function pageHtml(env: AppEnv, id: string): Promise<string> {
  const page = await notion(env, `/pages/${id}/markdown`);
  const md = String(page.markdown ?? "");
  const copies = new Map<string, string | null>();
  for (const url of picturesIn(md)) copies.set(url, (await copyPicture(env, url))?.src ?? null);
  return notionHtml(md, (url) => copies.get(url) ?? null);
}

interface Kept {
  edited: string;
  html: string;
  picture: Picture | null;
}

/** Read Notion again and keep what it says. Never throws: a failure keeps the last good document. */
export async function refresh(env: AppEnv): Promise<Content> {
  const before = (await get<Content>(env.KV, KEY)) ?? { at: null, configured: false, entries: [], problems: [] };
  /** Kept only when it says something new, or the last was written an hour ago. */
  const keep = async (next: Content): Promise<Content> => {
    const same = (a: Content, b: Content) => a.configured === b.configured && JSON.stringify([a.entries, a.problems]) === JSON.stringify([b.entries, b.problems]);
    const recent = !!before.at && !!next.at && Date.parse(next.at) - Date.parse(before.at) < REWRITE_MS;
    if (same(before, next) && (recent || next.at === before.at)) return before;
    await put(env.KV, KEY, next);
    return next;
  };
  if (!env.NOTION_TOKEN) return keep({ at: null, configured: false, entries: [], problems: [] });
  try {
    const { found, problems } = await findSources(env);
    for (const s of SECTIONS) if (!found[s]) problems.push(`No database called ${s[0].toUpperCase()}${s.slice(1)} is shared with the site's Notion connection.`);
    const entries: Entry[] = [];
    let read = 0;
    for (const section of SECTIONS) {
      const source = found[section];
      if (!source) continue;
      for (const row of await rows(env, source)) {
        const { file, ...e } = entryOf(section, row);
        const kept = await get<Kept>(env.KV, rowKey(e.id));
        let html = kept?.html ?? "";
        let picture = kept?.picture ?? null;
        if (!kept || kept.edited !== e.edited) {
          if (read >= PAGES_PER_RUN) {
            // Too much changed at once: the old words for now, the new ones next run.
            if (kept) entries.push({ ...e, html, picture });
            continue;
          }
          read++;
          html = section === "screenshots" ? "" : await pageHtml(env, e.id);
          const copy = file ? await copyPicture(env, file.url) : null;
          picture = copy ? { ...copy, alt: e.summary || e.title } : null;
          await put(env.KV, rowKey(e.id), { edited: e.edited, html, picture } satisfies Kept);
        }
        entries.push({ ...e, html, picture });
      }
    }
    return keep({ at: new Date().toISOString(), configured: true, entries, problems });
  } catch (err) {
    const why = err instanceof NotionError ? `Notion answered ${err.status}: ${err.message}` : `Notion could not be read: ${String(err)}`;
    return keep({ ...before, configured: true, problems: [why] });
  }
}

/** The entries a visitor reads: one per address, in their language where it exists, else English, else any. */
export function forVisitor(entries: Entry[], section: Section | null, lang: string): Entry[] {
  const of = section ? entries.filter((e) => e.section === section) : entries;
  const by = new Map<string, Entry[]>();
  for (const e of of) by.set(`${e.section}/${e.slug}`, [...(by.get(`${e.section}/${e.slug}`) ?? []), e]);
  const chosen = [...by.values()].map((all) => all.find((e) => e.lang === lang) ?? all.find((e) => e.lang === "en") ?? all[0]);
  return chosen.sort(
    (a, b) =>
      (a.order ?? Infinity) - (b.order ?? Infinity) ||
      (b.date ?? "").localeCompare(a.date ?? "") ||
      a.title.localeCompare(b.title),
  );
}

/** `GET /api/content?section=handbook&lang=de` — and `/api/content/handbook/<slug>` for one. */
export async function content(env: AppEnv, url: URL, slug?: string): Promise<Response> {
  const kept = (await get<Content>(env.KV, KEY)) ?? { at: null, configured: !!env.NOTION_TOKEN, entries: [], problems: [] };
  const raw = url.searchParams.get("section") ?? url.pathname.split("/")[3] ?? "";
  const section = (SECTIONS as readonly string[]).includes(raw) ? (raw as Section) : null;
  const lang = (url.searchParams.get("lang") ?? "en").toLowerCase().slice(0, 5);
  const list = forVisitor(kept.entries, section, lang);
  if (slug) {
    const one = list.find((e) => e.slug === slug);
    return one ? json(one) : json({ error: "Not found" }, 404);
  }
  return json({ at: kept.at, configured: kept.configured, entries: list });
}

/** `POST /api/content/refresh`: read Notion now (a session that just published asks this), once a minute at most. */
export async function askRefresh(env: AppEnv, ctx: ExecutionContext): Promise<Response> {
  const last = (await get<{ at: number }>(env.KV, LAST_ASKED))?.at ?? 0;
  if (Date.now() - last < ASK_EVERY_MS) return json({ refreshing: false, why: "Read less than a minute ago; the next scheduled read is within ten minutes." }, 429);
  await put(env.KV, LAST_ASKED, { at: Date.now() }, 120);
  ctx.waitUntil(refresh(env));
  return json({ refreshing: true });
}

/** `GET /media/notion/<key>`: a picture's copy, kept for good (its key is its file). */
export async function media(env: AppEnv, key: string): Promise<Response> {
  if (!env.MEDIA || !/^notion\/[0-9a-f]{32}\.(png|jpg|webp|gif|avif)$/.test(key)) return new Response("Not found", { status: 404 });
  const file = await env.MEDIA.get(key);
  if (!file) return new Response("Not found", { status: 404 });
  const type = file.httpMetadata?.contentType ?? TYPES[key.split(".").pop() ?? ""] ?? "application/octet-stream";
  return new Response(file.body, {
    headers: { "Content-Type": type, "Cache-Control": "public, max-age=31536000, immutable", "X-Content-Type-Options": "nosniff" },
  });
}

/** What Backstage shows about the reading. */
export async function status(env: AppEnv): Promise<Content> {
  return (await get<Content>(env.KV, KEY)) ?? { at: null, configured: !!env.NOTION_TOKEN, entries: [], problems: [] };
}
