import { afterEach, describe, expect, it, vi } from "vitest";
import { handle } from "../worker/index";
import { FAILURES, TOKEN_WAITS, withQuery } from "../worker/auth";
import { testEnv } from "./kv";

const exec = { waitUntil: () => {}, passThroughOnException: () => {} } as unknown as ExecutionContext;

/** A browser: every cookie the site sets is kept and sent back, as a real one does. */
function browser(env: never) {
  const jar = new Map<string, string>();
  return async (path: string, init: RequestInit = {}) => {
    const headers = new Headers(init.headers);
    if (jar.size) headers.set("cookie", [...jar].map(([k, v]) => `${k}=${v}`).join("; "));
    const res = await handle(new Request(`https://djmanzo.test${path}`, { ...init, headers }), env, exec);
    for (const c of res.headers.getSetCookie()) {
      const [pair, ...attrs] = c.split(";");
      const i = pair.indexOf("=");
      const gone = attrs.some((a) => a.trim().toLowerCase() === "max-age=0");
      if (gone) jar.delete(pair.slice(0, i));
      else jar.set(pair.slice(0, i), pair.slice(i + 1));
    }
    const text = await res.text();
    return { status: res.status, location: res.headers.get("location"), data: text ? JSON.parse(text) : null, jar };
  };
}

/** GitHub, played here: a token for any code but "bad", and Lena (or whoever `who` names) with a verified address. */
function github(who = { id: 583231, login: "lena", name: "Lena", email: "lena@example.com" }) {
  vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => {
    const u = String(url);
    if (u.startsWith("https://github.com/login/oauth/access_token")) {
      const code = new URLSearchParams(String(init?.body)).get("code");
      // GitHub's way of refusing: 200, with an error in the body.
      return code === "bad" ? Response.json({ error: "redirect_uri_mismatch" }) : Response.json({ access_token: `gh-${code}` });
    }
    if (u === "https://api.github.com/user") return Response.json({ id: who.id, login: who.login, name: who.name });
    if (u === "https://api.github.com/user/emails") return Response.json([{ email: who.email, primary: true, verified: true }]);
    if (u.startsWith("https://www.patreon.com/api/oauth2/token")) return Response.json({ access_token: "pt-token" });
    if (u.startsWith("https://www.patreon.com/api/oauth2/v2/identity")) {
      return Response.json({
        data: { id: "77", attributes: { full_name: "Lena P", email: "lena@example.com", is_email_verified: true, url: "https://www.patreon.com/lenamixes/", image_url: null } },
        included: [{ type: "member", attributes: { patron_status: "active_patron" }, relationships: { campaign: { data: { id: "camp-1" } } } }],
      });
    }
    throw new Error(`unexpected fetch ${u}`);
  });
}

const env = (extra: Record<string, unknown> = {}) =>
  testEnv({ GITHUB_CLIENT_ID: "gh-id", GITHUB_CLIENT_SECRET: "gh-secret", PATREON_CLIENT_ID: "pt-id", PATREON_CLIENT_SECRET: "pt-secret", ADMIN_TOKEN: "crew", ...extra });

afterEach(() => vi.unstubAllGlobals());

