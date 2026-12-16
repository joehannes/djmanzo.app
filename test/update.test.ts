import { afterEach, describe, expect, it, vi } from "vitest";
import { DAY, GRACE, signLine, type Payload } from "../worker/applicence";
import { keys } from "../worker/licence";
import { NOTES_URL } from "../worker/notes";
import { RELEASES, UPDATE_KEYS, compare, inForce, keyHeldBy, notesBetween, parse, signedWith } from "../worker/update";
import { save as saveVoucher, signVoucher, type VoucherPayload } from "../worker/voucher";
import { browser } from "./people";
import { testEnv } from "./kv";

afterEach(() => vi.unstubAllGlobals());

const MANIFEST = "https://github.com/joehannes/djmanzo/releases/download/v1.4.0/latest.json";

/** GitHub, played here: one release, its manifest, djmanzo's release notes, and a count of what was asked. */
function github(release: Record<string, unknown> | null, manifest: unknown = null, notes: unknown = null) {
  const asked: string[] = [];
  vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => {
    const u = String(url);
    asked.push(u);
    if (u === RELEASES) {
      expect(new Headers(init?.headers).get("user-agent")).toBeTruthy();
      return release ? Response.json(release) : new Response("{}", { status: 404 });
    }
    if (u === MANIFEST && manifest) return Response.json(manifest);
    if (u === NOTES_URL) return notes ? Response.json(notes) : new Response("{}", { status: 404 });
    throw new Error(`unexpected fetch ${u}`);
  });
  return asked;
}

const NOW = Math.floor(Date.now() / 1000);

/** A licence line the shop signed, as djmanzo sends it: bought once unless `over` says otherwise. */
async function line(over: Partial<Payload> = {}, key?: CryptoKey) {
  const payload: Payload = { v: 1, account: "google:1", issued: NOW - DAY, renew_by: NOW + 30 * DAY, edition: "full", ...over };
  return signLine(payload, key ?? (await keys(testEnv())).privateKey);
}

/** The Worker, asked by a djmanzo wearing `licence` (none: signed out). */
const djmanzo = (licence?: string, env = testEnv()) => browser(env, "", licence ? { authorization: `Bearer ${licence}` } : {});

const release = (over: Record<string, unknown> = {}) => ({
  tag_name: "v1.4.0",
  body: "  Stems in the booth.\n\nAnd more.  ",
  html_url: "https://github.com/joehannes/djmanzo/releases/tag/v1.4.0",
  published_at: "2026-10-19T10:00:00Z",
  draft: false,
  prerelease: false,
  assets: [{ name: "latest.json", browser_download_url: MANIFEST }],
  ...over,
});
const manifest = {
  version: "1.4.0",
  platforms: {
    "linux-x86_64": { signature: "c2lnbmF0dXJl", url: "https://github.com/joehannes/djmanzo/releases/download/v1.4.0/djmanzo_1.4.0_amd64.AppImage.tar.gz" },
    "darwin-aarch64": { signature: "c2lnbmF0dXJlMg==", url: "https://github.com/joehannes/djmanzo/releases/download/v1.4.0/djmanzo.app.tar.gz" },
  },
};

describe("versions, compared as semver has it", () => {
  const cmp = (a: string, b: string) => Math.sign(compare(parse(a)!, parse(b)!));
  it("by major, minor and patch, as numbers", () => {
    expect(cmp("1.10.0", "1.9.9")).toBe(1);
    expect(cmp("2.0.0", "1.99.99")).toBe(1);
    expect(cmp("v1.4.2", "1.4.2")).toBe(0);
  });
  it("a release outranks its pre-releases, which go in order", () => {
    expect(cmp("1.4.0-beta.2", "1.4.0")).toBe(-1);
    expect(cmp("1.4.0-beta.2", "1.4.0-beta.11")).toBe(-1);
    expect(cmp("1.4.0-alpha", "1.4.0-alpha.1")).toBe(-1);
    expect(cmp("1.4.0-alpha.1", "1.4.0-beta")).toBe(-1);
    expect(cmp("1.4.0-1", "1.4.0-alpha")).toBe(-1);
  });
  it("ignores build metadata and refuses what is not a version", () => {
    expect(cmp("1.4.0+abc", "1.4.0")).toBe(0);
    for (const s of ["1.4", "1.4.0.1", "01.4.0", "latest", ""]) expect(parse(s), s).toBeNull();
  });
});

