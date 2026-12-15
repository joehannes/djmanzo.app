import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { BACKSTAGE_MOST, OWNER_EMAIL_HASH, OWNER_GITHUB_ID, findOrCreate, ownerEmailHashes, ownerGithubIds } from "../worker/auth";
import { put, type User } from "../worker/store";
import { browser, crew, openSite, person } from "./people";

const kvOf = (env: never) => (env as unknown as { KV: KVNamespace }).KV;
const setVar = (env: never, name: string, value: string | undefined) => ((env as unknown as Record<string, unknown>)[name] = value);

/** A browser signed in to an account a provider made, with a session of its own. */
async function signedIn(env: never, provider: string, sub: string, email: string | null, extra: Partial<User> = {}) {
  const u = await findOrCreate(env, provider, { sub, email, verified: !!email, name: `${provider} ${sub}`, avatar: null }, extra);
  const sid = `sid-${provider}-${sub}`;
  await put(kvOf(env), `session:${sid}`, { uid: u.id, createdAt: Date.now() });
  return { user: u, call: browser(env, `djm_sid=${sid}`) };
}

/** What a path that does not exist answers: status, words and every header. */
async function answer(r: { status: number; res: Response }) {
  return { status: r.status, body: await r.res.clone().text(), headers: Object.fromEntries([...r.res.headers]) };
}

/**
 * Backstage's calls, read from the Worker's own source: every route whose
 * handler asks `needAdmin`. Read rather than listed here, so a call added
 * later is held to the same answer without anyone remembering to add it.
 */
function guardedRoutes(): { method: string; path: string }[] {
  const source = readFileSync(new URL("../worker/index.ts", import.meta.url), "utf8");
  return source
    .split(/\nroute\(/)
    .slice(1)
    .filter((chunk) => /\bneedAdmin\(c\)/.test(chunk))
    .map((chunk) => {
      const m = chunk.match(/^"([A-Z]+)", "([^"]+)"/);
      if (!m) throw new Error(`a route this test cannot read: ${chunk.slice(0, 80)}`);
      return { method: m[1], path: m[2].replace(/:[a-zA-Z]+/g, "x") };
    });
}

describe("the way into Backstage", () => {
  it("is the owner's own GitHub account, by its id: no token or password first", async () => {
    const env = openSite({ ADMIN_TOKEN: "" });
    const owner = await person(env, "Johannes");
    const other = await person(env, "Lena");
    setVar(env, "ADMIN_GITHUB_IDS", owner.user.identities[0].sub);
    expect((await owner.call("/api/me")).data.admin).toBe(true);
    expect((await owner.call("/api/admin/password")).status).toBe(200);
    expect((await other.call("/api/me")).data.admin).toBe(false);
    expect((await other.call("/api/admin/password")).status).toBe(404);
  });

  it("is not another provider's account that happens to carry the same number", async () => {
    const env = openSite({ ADMIN_TOKEN: "", ADMIN_GITHUB_IDS: "4242" });
    const { call } = await signedIn(env, "google", "4242", "someone@example.test");
    expect((await call("/api/me")).data.admin).toBe(false);
    expect((await call("/api/admin/password")).status).toBe(404);
  });

  it("has a floor written in the code, the same as the live site's variables, for when a variable is unset, empty or mistyped", async () => {
    // The live site's own values (wrangler.jsonc): the code's fallback must be the same owner.
    const wrangler = readFileSync(new URL("../wrangler.jsonc", import.meta.url), "utf8");
    expect(wrangler.match(/"ADMIN_GITHUB_IDS": "([^"]*)"/)?.[1]).toBe(OWNER_GITHUB_ID);
    expect(wrangler.match(/"ADMIN_EMAIL_HASHES": "([^"]*)"/)?.[1]).toBe(OWNER_EMAIL_HASH);
    expect(OWNER_EMAIL_HASH).toBe("1b83f893d7bb6e9243e98262f328c93952481947b6af108b28feb8f71316a9b7");
    for (const unset of [undefined, "", " , ", "not a hash", "63741107"]) {
      expect(ownerEmailHashes({ ADMIN_EMAIL_HASHES: unset } as never), String(unset)).toEqual([OWNER_EMAIL_HASH]);
    }
    for (const unset of [undefined, "", " ,", "johannes"]) {
      expect(ownerGithubIds({ ADMIN_GITHUB_IDS: unset } as never), String(unset)).toEqual([OWNER_GITHUB_ID]);
    }
    // A variable that names someone is taken as it is.
    expect(ownerGithubIds({ ADMIN_GITHUB_IDS: "1, 2" } as never)).toEqual(["1", "2"]);
    expect(ownerEmailHashes({ ADMIN_EMAIL_HASHES: "A".repeat(64) } as never)).toEqual(["a".repeat(64)]);
  });

  it("cannot be shut on the owner: an emptied list and unset variables still let the owner's GitHub account in", async () => {
    const env = openSite();
    setVar(env, "ADMIN_GITHUB_IDS", undefined);
    setVar(env, "ADMIN_EMAIL_HASHES", undefined);
    expect((await crew(env)("/api/admin/backstage", { method: "PUT", json: { emails: [] } })).status).toBe(200);
    const owner = await signedIn(env, "github", OWNER_GITHUB_ID, null);
    expect((await owner.call("/api/me")).data).toMatchObject({ admin: true, crew: true });
    expect((await owner.call("/api/admin/backstage")).status).toBe(200);
    // Emptied variables are the same as unset ones.
    setVar(env, "ADMIN_GITHUB_IDS", "");
    setVar(env, "ADMIN_EMAIL_HASHES", "");
    expect((await owner.call("/api/admin/overview")).status).toBe(200);
    // And a list that cannot be read is an empty one, not a locked door.
    await kvOf(env).put("config:backstage", "{not json");
    expect((await owner.call("/api/admin/overview")).status).toBe(200);
  });
});