describe("signing in on the site", () => {
  it("comes back to the page it started from, signed in, and the page is told so", async () => {
    github();
    const web = browser(env());
    const off = await web(`/auth/start/github?return=${encodeURIComponent("/pricing#checkout")}`);
    const state = new URL(off.location!).searchParams.get("state")!;
    const back = await web(`/callback/github?code=ok&state=${state}`);
    expect(back.location).toBe("https://djmanzo.test/pricing?signedin=github#checkout");
    expect((await web("/api/me")).data.user).toMatchObject({ name: "Lena", providers: ["github"] });
    // The pending sign-in's cookie is spent.
    expect(back.jar.has("djm_oauth")).toBe(false);
  });

  it("finishes from the cookie when KV has not caught up with the start", async () => {
    github();
    const e = env();
    const web = browser(e);
    const off = await web("/auth/start/github?return=/account");
    const state = new URL(off.location!).searchParams.get("state")!;
    // The callback reaches a place where KV does not have the pending sign-in yet.
    await (e as unknown as { KV: KVNamespace }).KV.delete(`oauth:${state}`);
    const back = await web(`/callback/github?code=ok&state=${state}`);
    expect(back.location).toBe("https://djmanzo.test/account?signedin=github");
    expect((await web("/api/me")).data.user?.name).toBe("Lena");
  });

  it("a cookie for another sign-in is not taken for this one", async () => {
    github();
    const web = browser(env());
    await web("/auth/start/github?return=/account");
    const back = await web("/callback/github?code=ok&state=somebody-elses-state");
    expect(back.location).toBe("https://djmanzo.test/account?signin=failed&why=expired");
    expect((await web("/api/me")).data.user).toBeNull();
  });

  it("says why it failed, on the page it started from", async () => {
    github();
    const web = browser(env());
    const start = async () => new URL((await web(`/auth/start/github?return=${encodeURIComponent("/outboard")}`)).location!).searchParams.get("state")!;
    // Cancelled at GitHub: no code comes back.
    expect((await web(`/callback/github?error=access_denied&state=${await start()}`)).location).toBe("https://djmanzo.test/outboard?signin=failed&why=refused");
    // GitHub refuses the swap (a callback address it does not know).
    expect((await web(`/callback/github?code=bad&state=${await start()}`)).location).toBe("https://djmanzo.test/outboard?signin=failed&why=token");
    expect((await web("/api/me")).data.user).toBeNull();
  });

  it("asks a busy provider again, and says it was busy when it stays so", async () => {
    TOKEN_WAITS.ms = [1, 1];
    try {
      // GitHub answered the site's first sign-in with it 429 (7 December).
      let asked = 0;
      let busyFor = 2;
      github();
      const lena = globalThis.fetch;
      vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => {
        if (String(url).startsWith("https://github.com/login/oauth/access_token")) {
          asked += 1;
          if (busyFor > 0) {
            busyFor -= 1;
            return new Response("slow down", { status: 429 });
          }
        }
        return lena(url, init);
      });
      const web = browser(env());
      const start = async () => new URL((await web("/auth/start/github?return=/account")).location!).searchParams.get("state")!;
      // Busy twice, then the swap: signed in, after three asks.
      expect((await web(`/callback/github?code=ok&state=${await start()}`)).location).toBe("https://djmanzo.test/account?signedin=github");
      expect(asked).toBe(3);
      // Busy every time: asked three times, then told so, not blamed on the callback address.
      await web("/api/auth/signout", { method: "POST" });
      asked = 0;
      busyFor = 99;
      expect((await web(`/callback/github?code=ok&state=${await start()}`)).location).toBe("https://djmanzo.test/account?signin=failed&why=busy");
      expect(asked).toBe(3);
    } finally {
      TOKEN_WAITS.ms = [1000, 2500];
    }
  });

  it("tells djmanzo why its sign-in failed, rather than leaving it waiting", async () => {
    github();
    const web = browser(env());
    const state = "djmanzo-state-0123456789";
    const challenge = "c".repeat(43);
    const off = await web(`/login/github?state=${state}&code_challenge=${challenge}&port=49152`);
    expect(new URL(off.location!).searchParams.get("state")).toBe(state);
    // GitHub refuses the swap: the answer goes to djmanzo's listener, with the reason.
    const back = new URL((await web(`/callback/github?code=bad&state=${state}`)).location!);
    expect(back.origin).toBe("http://127.0.0.1:49152");
    expect(back.searchParams.get("state")).toBe(state);
    expect(back.searchParams.get("error")).toBe("signin_token");
    expect(back.searchParams.get("error_description")).toBe(FAILURES.token);
    expect(back.searchParams.has("code")).toBe(false);
  });

  it("djmanzo's sign-in finishes from the cookie when KV has not caught up, and the cookie is spent", async () => {
    github();
    const e = env();
    const web = browser(e);
    const state = "djmanzo-state-0123456789";
    const challenge = "c".repeat(43);
    const off = await web(`/login/github?state=${state}&code_challenge=${challenge}&port=49152`);
    expect(off.jar.has("djm_oauth")).toBe(true);
    // The callback reaches a place where KV does not have djmanzo's pending sign-in yet.
    const kv = (e as unknown as { KV: KVNamespace }).KV;
    await kv.delete(`oauth:${state}`);
    const back = await web(`/callback/github?code=ok&state=${state}`);
    // Back to djmanzo's listener with a grant, not to the website's account page.
    const to = new URL(back.location!);
    expect(to.origin).toBe("http://127.0.0.1:49152");
    expect(to.searchParams.get("state")).toBe(state);
    const grant = JSON.parse((await kv.get(`grant:${to.searchParams.get("code")}`))!);
    expect(grant).toMatchObject({ account: "github:583231", challenge });
    expect(back.jar.has("djm_oauth")).toBe(false);
    // A failed one spends it too.
    await web(`/login/github?state=${state}&code_challenge=${challenge}&port=49152`);
    const failed = await web(`/callback/github?code=bad&state=${state}`);
    expect(new URL(failed.location!).searchParams.get("error")).toBe("signin_token");
    expect(failed.jar.has("djm_oauth")).toBe(false);
  });

  it("a cookie naming a port /login would not have taken is not believed", async () => {
    github();
    const e = env();
    const web = browser(e);
    const state = "djmanzo-state-0123456789";
    const off = await web(`/login/github?state=${state}&code_challenge=${"c".repeat(43)}&port=49152`);
    await (e as unknown as { KV: KVNamespace }).KV.delete(`oauth:${state}`);
    const raw = off.jar.get("djm_oauth")!;
    const b64 = raw.replace(/-/g, "+").replace(/_/g, "/");
    const pending = JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))));
    pending.app.port = 80;
    const bytes = new TextEncoder().encode(JSON.stringify(pending));
    off.jar.set("djm_oauth", btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, ""));
    expect((await web(`/callback/github?code=ok&state=${state}`)).location).toBe("https://djmanzo.test/account?signin=failed&why=expired");
  });

  it("serves the callback address used until 18 October, and asks for it when told to", async () => {
    github();
    const web = browser(env({ OAUTH_CALLBACK_PATH: "/auth/callback" }));
    const off = new URL((await web("/auth/start/github")).location!);
    expect(off.searchParams.get("redirect_uri")).toBe("https://djmanzo.test/auth/callback/github");
    const back = await web(`/auth/callback/github?code=ok&state=${off.searchParams.get("state")}`);
    expect(back.location).toBe("https://djmanzo.test/?signedin=github");
    expect((await web("/api/me")).data.user?.name).toBe("Lena");
  });

  it("a sign-in started on another address of the site goes on to the one registered with the providers, before it takes a state", async () => {
    github();
    const e = env({ SIGN_IN_ORIGIN: "https://djmanzo.shop" });
    const kv = (e as unknown as { KV: KVNamespace }).KV;
    const at = (url: string) => handle(new Request(url), e, exec);
    const state = "djmanzo-state-0123456789";
    const query = `?state=${state}&code_challenge=${"c".repeat(43)}&port=49152`;
    // djmanzo opens its sign-in on the workers.dev address: it moves, unchanged, and nothing is kept there.
    const off = await at(`https://djmanzo.example.workers.dev/login/github${query}`);
    expect(off.status).toBe(302);
    expect(off.headers.get("location")).toBe(`https://djmanzo.shop/login/github${query}`);
    expect(off.headers.getSetCookie()).toEqual([]);
    expect(await kv.get(`oauth:${state}`)).toBeNull();
    // On the sign-in address it starts, and GitHub is asked to send the DJ back there.
    const there = new URL((await at(`https://djmanzo.shop/login/github${query}`)).headers.get("location")!);
    expect(there.origin).toBe("https://github.com");
    expect(there.searchParams.get("redirect_uri")).toBe("https://djmanzo.shop/callback/github");
    expect(await kv.get(`oauth:${state}`)).not.toBeNull();
    // The website's own sign-in moves the same way, its return page with it.
    const web = await at("https://djmanzo.example.workers.dev/auth/start/github?return=%2Faccount");
    expect(web.headers.get("location")).toBe("https://djmanzo.shop/auth/start/github?return=%2Faccount");
    // A computer's own address is left alone, and so is every address when none is named.
    const local = new URL((await at("http://127.0.0.1:8787/auth/start/github")).headers.get("location")!);
    expect(local.searchParams.get("redirect_uri")).toBe("http://127.0.0.1:8787/callback/github");
    const unnamed = await handle(new Request("https://djmanzo.example.workers.dev/auth/start/github"), env(), exec);
    expect(new URL(unnamed.headers.get("location")!).searchParams.get("redirect_uri")).toBe("https://djmanzo.example.workers.dev/callback/github");
    // The crew are shown the sign-in address to register, wherever they look from.
    const crew = await at("https://djmanzo.example.workers.dev/api/auth/check");
    expect(crew.status).toBe(404);
    const check = await handle(new Request("https://djmanzo.example.workers.dev/api/auth/check", { headers: { authorization: "Bearer crew" } }), e, exec);
    const gh = (await check.json()).providers.find((p: { id: string }) => p.id === "github");
    expect(gh).toMatchObject({ register: "https://djmanzo.shop/callback/github", alsoServed: "https://djmanzo.shop/auth/callback/github" });
  });

  it("tells the crew what to register at each provider", async () => {
    const web = browser(env());
    expect((await web("/api/auth/check")).status).toBe(404);
    const r = await web("/api/auth/check", { headers: { authorization: "Bearer crew" } });
    const gh = r.data.providers.find((p: { id: string }) => p.id === "github");
    expect(gh).toMatchObject({ offered: true, missing: [], register: "https://djmanzo.test/callback/github", alsoServed: "https://djmanzo.test/auth/callback/github" });
    expect(r.data.providers.find((p: { id: string }) => p.id === "google")).toMatchObject({ offered: false, missing: ["GOOGLE_CLIENT_ID", "GOOGLE_CLIENT_SECRET"] });
  });

  it("connecting Patreon to a signed-in account shows their page as verified, and marks djmanzo's patrons", async () => {
    github();
    const web = browser(env({ PATREON_CAMPAIGN_ID: "camp-1" }));
    let state = new URL((await web("/auth/start/github?return=/account")).location!).searchParams.get("state")!;
    await web(`/callback/github?code=ok&state=${state}`);
    const off = new URL((await web("/auth/start/patreon?return=/account&link=1")).location!);
    expect(off.origin).toBe("https://www.patreon.com");
    state = off.searchParams.get("state")!;
    const back = await web(`/callback/patreon?code=ok&state=${state}`);
    expect(back.location).toBe("https://djmanzo.test/account?linked=patreon");
    const me = (await web("/api/me")).data.user;
    expect(me).toMatchObject({ name: "Lena", providers: ["github", "patreon"], patreon: "https://www.patreon.com/lenamixes", supporter: true });
  });

  it("a link started in one browser is not finished in another: whoever follows it keeps their account, and no listed address reaches the starter", async () => {
    const e = env({ ADMIN_EMAILS: "lena@example.com" });
    // Bo signs in with an account that vouches for no address, and starts connecting Patreon.
    github({ id: 9, login: "bo", name: "Bo", email: "" });
    const bo = browser(e);
    let state = new URL((await bo("/auth/start/github")).location!).searchParams.get("state")!;
    await bo(`/callback/github?code=ok&state=${state}`);
    state = new URL((await bo("/auth/start/patreon?link=1&return=/account")).location!).searchParams.get("state")!;
    // He sends Patreon's page to Lena, who is on the list; she signs in there, and Patreon sends her browser back.
    github();
    const lena = browser(e);
    expect((await lena(`/callback/patreon?code=ok&state=${state}`)).location).toBe("https://djmanzo.test/account?signin=failed&why=expired");
    const me = (await bo("/api/me")).data;
    expect(me.user).toMatchObject({ providers: ["github"], email: null });
    expect(me).toMatchObject({ crew: false, admin: false });
    expect((await bo("/api/admin/overview")).status).toBe(404);
  });

  it("an account somebody else already has is never merged into yours", async () => {
    const e = env();
    github({ id: 1, login: "a", name: "Ana", email: "ana@example.com" });
    const ana = browser(e);
    let state = new URL((await ana("/auth/start/github")).location!).searchParams.get("state")!;
    await ana(`/callback/github?code=ok&state=${state}`);

    // Bo signs in with Patreon, then tries to connect Ana's GitHub.
    const bo = browser(e);
    state = new URL((await bo("/auth/start/patreon")).location!).searchParams.get("state")!;
    await bo(`/callback/patreon?code=ok&state=${state}`);
    state = new URL((await bo("/auth/start/github?link=1&return=/account")).location!).searchParams.get("state")!;
    expect((await bo(`/callback/github?code=ok&state=${state}`)).location).toBe("https://djmanzo.test/account?signin=failed&why=taken");
    expect((await bo("/api/me")).data.user.providers).toEqual(["patreon"]);
  });

  it("adds to an address's query before its hash", () => {
    expect(withQuery("/", { a: "1" })).toBe("/?a=1");
    expect(withQuery("/pricing?edition=pro#checkout", { signedin: "github" })).toBe("/pricing?edition=pro&signedin=github#checkout");
  });
});

describe("the feature requests' seed", () => {
  it("brings a board seeded before up to date, keeping its votes, and adds what is new", async () => {
    const { seedWishes, saveWish, wishes, SEED } = await import("../worker/community");
    const e = testEnv() as never as Parameters<typeof seedWishes>[0];
    // The board as the first seed left it: Art-Net planned, with votes on it.
    await saveWish(e, { id: "art", title: "Art-Net / DMX lighting", body: "", status: "planned", tag: "visual", note: "not in the app yet", seeded: true, votes: 12, author: "djmanzo", createdAt: 1 });
    await e.KV.put("config:seeded-wishes", "1");
    await seedWishes(e);
    const all = await wishes(e);
    const art = all.find((w) => w.title === "Art-Net / DMX lighting")!;
    expect(art).toMatchObject({ id: "art", status: "shipped", votes: 12 });
    expect(all.filter((w) => w.title === "Art-Net / DMX lighting")).toHaveLength(1);
    expect(all).toHaveLength(SEED.length);
    // Once is enough.
    expect(await seedWishes(e)).toBe(0);
  });
});
