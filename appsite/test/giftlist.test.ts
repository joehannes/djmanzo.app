import { describe, expect, it } from "vitest";
import { admits, entryFor, entryNamed, entryOf, explain, judgeList, readList, totals, type GiftList } from "../shared/giftlist";
import { findOrCreate } from "../worker/auth";
import { keys } from "../worker/licence";
import { put, type User } from "../worker/store";
import { readVoucher, record } from "../worker/voucher";
import { browser, crew, openSite, person } from "./people";

describe("a gift code's list, read", () => {
  it("reads a pasted list and a CSV export alike: addresses, domains in every spelling, a number beside an entry, names and headings passed over", () => {
    const { entries, refused } = readList(
      [
        "email,max activations",
        "Lena Berg <Lena@Example.org>, 3",
        "sam@example.org",
        "school.edu; 40",
        "@band.at",
        "*@*.uni.ac.at\t25",
        "dj.*@clubs.net",
        "Rosa, rosa@example.org",
        "not an address @",
        "*@*",
      ].join("\n"),
      2,
    );
    expect(entries).toEqual([
      { who: "lena@example.org", most: 3 },
      { who: "sam@example.org", most: 2 },
      { who: "*@school.edu", most: 40 },
      { who: "*@band.at", most: 2 },
      { who: "*@*.uni.ac.at", most: 25 },
      { who: "dj.*@clubs.net", most: 2 },
      { who: "rosa@example.org", most: 2 },
    ]);
    expect(refused).toContain("*@*");
  });

  it("keeps the larger allowance when an entry comes twice, and never lets a pattern admit everybody", () => {
    expect(readList("a@b.org, 1\nA@B.org, 5\na@b.org", 1).entries).toEqual([{ who: "a@b.org", most: 5 }]);
    for (const everybody of ["*", "*@*", "*@*.*", "@*", "*.*"]) expect(entryOf(everybody)).toBeNull();
    expect(entryOf("*.edu")).toBe("*@*.edu");
  });

  it("admits by address, by domain, by subdomain and by a glob, and the narrowest entry is the one charged", () => {
    expect(admits("*@*.uni.ac.at", "a@uni.ac.at")).toBe(true);
    expect(admits("*@*.uni.ac.at", "a@mail.uni.ac.at")).toBe(true);
    expect(admits("*@*.uni.ac.at", "a@notuni.ac.at")).toBe(false);
    expect(admits("*@school.edu", "a@mail.school.edu")).toBe(false);
    expect(admits("dj.*@clubs.net", "dj.manzo@clubs.net")).toBe(true);
    expect(admits("dj.*@clubs.net", "manzo@clubs.net")).toBe(false);
    const list: GiftList = { entries: [{ who: "*@school.edu", most: 40 }, { who: "head@school.edu", most: 3 }], most: 1, passOn: false };
    expect(entryFor(list, "Head@School.edu")?.who).toBe("head@school.edu");
    expect(entryFor(list, "pupil@school.edu")?.who).toBe("*@school.edu");
    expect(entryFor(list, "pupil@elsewhere.edu")).toBeNull();
  });
});

