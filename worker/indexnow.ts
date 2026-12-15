/**
 * IndexNow: the site tells Bing (and Yandex, Seznam, Naver, Yep, which share
 * what one of them is told) the moment a page is new, changed or gone, instead
 * of waiting for the next crawl. Google does not take IndexNow; it reads
 * `/sitemap.xml`, whose `<lastmod>` moves with the content (`worker/seo.ts`).
 *
 * The key is public by design: the engines fetch `/<key>.txt` (public/) to
 * check that this site sent the ping. Only the real site pings: the tests and
 * the `test` environment carry no `INDEXNOW_KEY`. A ping never fails what
 * triggered it; it runs after the answer (`ExecutionContext.waitUntil`).
 *
 * After a deploy, `scripts/indexnow.mjs` sends the pages that change with the code.
 */
import type { AppEnv } from "./env";

/** The one address the pages are indexed under. */
export const SITE = "https://djmanzo.shop";
const ENDPOINT = "https://api.indexnow.org/indexnow";

/** The engines told of these paths (`/blog/x`, `/talkback/abc`): nothing when the key is unset. */
export async function ping(env: AppEnv, paths: string[]): Promise<{ sent: number; status?: number }> {
  const key = env.INDEXNOW_KEY;
  const urlList = [...new Set(paths.filter((p) => p.startsWith("/")))].map((p) => SITE + p).slice(0, 10_000);
  if (!key || urlList.length === 0) return { sent: 0 };
  try {
    const res = await fetch(ENDPOINT, {
      method: "POST",
      headers: { "content-type": "application/json; charset=utf-8" },
      body: JSON.stringify({ host: new URL(SITE).host, key, keyLocation: `${SITE}/${key}.txt`, urlList }),
      signal: AbortSignal.timeout(8000),
    });
    // 200 and 202 are both "taken"; anything else is logged and let go.
    if (res.status !== 200 && res.status !== 202) console.warn(`IndexNow answered ${res.status} for ${urlList.length} address(es)`);
    return { sent: urlList.length, status: res.status };
  } catch (e) {
    console.warn("IndexNow could not be reached", e);
    return { sent: 0 };
  }
}

/** Ping after the response, so a slow engine never slows a person down. */
export function later(exec: ExecutionContext, env: AppEnv, paths: string[]): void {
  if (env.INDEXNOW_KEY) exec.waitUntil(ping(env, paths));
}