describe("the list kept in Backstage", () => {
  it("lets in an address a provider confirmed, and an address taken off it is out with its next request", async () => {
    const env = openSite();
    const lena = await person(env, "Lena");
    expect((await lena.call("/api/me")).data).toMatchObject({ admin: false, crew: false });
    expect((await lena.call("/api/admin/overview")).status).toBe(404);
    const saved = await crew(env)("/api/admin/backstage", { method: "PUT", json: { emails: [" Lena@Example.test "] } });
    expect(saved.status).toBe(200);
    expect(saved.data.emails).toEqual(["lena@example.test"]);
    expect((await lena.call("/api/me")).data).toMatchObject({ admin: true, crew: true });
    expect((await lena.call("/api/admin/overview")).status).toBe(200);
    // An address the person typed (their contact address) is not one a provider confirmed.
    const typed = await signedIn(env, "demo", "d-1", null, { contact: { email: "mia@example.test", confirmed: Date.now() } });
    await crew(env)("/api/admin/backstage", { method: "PUT", json: { emails: ["lena@example.test", "mia@example.test"] } });
    expect((await typed.call("/api/me")).data).toMatchObject({ admin: false, crew: false });
    expect((await typed.call("/api/admin/overview")).status).toBe(404);
    // Taken off: shut at once.
    expect((await crew(env)("/api/admin/backstage", { method: "PUT", json: { emails: [] } })).status).toBe(200);
    expect((await lena.call("/api/admin/overview")).status).toBe(404);
    expect((await lena.call("/api/me")).data).toMatchObject({ admin: false, crew: false });
  });

  it("takes addresses only, lower-cased and at most fifty, and nobody takes their own address off it", async () => {
    const env = openSite();
    const save = (call: ReturnType<typeof browser>, emails: unknown) => call("/api/admin/backstage", { method: "PUT", json: { emails } });
    expect((await save(crew(env), ["not an address"])).status).toBe(400);
    expect((await save(crew(env), "lena@example.test")).status).toBe(400);
    expect((await save(crew(env), Array.from({ length: BACKSTAGE_MOST + 1 }, (_, i) => `p${i}@example.test`))).status).toBe(400);
    expect((await save(crew(env), ["LENA@example.test", "lena@example.test", "mia@example.test"])).data.emails).toEqual(["lena@example.test", "mia@example.test"]);
    const lena = await person(env, "Lena");
    const mia = await person(env, "Mia");
    const own = await save(lena.call, ["mia@example.test"]);
    expect(own.status).toBe(400);
    expect(own.data.error).toMatch(/your own address/);
    // What Lena sees: the owner in words, never the address; her own entry marked as hers.
    const seen = await lena.call("/api/admin/backstage");
    expect(seen.data).toMatchObject({ floor: "The owner's GitHub account and address, always", emails: ["lena@example.test", "mia@example.test"], you: "lena@example.test", most: BACKSTAGE_MOST, by: "Owner" });
    expect(JSON.stringify(seen.data)).not.toContain(OWNER_EMAIL_HASH);
    expect(JSON.stringify(seen.data)).not.toContain(OWNER_GITHUB_ID);
    // Someone else on the list may take her off.
    expect((await save(mia.call, ["mia@example.test"])).status).toBe(200);
    expect((await lena.call("/api/admin/backstage")).status).toBe(404);
  });

  it("is beside ADMIN_EMAILS, which still counts and is shown as set on the Worker", async () => {
    const env = openSite({ ADMIN_EMAILS: "Lena@example.test, ben@example.test" });
    const lena = await person(env, "Lena");
    expect((await lena.call("/api/me")).data).toMatchObject({ admin: true, crew: true });
    expect((await lena.call("/api/admin/backstage")).data).toMatchObject({ worker: ["lena@example.test", "ben@example.test"], emails: [] });
  });
});