describe("GET /api/update/:target/:arch/:current", () => {
  it("answers 204 when djmanzo is up to date, or newer", async () => {
    github(release(), manifest);
    const web = browser(testEnv());
    expect((await web("/api/update/linux/x86_64/1.4.0")).status).toBe(204);
    expect((await web("/api/update/linux/x86_64/1.5.0-beta.1")).status).toBe(204);
  });

  /**
   * **The load-bearing one.** A newer version of the same major is said to
   * every djmanzo — the version, what changed and this site's download
   * screen — and what the updater installs (the archive and its signature)
   * goes only to one showing a licence in force.
   */
  it("offers a newer version to everyone, and what the updater installs only to a licence in force", async () => {
    github(release(), manifest);
    const said = {
      version: "1.4.0",
      notes: "Stems in the booth.\n\nAnd more.",
      pub_date: "2026-10-19T10:00:00Z",
      page: "https://djmanzo.test/#download",
    };
    const signedOut = await djmanzo()("/api/update/linux/x86_64/1.3.2");
    expect(signedOut.status).toBe(200);
    expect(signedOut.data, "a signed-out djmanzo was handed the archive").toEqual({ ...said, licensed: false });
    const licensed = await djmanzo(await line())("/api/update/linux/x86_64/1.3.2");
    expect(licensed.data).toEqual({
      ...said,
      licensed: true,
      url: manifest.platforms["linux-x86_64"].url,
      signature: "c2lnbmF0dXJl",
    });
    expect((await djmanzo(await line())("/api/update/darwin/aarch64/1.4.0-rc.1")).data.signature).toBe("c2lnbmF0dXJlMg==");
  });

  it("offers a new major version as a download only, never to install, licence or not", async () => {
    github(release({ tag_name: "v2.0.0" }), { ...manifest, version: "2.0.0" });
    const r = await djmanzo(await line())("/api/update/linux/x86_64/1.9.0");
    expect(r.status).toBe(200);
    expect(r.data).toMatchObject({ version: "2.0.0", page: "https://djmanzo.test/#download", licensed: true });
    expect(r.data.url).toBeUndefined();
    expect(r.data.signature).toBeUndefined();
  });

  it("offers a download only when the release has no updater manifest, or none for this platform", async () => {
    github(release({ assets: [] }));
    const none = await djmanzo(await line())("/api/update/linux/x86_64/1.3.0");
    expect(none.status).toBe(200);
    expect(none.data.url).toBeUndefined();
    github(release(), manifest);
    const windows = await djmanzo(await line())("/api/update/windows/x86_64/1.3.0");
    expect(windows.status).toBe(200);
    expect(windows.data).toMatchObject({ version: "1.4.0" });
    expect(windows.data.url).toBeUndefined();
  });

  /**
   * The licence line, judged as djmanzo judges it: signed with the shop's
   * key; a trial before its end; a plan before its paid date and the grace
   * after it; a purchase made once, always; a gift voucher. Anything else
   * — another key, a trial over, a plan lapsed, a discount voucher, a
   * mangled line, nothing — is not in force.
   */
  it("believes only a licence in force, signed with the shop's key", async () => {
    const env = testEnv();
    const bearer = (l: string) => `Bearer ${l}`;
    const shop = (await keys(env)).privateKey;
    const other = ((await crypto.subtle.generateKey({ name: "Ed25519" }, true, ["sign", "verify"])) as CryptoKeyPair).privateKey;
    const yes: [string, string][] = [
      ["bought once", await line()],
      ["a trial still running", await line({ trial: true, ends: NOW + DAY })],
      ["a plan paid up", await line({ paid_until: NOW + 10 * DAY })],
      ["a plan within its grace", await line({ paid_until: NOW - GRACE + DAY })],
      ["a gift", await signVoucher({ v: 1, id: "MANZO-7K3Q", edition: "full", percent: 100, issued: NOW - DAY }, shop)],
    ];
    for (const [who, l] of yes) expect(await inForce(env, bearer(l), NOW), who).toBe(true);
    // A pasted line's breaks are djmanzo's to take out; read the same way here.
    const l = await line();
    expect(await inForce(env, bearer(`${l.slice(0, 20)}\n${l.slice(20)}`), NOW)).toBe(true);
    const no: [string, string | null][] = [
      ["nothing", null],
      ["no Bearer", await line()],
      ["another key", bearer(await line({}, other))],
      ["a trial over", bearer(await line({ trial: true, ends: NOW - 1 }))],
      ["a plan lapsed", bearer(await line({ paid_until: NOW - GRACE - 1 }))],
      ["another format", bearer((await line()).replace("djmanzo-licence-1.", "djmanzo-licence-2."))],
      ["a mangled line", bearer(`${(await line()).slice(0, -4)}AAAA`)],
      ["a discount", bearer(await signVoucher({ v: 1, id: "MANZO-7K3R", edition: "full", percent: 50, issued: NOW - DAY }, shop))],
      ["a voucher from another key", bearer(await signVoucher({ v: 1, id: "MANZO-7K3S", edition: "full", percent: 100, issued: NOW - DAY }, other))],
      ["too long", bearer("x".repeat(9000))],
    ];
    for (const [who, auth] of no) expect(await inForce(env, auth, NOW), who).toBe(false);

    // A gift the crew withdrew installs nothing from then on.
    const withdrawn: VoucherPayload = { v: 1, id: "MANZO-7K3T", edition: "full", percent: 100, issued: NOW - DAY };
    const gift = await signVoucher(withdrawn, shop);
    expect(await inForce(env, bearer(gift), NOW), "a gift before it was withdrawn").toBe(true);
    await saveVoucher(env, { payload: withdrawn, line: gift, made: null, taken: [], revoked: true });
    expect(await inForce(env, bearer(gift), NOW), "a withdrawn gift was believed").toBe(false);

    // And through the route: a trial over is told the version, not handed the archive.
    github(release(), manifest);
    const over = await djmanzo(await line({ trial: true, ends: NOW - 1 }), env)("/api/update/linux/x86_64/1.3.0");
    expect(over.data).toMatchObject({ version: "1.4.0", licensed: false, page: "https://djmanzo.test/#download" });
    expect(over.data.url).toBeUndefined();
  });

  /**
   * The installer djmanzo came as is looked up first, so a `.deb` is never
   * handed an AppImage; the platform's default after it; and the Karaoke
   * build only ever its own entry, never the main application's.
   */
  it("hands each installer its own archive, and the Karaoke build only its own", async () => {
    const both = {
      version: "1.4.0",
      platforms: {
        ...manifest.platforms,
        "linux-x86_64-deb": { signature: "ZGVi", url: "https://github.com/joehannes/djmanzo/releases/download/v1.4.0/djmanzo_1.4.0_amd64.deb" },
        "darwin-x86_64": { signature: "bWFpbg==", url: "https://github.com/joehannes/djmanzo/releases/download/v1.4.0/djmanzo_x64.app.tar.gz" },
      },
    };
    github(release(), both);
    const env = testEnv();
    const ask = async (path: string) => (await djmanzo(await line(), env)(path)).data;
    expect((await ask("/api/update/linux/x86_64/1.3.0?installer=deb")).signature).toBe("ZGVi");
    expect((await ask("/api/update/linux/x86_64/1.3.0?installer=appimage")).signature).toBe("c2lnbmF0dXJl");
    expect((await ask("/api/update/linux/x86_64/1.3.0?installer=unknown")).signature).toBe("c2lnbmF0dXJl");
    expect((await ask("/api/update/darwin/x86_64/1.3.0?installer=app")).signature).toBe("bWFpbg==");
    const karaoke = await ask("/api/update/darwin/x86_64/1.3.0?installer=app&build=karaoke");
    expect(karaoke, "the Karaoke build was handed the main application").toMatchObject({ version: "1.4.0", licensed: true });
    expect(karaoke.url).toBeUndefined();
  });

  /**
   * What changed is djmanzo's own notes, in the DJ's language: every version
   * above theirs up to the one offered, newest first, English where a
   * language has none; the release's table only where the notes cannot be
   * read.
   */
  it("says what changed from djmanzo's own notes, in the DJ's language", async () => {
    const note = (version: string, en: string, es?: string) => ({
      version,
      date: "2026-10-19",
      title: { en: `${en} title`, ...(es ? { es: `${es} título` } : {}) },
      notes: { en: [en], ...(es ? { es: [es] } : {}) },
    });
    const contracts = {
      releases: [note("1.4.1", "Later"), note("1.4.0", "Stems", "Pistas"), note("1.3.5", "Cues"), note("1.3.2", "Mine", "Mío")],
    };
    github(release(), manifest, contracts);
    const env = testEnv();
    const es = await djmanzo(undefined, env)("/api/update/linux/x86_64/1.3.2?lang=es");
    expect(es.data.notes).toBe("1.4.0 — Pistas título\n• Pistas\n\n1.3.5 — Cues title\n• Cues");
    const xx = await djmanzo(undefined, env)("/api/update/linux/x86_64/1.3.2?lang=xx");
    expect(xx.data.notes).toBe("1.4.0 — Stems title\n• Stems\n\n1.3.5 — Cues title\n• Cues");
    expect(notesBetween([], parse("1.3.2")!, parse("1.4.0")!, "en")).toBeNull();
    // Notes that cannot be read leave the release's own text.
    github(release(), manifest, null);
    expect((await djmanzo()("/api/update/linux/x86_64/1.3.2?lang=es")).data.notes).toBe("Stems in the booth.\n\nAnd more.");
  });

  it("never offers a draft or a pre-release, and says nothing when there is no release", async () => {
    github(release({ prerelease: true }), manifest);
    expect((await browser(testEnv())("/api/update/linux/x86_64/1.0.0")).status).toBe(204);
    github(release({ draft: true }), manifest);
    expect((await browser(testEnv())("/api/update/linux/x86_64/1.0.0")).status).toBe(204);
    github(null);
    expect((await browser(testEnv())("/api/update/linux/x86_64/1.0.0")).status).toBe(204);
  });

  it("asks GitHub once in ten minutes, and keeps the notes to 4000 characters", async () => {
    const asked = github(release({ body: "x".repeat(9000) }), manifest);
    const env = testEnv();
    const web = djmanzo(await line(), env);
    const first = await web("/api/update/linux/x86_64/1.0.0");
    expect(first.data.notes).toHaveLength(4000);
    await web("/api/update/darwin/aarch64/1.0.0");
    await web("/api/update/linux/x86_64/1.4.0");
    expect(asked.filter((u) => u === RELEASES)).toHaveLength(1);
    expect(asked.filter((u) => u === MANIFEST)).toHaveLength(1);
    // djmanzo's own notes, once read, are kept as long.
    const notes = { releases: [{ version: "1.0.1", date: "2026-10-01", title: { en: "A" }, notes: { en: ["a"] } }] };
    const again = github(release(), manifest, notes);
    const fresh = djmanzo(undefined, testEnv());
    await fresh("/api/update/linux/x86_64/1.0.0");
    await fresh("/api/update/linux/x86_64/1.0.0?lang=es");
    expect(again.filter((u) => u === NOTES_URL)).toHaveLength(1);
  });

  it("refuses what is not a version or a platform, and says so when GitHub does not answer", async () => {
    github(release(), manifest);
    expect((await browser(testEnv())("/api/update/linux/x86_64/latest")).status).toBe(400);
    expect((await browser(testEnv())("/api/update/Linux%20OS/x86_64/1.0.0")).status).toBe(400);
    vi.stubGlobal("fetch", async () => new Response("rate limited", { status: 403 }));
    expect((await browser(testEnv())("/api/update/linux/x86_64/1.0.0")).status).toBe(502);
  });

  it("is named in the catalogue, in the updater's own template", async () => {
    const r = await browser(testEnv())("/api/catalog");
    expect(r.data.updates).toBe("https://djmanzo.test/api/update/{{target}}/{{arch}}/{{current_version}}");
  });
});

