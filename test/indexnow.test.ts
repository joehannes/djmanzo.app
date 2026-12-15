import { existsSync, readFileSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";
import { handle } from "../worker/index";
import { ping } from "../worker/indexnow";
import { testEnv } from "./kv";
import { findOrCreate } from "../worker/auth";
import { put } from "../worker/store";
import { openSite } from "./people";

const KEY = readFileSync(new URL("../wrangler.jsonc", import.meta.url), "utf8").match(/"INDEXNOW_KEY":\s*"([0-9a-f]+)"/)?.[1];

/** The pings the Worker sends after answering, caught instead of sent. */
function engines() {
  const sent: { urlList: string[]; key: string; keyLocation: string; host: string }[] = [];
  const real = globalThis.fetch;
  vi.stubGlobal("fetch", async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input instanceof Request ? input.url : input);
    if (url === "https://api.indexnow.org/indexnow") {
      sent.push(JSON.parse(String(init?.body)));
      return new Response(null, { status: 202 });
    }
    return real(input, init);
  });
  return sent;
}

/** A browser whose `waitUntil` work is kept, so a test can wait for it. */
function client(env: never, headers: Record<string, string> = {}) {
  const pending: Promise<unknown>[] = [];
  const exec = { waitUntil: (p: Promise<unknown>) => pending.push(p), passThroughOnException: () => {} } as unknown as ExecutionContext;
  const call = async (path: string, init: RequestInit & { json?: unknown } = {}) => {
    const h = new Headers({ ...headers, ...(init.json !== undefined ? { "content-type": "application/json" } : {}) });
    const res = await handle(new Request(`https://djmanzo.test${path}`, { ...init, headers: h, body: init.json !== undefined ? JSON.stringify(init.json) : init.body }), env, exec);
    await Promise.all(pending.splice(0));
    return res;
  };
  return call;
}

afterEach(() => vi.unstubAllGlobals());

describe("IndexNow", () => {
  it("has its key file in public/, so the engines can check a ping came from the site", () => {
    expect(KEY).toMatch(/^[0-9a-f]{32}$/);
    const file = new URL(`../public/${KEY}.txt`, import.meta.url);
    expect(existsSync(file)).toBe(true);
    expect(readFileSync(file, "utf8").trim()).toBe(KEY);
  });

  it("sends nothing without a key, as in the tests and the test environment", async () => {
    const sent = engines();
    expect(await ping(testEnv(), ["/blog/x"])).toEqual({ sent: 0 });
    expect(sent).toHaveLength(0);
  });

  it("names the real site's addresses, once each, with the key's location", async () => {
    const sent = engines();
    const out = await ping(testEnv({ INDEXNOW_KEY: KEY }), ["/blog/x", "/blog/x", "/talkback", "https://elsewhere.example/"]);
    expect(out).toEqual({ sent: 2, status: 202 });
    expect(sent[0]).toEqual({ host: "djmanzo.shop", key: KEY, keyLocation: `https://djmanzo.shop/${KEY}.txt`, urlList: ["https://djmanzo.shop/blog/x", "https://djmanzo.shop/talkback"] });
  });

  it("tells the engines when a blog post is published, and not of a draft", async () => {
    const sent = engines();
    const env = openSite({ INDEXNOW_KEY: KEY });
    const crew = client(env, { authorization: "Bearer crew-secret" });
    await crew("/api/admin/blog", { method: "POST", json: { title: "Draft only", body: "Not yet.", published: false } });
    expect(sent).toHaveLength(0);
    await crew("/api/admin/blog", { method: "POST", json: { title: "Beatmatching by ear", body: "Listen first.", published: true } });
    expect(sent.at(-1)!.urlList).toEqual(["https://djmanzo.shop/blog/beatmatching-by-ear", "https://djmanzo.shop/blog"]);
    await crew("/api/admin/blog/draft-only/en", { method: "PATCH", json: { body: "Still a draft." } });
    expect(sent).toHaveLength(1);
  });

  it("tells the engines of a Talkback post once it is live, and not while it is held", async () => {
    const sent = engines();
    const env = openSite({ INDEXNOW_KEY: KEY });
    const ana = await findOrCreate(env, "github", { sub: "indexnow-ana", email: "ana@example.test", verified: true, name: "Ana", avatar: null });
    await put((env as { KV: KVNamespace }).KV, "session:sid-indexnow-ana", { uid: ana.id, createdAt: Date.now() });
    const res = await client(env, { cookie: "djm_sid=sid-indexnow-ana" })("/api/talkback/posts", { method: "POST", json: { community: "mixing", title: "Echo out or cut?", body: "Which first?" } });
    const out = (await res.json()) as { id: string; status: string };
    // A new account's first post waits for the crew: not public, so not named.
    expect(out.status).toBe("held");
    expect(sent).toHaveLength(0);
    await client(env, { authorization: "Bearer crew-secret" })("/api/admin/crew/decide", { method: "POST", json: { kind: "post", target: out.id, keep: true } });
    expect(sent.at(-1)!.urlList).toEqual([`https://djmanzo.shop/talkback/${out.id}`, "https://djmanzo.shop/talkback"]);
  });
});

describe("the sitemap's list pages", () => {
  it("carry the newest post's time as their lastmod", async () => {
    const env = openSite();
    const crew = client(env, { authorization: "Bearer crew-secret" });
    await crew("/api/admin/blog", { method: "POST", json: { title: "A first post", body: "Hello.", published: true } });
    const map = await (await crew("/sitemap.xml")).text();
    expect(map).toMatch(/<url><loc>https:\/\/djmanzo\.test\/blog<\/loc><lastmod>\d{4}-\d\d-\d\dT[^<]+<\/lastmod><\/url>/);
    // Nothing in Outboard yet: no date is made up for it.
    expect(map).toContain("<url><loc>https://djmanzo.test/outboard</loc></url>");
  });
});
