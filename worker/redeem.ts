/**
 * `/redeem`: taking a signed voucher at the shop (DIRECTIVE §135).
 *
 * djmanzo opens `/redeem?voucher=<line>` in the browser for a discount, or
 * for a gift held to an e-mail address, which djmanzo cannot check itself. A
 * small page of the Worker's own, readable without script:
 *
 * - a voucher that is not one, was withdrawn in Backstage or is past its
 *   last day is refused, in a sentence;
 * - a **discount** says what it takes off and goes on to the box office with
 *   the voucher in hand (`checkout.quote` applies it, never on top of another
 *   discount);
 * - a **gift** asks the visitor to sign in, checks it is for them, and on
 *   *Take it* records the take and issues the edition as a purchase is
 *   issued — so djmanzo's own sign-in then fetches a licence that carries it.
 *   A gift for anybody can be taken here too, though djmanzo wears those
 *   offline without asking.
 *
 * After a sign-in the page comes back as `/redeem?id=<id>`: a line is too
 * long to ride along as a return address, and every voucher shown here has
 * a record by then.
 */

import { listPrice, money, type Module } from "../shared/catalog";
import { escapeHtml as esc } from "../shared/legal";
import type { AppEnv } from "./env";
import { enabledProviders, whoami } from "./auth";
import { accountsOf, issue } from "./checkout";
import { SECURITY_HEADERS, randomId } from "./http";
import type { Order, User } from "./store";
import * as voucher from "./voucher";