describe("downloads, through the site", () => {
  const DMG = "https://github.com/joehannes/djmanzo/releases/download/v1.4.0/djmanzo_1.4.0_aarch64.dmg";
  const files = [
    { id: 11, name: "djmanzo_1.4.0_aarch64.dmg", size: 90_000_000, browser_download_url: DMG },
    { id: 12, name: "djmanzo_1.4.0_amd64.AppImage", size: 120_000_000, browser_download_url: "https://github.com/joehannes/djmanzo/releases/download/v1.4.0/djmanzo_1.4.0_amd64.AppImage" },
    { id: 13, name: "djmanzo_1.4.0_amd64.AppImage.tar.gz", size: 1, browser_download_url: "https://github.com/joehannes/djmanzo/releases/download/v1.4.0/djmanzo_1.4.0_amd64.AppImage.tar.gz" },
    { id: 14, name: "latest.json", size: 1, browser_download_url: MANIFEST },
  ];

  /** GitHub with a private repository: nothing without the token, a short-lived address with it. */
  function privateGithub(token: string) {
    const asked: { url: string; auth: string | null; accept: string | null }[] = [];
    vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => {
      const h = new Headers(init?.headers);
      asked.push({ url: String(url), auth: h.get("authorization"), accept: h.get("accept") });
      if (h.get("authorization") !== `Bearer ${token}`) return new Response("{}", { status: 404 });
      if (url === RELEASES) return Response.json(release({ assets: files }));
      const m = /\/releases\/assets\/(\d+)$/.exec(String(url));
      if (m && h.get("accept") === "application/octet-stream") {
        if (m[1] === "14") return Response.json(manifest);
        return new Response(null, { status: 302, headers: { location: `https://objects.githubusercontent.com/signed/${m[1]}?expires=soon` } });
      }
      throw new Error(`unexpected fetch ${url}`);
    });
    return asked;
  }

  it("lists the installers, each at this site's address, and leaves out the updater's own files", async () => {
    privateGithub("tok");
    const r = await browser(testEnv({ GITHUB_RELEASES_TOKEN: "tok" }))("/api/download");
    expect(r.status).toBe(200);
    expect(r.data).toMatchObject({ version: "1.4.0", private: true });
    expect(r.data.files).toEqual([
      { name: "djmanzo_1.4.0_aarch64.dmg", size: 90_000_000, os: "mac", key: "mac-arm", label: "macOS, Apple silicon", href: "https://djmanzo.test/download/latest/mac-arm" },
      { name: "djmanzo_1.4.0_amd64.AppImage", size: 120_000_000, os: "linux", key: "linux-appimage", label: "Linux, AppImage", href: "https://djmanzo.test/download/latest/linux-appimage" },
    ]);
  });

  it("sends the visitor to GitHub's short-lived address, the token never leaving the Worker", async () => {
    const asked = privateGithub("tok");
    const r = await browser(testEnv({ GITHUB_RELEASES_TOKEN: "tok" }))("/download/djmanzo_1.4.0_aarch64.dmg");
    expect(r.status).toBe(302);
    expect(r.res.headers.get("location")).toBe("https://objects.githubusercontent.com/signed/11?expires=soon");
    expect(r.res.headers.get("location")).not.toContain("tok");
    expect(asked.every((a) => a.auth === "Bearer tok")).toBe(true);
  });

  it("an address by kind of file is the newest release's file of that kind", async () => {
    privateGithub("tok");
    const r = await browser(testEnv({ GITHUB_RELEASES_TOKEN: "tok" }))("/download/latest/mac-arm");
    expect(r.status).toBe(302);
    expect(r.res.headers.get("location")).toBe("https://objects.githubusercontent.com/signed/11?expires=soon");
    expect((await browser(testEnv({ GITHUB_RELEASES_TOKEN: "tok" }))("/download/latest/windows-exe")).status).toBe(404);
  });

    it("refuses a file the newest release does not have", async () => {
    privateGithub("tok");
    expect((await browser(testEnv({ GITHUB_RELEASES_TOKEN: "tok" }))("/download/evil.exe")).status).toBe(404);
  });

  it("without the token, uses the public addresses, which work while the repository is public", async () => {
    github(release({ assets: files }), manifest);
    const r = await browser(testEnv())("/download/djmanzo_1.4.0_aarch64.dmg");
    expect(r.status).toBe(302);
    expect(r.res.headers.get("location")).toBe(DMG);
  });

  it("points the updater at this site when the repository is private, and reads the manifest privately", async () => {
    privateGithub("tok");
    const env = testEnv({ GITHUB_RELEASES_TOKEN: "tok" });
    const r = await djmanzo(await line(), env)("/api/update/linux/x86_64/1.3.0");
    expect(r.status).toBe(200);
    expect(r.data.url).toBe("https://djmanzo.test/download/djmanzo_1.4.0_amd64.AppImage.tar.gz");
    expect(r.data.signature).toBe("c2lnbmF0dXJl");
  });
});