describe("to everyone not on the list, Backstage is not there", () => {
  it("each of its calls answers a signed-in stranger, a wrong token and nobody exactly as a call that does not exist", async () => {
    const env = openSite();
    const stranger = await person(env, "Mallory");
    const askers = { stranger: stranger.call, "wrong token": browser(env, "", { authorization: "Bearer not-the-token" }), nobody: browser(env) };
    const routes = guardedRoutes();
    // Every Backstage call there is, the two new ones among them, and the writers' and statistics' calls.
    expect(routes.length).toBeGreaterThanOrEqual(64);
    expect(routes).toContainEqual({ method: "PUT", path: "/api/admin/backstage" });
    expect(routes).toContainEqual({ method: "GET", path: "/api/auth/check" });
    expect(routes).toContainEqual({ method: "POST", path: "/api/admin/outreach/compare" });
    expect(routes).toContainEqual({ method: "POST", path: "/api/admin/outreach/writers/x/check" });
    expect(routes).toContainEqual({ method: "GET", path: "/api/admin/outreach/insight" });
    for (const [who, call] of Object.entries(askers)) {
      for (const { method, path } of routes) {
        const init = method === "GET" || method === "DELETE" ? { method } : { method, json: {} };
        const missing = await answer(await call("/api/not-a-thing-at-all", init));
        expect(missing.status).toBe(404);
        expect(await answer(await call(path, init)), `${who}: ${method} ${path}`).toEqual(missing);
      }
    }
    // A part of the address that is not valid percent-encoding is no different.
    for (const [method, path] of [["GET", "/api/admin/vouchers/%E0%A4%A"], ["POST", "/api/admin/orders/%ZZ/cancel"]]) {
      const init = method === "GET" ? { method } : { method, json: {} };
      expect(await answer(await stranger.call(path, init)), path).toEqual(await answer(await stranger.call("/api/not-a-thing-at-all", init)));
    }
    // The token still opens them.
    expect((await crew(env)("/api/admin/overview")).status).toBe(200);
  });

  it("/api/me says no more to a stranger than that they are neither", async () => {
    const env = openSite();
    const stranger = await person(env, "Mallory");
    const me = (await stranger.call("/api/me")).data;
    expect(me).toMatchObject({ admin: false, crew: false, user: { owner: false } });
    expect(Object.keys(me).sort()).toEqual(["admin", "crew", "demo", "mail", "providers", "user"]);
  });

  it("/backstage is the page any missing page is, the same for everyone and never kept; /admin is no address at all", async () => {
    const template = '<html lang="en"><head><!--seo--><!--/seo--></head><body><div id="app"></div></body></html>';
    const env = openSite({ ASSETS: { fetch: async () => new Response(template) } });
    const owner = await signedIn(env, "github", OWNER_GITHUB_ID, null);
    const pages: string[] = [];
    for (const call of [browser(env), owner.call]) {
      const page = await call("/backstage");
      expect(page.status).toBe(404);
      expect(page.res.headers.get("cache-control")).toBe("no-store");
      expect(page.res.headers.get("x-robots-tag")).toBe("noindex");
      const html = await page.res.text();
      expect(html).toContain("<h1>Not here</h1>");
      expect(html).not.toMatch(/crew/i);
      pages.push(html);
    }
    // Nothing in it is anyone's own: the owner is sent what a stranger is.
    expect(pages[0]).toBe(pages[1]);
    // The crew's old address is now any unknown address: the site's own page, no redirect.
    const admin = await browser(env)("/admin");
    const unknown = await browser(env)("/nowhere-in-particular");
    expect(admin.status).toBe(unknown.status);
    expect(admin.res.headers.get("location")).toBeNull();
    expect(await admin.res.text()).toBe(await unknown.res.text());
  });

  it("every address under /backstage reaches the Worker before any static file, so none of them answers 200", async () => {
    // Cloudflare answers a path that is not listed here from the static files, and with
    // `single-page-application` that is the app's page with a 200: the Worker's 404 never runs.
    const wrangler = readFileSync(new URL("../wrangler.jsonc", import.meta.url), "utf8");
    const listed = wrangler.match(/"run_worker_first":\s*\[([\s\S]*?)\]/)?.[1] ?? "";
    const patterns = [...listed.replace(/^\s*\/\/.*$/gm, "").matchAll(/"([^"]+)"/g)].map((m) => m[1]);
    expect(patterns.length).toBeGreaterThan(10);
    // "/x/*" covers "/x/" and everything below it, not "/x" itself; anything else is exact.
    const first = (path: string) => patterns.some((p) => (p.endsWith("/*") ? path.startsWith(p.slice(0, -1)) : path === p));
    for (const path of ["/backstage", "/backstage/", "/backstage/people", "/backstage/campaigns/2/edit"]) {
      expect(first(path), path).toBe(true);
    }
    // The matcher itself: a path nobody listed is left to the static files.
    expect(first("/backstages")).toBe(false);
    // And the Worker answers each of them with the one 404.
    const template = '<html lang="en"><head><!--seo--><!--/seo--></head><body><div id="app"></div></body></html>';
    const env = openSite({ ASSETS: { fetch: async () => new Response(template) } });
    const owner = await signedIn(env, "github", OWNER_GITHUB_ID, null);
    const missing = await (await browser(env)("/backstage")).res.text();
    for (const path of ["/backstage/", "/backstage/people", "/backstage/campaigns/2/edit"]) {
      for (const call of [browser(env), owner.call]) {
        const page = await call(path);
        expect(page.status, path).toBe(404);
        expect(page.res.headers.get("cache-control"), path).toBe("no-store");
        expect(await page.res.text(), path).not.toMatch(/crew/i);
      }
    }
    expect(missing).toContain("<h1>Not here</h1>");
  });
});

