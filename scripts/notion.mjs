#!/usr/bin/env node
/**
 * The site's Notion page, from a session (docs/WEBSITE.md, "Words and
 * pictures from Notion"):
 *
 *   node scripts/notion.mjs setup <page id or address>   the four databases, with the columns the site reads
 *   node scripts/notion.mjs publish <file.md> …          a feature, a piece of news, a chapter or a screenshot
 *   node scripts/notion.mjs refresh                      ask the site to read Notion now
 *
 * A file to publish is Markdown under a few lines of its own:
 *
 *   ---
 *   section: features            news | features | handbook | screenshots
 *   title: A crate in words
 *   summary: Say what you want, and the crate fills itself.
 *   version: 0.95.0
 *   date: 2026-12-12
 *   category: Library
 *   language: en
 *   slug: crate-in-words
 *   picture: docs/screenshots/dig--daylight.png      a file here (uploaded) or an https address
 *   published: true
 *   ---
 *   The words of the page, in Markdown.
 *
 * A row with the same slug and language is replaced: the old one goes to
 * Notion's trash, where it can be restored. The token is NOTION_TOKEN, or
 * none where the session's network adds it for api.notion.com.
 */

import { readFileSync } from "node:fs";
import { basename, dirname, extname, resolve } from "node:path";
import { pathToFileURL } from "node:url";

export const API = "https://api.notion.com/v1";
export const VERSION = "2026-12-01";
export const SITE = "https://djmanzo.app";

const text = { rich_text: {} };
const select = { select: {} };
const LANGUAGES = ["en", "es", "pt", "de", "fr", "it", "ja", "zh", "hi", "ar", "id", "ko", "vi", "th", "tr", "sw", "he"];
const language = { select: { options: LANGUAGES.map((name) => ({ name })) } };

/** Each database and the columns the site reads from it (worker/notion.ts). */
export const DATABASES = {
  News: { Name: { title: {} }, Summary: text, Date: { date: {} }, Kind: select, Picture: { files: {} }, Language: language, Slug: text, Order: { number: {} }, Highlight: { checkbox: {} }, Published: { checkbox: {} } },
  Features: { Name: { title: {} }, Summary: text, Version: text, Date: { date: {} }, Category: select, Picture: { files: {} }, Language: language, Slug: text, Order: { number: {} }, Highlight: { checkbox: {} }, Published: { checkbox: {} } },
  Handbook: { Name: { title: {} }, Summary: text, Category: select, Order: { number: {} }, Picture: { files: {} }, Language: language, Slug: text, Published: { checkbox: {} } },
  Screenshots: { Name: { title: {} }, Summary: text, Screen: select, Theme: select, Skin: select, Picture: { files: {} }, Published: { checkbox: {} } },
};