describe("when GitHub refuses, the site says why", () => {
  it("names GitHub's own reason and whether the token was sent, never the token", async () => {
    vi.stubGlobal("fetch", async () => Response.json({ message: "Resource not accessible by personal access token" }, { status: 403 }));
    const withToken = await browser(testEnv({ GITHUB_RELEASES_TOKEN: "secret-tok" }))("/api/download");
    expect(withToken.status).toBe(502);
    expect(withToken.data.error).toContain("403");
    expect(withToken.data.error).toContain("Resource not accessible by personal access token");
    expect(withToken.data.error).toContain("with the site's GITHUB_RELEASES_TOKEN");
    expect(JSON.stringify(withToken.data)).not.toContain("secret-tok");
    const without = await browser(testEnv())("/api/download");
    expect(without.data.error).toContain("without a token");
  });
});

/** A Tauri updater signature as the bundler writes it, made with the key `id` (the bytes after it are not a real signature). */
function signature(id: string) {
  const le = (id.match(/../g) ?? []).reverse().map((h) => String.fromCharCode(parseInt(h, 16))).join("");
  const sig = btoa("ED" + le + "\0".repeat(64));
  return btoa(`untrusted comment: signature from tauri secret key\n${sig}\ntrusted comment: timestamp:1\n${btoa("\0".repeat(64))}\n`);
}

