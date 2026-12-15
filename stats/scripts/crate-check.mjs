/**
 * Ask YouTube which of the crate's ids can actually be embedded.
 *
 * oEmbed answers 200 for a video that exists and may be embedded, and 401 or
 * 404 for one that is deleted, private, or embedding-disabled. Run it before
 * shipping a change to the crate:
 *
 *   node scripts/crate-check.mjs
 *
 * It exits non-zero if any id fails, and names each one.
 */
import { readFileSync } from "node:fs";

const src = readFileSync(new URL("../src/v4/player/tracks.ts", import.meta.url), "utf8");
const ids = [...src.matchAll(/id:\s*"([A-Za-z0-9_-]{11})"/g)].map((m) => m[1]);
if (!ids.length) {
  console.log("no ids found in tracks.ts");
  process.exit(0);
}
const bad = [];
for (const id of ids) {
  const url = `https://www.youtube.com/oembed?url=${encodeURIComponent(`https://www.youtube.com/watch?v=${id}`)}&format=json`;
  try {
    const r = await fetch(url);
    if (r.ok) {
      const j = await r.json();
      console.log(`  ok   ${id}  ${j.title?.slice(0, 60) ?? ""}`);
    } else {
      bad.push([id, `HTTP ${r.status}`]);
      console.log(`  DEAD ${id}  HTTP ${r.status}`);
    }
  } catch (e) {
    bad.push([id, String(e).slice(0, 60)]);
    console.log(`  DEAD ${id}  ${String(e).slice(0, 60)}`);
  }
}
console.log(`\n${ids.length - bad.length}/${ids.length} embeddable`);
if (bad.length) process.exit(1);