/** A page's id from its id or its address: the 32 hexadecimal characters its path ends with. */
export function pageId(s) {
  const path = String(s).split(/[?#]/)[0].replace(/\/+$/, "").replace(/-/g, "");
  const hex = path.match(/[0-9a-f]{32}$/i)?.[0];
  if (!hex) throw new Error(`Not a Notion page id or address: ${s}`);
  return hex.toLowerCase();
}

/** One call to Notion; its refusal said in its own words. */
export function client({ fetch = globalThis.fetch, token = process.env.NOTION_TOKEN ?? "" } = {}) {
  const headers = { "Notion-Version": VERSION, ...(token ? { Authorization: `Bearer ${token}` } : {}) };
  async function call(path, { method, body, form } = {}) {
    const r = await fetch(path.startsWith("https://") ? path : `${API}${path}`, {
      method: method ?? (body || form ? "POST" : "GET"),
      headers: form ? headers : { ...headers, ...(body ? { "Content-Type": "application/json" } : {}) },
      body: form ?? (body ? JSON.stringify(body) : undefined),
    });
    const answer = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(`Notion answered ${r.status} to ${method ?? "the call"} ${path}: ${answer.message ?? r.statusText}`);
    return answer;
  }
  return { call, fetch };
}

const plain = (rich) => (Array.isArray(rich) ? rich.map((r) => r.plain_text ?? r.text?.content ?? "").join("") : "");
const bare = (id) => String(id ?? "").replace(/-/g, "").toLowerCase();

/** The section each database's name stands for, as the site reads it: any case. */
const SECTION = { news: "News", features: "Features", handbook: "Handbook", screenshots: "Screenshots" };

/** The four databases shared with the connection, by section, found as the site finds them (worker/notion.ts). */
export async function sources(notion, root = null) {
  const found = {};
  let cursor;
  do {
    const page = await notion.call("/search", { body: { filter: { property: "object", value: "data_source" }, page_size: 100, ...(cursor ? { start_cursor: cursor } : {}) } });
    for (const s of page.results ?? []) {
      if (s.object !== "data_source" || s.in_trash) continue;
      const section = plain(s.title).trim().toLowerCase();
      if (!(section in SECTION)) continue;
      if (root && bare(s.database_parent?.page_id) !== root) continue;
      // Two of one name: the site reads the one edited last, and so does this.
      if (found[section] && String(s.last_edited_time) <= String(found[section].last_edited_time)) continue;
      found[section] = s;
    }
    cursor = page.has_more ? page.next_cursor : undefined;
  } while (cursor);
  return found;
}

/** The four databases under the page, made where they are missing. */
export async function setup(notion, page) {
  const root = pageId(page);
  const have = await sources(notion, root);
  const made = [];
  for (const [name, properties] of Object.entries(DATABASES)) {
    if (have[name.toLowerCase()]) continue;
    await notion.call("/databases", {
      body: { parent: { type: "page_id", page_id: root }, title: [{ type: "text", text: { content: name } }], initial_data_source: { properties } },
    });
    made.push(name);
  }
  return made;
}

/** The few lines on top of a file, and the Markdown under them. */
export function parse(source) {
  const m = source.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/);
  if (!m) throw new Error("The file has no lines of its own on top (between two --- lines).");
  const meta = {};
  for (const line of m[1].split(/\r?\n/)) {
    const kv = line.match(/^([A-Za-z]+):\s*(.*?)\s*$/);
    if (kv) meta[kv[1].toLowerCase()] = kv[2].replace(/^"(.*)"$/, "$1");
  }
  return { meta, body: m[2].trim() };
}

const TYPES = { ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".webp": "image/webp", ".gif": "image/gif" };
/** Notion's free plan takes files up to 5 MiB. */
const LARGEST = 5 * 1024 * 1024;

/** A picture for the Picture column: an https address as it is, a file here uploaded to Notion. */
export async function picture(notion, where, from) {
  if (/^https:\/\//.test(where)) return { type: "external", name: basename(new URL(where).pathname), external: { url: where } };
  const path = resolve(from, where);
  const type = TYPES[extname(path).toLowerCase()];
  if (!type) throw new Error(`Not a picture Notion takes: ${where}`);
  const bytes = readFileSync(path);
  if (bytes.length > LARGEST) throw new Error(`${where} is over 5 MiB, more than Notion's free plan takes: make it smaller (a WebP).`);
  const upload = await notion.call("/file_uploads", { body: {} });
  const form = new FormData();
  form.append("file", new Blob([bytes], { type }), basename(path));
  await notion.call(upload.upload_url ?? `/file_uploads/${upload.id}/send`, { form });
  return { type: "file_upload", name: basename(path), file_upload: { id: upload.id } };
}

/** A column's name in a database, found in any case, as the site finds it. */
const columnOf = (schema, name) => Object.keys(schema).find((k) => k.toLowerCase() === name.toLowerCase());
const titleOf = (schema) => Object.keys(schema).find((k) => schema[k].type === "title") ?? "Name";

/** The slug the site makes of a title (worker/notion.ts, slugOf). */
export function slugOf(s) {
  return (
    String(s)
      .normalize("NFKD")
      .replace(/[̀-ͯ]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 80) || "entry"
  );
}

/** A row's columns from the file's lines, only those the database has. */
export function columns(schema, meta, pictureFile) {
  const props = {};
  const of = (name) => columnOf(schema, name);
  const title = titleOf(schema);
  props[title] = { title: [{ type: "text", text: { content: meta.title } }] };
  for (const [key, value] of Object.entries(meta)) {
    const name = of(key);
    if (!name || name === title || value === "") continue;
    const type = schema[name].type;
    if (type === "rich_text") props[name] = { rich_text: [{ type: "text", text: { content: value.slice(0, 2000) } }] };
    else if (type === "select") props[name] = { select: { name: value } };
    else if (type === "date") props[name] = { date: { start: value } };
    else if (type === "number" && Number.isFinite(Number(value))) props[name] = { number: Number(value) };
    else if (type === "checkbox") props[name] = { checkbox: /^(yes|true|1)$/i.test(value) };
  }
  if (pictureFile && of("Picture")) props[of("Picture")] = { files: [pictureFile] };
  if (of("Published") && meta.published === undefined) props[of("Published")] = { checkbox: true };
  return props;
}

/** One file published: its old row, if any, to the trash; the new one made. */
export async function publish(notion, file, { root = null, found = null } = {}) {
  const { meta, body } = parse(readFileSync(file, "utf8"));
  const section = (meta.section ?? "").toLowerCase();
  const name = SECTION[section];
  if (!name) throw new Error(`${file}: section must be one of ${Object.keys(SECTION).join(", ")}.`);
  if (!meta.title) throw new Error(`${file}: it needs a title.`);
  const all = found ?? (await sources(notion, root));
  const source = all[section];
  if (!source) throw new Error(`No database called ${name} is shared with the connection: run setup first.`);
  const schema = source.properties ?? {};
  const slugColumn = columnOf(schema, "Slug");
  const languageColumn = columnOf(schema, "Language");
  const slug = slugOf(meta.slug || meta.title);
  meta.slug = slug;
  // The site takes a row without a language for English; a row written here says so.
  if (languageColumn) meta.language = (meta.language || "en").toLowerCase();
  // The same entry, in the same language, published before: replaced. Without a Slug column, the same name.
  const same = [slugColumn ? { property: slugColumn, rich_text: { equals: slug } } : { property: titleOf(schema), title: { equals: meta.title } }];
  if (languageColumn) same.push({ property: languageColumn, select: { equals: meta.language } });
  const old = await notion.call(`/data_sources/${source.id}/query`, { body: { filter: { and: same }, page_size: 10 } });
  const pictureFile = meta.picture ? await picture(notion, meta.picture, dirname(resolve(file))) : null;
  const made = await notion.call("/pages", {
    body: { parent: { type: "data_source_id", data_source_id: source.id }, properties: columns(schema, meta, pictureFile), ...(body ? { markdown: body } : {}) },
  });
  // The old row goes once the new one stands, so a failure leaves the old one in place.
  const replaced = (old.results ?? []).filter((row) => row.id !== made.id);
  for (const row of replaced) await notion.call(`/pages/${row.id}`, { method: "PATCH", body: { in_trash: true } });
  return { id: made.id, section: name, slug, replaced: replaced.length };
}

/** Ask the site to read Notion now, rather than within ten minutes. */
export async function refresh(fetchFn = globalThis.fetch, site = SITE) {
  const r = await fetchFn(`${site}/api/content/refresh`, { method: "POST" });
  return r.status;
}

async function main([what, ...args]) {
  const notion = client();
  if (what === "setup" && args[0]) {
    const made = await setup(notion, args[0]);
    console.log(made.length ? `Made: ${made.join(", ")}.` : "All four databases are there already.");
  } else if (what === "publish" && args.length) {
    const root = process.env.NOTION_ROOT ? pageId(process.env.NOTION_ROOT) : null;
    const found = await sources(notion, root);
    for (const file of args) {
      const done = await publish(notion, file, { root, found });
      console.log(`${file}: ${done.section} "${done.slug}"${done.replaced ? `, replacing ${done.replaced}` : ""}.`);
    }
    console.log(`The site reads it ${(await refresh()) === 200 ? "now" : "within ten minutes"}.`);
  } else if (what === "refresh") {
    console.log(`The site answered ${await refresh()}.`);
  } else {
    console.log("node scripts/notion.mjs setup <page id or address> | publish <file.md> … | refresh");
    process.exitCode = 2;
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  main(process.argv.slice(2)).catch((e) => {
    console.error(e.message);
    process.exitCode = 1;
  });
}