describe("a new update key", () => {
  const OLD = "5809A25A03BE247D";

  it("reads the key a real signature was made with", () => {
    // linux-x86_64 of v0.99.1's latest.json, the first key's.
    expect(signedWith(signature(OLD))).toBe(OLD);
    expect(signedWith(signature("0123456789ABCDEF"))).toBe("0123456789ABCDEF");
    expect(signedWith("c2lnbmF0dXJl")).toBeNull();
    expect(signedWith("")).toBeNull();
  });

  it("knows which key each djmanzo checks with", () => {
    expect(UPDATE_KEYS.map((k) => k.id)).toEqual([OLD, "FFCC8D201C95D516"]);
    expect(keyHeldBy(parse("0.99.1")!)).toBe(OLD);
    expect(keyHeldBy(parse("0.103.3")!)).toBe("FFCC8D201C95D516");
    expect(keyHeldBy(parse("0.104.0")!)).toBe("FFCC8D201C95D516");
    const keys = [{ id: OLD, since: "0.97.3" }, { id: "0123456789ABCDEF", since: "0.104.0" }];
    expect(keyHeldBy(parse("0.97.2")!, keys)).toBeNull();
    expect(keyHeldBy(parse("0.97.3")!, keys)).toBe(OLD);
    expect(keyHeldBy(parse("0.103.9")!, keys)).toBe(OLD);
    expect(keyHeldBy(parse("0.104.0")!, keys)).toBe("0123456789ABCDEF");
  });

  it("offers a release signed with a key this djmanzo does not hold as a download, never to install", async () => {
    const signed = (id: string) => ({ version: "1.4.0", platforms: { "linux-x86_64": { ...manifest.platforms["linux-x86_64"], signature: signature(id) } } });
    github(release({ tag_name: "v0.99.1" }), { ...signed("0123456789ABCDEF"), version: "0.99.1" });
    const other = (await djmanzo(await line(), testEnv())("/api/update/linux/x86_64/0.98.0")).data;
    expect(other).toMatchObject({ version: "0.99.1", licensed: true });
    expect(other.url, "a djmanzo was handed an archive it cannot check").toBeUndefined();
    expect(other.signature).toBeUndefined();
    github(release({ tag_name: "v0.99.1" }), { ...signed(OLD), version: "0.99.1" });
    const same = (await djmanzo(await line(), testEnv())("/api/update/linux/x86_64/0.98.0")).data;
    expect(same.signature).toBe(signature(OLD));
    // The first release with the new key: the DJs on 0.98 to 0.99.1 download it; 0.103.3 on installs it.
    github(release({ tag_name: "v0.104.0" }), { ...signed("FFCC8D201C95D516"), version: "0.104.0" });
    const old = (await djmanzo(await line(), testEnv())("/api/update/linux/x86_64/0.99.1")).data;
    expect(old).toMatchObject({ version: "0.104.0", licensed: true });
    expect(old.signature).toBeUndefined();
    const fresh = (await djmanzo(await line(), testEnv())("/api/update/linux/x86_64/0.103.3")).data;
    expect(fresh.signature).toBe(signature("FFCC8D201C95D516"));
  });
});