describe("once the crew's password is set", () => {
  it("the owner's account sees the way to Backstage but must give the password too, once in each browser; nobody else gets in", async () => {
    const env = openSite({ ADMIN_TOKEN: "" });
    const owner = await person(env, "Johannes");
    const other = await person(env, "Lena");
    setVar(env, "ADMIN_GITHUB_IDS", owner.user.identities[0].sub);
    // Before a password: the owner's account alone opens Backstage.
    expect((await owner.call("/api/me")).data).toMatchObject({ admin: true, crew: true });
    expect((await owner.call("/api/admin/password", { method: "PUT", json: { password: "a long crew password" } })).status).toBe(200);
    // The browser that set it has just given it, and stays in.
    expect((await owner.call("/api/me")).data).toMatchObject({ admin: true, crew: true });
    // The same account in another browser is shown the way, but Backstage stays shut until the password is given there.
    await put(kvOf(env), "session:sid-phone", { uid: owner.user.id, createdAt: Date.now() });
    const phone = browser(env, "djm_sid=sid-phone");
    expect((await phone("/api/me")).data).toMatchObject({ admin: false, crew: true });
    expect((await phone("/api/admin/overview")).status).toBe(404);
    // A listed account already knows Backstage is there, so it is told plainly the password was wrong.
    const wrong = await phone("/api/auth/owner", { method: "POST", json: { token: "not it at all" } });
    expect(wrong.status).toBe(403);
    expect(wrong.data.error).toBe("That is not the crew's password.");
    expect((await phone("/api/admin/overview")).status).toBe(404);
    const given = await phone("/api/auth/owner", { method: "POST", json: { token: "a long crew password" } });
    expect(given.status).toBe(200);
    // Still the owner's own account, now with Backstage open.
    expect((await phone("/api/me")).data).toMatchObject({ admin: true, crew: true, user: { id: owner.user.id } });
    expect((await phone("/api/admin/overview")).status).toBe(200);
    // Anyone else, signed in, is neither crew nor admin, and the password does nothing for them.
    expect((await other.call("/api/me")).data).toMatchObject({ admin: false, crew: false });
    const tried = await other.call("/api/auth/owner", { method: "POST", json: { token: "a long crew password" } });
    expect(tried).toMatchObject({ status: 404, data: { error: "No such thing." } });
    expect(tried.res.headers.get("set-cookie")).toBeNull();
    for (const path of ["/api/admin/overview", "/api/admin/password", "/api/admin/signin", "/api/admin/payments"]) expect((await other.call(path)).status, path).toBe(404);
    // And no one signed in at all.
    expect((await browser(env)("/api/admin/overview")).status).toBe(404);
  });
});