function page(title: string, body: string, status = 200): Response {
  const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<meta name="robots" content="noindex" />
<title>${esc(title)} — djmanzo</title>
<link rel="icon" href="/favicon.svg" type="image/svg+xml" />
<style>
  :root { color-scheme: dark; --bg: #06233a; --surface: #0d3b5c; --primary: #ffb703; --ink: #fdf6e3; --soft: rgba(253, 246, 227, 0.72); }
  body { margin: 0; min-height: 100vh; display: grid; place-items: center; background: var(--bg); color: var(--ink); font: 17px/1.5 Figtree, system-ui, sans-serif; }
  main { box-sizing: border-box; width: min(560px, 100% - 32px); margin: 32px 0; padding: 24px; border-radius: 14px; background: var(--surface); }
  h1 { margin: 0 0 8px; font-size: 1.5rem; }
  p { margin: 10px 0; }
  .soft { color: var(--soft); font-size: 15px; }
  .row { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 14px; }
  .btn { display: inline-block; padding: 10px 16px; border: 2px solid var(--primary); border-radius: 10px; background: none; color: var(--ink); font: inherit; font-weight: 700; text-decoration: none; cursor: pointer; }
  .btn.primary { background: var(--primary); color: var(--bg); }
  a { color: var(--primary); }
  blockquote { margin: 12px 0; padding-left: 12px; border-left: 3px solid var(--primary); font-style: italic; }
</style>
</head>
<body><main>${body}</main></body>
</html>`;
  return new Response(html, { status, headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store", ...SECURITY_HEADERS } });
}

const SHOP = `<p class="soft"><a href="/pricing">Editions and prices</a> · <a href="/account">Your account</a> · <a href="/">djmanzo</a></p>`;
const refuse = (sentence: string, status: number) => page("Not a voucher to take", `<h1>This voucher cannot be taken</h1><p>${esc(sentence)}</p>${SHOP}`, status);

const what = voucher.what;

const note = (p: voucher.VoucherPayload) => (p.note ? `<blockquote>${esc(p.note)}</blockquote>` : "");
const until = (p: voucher.VoucherPayload) => (p.until ? `<p class="soft">It can be taken until ${new Date(p.until * 1000).toISOString().slice(0, 10)}.</p>` : "");

/** The voucher a request names, read and checked: by its line, or by the code of one with a record here (`id`, or `code` as typed). */
async function voucherOf(env: AppEnv, line: string | null, id: string | null): Promise<{ read: voucher.Read; line: string }> {
  let l = line ?? "";
  if (!l && id) l = (await voucher.byCode(env, id))?.line ?? "";
  if (!l) return { read: { refused: id ? "There is no gift code by that name. Check how it is spelled." : "No voucher came with this address." }, line: l };
  return { read: await voucher.readVoucher(l, await voucher.trustedKeys(env)), line: l };
}

/** `GET /redeem` with nothing: a box to type a gift code into. */
function askForCode(said = ""): Response {
  return page(
    "Take a gift code",
    `<h1>Take a gift code</h1>${said ? `<p>${esc(said)}</p>` : "<p>Type the code you were given, as it is written: <b>MANZO-GIFT-7K3QXW</b>, or a name such as <b>SCHOOL-2027</b>.</p>"}
<form method="get" action="/redeem"><p><input name="code" required autocomplete="off" spellcheck="false" style="font:inherit;padding:10px;border-radius:10px;border:2px solid var(--primary);background:var(--bg);color:var(--ink);width:100%;box-sizing:border-box;text-transform:uppercase" placeholder="Your code" /></p><div class="row"><button class="btn primary">Show me</button></div></form>
<p class="soft">A long line beginning <code>djmanzo-voucher-1.</code> can be pasted into djmanzo itself, under <b>Settings → Licence</b>.</p>${SHOP}`,
  );
}

/** The form a friend fills in: who passed the code on to them. */
function nameTheGifter(p: voucher.VoucherPayload, reason: string, gift: boolean, named = ""): string {
  return `<p>${esc(reason)}</p><form method="post" action="/redeem"><input type="hidden" name="id" value="${esc(p.id)}" />
<p><label>Who passed it on to you?<br /><input name="named" required value="${esc(named)}" autocomplete="off" spellcheck="false" style="font:inherit;padding:10px;border-radius:10px;border:2px solid var(--primary);background:var(--bg);color:var(--ink);width:100%;box-sizing:border-box" placeholder="their e-mail address, or their school or company domain" /></label></p>
<p class="soft">Your take counts against what they were given. They are not told; the crew can see it.</p>
<div class="row"><button class="btn primary">${gift ? "Take it" : "On to the box office"}</button></div></form>`;
}

/** Where a code with a list stands for this person: null when they may take it, else what to show instead. */
function listBlock(env: AppEnv, p: voucher.VoucherPayload, r: voucher.VoucherRecord, user: User | null, named?: string | null): string | null {
  if (!user) {
    return signIn(env, p.id, `This code is for a list of people and addresses. Sign in with the address it was sent to${r.list?.passOn ? " — or, if somebody passed it on to you, with your own account, and name them" : ""}.`);
  }
  if (!accountsOf(user).length) return signIn(env, p.id, "A gift needs an account a provider vouches for — a demo or crew sign-in cannot hold a licence.");
  if (r.taken.some((t) => t.uid === user.id)) return voucher.gives(p) === "gift" ? `<p>It is already yours. In djmanzo, open <b>Settings → Licence</b> and sign in with the same account.</p>` : `<p>You have already used this code.</p>`;
  const j = voucher.judgeTake(r, user, named);
  if (j.ok) return null;
  if (j.canName) return nameTheGifter(p, j.reason, voucher.gives(p) === "gift", named ?? "");
  return signIn(env, p.id, `${j.reason} You are signed in as ${user.name}${user.email ? ` (${user.email})` : ""}.`);
}

function signIn(env: AppEnv, id: string, sentence: string): string {
  const back = encodeURIComponent(`/redeem?id=${encodeURIComponent(id)}`);
  const providers = enabledProviders(env);
  const buttons = providers.map((p) => `<a class="btn" href="/auth/start/${esc(p.id)}?return=${back}">Sign in with ${esc(p.name)}</a>`).join("");
  return `<p>${esc(sentence)}</p>${providers.length ? `<div class="row">${buttons}</div>` : `<p class="soft">Signing in is not set up on this site yet; the gift waits.</p>`}`;
}

/** Whether this person may take this gift now: null when they may, else what to show instead. */
function giftBlock(env: AppEnv, p: voucher.VoucherPayload, r: voucher.VoucherRecord, user: User | null, named?: string | null): string | null {
  if (r.list) return listBlock(env, p, r, user, named);
  if (!user) {
    const held = p.for?.length ? " It was made for somebody: sign in with the account or address it was sent to." : "";
    return signIn(env, p.id, `Sign in, and the gift goes to your account; djmanzo then picks it up when it signs in with the same one.${held}`);
  }
  const accounts = accountsOf(user);
  if (!accounts.length) return signIn(env, p.id, "A gift needs an account a provider vouches for — a demo or crew sign-in cannot hold a licence.");
  if (!voucher.allows(p, { account: accounts, email: user.email })) {
    return signIn(env, p.id, `This gift was made for somebody else. You are signed in as ${user.name}${user.email ? ` (${user.email})` : ""}; sign in with the account or address it was sent to.`);
  }
  if (r.taken.some((t) => t.uid === user.id)) return `<p>It is already yours. In djmanzo, open <b>Settings → Licence</b> and sign in with the same account.</p>`;
  return null;
}

/** `GET /redeem?voucher=<line>` (or `?id=<id>`, back from a sign-in). */
export async function show(req: Request, env: AppEnv): Promise<Response> {
  const url = new URL(req.url);
  const given = url.searchParams.get("voucher");
  const id = url.searchParams.get("id") || url.searchParams.get("code");
  if (!given && !id) return askForCode();
  const { read, line } = await voucherOf(env, given, id);
  if (!read.payload) return given ? refuse(read.refused, 400) : askForCode(read.refused);
  const p = read.payload;
  const { record, refused } = await voucher.standing(env, p, line);
  if (refused) return refuse(refused, 410);

  if (voucher.gives(p) === "discount") {
    const list = listPrice(p.edition, "perpetual", (p.modules ?? "").split(","));
    const off = list - Math.round((list * p.percent) / 100);
    const to = boxOffice(record);
    // A code with a list is checked here first, where a friend can name their gifter; the box office checks it again.
    const blocked = record.list ? listBlock(env, p, record, await whoami(req, env)) : null;
    return page(
      `${p.percent} % off`,
      `<h1>${p.percent} % off ${esc(what(p))}</h1>${note(p)}
<p>Bought once, ${esc(what(p))} is ${money(list, "USD")}; with this voucher, ${money(off, "USD")}. A regional or student price that is lower still applies instead — discounts do not stack.</p>
${!record.list && p.for?.length ? `<p class="soft">It was made for somebody: the box office asks you to sign in with the account or address it was sent to.</p>` : ""}${until(p)}
${blocked ?? `<div class="row"><a class="btn primary" href="${esc(to)}">On to the box office</a></div>`}${SHOP}`,
    );
  }

  const user = await whoami(req, env);
  const blocked = giftBlock(env, p, record, user);
  return page(
    "A gift",
    `<h1>A gift: ${esc(what(p))}</h1>${note(p)}<p>To keep: the edition, bought once, with nothing to pay.</p>${until(p)}
${blocked ?? `<form method="post" action="/redeem"><input type="hidden" name="id" value="${esc(p.id)}" /><p>It goes to <b>${esc(user!.name)}</b>${user!.email ? ` (${esc(user!.email)})` : ""}.</p><div class="row"><button class="btn primary">Take it</button></div></form>`}${SHOP}`,
  );
}

/** The box office with a voucher in hand. */
const boxOffice = (r: voucher.VoucherRecord) => `/pricing?voucher=${encodeURIComponent(r.line)}#checkout`;

/**
 * `POST /redeem` (a form: `id`, or `voucher`, and `named` when a friend
 * names their gifter): take a gift, once per person, and issue it as a
 * purchase is issued; or, for a discount with a list, remember whom a friend
 * named and go on to the box office, which charges the purchase to them.
 */
export async function takeGift(req: Request, env: AppEnv): Promise<Response> {
  const form = new URLSearchParams(await req.text());
  const { read, line } = await voucherOf(env, form.get("voucher"), form.get("id"));
  if (!read.payload) return refuse(read.refused, 400);
  const p = read.payload;
  const named = form.get("named")?.trim().slice(0, 254) || null;
  const { record, refused } = await voucher.standing(env, p, line);
  if (refused) return refuse(refused, 410);
  if (voucher.gives(p) !== "gift" && !record.list) return refuse("That voucher takes money off at the box office; it is not a gift to take here.", 400);
  const user = await whoami(req, env);
  const blocked = giftBlock(env, p, record, user, named);
  if (blocked) return page(voucher.gives(p) === "gift" ? "A gift" : `${p.percent} % off`, `<h1>${voucher.gives(p) === "gift" ? "A gift" : `${p.percent} % off`}: ${esc(what(p))}</h1>${blocked}${SHOP}`, user ? 403 : 401);
  const u = user!;
  if (record.list) {
    const j = voucher.judgeTake(record, u, named);
    if (j.ok && j.friend && named) await voucher.claim(env, p.id, { uid: u.id, via: j.via, named, at: Date.now() });
  }
  if (voucher.gives(p) !== "gift") return new Response(null, { status: 303, headers: { location: boxOffice(record), "cache-control": "no-store" } });
  const modules = p.edition === "custom" ? ((p.modules ?? "").split(",") as Module[]) : undefined;
  const list = listPrice(p.edition, "perpetual", modules);
  const order: Order = {
    id: `o_${randomId(12)}`,
    uid: u.id,
    edition: p.edition,
    ...(modules ? { modules } : {}),
    plan: "perpetual",
    currency: "USD",
    base: list,
    regional: list,
    discount: list,
    total: 0,
    band: 1,
    claimedBand: 1,
    proof: { reason: `A gift voucher, ${p.id}.` },
    promo: null,
    voucher: p.id,
    provider: "voucher",
    status: "pending",
    renews: false,
    createdAt: Date.now(),
    email: u.email,
    name: u.name,
  };
  await issue(env, order, u);
  return page(
    "It's yours",
    `<h1>It's yours: ${esc(what(p))}</h1><p>Bought once, to keep, on your account.</p>
<p>In djmanzo, open <b>Settings → Licence</b> and sign in with the same account you used here; djmanzo fetches the licence by itself and keeps working offline.</p>
<div class="row"><a class="btn" href="/account">See it in your account</a></div>${SHOP}`,
  );
}
