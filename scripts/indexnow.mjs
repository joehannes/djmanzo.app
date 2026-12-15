#!/usr/bin/env node
/**
 * After a deploy: tells Bing and the other IndexNow engines that the pages
 * built from the code (those in /sitemap.xml without a <lastmod>: the home
 * page, features, pricing, the comparisons, the legal pages, in every
 * language) may have changed. Content pages (blog, Talkback, Outboard) are
 * pinged by the Worker itself when they go live (worker/indexnow.ts).
 *
 *   node scripts/indexnow.mjs            ping
 *   node scripts/indexnow.mjs --dry-run  list what would be sent
 *
 * Never fails a deploy: every problem is printed and the script exits 0.
 * Google takes no IndexNow; it reads the sitemap on its own.
 */
import { readFileSync } from "node:fs";

const SITE = "https://djmanzo.shop";
const dry = process.argv.includes("--dry-run");

function key() {
  const conf = readFileSync(new URL("../wrangler.jsonc", import.meta.url), "utf8");
  return conf.match(/"INDEXNOW_KEY":\s*"([0-9a-f]{8,128})"/)?.[1] ?? null;
}

async function main() {
  const k = key();
  if (!k) return console.log("IndexNow: no INDEXNOW_KEY in wrangler.jsonc; nothing sent.");
  const res = await fetch(`${SITE}/sitemap.xml`, { signal: AbortSignal.timeout(15000) });
  if (!res.ok) return console.log(`IndexNow: the sitemap answered ${res.status}; nothing sent.`);
  const xml = await res.text();
  const urls = [...xml.matchAll(/<url>([\s\S]*?)<\/url>/g)]
    .map((m) => m[1])
    .filter((u) => !u.includes("<lastmod>"))
    .map((u) => u.match(/<loc>([^<]+)<\/loc>/)?.[1]?.replace(/&amp;/g, "&"))
    .filter((u) => u && u.startsWith(`${SITE}/`));
  if (urls.length === 0) return console.log("IndexNow: no code-built pages in the sitemap; nothing sent.");
  if (dry) return console.log(`IndexNow (dry run): would send ${urls.length} address(es):\n${urls.join("\n")}`);
  const ping = await fetch("https://api.indexnow.org/indexnow", {
    method: "POST",
    headers: { "content-type": "application/json; charset=utf-8" },
    body: JSON.stringify({ host: new URL(SITE).host, key: k, keyLocation: `${SITE}/${k}.txt`, urlList: urls.slice(0, 10000) }),
    signal: AbortSignal.timeout(15000),
  });
  console.log(`IndexNow: ${urls.length} address(es) sent, answer ${ping.status} ${ping.status === 200 || ping.status === 202 ? "(taken)" : await ping.text().catch(() => "")}`);
}

main().catch((e) => console.log(`IndexNow: not sent (${e?.message ?? e}).`));