describe("the crew's token", () => {
  it("signs in as the Owner account on a session marked as the token's; an Owner session the password made before opens nothing", async () => {
    const env = openSite();
    const r = await browser(env)("/api/auth/owner", { method: "POST", json: { token: "crew-secret" } });
    expect(r.status).toBe(200);
    const cookie = r.res.headers.get("set-cookie")!.split(";")[0];
    const sid = cookie.split("=")[1];
    expect(JSON.parse((await kvOf(env).get(`session:${sid}`))!)).toMatchObject({ by: "token" });
    const owner = browser(env, cookie);
    expect((await owner("/api/me")).data).toMatchObject({ admin: true, crew: false, user: { owner: true } });
    expect((await owner("/api/admin/overview")).status).toBe(200);
    // A session of the same Owner account with no mark: what the crew's password made until now.
    const uid = (await owner("/api/me")).data.user.id;
    await put(kvOf(env), "session:sid-old", { uid, createdAt: Date.now() });
    const old = browser(env, "djm_sid=sid-old");
    expect((await old("/api/me")).data).toMatchObject({ admin: false, crew: false });
    expect((await old("/api/admin/overview")).status).toBe(404);
  });

  it("a token changed, or taken away, closes the Owner sessions it opened", async () => {
    const env = openSite();
    const r = await browser(env)("/api/auth/owner", { method: "POST", json: { token: "crew-secret" } });
    const owner = browser(env, r.res.headers.get("set-cookie")!.split(";")[0]);
    expect((await owner("/api/admin/overview")).status).toBe(200);
    setVar(env, "ADMIN_TOKEN", "a new crew secret");
    expect((await owner("/api/me")).data).toMatchObject({ admin: false });
    expect((await owner("/api/admin/overview")).status).toBe(404);
    setVar(env, "ADMIN_TOKEN", undefined);
    expect((await owner("/api/admin/overview")).status).toBe(404);
    // The same token again: the session it opened opens again.
    setVar(env, "ADMIN_TOKEN", "crew-secret");
    expect((await owner("/api/admin/overview")).status).toBe(200);
  });
});

describe("Backstage's people", () => {
  it("are every account, with how each signs in, which is on the list, and the account the token makes", async () => {
    const env = openSite();
    const owner = await person(env, "Johannes");
    await person(env, "Lena");
    setVar(env, "ADMIN_GITHUB_IDS", owner.user.identities[0].sub);
    await crew(env)("/api/admin/backstage", { method: "PUT", json: { emails: ["lena@example.test"] } });
    // The crew's token typed with no listed account signed in: the "Owner" account.
    expect((await browser(env)("/api/auth/owner", { method: "POST", json: { token: "crew-secret" } })).status).toBe(200);
    const listed = await owner.call("/api/admin/people");
    expect(listed.status).toBe(200);
    const byName = Object.fromEntries((listed.data as { name: string }[]).map((p) => [p.name, p]));
    expect(Object.keys(byName).sort()).toEqual(["Johannes", "Lena", "Owner"]);
    expect(byName.Johannes).toMatchObject({ crew: true, owner: false, providers: ["github"], email: "johannes@example.test" });
    expect(byName.Lena).toMatchObject({ crew: true, owner: false, providers: ["github"] });
    expect(byName.Owner).toMatchObject({ crew: false, owner: true, providers: ["owner"] });
    expect((await owner.call("/api/admin/overview")).data.users).toBe(3);
    // Nobody else reads the list.
    const other = await person(env, "Mallory");
    expect((await other.call("/api/admin/people")).status).toBe(404);
  });
});

describe("the owner's own address", () => {
  it("opens Backstage by its SHA-256, when a provider vouched for it", async () => {
    const hash = [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode("owner@example.test")))].map((b) => b.toString(16).padStart(2, "0")).join("");
    const env = openSite({ ADMIN_TOKEN: "", ADMIN_EMAIL_HASHES: hash });
    const vouched = await signedIn(env, "google", "g-1", "Owner@Example.test");
    expect((await vouched.call("/api/me")).data.admin).toBe(true);
    // The same address, unconfirmed by its provider, is not the owner.
    const claimed = await findOrCreate(env, "microsoft", { sub: "m-1", email: "owner@example.test", verified: false, name: "Someone", avatar: null });
    await put(kvOf(env), "session:sid-m1", { uid: claimed.id, createdAt: Date.now() });
    expect((await browser(env, "djm_sid=sid-m1")("/api/me")).data.admin).toBe(false);
  });
});