describe("who may take a code with a list", () => {
  const list = (passOn: boolean): GiftList => ({ entries: [{ who: "lena@example.org", most: 2 }, { who: "*@school.edu", most: 2 }], most: 1, passOn });

  it("charges a listed person to their own entry, until its allowance is used", () => {
    const takes = [{ uid: "u1", via: "*@school.edu" }];
    expect(judgeList(list(false), takes, { uid: "u2", email: "b@school.edu" })).toMatchObject({ ok: true, via: "*@school.edu", friend: false, left: 0 });
    const full = [...takes, { uid: "u2", via: "*@school.edu" }];
    const third = judgeList(list(false), full, { uid: "u3", email: "c@school.edu" });
    expect(third).toMatchObject({ ok: false, canName: false });
    expect(third.ok ? "" : third.reason).toMatch(/all used \(2\)/);
    // Asking again is not taking again: whoever took it keeps their entry.
    expect(judgeList(list(false), full, { uid: "u2", email: "b@school.edu" })).toMatchObject({ ok: true, via: "*@school.edu" });
  });

  it("refuses someone not on the list when passing on is not allowed, without offering to name anybody", () => {
    expect(judgeList(list(false), [], { uid: "f", email: "friend@elsewhere.org" }, "lena@example.org")).toMatchObject({ ok: false, canName: false });
  });

  it("lets a friend take it by naming the gifter, charged to the gifter's entry, and never past it", () => {
    const l = list(true);
    expect(judgeList(l, [], { uid: "f1", email: "friend@elsewhere.org" })).toMatchObject({ ok: false, canName: true });
    expect(judgeList(l, [], { uid: "f1", email: "friend@elsewhere.org" }, "LENA@example.org")).toMatchObject({ ok: true, via: "lena@example.org", friend: true, left: 1 });
    const two = [
      { uid: "f1", via: "lena@example.org" },
      { uid: "lena", via: "lena@example.org" },
    ];
    const third = judgeList(l, two, { uid: "f2", email: "other@elsewhere.org" }, "lena@example.org");
    expect(third).toMatchObject({ ok: false, canName: true });
    // A domain names a listed domain; it never names a listed address.
    expect(judgeList(l, [], { uid: "f3", email: "x@y.org" }, "school.edu")).toMatchObject({ ok: true, via: "*@school.edu", friend: true });
    expect(judgeList(l, [], { uid: "f3", email: "x@y.org" }, "example.org")).toMatchObject({ ok: false, canName: true });
    expect(entryNamed(l, "@school.edu")?.who).toBe("*@school.edu");
    expect(entryNamed(l, "nobody@nowhere.org")).toBeNull();
  });

  it("says what a code does, beside it in Backstage", () => {
    const l = list(true);
    const said = explain({ gives: "gift", what: "djmanzo Pro", percent: 100, until: 1_800_000_000, list: l, takes: 1 }).join(" ");
    expect(said).toMatch(/1 address and 1 domain pattern/);
    expect(said).toMatch(/charged to the gifter's entry/);
    expect(said).toMatch(/redeem page/);
    expect(said).toMatch(/Taken 1 time/);
    expect(explain({ gives: "gift", what: "djmanzo Pro", percent: 100 }).join(" ")).toMatch(/wears it offline/);
    expect(totals(l, [{ uid: "a", via: "lena@example.org" }])).toEqual({ allowed: 4, used: 1, addresses: 1, patterns: 1 });
  });
});

/** Someone signed in with GitHub under a given address. */
async function at(env: never, email: string) {
  const e = env as { KV: KVNamespace };
  const sub = `gh-${email}`;
  const user: User = await findOrCreate(env, "github", { sub, email, verified: true, name: email.split("@")[0], avatar: null });
  await put(e.KV, `user:${user.id}`, user);
  await put(e.KV, `session:sid-${sub}`, { uid: user.id, createdAt: Date.now() });
  return { user, call: browser(env, `djm_sid=sid-${sub}`) };
}
const form = (fields: Record<string, string>) => ({ method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" }, body: new URLSearchParams(fields).toString() });
const page = async (r: { res: Response }) => r.res.clone().text();

describe("a gift code for a list, at the shop", () => {
  async function made(env: never, passOn: boolean, percent = 100, code = "SCHOOL-2027") {
    const r = await crew(env)("/api/admin/vouchers", {
      method: "POST",
      json: { edition: "pro", percent, code, list: "lena@example.test, 2\n*@school.test\nnonsense", listMost: 1, passOn },
    });
    expect(r.status).toBe(200);
    return r.data;
  }

  it("is one named code whose line carries the domains but not one listed address, so djmanzo sends it to the shop", async () => {
    const env = openSite();
    const m = await made(env as never, true);
    expect(m.vouchers[0].id).toBe("SCHOOL-2027");
    expect(m.refused).toEqual([]);
    const read = await readVoucher(m.vouchers[0].line, (await keys(env as never)).publicKey);
    expect(read.payload!.for).toEqual(["*@school.test", "and 1 more on its list @ djmanzo.app"]);
    expect(m.vouchers[0].line).not.toContain(btoa("lena").slice(0, 4));
    expect(JSON.stringify(read.payload)).not.toContain("lena");
    expect(m.view.explain.join(" ")).toMatch(/Passing it on is allowed/);
    // The same name twice is refused rather than overwritten.
    expect((await crew(env as never)("/api/admin/vouchers", { method: "POST", json: { edition: "pro", percent: 100, code: "school-2027" } })).status).toBe(409);
  });

  it("is taken by the listed, by name typed in any case, and by a friend who names the gifter, each charged to an entry", async () => {
    const env = openSite() as never;
    await made(env, true);
    const lena = await person(env, "Lena");
    const pupil = await at(env, "kim@school.test");
    const friend = await at(env, "ola@elsewhere.test");
    const late = await at(env, "max@elsewhere.test");
    const second = await at(env, "jo@school.test");

    // Typed at /redeem with nothing: a box to type into; a wrong name says so.
    expect(await page(await friend.call("/redeem"))).toContain('name="code"');
    expect(await page(await friend.call("/redeem?code=nope-1234"))).toMatch(/no gift code by that name/);

    // A friend sees a box to name the gifter, and taking without naming anybody is refused.
    expect(await page(await friend.call("/redeem?code=school-2027"))).toContain('name="named"');
    expect((await friend.call("/redeem", form({ id: "SCHOOL-2027" }))).status).toBe(403);
    expect((await friend.call("/redeem", form({ id: "SCHOOL-2027", named: "nobody@nowhere.test" }))).status).toBe(403);
    expect((await friend.call("/redeem", form({ id: "SCHOOL-2027", named: "Lena@Example.test" }))).status).toBe(200);
    expect((await lena.call("/redeem", form({ id: "school-2027" }))).status).toBe(200);
    // Lena's two are used: her own and her friend's.
    expect(await page(await late.call("/redeem", form({ id: "SCHOOL-2027", named: "lena@example.test" })))).toMatch(/all used \(2\)/);
    expect((await pupil.call("/redeem", form({ id: "SCHOOL-2027" }))).status).toBe(200);
    // The school's one is used too, by the pupil.
    expect((await second.call("/redeem", form({ id: "SCHOOL-2027" }))).status).toBe(403);

    const kept = await record(env, "SCHOOL-2027");
    expect(kept!.taken.map((t) => [t.via, t.named ?? null])).toEqual([
      ["lena@example.test", "Lena@Example.test"],
      ["lena@example.test", null],
      ["*@school.test", null],
    ]);
    for (const p of [friend, lena, pupil]) expect((await p.call("/api/me/licences")).data.map((l: { edition: string }) => l.edition)).toContain("pro");
    const view = (await crew(env)("/api/admin/vouchers/SCHOOL-2027")).data;
    expect(view.list).toMatchObject({ allowed: 3, used: 3, addresses: 1, patterns: 1 });
    expect(view.list.entries).toEqual([
      { who: "lena@example.test", most: 2, used: 2 },
      { who: "*@school.test", most: 1, used: 1 },
    ]);
  });

  it("is not passed on when the crew did not allow it: a friend is refused and never asked to name anybody", async () => {
    const env = openSite() as never;
    await made(env, false);
    const friend = await at(env, "ola@elsewhere.test");
    const shown = await page(await friend.call("/redeem?id=SCHOOL-2027"));
    expect(shown).not.toContain('name="named"');
    expect(shown).toMatch(/not on it/);
    expect((await friend.call("/redeem", form({ id: "SCHOOL-2027", named: "lena@example.test" }))).status).toBe(403);
  });

  it("as a discount, is typed into the box office's promo box, and a friend names the gifter first, at the code's page", async () => {
    const env = openSite({ BANK_TRANSFER_DETAILS: "IBAN AT00 0000 0000 0000 0000, djmanzo" }) as never;
    await made(env, true, 40, "BAND-40");
    const lena = await person(env, "Lena");
    const friend = await at(env, "ola@elsewhere.test");
    const ask = { edition: "pro", plan: "perpetual", country: "AT", promo: "band-40" };
    const mine = (await lena.call("/api/quote", { method: "POST", json: ask })).data;
    expect(mine.voucher).toMatchObject({ ok: true, id: "BAND-40", percent: 40 });
    expect(mine.discount).toBeGreaterThan(0);
    const theirs = (await friend.call("/api/quote", { method: "POST", json: ask })).data;
    expect(theirs.voucher.ok).toBe(false);
    expect(theirs.voucher.reason).toMatch(/redeem\?id=BAND-40/);
    // Named at the code's page, the box office then takes it, and the payment is charged to Lena's entry.
    const named = await friend.call("/redeem", form({ id: "BAND-40", named: "lena@example.test" }));
    expect(named.status).toBe(303);
    expect(named.res.headers.get("location")).toMatch(/^\/pricing\?voucher=/);
    expect((await friend.call("/api/quote", { method: "POST", json: ask })).data.voucher.ok).toBe(true);
    expect((await friend.call("/api/me/contact", { method: "POST", json: { email: "ola@elsewhere.test" } })).status).toBe(200);
    const order = (await friend.call("/api/checkout/transfer", { method: "POST", json: { ...ask, billing: "AT" } })).data.order;
    expect(order.voucher).toBe("BAND-40");
    expect((await crew(env)(`/api/admin/orders/${order.id}/paid`, { method: "POST", json: { bankCountry: "AT" } })).status).toBe(200);
    const kept = await record(env, "BAND-40");
    expect(kept!.taken).toEqual([expect.objectContaining({ uid: friend.user.id, via: "lena@example.test", named: "lena@example.test" })]);
    expect(kept!.claims).toEqual([]);
  });
});
