/**
 * The box office: a quote, a payment, a licence.
 *
 * Every path ends in `issue`, and every path prices through `quote`, so a
 * card, PayPal, a bank transfer, a voucher and the demo cannot disagree about
 * what djmanzo costs or what a buyer gets for it.
 *
 * The regional price is *claimed* when the quote is made (the buyer picks
 * where they are; the island guesses from the IP) and *proven* when the
 * payment is made (`shared/regions.ts`). When the proof does not back the
 * claim the buyer is told the price it does back and asked again — nobody is
 * charged a price they did not see.
 */

import {
  EDITIONS,
  EDITION_INFO,
  NAMED,
  PLANS,
  PLAN_INFO,
  betterThanCustom,
  isModule,
  modulesOf,
  money,
  paidOnce,
  within,
  type Currency,
  type Edition,
  type Module,
  type Plan,
} from "../shared/catalog";
import { academic, band, currencyFor, proven, regional, studentPrice, type Band, type Proof, EMBARGOED } from "../shared/regions";
import type { AppEnv } from "./env";
import { demoMode } from "./auth";
import { fail, randomId } from "./http";
import { inForce, termEnd } from "./licence";
import { consume, judge, lookup, normalise, usedBy, type Judgement } from "./promo";
import { stripe, verifyWebhook } from "./stripe";
import * as mail from "./mail";
import { lineFor } from "./applicence";
import { stripeMethods } from "./payments";
import * as voucher from "./voucher";
import { paypal } from "./paypal";
import * as dodoPay from "./dodo";
import { get, orderMeta, put, saveLicence, type Licence, type Order, type User } from "./store";

type Bought = Exclude<Plan, "trial">;

export interface QuoteInput {
  edition: Edition;
  plan: Bought;
  /** Custom's modules. */
  modules?: Module[];
  promo?: string | null;
  /** A signed discount voucher's line (`worker/voucher.ts`). */
  voucher?: string | null;
  /** The country the buyer says they are in. */
  country?: string | null;
  /** Bought for someone else: a gift voucher instead of a licence (buy once only). */
  gift?: { for?: string | null; note?: string | null } | null;
}

export interface Quote {
  edition: Edition;
  modules: Module[];
  plan: Bought;
  currency: Currency;
  country: string | null;
  band: Band;
  /** The list price. */
  base: number;
  /** After the larger of the regional and the student discount — they never stack. */
  regional: number;
  /** Which discount that was. */
  by: "list" | "region" | "student";
  /** An upgrade from a licence already held: what it is worth here. */
  upgrade: { from: string; edition: Edition; credit: number } | null;
  /** The promo code's or the voucher's discount, whichever takes more: they never stack. */
  discount: number;
  total: number;
  promo: (Judgement & { code: string }) | null;
  /** A signed voucher's judgement; `ok` only when it is the discount applied. */
  voucher: (Judgement & { id: string; percent: number }) | null;
  renews: boolean;
  /** For Custom: an edition carrying the same for no more money. */
  better: Edition | null;
}

export function checkInput(input: Partial<QuoteInput>): QuoteInput {
  if (!EDITIONS.includes(input.edition as Edition)) fail(400, `Pick an edition: ${EDITIONS.join(", ")}.`);
  if (!PLANS.includes(input.plan as Bought)) fail(400, "Pick a plan: buy once, for a lifetime, monthly or yearly.");
  if (input.edition === "hobbyist") fail(400, "The Hobbyist edition is free, for ever: download djmanzo and it is yours.");
  const country = input.country ? String(input.country).toUpperCase().slice(0, 2) : null;
  if (country && EMBARGOED.has(country)) fail(451, "We cannot take payment for this country.");
  const modules = input.edition === "custom" ? modulesOf("custom", (Array.isArray(input.modules) ? input.modules : []).filter(isModule)) : undefined;
  if (input.edition === "custom" && !modules!.length) fail(400, "Pick at least one module for Custom — the Hobbyist edition is the foundation alone.");
  // A voucher line typed into the promo box is a voucher.
  const line = input.voucher ? String(input.voucher) : voucher.isVoucherLine(input.promo) ? String(input.promo) : null;
  const promo = input.promo && !voucher.isVoucherLine(input.promo) ? String(input.promo) : null;
  const gift = input.gift ? giftOf(input.gift) : null;
  if (gift && !paidOnce(input.plan as Bought)) fail(400, "A gift is an edition bought once or for a lifetime: a subscription would go on charging you.");
  return { edition: input.edition as Edition, plan: input.plan as Bought, modules, promo, voucher: line ? line.slice(0, 4096) : null, country, gift };
}

/** A gift's recipient and note, as the buyer typed them: an e-mail address (or none, for whoever they hand it to) and a short message. */
export function giftOf(g: { for?: string | null; note?: string | null }): { for: string | null; note: string | null } {
  const to = String(g.for ?? "").trim().toLowerCase();
  if (to && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to)) fail(400, "A gift is held to an e-mail address, or to nobody: leave it empty to hand the voucher over yourself.");
  const note = String(g.note ?? "").trim().slice(0, voucher.MOST_NOTE - 40);
  return { for: to || null, note: note || null };
}

/** Whether a buyer pays the student and teacher price: marked by the crew, or a verified school address. */
export function isStudent(env: AppEnv, user: User | null): boolean {
  if (!user || user.demo) return false;
  const extra = String(env.STUDENT_DOMAINS || "")
    .split(",")
    .map((d) => d.trim().toLowerCase())
    .filter(Boolean);
  return !!user.student || academic(user.email, extra);
}

/** The discounted price of an edition for this buyer: the larger of the two discounts, never both. */
function discounted(edition: Edition, plan: Bought, b: Band, student: boolean, chosen: readonly string[] = []): { price: number; by: Quote["by"] } {
  const r = regional(edition, plan, b, chosen);
  const s = student ? studentPrice(edition, plan, chosen) : Infinity;
  if (s < r) return { price: s, by: "student" };
  return { price: r, by: b === 1 ? "list" : "region" };
}

/**
 * The best licence this buyer already owns outright that the new one carries
 * everything of: buying once, an upgrade costs the difference between the
 * two editions (EDITIONS.md). Priced as the buyer would pay for it today.
 */
async function upgradeFrom(env: AppEnv, user: User | null, input: QuoteInput, b: Band, student: boolean): Promise<Quote["upgrade"]> {
  // A gift is a whole edition for someone else: the buyer's own licence is no credit towards it.
  if (!user || !paidOnce(input.plan) || input.gift) return null;
  const target = modulesOf(input.edition, input.modules);
  let best: Quote["upgrade"] = null;
  for (const l of await userLicences(env, user.id)) {
    // A demo licence is worth something only towards another demo licence.
    if (!paidOnce(l.plan) || !inForce(l) || (l.demo && !user.demo)) continue;
    // A lifetime licence is never traded for one that covers a single major version.
    if (l.plan === "lifetime" && input.plan !== "lifetime") continue;
    const held = modulesOf(l.edition, l.modules);
    // The same edition is an upgrade only from buying once to a lifetime: from one major version to every one.
    const same = within(held, target) && held.length === target.length;
    if (!within(held, target) || (same && !(l.plan === "perpetual" && input.plan === "lifetime"))) continue;
    const credit = discounted(l.edition, l.plan as Bought, b, student, l.modules).price;
    if (!best || credit > best.credit) best = { from: l.id, edition: l.edition, credit };
  }
  return best;
}

export async function quote(env: AppEnv, user: User | null, given: QuoteInput, atBand?: Band): Promise<Quote> {
  let input = given;
  // A gift code typed into the promo box (`MANZO-7K3QXW`, `SCHOOL-2027`) is the voucher it names, when no promo code has that name.
  if (input.promo && !input.voucher && !(await lookup(env, input.promo))) {
    const r = await voucher.byCode(env, normalise(input.promo));
    if (r) input = { ...input, promo: null, voucher: r.line };
  }
  const b = atBand ?? band(input.country);
  const student = isStudent(env, user);
  const chosen = input.modules ?? [];
  const { price, by } = discounted(input.edition, input.plan, b, student, chosen);
  const upgrade = await upgradeFrom(env, user, input, b, student);
  const due = Math.max(0, price - (upgrade ? Math.min(upgrade.credit, price) : 0));
  let promo: Quote["promo"] = null;
  let discount = 0;
  if (input.promo) {
    const p = await lookup(env, input.promo);
    const used = await usedBy(env, input.promo, user);
    const j = judge(p, { edition: input.edition, plan: input.plan, amount: due }, { email: user?.email ?? null, uid: user?.id ?? null }, used);
    promo = { ...j, code: p?.code ?? input.promo.toUpperCase() };
    if (j.ok) discount = j.discount;
  }
  let v: Quote["voucher"] = null;
  if (input.voucher) {
    v = await judgeVoucher(env, user, input);
    // A voucher's percentage is off the list price, in place of the regional, student and promo discounts: the larger applies.
    const list = regional(input.edition, input.plan, 1, chosen);
    const after = list - Math.round((list * v.percent) / 100);
    const owed = Math.max(0, after - (upgrade ? Math.min(upgrade.credit, after) : 0));
    if (v.ok && due - owed > discount) {
      discount = due - owed;
      v = { ...v, discount };
      if (promo?.ok) promo = { ...promo, ok: false, discount: 0, reason: "The voucher takes more off; discounts do not stack." };
    } else if (v.ok) {
      v = { ...v, ok: false, reason: `${v.reason} Your price is already lower; discounts do not stack.` };
    }
  }
  return {
    edition: input.edition,
    modules: modulesOf(input.edition, chosen),
    plan: input.plan,
    currency: currencyFor(input.country),
    country: input.country ?? null,
    band: b,
    base: regional(input.edition, input.plan, 1, chosen),
    regional: price,
    by,
    upgrade,
    discount,
    total: due - discount,
    promo,
    voucher: v,
    renews: !paidOnce(input.plan),
    better: input.edition === "custom" ? betterThanCustom(chosen) : null,
  };
}

/** Whether a signed discount voucher may be used on this purchase by this person, and the percentage it takes off the list price. */
async function judgeVoucher(env: AppEnv, user: User | null, input: QuoteInput): Promise<Judgement & { id: string; percent: number }> {
  const line = input.voucher ?? "";
  const read = await voucher.readVoucher(line, await voucher.trustedKeys(env));
  const no = (reason: string, id = "") => ({ ok: false, discount: 0, reason, id, percent: 0 });
  if (!read.payload) return no(read.refused);
  const p = read.payload;
  if (voucher.gives(p) === "gift") return no("That voucher is a gift: take it at /redeem, with nothing to pay.", p.id);
  const { record, refused } = await voucher.standing(env, p, line);
  if (refused) return no(refused, p.id);
  if (p.edition !== input.edition) return no(`That voucher is for djmanzo ${EDITION_INFO[p.edition].name}.`, p.id);
  if (p.edition === "custom" && [...modulesOf("custom", (p.modules ?? "").split(",") as Module[])].sort().join() !== [...(input.modules ?? [])].sort().join()) {
    return no(`That voucher is for Custom with ${p.modules!.split(",").join(", ")}.`, p.id);
  }
  if (user && record.taken.some((t) => t.uid === user.id)) return no("You have already used that voucher.", p.id);
  if (record.list) {
    if (!user) return no("That code is held to a list of addresses: sign in with the address it was sent to.", p.id);
    const j = voucher.judgeTake(record, user);
    if (!j.ok) return no(j.canName ? `${j.reason} Do that on the code's own page, /redeem?id=${p.id}, then come back.` : j.reason, p.id);
  } else if (p.for?.length) {
    if (!user) return no("That voucher was made for somebody: sign in with the account or address it was sent to.", p.id);
    if (!voucher.allows(p, { account: accountsOf(user), email: user.email })) return no("That voucher was made for somebody else — sign in with the account or address it was sent to.", p.id);
  }
  return { ok: true, discount: 0, reason: `${p.percent} % off the list price${paidOnce(input.plan) ? "" : ", on the first payment"}.`, id: p.id, percent: p.percent };
}

/** The accounts a person signs in to djmanzo as, the way a licence names them. */
export function accountsOf(user: User): string[] {
  return user.identities.filter((i) => i.provider !== "demo" && i.provider !== "owner").map((i) => `${i.provider}:${i.sub}`);
}

function describe(q: Quote): string {
  const custom = q.edition === "custom" ? ` (${q.modules.join(", ")})` : "";
  const up = q.upgrade ? `, upgrade from ${EDITION_INFO[q.upgrade.edition].name}` : "";
  return `djmanzo ${EDITION_INFO[q.edition].name}${custom} — ${PLAN_INFO[q.plan].name}${up}`;
}

async function newOrder(env: AppEnv, user: User, q: Quote, claimed: Band, proof: Order["proof"], provider: Order["provider"], renews: boolean, gift: QuoteInput["gift"] = null, origin: string | null = null): Promise<Order> {
  const order: Order = {
    id: `o_${randomId(12)}`,
    uid: user.id,
    edition: q.edition,
    ...(q.edition === "custom" ? { modules: q.modules } : {}),
    plan: q.plan,
    currency: q.currency,
    base: q.base,
    regional: q.regional,
    discount: q.discount,
    total: q.total,
    upgrade: q.upgrade ? { from: q.upgrade.from, credit: q.upgrade.credit } : null,
    student: q.by === "student",
    band: q.band,
    claimedBand: claimed,
    proof,
    promo: q.promo?.ok ? q.promo.code : null,
    voucher: q.voucher?.ok ? q.voucher.id : null,
    provider,
    status: "pending",
    renews,
    createdAt: Date.now(),
    email: user.contact?.email ?? user.email,
    name: user.name,
    origin,
    ...(gift ? { gift: { for: gift.for ? [gift.for] : [], note: gift.note ?? null, voucher: null } } : {}),
  };
  await put(env.KV, `order:${order.id}`, order, undefined, orderMeta(order));
  return order;
}

async function saveOrder(env: AppEnv, order: Order): Promise<void> {
  await put(env.KV, `order:${order.id}`, order, undefined, orderMeta(order));
}

export async function userLicences(env: AppEnv, uid: string): Promise<Licence[]> {
  const ids = (await get<string[]>(env.KV, `licences:${uid}`)) ?? [];
  const all = await Promise.all(ids.map((id) => get<Licence>(env.KV, `licence:${id}`)));
  return all.filter((l): l is Licence => !!l);
}

/**
 * Turn a paid order into a licence. Idempotent: an order that already has
 * one returns it, so a webhook and a browser finishing the same payment
 * cannot make two.
 */
export async function issue(env: AppEnv, order: Order, user: User, opts: { expires?: number | null; subscription?: string | null; months?: number } = {}): Promise<{ licence: Licence; gift?: undefined } | { gift: Gift; licence?: undefined }> {
  if (order.gift) {
    const first = !order.gift.voucher;
    const gift = await giveGift(env, order, user);
    if (first) await afterPaid(env, order, user, { giftLine: gift.line });
    return { gift };
  }
  if (order.licence) {
    const existing = await get<Licence>(env.KV, `licence:${order.licence}`);
    if (existing) return { licence: existing };
  }
  const licence: Licence = {
    id: `l_${randomId(12)}`,
    uid: user.id,
    edition: order.edition,
    ...(order.edition === "custom" ? { modules: order.modules ?? [] } : {}),
    plan: order.plan,
    major: Number(env.MAJOR_VERSION || 1),
    status: "active",
    expires: opts.expires !== undefined ? opts.expires : termEnd(order.plan, Date.now(), opts.months),
    order: order.id,
    demo: order.provider === "demo" || !!user.demo || !!order.test,
    createdAt: Date.now(),
    subscription: opts.subscription ?? null,
  };
  await put(env.KV, `licence:${licence.id}`, licence, undefined, { u: user.id, e: licence.edition, p: licence.plan, s: licence.status, d: !!licence.demo });
  const ids = (await get<string[]>(env.KV, `licences:${user.id}`)) ?? [];
  await put(env.KV, `licences:${user.id}`, [...ids, licence.id]);
  if (licence.subscription) await env.KV.put(`stripe:sub:${licence.subscription}`, licence.id);
  order.status = "paid";
  order.paidAt = Date.now();
  order.licence = licence.id;
  await saveOrder(env, order);
  if (order.promo) await consume(env, order.promo, user);
  if (order.voucher) await voucher.take(env, order.voucher, { uid: user.id, account: accountsOf(user)[0] ?? null, at: Date.now(), order: order.id }, user.email);
  // The licence an upgrade was priced against is now inside the new one.
  if (order.upgrade?.from) {
    const old = await get<Licence>(env.KV, `licence:${order.upgrade.from}`);
    if (old && old.uid === user.id) {
      old.status = "upgraded";
      await saveLicence(env.KV, old);
    }
  }
  if (PAID_BY.includes(order.provider) && order.total > 0) {
    const line = await lineFor(env, user).catch(() => null);
    await afterPaid(env, order, user, { line: line?.licence ?? null });
  }
  return { licence };
}

/** The ways to pay that take real money, and so send a receipt. */
const PAID_BY: Order["provider"][] = ["stripe", "paypal", "dodo", "transfer"];

/** Money taken: the receipt, with the licence key or the gift, to the address the buyer confirmed. Once. */
async function afterPaid(env: AppEnv, order: Order, user: User, got: { line?: string | null; giftLine?: string | null }): Promise<void> {
  if (!PAID_BY.includes(order.provider) || order.total <= 0 || order.mailed?.receipt || !order.origin) return;
  await mail.toBuyer(env, order, user, mail.receipt(env, order, user, order.origin, got), "receipt");
  await saveOrder(env, order);
}

/** A gift bought: the voucher line to hand over, and where it is taken. */
export interface Gift {
  id: string;
  line: string;
  edition: Edition;
  modules?: string;
  for: string[];
  note: string | null;
  /** Taken by whom, once it has been. */
  taken: boolean;
  /** Made by the demo checkout: shown, never takeable. */
  rehearsal: boolean;
}

const giftOut = (r: voucher.VoucherRecord): Gift => ({
  id: r.payload.id,
  line: r.line,
  edition: r.payload.edition,
  ...(r.payload.modules ? { modules: r.payload.modules } : {}),
  for: r.payload.for ?? [],
  note: r.payload.note ?? null,
  taken: r.taken.length > 0,
  rehearsal: r.by?.startsWith("rehearsal:") ?? false,
});

/**
 * A paid gift order: a signed gift voucher for the edition (100 %, the
 * edition outright), held to the person the buyer named, with their note,
 * and kept among the buyer's gifts. Idempotent, as `issue` is: an order
 * that already has its voucher returns it.
 */
async function giveGift(env: AppEnv, order: Order, user: User): Promise<Gift> {
  const had = order.gift?.voucher ? await voucher.record(env, order.gift.voucher) : null;
  if (had) return giftOut(had);
  // The demo checkout takes no money, so what it makes must be worth none: a
  // gift line that is real and signed, but past its last day before it is
  // made, which djmanzo and /redeem both refuse. A test-mode payment moves no money either.
  const rehearsal = order.provider === "demo" || !!user.demo || !!order.test;
  const from = rehearsal ? (order.test ? "A test payment, not a real gift" : "A rehearsal from the demo shop, not a real gift") : user.name ? `A gift from ${user.name}` : "A gift";
  const note = [from, order.gift?.note].filter(Boolean).join(": ").slice(0, voucher.MOST_NOTE);
  const now = Math.floor(Date.now() / 1000);
  const [made] = await voucher.make(
    env,
    { edition: order.edition, modules: order.modules, percent: 100, for: order.gift?.for ?? [], note, count: 1, prefix: "MANZO-GIFT", ...(rehearsal ? { until: now - 1 } : {}) },
    `${rehearsal ? "rehearsal" : "gift"}:${order.id}`,
    now,
  );
  order.status = "paid";
  order.paidAt = Date.now();
  order.gift = { for: order.gift?.for ?? [], note: order.gift?.note ?? null, voucher: made.payload.id };
  await saveOrder(env, order);
  const gifts = (await get<string[]>(env.KV, `gifts:${user.id}`)) ?? [];
  await put(env.KV, `gifts:${user.id}`, [...gifts, made.payload.id]);
  if (order.promo) await consume(env, order.promo, user);
  if (order.voucher) await voucher.take(env, order.voucher, { uid: user.id, account: accountsOf(user)[0] ?? null, at: Date.now(), order: order.id }, user.email);
  return giftOut(made);
}

/** The gifts an account has bought, newest first, with whether each has been taken. */
export async function giftsOf(env: AppEnv, uid: string): Promise<Gift[]> {
  const ids = (await get<string[]>(env.KV, `gifts:${uid}`)) ?? [];
  const all = await Promise.all(ids.map((id) => voucher.record(env, id)));
  return all.filter((r): r is voucher.VoucherRecord => !!r && !r.revoked).map(giftOut).reverse();
}

/**
 * The crew's grant: a licence put straight into an account, with nothing
 * to pay and nothing to redeem — for a friend, a tester, a refund made good.
 * The account is named by its id, a verified e-mail address or a sign-in
 * (`github:583231`). An order records who granted it and why.
 */
export async function grant(env: AppEnv, who: string, spec: { edition?: string; modules?: string[] | string; plan?: string; months?: number; why?: string | null }, by: string): Promise<{ order: Order; licence: Licence }> {
  const user = await findAccount(env, who);
  if (!user) fail(404, "No account by that id, e-mail address or sign-in. They need to sign in on the site once first.");
  if (!EDITIONS.includes(spec.edition as Edition) || spec.edition === "hobbyist") fail(400, `Grant one of: ${EDITIONS.filter((e) => e !== "hobbyist").join(", ")}.`);
  const plan = (spec.plan ?? "perpetual") as Plan;
  if (!(["perpetual", "lifetime", "yearly", "monthly", "trial"] as string[]).includes(plan)) fail(400, "Grant it bought once, for a lifetime, monthly, yearly or as a trial.");
  const asked = Array.isArray(spec.modules) ? spec.modules : String(spec.modules ?? "").split(",");
  const modules = spec.edition === "custom" ? modulesOf("custom", asked.map((m) => m.trim()).filter(isModule)) : undefined;
  if (spec.edition === "custom" && !modules!.length) fail(400, "A Custom grant names its modules.");
  const months = plan === "monthly" || plan === "yearly" ? Math.max(1, Math.min(120, Math.round(Number(spec.months ?? (plan === "yearly" ? 12 : 1))))) : undefined;
  const order: Order = {
    id: `o_${randomId(12)}`,
    uid: user.id,
    edition: spec.edition as Edition,
    ...(modules ? { modules } : {}),
    plan,
    currency: "USD",
    base: 0,
    regional: 0,
    discount: 0,
    total: 0,
    band: 1,
    claimedBand: 1,
    proof: { reason: "Granted by the crew." },
    provider: "grant",
    status: "pending",
    renews: false,
    createdAt: Date.now(),
    email: user.email,
    name: user.name,
    granted: { by, why: spec.why ? String(spec.why).slice(0, 280) : null },
  };
  await saveOrder(env, order);
  const out = await issue(env, order, user, months ? { months } : {});
  if (!out.licence) fail(500, "A grant makes a licence.");
  return { order, licence: out.licence };
}

/** An account by its id, a verified e-mail address, or a sign-in (`provider:sub`). */
export async function findAccount(env: AppEnv, who: string): Promise<User | null> {
  const w = String(who ?? "").trim();
  if (!w) return null;
  const direct = await get<User>(env.KV, `user:${w}`);
  if (direct) return direct;
  if (w.includes("@")) {
    const uid = await env.KV.get(`email:${w.toLowerCase()}`);
    return uid ? get<User>(env.KV, `user:${uid}`) : null;
  }
  const uid = await env.KV.get(`ident:${w}`);
  return uid ? get<User>(env.KV, `user:${uid}`) : null;
}

function needsConfirm(q: Quote, reason: string) {
  return fail(409, reason, {
    needsConfirm: true,
    band: q.band,
    total: q.total,
    display: money(q.total, q.currency),
  });
}

/**
 * Whether the price the buyer was shown stands after the proof: the band
 * they claimed was granted, or what the proof backs costs no more (a
 * student's half price does not depend on where they are).
 */
async function stands(env: AppEnv, user: User, input: QuoteInput, proof: { granted: boolean }, proved: Quote): Promise<boolean> {
  if (proof.granted) return true;
  const claimed = await quote(env, user, input);
  return proved.total <= claimed.total;
}

function realBuyer(user: User): void {
  if (user.demo) fail(403, "A demo account cannot buy a real licence — sign in with a real account.");
}

// --- Demo -------------------------------------------------------------------

/**
 * Demo mode's checkout: the same quote, the same proof and the same licence,
 * with the card's and address's countries typed in rather than read from a
 * payment. The licence is marked demo and djmanzo says so wherever it shows.
 */
export async function demoCheckout(env: AppEnv, user: User, input: QuoteInput & Proof & { acceptHigher?: boolean }) {
  if (!demoMode(env)) fail(404, "The demo checkout is off: this shop takes real payments.");
  const claimed = band(input.country);
  const proof = proven({ instrument: input.instrument, billing: input.billing }, claimed);
  if (proof.refused) fail(451, proof.reason);
  const q = await quote(env, user, input, proof.band);
  if (!(await stands(env, user, input, proof, q)) && !input.acceptHigher) needsConfirm(q, proof.reason);
  const order = await newOrder(env, user, q, claimed, { instrument: input.instrument, billing: input.billing, reason: proof.reason }, "demo", false, input.gift);
  const out = await issue(env, order, user);
  return { order, ...out, proof };
}

// --- The seven-day trial ----------------------------------------------------

/**
 * Seven days of any edition, Full included, once per account
 * (`docs/EDITIONS.md`, "The 7-day trial"). The mark is kept for good, so a
 * trial starts once whichever machine or browser it is started from.
 * Custom has no trial of its own: trying Full shows every module.
 */
export async function startTrial(env: AppEnv, user: User, edition: string) {
  if (!(NAMED as string[]).includes(edition)) fail(400, `A trial is of one edition: ${NAMED.join(", ")}.`);
  const had = await get<{ edition: Edition; at: number }>(env.KV, `trial:${user.id}`);
  if (had) fail(409, `This account has had its seven days (${EDITION_INFO[had.edition].name}, from ${new Date(had.at).toISOString().slice(0, 10)}). Any edition can be bought at any time.`);
  // As the licence service rules: a trial is for someone who has not bought djmanzo yet.
  if ((await userLicences(env, user.id)).some((l) => l.plan !== "trial" && !l.demo && l.status === "active")) fail(409, "This account has already bought djmanzo; an upgrade costs the difference.");
  await put(env.KV, `trial:${user.id}`, { edition, at: Date.now() });
  const order: Order = {
    id: `o_${randomId(12)}`,
    uid: user.id,
    edition: edition as Edition,
    plan: "trial",
    currency: "USD",
    base: 0,
    regional: 0,
    discount: 0,
    total: 0,
    band: 1,
    claimedBand: 1,
    proof: { reason: "A trial." },
    provider: "trial",
    status: "pending",
    renews: false,
    createdAt: Date.now(),
    email: user.email,
    name: user.name,
  };
  await saveOrder(env, order);
  return { order, ...(await issue(env, order, user)) };
}

// --- Nothing to pay ---------------------------------------------------------

export async function freeCheckout(env: AppEnv, user: User, input: QuoteInput) {
  const q = await quote(env, user, input);
  if (q.total !== 0) fail(402, "There is still something to pay.");
  const order = await newOrder(env, user, q, q.band, { reason: "Nothing to pay." }, "free", false, input.gift);
  return { order, ...(await issue(env, order, user)) };
}

/** A voucher, redeemed for what it grants. */
export async function redeem(env: AppEnv, user: User, code: string) {
  const p = await lookup(env, code);
  if (!p || p.kind !== "voucher" || !p.grants) fail(404, "That is not a voucher we know.");
  const q = await quote(env, user, { edition: p.grants.edition, plan: p.grants.plan as Bought, promo: p.code, country: null });
  if (!q.promo?.ok) fail(400, q.promo?.reason || "That voucher cannot be used.");
  const order = await newOrder(env, user, q, 1, { reason: "Voucher." }, "voucher", false);
  return { order, ...(await issue(env, order, user, { months: p.grants.months })) };
}

// --- Stripe -----------------------------------------------------------------

async function stripeCustomer(env: AppEnv, user: User): Promise<string> {
  const key = `stripe:customer:${user.id}`;
  const known = await env.KV.get(key);
  if (known) return known;
  const c = await stripe(env, "POST", "customers", { email: user.email ?? undefined, name: user.name, metadata: { uid: user.id } }, `cust-${user.id}`);
  await env.KV.put(key, c.id);
  return c.id;
}

async function stripeProduct(env: AppEnv, edition: Edition): Promise<string> {
  const key = `stripe:product:${edition}`;
  const known = await env.KV.get(key);
  if (known) return known;
  const p = await stripe(env, "POST", "products", { name: `djmanzo ${EDITION_INFO[edition].name}`, metadata: { edition } }, `product-${edition}`);
  await env.KV.put(key, p.id);
  return p.id;
}

export async function stripeConfirm(env: AppEnv, user: User, origin: string, input: QuoteInput & { paymentMethod: string; acceptHigher?: boolean }, client: { ip: string; ua: string } | null = null) {
  realBuyer(user);
  mail.needContact(env, user);
  if (!/^pm_[A-Za-z0-9]+$/.test(input.paymentMethod || "")) fail(400, "The card form did not finish.");
  const pm = await stripe(env, "GET", `payment_methods/${input.paymentMethod}`);
  const offered = await stripeMethods(env);
  if (!(paidOnce(input.plan) ? offered.once : offered.renewing).includes(pm.type)) fail(400, "That way to pay is not offered here: choose another.");
  // The paying instrument's country: a card's (Apple Pay and Google Pay carry one), PayPal's payer, or Austria for EPS, whose banks are all Austrian.
  const instrument: string | null = pm.card?.country ?? pm.sepa_debit?.country ?? pm.link?.country ?? pm.paypal?.country ?? (pm.type === "eps" ? "AT" : null);
  const billing: string | null = pm.billing_details?.address?.country ?? null;
  const claimed = band(input.country);
  const proof = proven({ instrument, billing }, claimed);
  if (proof.refused) fail(451, proof.reason);
  const q = await quote(env, user, { ...input, country: input.country ?? billing }, proof.band);
  if (!(await stands(env, user, input, proof, q)) && !input.acceptHigher) needsConfirm(q, proof.reason);
  if (q.total === 0) return freeCheckout(env, user, input);

  const customer = await stripeCustomer(env, user);
  // Only what renews is kept on the customer: a way to pay that works once (EPS, Klarna…) cannot be, and Stripe refuses to.
  if (!paidOnce(q.plan)) await stripe(env, "POST", `payment_methods/${input.paymentMethod}/attach`, { customer });
  const order = await newOrder(env, user, q, claimed, { instrument, billing, reason: proof.reason }, "stripe", !paidOnce(q.plan), input.gift, origin);
  order.method = methodName(pm);
  // Stripe's test mode moves no money: what it pays for is a rehearsal, whatever the card form looked like.
  if (!String(env.STRIPE_SECRET_KEY).includes("_live_")) order.test = true;
  const currency = q.currency.toLowerCase();

  if (paidOnce(q.plan)) {
    const pi = await stripe(
      env,
      "POST",
      "payment_intents",
      {
        amount: q.total,
        currency,
        customer,
        payment_method: input.paymentMethod,
        // Exactly the way the buyer chose: what the form offered is what the payment takes.
        payment_method_types: [pm.type],
        // A direct debit needs the buyer's agreement on record: given in the form, here.
        ...(pm.type === "sepa_debit" && client ? { mandate_data: { customer_acceptance: { type: "online", online: { ip_address: client.ip, user_agent: client.ua } } } } : {}),
        confirm: true,
        description: describe(q),
        // A method that leaves the page (PayPal, EPS) comes back to the shop, which finishes it (`Pricing.svelte`).
        return_url: `${origin}/pricing?order=${order.id}#checkout`,
        metadata: { order: order.id, uid: user.id },
      },
      `pi-${order.id}`,
    );
    order.providerRef = pi.id;
    await saveOrder(env, order);
    if (pi.status === "succeeded") return { order, ...(await issue(env, order, user)), proof };
    if (pi.status === "requires_action") return { order, clientSecret: pi.client_secret, requiresAction: true, proof };
    if (pi.status === "processing") return { order: await underway(env, order, user), processing: true, proof };
    order.status = "failed";
    await saveOrder(env, order);
    fail(402, "The payment did not go through.");
  }

  let coupon: string | undefined;
  if (q.discount > 0) {
    const c = await stripe(env, "POST", "coupons", { amount_off: q.discount, currency, duration: "once", name: q.promo?.code }, `coupon-${order.id}`);
    coupon = c.id;
  }
  const sub = await stripe(
    env,
    "POST",
    "subscriptions",
    {
      customer,
      default_payment_method: input.paymentMethod,
      payment_behavior: "allow_incomplete",
      payment_settings: { payment_method_types: [pm.type], save_default_payment_method: "on_subscription" },
      items: [{ price_data: { currency, product: await stripeProduct(env, q.edition), unit_amount: q.regional, recurring: { interval: q.plan === "yearly" ? "year" : "month" } } }],
      ...(coupon ? { discounts: [{ coupon }] } : {}),
      metadata: { order: order.id, uid: user.id },
      expand: ["latest_invoice.payment_intent"],
    },
    `sub-${order.id}`,
  );
  order.providerRef = sub.id;
  await saveOrder(env, order);
  if (sub.status === "active" || sub.status === "trialing") {
    return { order, ...(await issue(env, order, user, { expires: sub.current_period_end * 1000 + 3 * 86400_000, subscription: sub.id })), proof };
  }
  const pi = sub.latest_invoice?.payment_intent;
  if (pi?.status === "requires_action") return { order, clientSecret: pi.client_secret, requiresAction: true, proof };
  if (pi?.status === "processing") return { order: await underway(env, order, user), processing: true, proof };
  order.status = "failed";
  await saveOrder(env, order);
  fail(402, "The payment did not go through.");
}

/** How a payment method is called by the person who used it: "Visa …4242", "Apple Pay", "SEPA Direct Debit". */
export function methodName(pm: Record<string, any>): string {
  const wallet = pm.card?.wallet?.type as string | undefined;
  if (wallet) return ({ apple_pay: "Apple Pay", google_pay: "Google Pay", link: "Link", samsung_pay: "Samsung Pay" } as Record<string, string>)[wallet] ?? wallet;
  if (pm.type === "card" && pm.card) return `${String(pm.card.brand ?? "card").replace(/^\w/, (c: string) => c.toUpperCase())} …${pm.card.last4 ?? ""}`.trim();
  const NAMES: Record<string, string> = { sepa_debit: "SEPA Direct Debit", eps: "EPS", paypal: "PayPal", link: "Link", klarna: "Klarna", ideal: "iDEAL", bancontact: "Bancontact", p24: "Przelewy24", twint: "TWINT", revolut_pay: "Revolut Pay", amazon_pay: "Amazon Pay" };
  return NAMES[pm.type] ?? String(pm.type ?? "card");
}

/** A payment the bank is still clearing: the order waits, and the buyer is told what that means. */
async function underway(env: AppEnv, order: Order, user: User): Promise<Order> {
  order.status = "pending";
  if (order.origin && !order.mailed?.processing) await mail.toBuyer(env, order, user, mail.processing(env, order, user, order.origin), "processing");
  await saveOrder(env, order);
  return order;
}

/** After 3-D Secure: ask Stripe how it ended. */
export async function stripeFinalize(env: AppEnv, user: User, orderId: string) {
  const order = await get<Order>(env.KV, `order:${orderId}`);
  if (!order || order.uid !== user.id || order.provider !== "stripe" || !order.providerRef) fail(404, "No such order.");
  if (paidOnce(order.plan)) {
    const pi = await stripe(env, "GET", `payment_intents/${order.providerRef}`);
    if (pi.status === "processing") return { order: await underway(env, order, user), processing: true };
    if (pi.status !== "succeeded") fail(402, "The payment has not gone through.");
    return { order, ...(await issue(env, order, user)) };
  }
  const sub = await stripe(env, "GET", `subscriptions/${order.providerRef}`, { expand: ["latest_invoice.payment_intent"] });
  if (sub.latest_invoice?.payment_intent?.status === "processing") return { order: await underway(env, order, user), processing: true };
  if (sub.status !== "active" && sub.status !== "trialing") fail(402, "The payment has not gone through.");
  return { order, ...(await issue(env, order, user, { expires: sub.current_period_end * 1000 + 3 * 86400_000, subscription: sub.id })) };
}

/** Stripe telling us something happened: a renewal, a cancellation, a refund, a payment the browser never reported. */
export async function stripeWebhook(env: AppEnv, req: Request): Promise<Response> {
  if (!env.STRIPE_WEBHOOK_SECRET) fail(503, "No webhook secret is set.");
  const payload = await req.text();
  if (!(await verifyWebhook(env.STRIPE_WEBHOOK_SECRET, req.headers.get("stripe-signature"), payload))) fail(400, "Bad signature.");
  const event = JSON.parse(payload) as { type: string; data: { object: Record<string, any> } };
  const o = event.data.object;
  const licenceFor = async (sub: string | undefined) => {
    const lid = sub ? await env.KV.get(`stripe:sub:${sub}`) : null;
    return lid ? get<Licence>(env.KV, `licence:${lid}`) : null;
  };
  if (event.type === "invoice.paid") {
    const licence = await licenceFor(o.subscription);
    const end = o.lines?.data?.[0]?.period?.end;
    // The first payment of a subscription that the bank cleared later: its licence now.
    if (!licence && o.subscription) {
      const sub = await stripe(env, "GET", `subscriptions/${o.subscription}`).catch(() => null);
      const order = sub?.metadata?.order ? await get<Order>(env.KV, `order:${sub.metadata.order}`) : null;
      const user = order && (await get<User>(env.KV, `user:${order.uid}`));
      if (sub && order && user && !order.licence && !order.gift?.voucher) {
        order.origin ??= new URL(req.url).origin;
        await issue(env, order, user, { expires: (end ?? sub.current_period_end) * 1000 + 3 * 86400_000, subscription: sub.id });
      }
    }
    if (licence && end) {
      licence.expires = Math.max(licence.expires ?? 0, end * 1000 + 3 * 86400_000);
      licence.status = "active";
      await saveLicence(env.KV, licence);
    }
  } else if (event.type === "customer.subscription.deleted") {
    const licence = await licenceFor(o.id);
    if (licence) {
      // It runs to the end of what was paid for, then stops.
      licence.status = "cancelled";
      await saveLicence(env.KV, licence);
    }
  } else if (event.type === "payment_intent.succeeded" && o.metadata?.order) {
    const order = await get<Order>(env.KV, `order:${o.metadata.order}`);
    const user = order && (await get<User>(env.KV, `user:${order.uid}`));
    if (order && user && paidOnce(order.plan) && !order.licence && !order.gift?.voucher) {
      order.origin ??= new URL(req.url).origin;
      await issue(env, order, user);
    }
  } else if (event.type === "payment_intent.payment_failed" && o.metadata?.order) {
    const order = await get<Order>(env.KV, `order:${o.metadata.order}`);
    if (order && order.status === "pending") {
      order.status = "failed";
      await saveOrder(env, order);
    }
  } else if (event.type === "charge.refunded" && o.payment_intent) {
    // Find the order by the payment intent through its metadata.
    const pi = await stripe(env, "GET", `payment_intents/${o.payment_intent}`).catch(() => null);
    const order = pi?.metadata?.order ? await get<Order>(env.KV, `order:${pi.metadata.order}`) : null;
    if (order) {
      order.status = "refunded";
      await saveOrder(env, order);
      const licence = order.licence ? await get<Licence>(env.KV, `licence:${order.licence}`) : null;
      if (licence) {
        licence.status = "revoked";
        await saveLicence(env.KV, licence);
      }
    }
  }
  return new Response("ok");
}

// --- PayPal -----------------------------------------------------------------

/**
 * PayPal sells every plan as a prepaid term that does not renew: a month, a
 * year, or the version for ever. Renewing through PayPal needs plans made in
 * its dashboard ahead of time; a prepaid term needs nothing and is honest
 * about what it is.
 */
export async function paypalCreate(env: AppEnv, user: User, input: QuoteInput, origin: string | null = null) {
  realBuyer(user);
  mail.needContact(env, user);
  const q = await quote(env, user, input);
  if (q.total === 0) fail(400, "Nothing to pay — use the free checkout.");
  const order = await newOrder(env, user, q, q.band, { reason: "Waiting for PayPal." }, "paypal", false, input.gift, origin);
  order.method = "PayPal";
  const pp = await paypal(
    env,
    "POST",
    "/v2/checkout/orders",
    {
      intent: "AUTHORIZE",
      purchase_units: [{ reference_id: order.id, description: describe(q), amount: { currency_code: q.currency, value: (q.total / 100).toFixed(2) } }],
    },
    `create-${order.id}`,
  );
  order.providerRef = pp.id;
  await saveOrder(env, order);
  return { order: order.id, paypalOrder: pp.id };
}

export async function paypalCapture(env: AppEnv, user: User, orderId: string, acceptHigher = false) {
  const order = await get<Order>(env.KV, `order:${orderId}`);
  if (!order || order.uid !== user.id || order.provider !== "paypal" || !order.providerRef) fail(404, "No such order.");
  if (order.licence || order.gift?.voucher) return { order, ...(await issue(env, order, user)) };
  const auth = await paypal(env, "POST", `/v2/checkout/orders/${order.providerRef}/authorize`, {}, `auth-${order.id}`);
  const authorization = auth.purchase_units?.[0]?.payments?.authorizations?.[0];
  // PayPal vouches for the account's country; the billing country is the card's or the address PayPal holds.
  const instrument: string | null = auth.payment_source?.card?.bin_details?.issuing_country_code ?? auth.payer?.address?.country_code ?? null;
  const billing: string | null =
    auth.payment_source?.card?.billing_address?.country_code ??
    auth.payment_source?.paypal?.address?.country_code ??
    auth.purchase_units?.[0]?.shipping?.address?.country_code ??
    auth.payer?.address?.country_code ??
    null;
  const proof = proven({ instrument, billing }, order.claimedBand);
  const proved = proof.refused
    ? null
    : await quote(env, user, { edition: order.edition, plan: order.plan as Bought, modules: order.modules, promo: order.promo, voucher: order.voucher ? ((await voucher.record(env, order.voucher))?.line ?? null) : null, country: instrument }, proof.band);
  const holds = proof.granted || (proved !== null && proved.total <= order.total);
  if (proof.refused || (!holds && !acceptHigher)) {
    if (authorization?.id) await paypal(env, "POST", `/v2/payments/authorizations/${authorization.id}/void`).catch(() => null);
    order.status = "cancelled";
    order.proof = { instrument, billing, reason: proof.reason };
    await saveOrder(env, order);
    if (proof.refused || !proved) fail(451, proof.reason);
    needsConfirm(proved, `${proof.reason} Nothing was taken — start again at ${money(proved.total, proved.currency)}.`);
  }
  const cap = await paypal(env, "POST", `/v2/payments/authorizations/${authorization.id}/capture`, {}, `cap-${order.id}`);
  if (cap.status !== "COMPLETED" && cap.status !== "PENDING") fail(402, "PayPal did not complete the payment.");
  order.proof = { instrument, billing, reason: proof.reason };
  // PayPal's sandbox (the default) moves no money, and takes any sandbox buyer's account: what it pays for is a rehearsal.
  if (env.PAYPAL_ENV !== "live") order.test = true;
  return { order, ...(await issue(env, order, user)), proof };
}

// --- Dodo Payments ----------------------------------------------------------

/**
 * Dodo Payments, beside Stripe (`worker/dodo.ts`): the buyer pays on Dodo's
 * own page and comes back to `/pricing`. Every plan is a prepaid term that
 * does not renew, as with PayPal. The price is the quote's, laid on the
 * currency's pay-what-you-want product, so it cannot be changed on Dodo's
 * page; Dodo, as merchant of record, may add tax there.
 *
 * Dodo takes the money before the card's country can be read, so the
 * regional price is proven afterwards: a payment whose card and billing
 * address do not back it is given back in full, and the buyer told the
 * price they do back.
 */
export async function dodoCreate(env: AppEnv, user: User, input: QuoteInput, origin: string) {
  realBuyer(user);
  if (!dodoPay.ready(env)) fail(404, "Dodo Payments is not offered.");
  mail.needContact(env, user);
  const q = await quote(env, user, input);
  if (q.total === 0) fail(400, "Nothing to pay — use the free checkout.");
  const product = dodoPay.productFor(env, q.currency);
  if (!product) fail(400, `Dodo Payments takes ${dodoPay.currencies(env).join(" and ")} here; this price is in ${q.currency}. Pay by card instead.`);
  const order = await newOrder(env, user, q, q.band, { reason: "Waiting for Dodo Payments." }, "dodo", false, input.gift, origin);
  order.method = "Dodo Payments";
  const session = await dodoPay
    .dodo<{ session_id: string; checkout_url: string | null }>(
      env,
      "POST",
      "/checkouts",
    {
      product_cart: [{ product_id: product, quantity: 1, amount: q.total }],
      customer: { email: order.email, name: user.name || String(order.email).split("@")[0] },
      ...(q.country ? { billing_address: { country: q.country } } : {}),
      metadata: { order: order.id, uid: user.id },
      return_url: `${origin}/pricing?order=${encodeURIComponent(order.id)}&via=dodo`,
      cancel_url: `${origin}/pricing?order=${encodeURIComponent(order.id)}&via=dodo&status=cancelled`,
    },
    `checkout-${order.id}`,
    )
    .catch(async (e: unknown) => {
      // No checkout was opened, so nothing can be paid on this order: it is called off, not left waiting.
      order.status = "cancelled";
      await saveOrder(env, order);
      throw e;
    });
  if (!session.session_id || !session.checkout_url) {
    order.status = "cancelled";
    await saveOrder(env, order);
    fail(502, "Dodo Payments did not open a checkout.");
  }
  order.providerRef = session.session_id;
  await saveOrder(env, order);
  return { order: order.id, url: session.checkout_url };
}

/** A payment Dodo reports, as far as this order needs it. */
interface DodoPayment {
  payment_id: string;
  status: string | null;
  total_amount: number;
  currency: string;
  metadata?: Record<string, unknown> | null;
  checkout_session_id?: string | null;
  card_issuing_country?: string | null;
  billing?: { country?: string | null } | null;
  card_network?: string | null;
  card_last_four?: string | null;
  payment_method?: string | null;
  refund_status?: string | null;
}

/** The buyer is back from Dodo's page (or asks again): finish the order from what Dodo says of the payment. */
export async function dodoFinish(env: AppEnv, user: User, orderId: string, paymentId: string | null) {
  const order = await get<Order>(env.KV, `order:${orderId}`);
  if (!order || order.uid !== user.id || order.provider !== "dodo") fail(404, "No such order.");
  if (order.licence || order.gift?.voucher) return { order, ...(await issue(env, order, user)) };
  let pid = paymentId && /^[A-Za-z0-9_-]{4,80}$/.test(paymentId) ? paymentId : null;
  if (!pid && order.providerRef) {
    const s = await dodoPay.dodo<{ payment_id?: string | null }>(env, "GET", `/checkouts/${encodeURIComponent(order.providerRef)}`);
    pid = s.payment_id ?? null;
  }
  // Nothing paid yet: the order stays open, since Dodo's page takes payment for a day and its webhook finishes the order then.
  if (!pid) fail(402, "Nothing was paid at Dodo Payments.");
  const payment = await dodoPay.dodo<DodoPayment>(env, "GET", `/payments/${encodeURIComponent(pid)}`);
  return settleDodo(env, order, user, payment);
}

/** One payment, read from Dodo, held against its order: the licence, waiting, a refusal, or the money given back. */
async function settleDodo(env: AppEnv, order: Order, user: User, payment: DodoPayment) {
  // Only this order's own payment finishes it: the session it opened, the order it names.
  if (payment.metadata?.order !== order.id || (order.providerRef && payment.checkout_session_id && payment.checkout_session_id !== order.providerRef)) fail(409, "That payment is not this order's.");
  if (payment.currency === order.currency && payment.total_amount < order.total) fail(409, "That payment is for less than the order.");
  if (payment.status === "processing") return { order: await underway(env, order, user), processing: true };
  if (payment.status?.startsWith("requires_")) return { order, processing: true };
  if (payment.status !== "succeeded") {
    if (order.status === "pending") {
      order.status = "failed";
      await saveOrder(env, order);
    }
    fail(402, "Dodo Payments did not take the payment.");
  }
  if (order.licence || order.gift?.voucher) return { order, ...(await issue(env, order, user)) };
  const instrument = payment.card_issuing_country ? payment.card_issuing_country.toUpperCase() : null;
  const billing = payment.billing?.country ? payment.billing.country.toUpperCase() : null;
  const proof = proven({ instrument, billing }, order.claimedBand);
  const proved = proof.refused
    ? null
    : await quote(env, user, { edition: order.edition, plan: order.plan as Bought, modules: order.modules, promo: order.promo, voucher: order.voucher ? ((await voucher.record(env, order.voucher))?.line ?? null) : null, country: instrument ?? billing }, proof.band);
  const holds = proof.granted || (proved !== null && proved.total <= order.total);
  order.proof = { instrument, billing, reason: proof.reason };
  if (proof.refused || !holds) {
    // Given back in full; if Dodo will not, the order stays waiting, for the crew to give it back by hand.
    const back = await dodoPay.dodo(env, "POST", "/refunds", { payment_id: payment.payment_id, reason: `Regional price not backed: ${proof.reason}`.slice(0, 3000) }, `refund-${order.id}`).then(
      () => true,
      () => false,
    );
    if (back) order.status = "refunded";
    await saveOrder(env, order);
    const given = back ? "The payment is being given back in full" : "The payment will be given back in full by the crew";
    if (proof.refused || !proved) fail(451, `${proof.reason} ${given}.`);
    needsConfirm(proved, `${proof.reason} ${given} — start again at ${money(proved.total, proved.currency)}.`);
  }
  if (payment.card_network && payment.card_last_four) order.method = `${payment.card_network[0].toUpperCase()}${payment.card_network.slice(1).toLowerCase()} …${payment.card_last_four} (Dodo Payments)`;
  if (dodoPay.mode(env) === "test") order.test = true;
  return { order, ...(await issue(env, order, user)), proof };
}

/**
 * Dodo's webhook: a payment the buyer never came back from is finished here,
 * a failed one marked, and a refund takes the licence (or the gift) back.
 * Each delivery is read once (`webhook-id`); the payment itself is always
 * asked of Dodo rather than taken from the message.
 */
export async function dodoWebhook(env: AppEnv, req: Request): Promise<Response> {
  if (!env.DODO_WEBHOOK_SECRET) fail(503, "No Dodo webhook secret is set.");
  const payload = await req.text();
  if (!(await dodoPay.verifyWebhook(env.DODO_WEBHOOK_SECRET, req.headers, payload))) fail(400, "Bad signature.");
  const hook = `dodo:hook:${req.headers.get("webhook-id")}`;
  if (await env.KV.get(hook)) return new Response("ok");
  const event = JSON.parse(payload) as { type?: string; data?: Record<string, any> };
  const pid = typeof event.data?.payment_id === "string" ? event.data.payment_id : null;
  if (pid && /^(payment|refund)\./.test(event.type ?? "")) {
    const payment = await dodoPay.dodo<DodoPayment>(env, "GET", `/payments/${encodeURIComponent(pid)}`);
    const oid = typeof payment.metadata?.order === "string" ? payment.metadata.order : null;
    const order = oid ? await get<Order>(env.KV, `order:${oid}`) : null;
    const user = order && (await get<User>(env.KV, `user:${order.uid}`));
    if (order && user && order.provider === "dodo") {
      order.origin ??= new URL(req.url).origin;
      // Whatever the browser last said (failed, or left before paying), money taken is a purchase; only a refund ends it.
      if (event.type === "payment.succeeded" && !order.licence && !order.gift?.voucher && order.status !== "paid" && order.status !== "refunded") {
        await settleDodo(env, order, user, payment).catch(() => null);
      } else if ((event.type === "payment.failed" || event.type === "payment.cancelled") && order.status === "pending") {
        order.status = "failed";
        await saveOrder(env, order);
      } else if (event.type === "refund.succeeded" && order.status !== "refunded") {
        order.status = "refunded";
        await saveOrder(env, order);
        const licence = order.licence ? await get<Licence>(env.KV, `licence:${order.licence}`) : null;
        if (licence) {
          licence.status = "revoked";
          await saveLicence(env.KV, licence);
        }
        const gift = order.gift?.voucher ? await voucher.record(env, order.gift.voucher) : null;
        if (gift && !gift.taken.length) {
          gift.revoked = true;
          await voucher.save(env, gift);
        }
      }
    }
  }
  await env.KV.put(hook, "1", { expirationTtl: 3 * 86400 });
  return new Response("ok");
}

// --- Bank transfer ----------------------------------------------------------

/**
 * For a buyer with no card PayPal will take — common across the Caribbean.
 * The order waits; the owner marks it paid in Backstage after reading the
 * transfer, whose sending bank's country is the proof.
 */
export async function transferCheckout(env: AppEnv, user: User, input: QuoteInput & { billing?: string }, origin: string | null = null) {
  realBuyer(user);
  if (!env.BANK_TRANSFER_DETAILS) fail(404, "Bank transfer is not offered.");
  const to = mail.needContact(env, user);
  const q = await quote(env, user, input);
  const order = await newOrder(env, user, q, q.band, { billing: input.billing ?? null, reason: "Proven by the sending bank, checked by hand." }, "transfer", false, input.gift, origin);
  const mailed = origin ? await mail.toBuyer(env, order, user, mail.waiting(env, order, user, origin, env.BANK_TRANSFER_DETAILS), "waiting") : false;
  await saveOrder(env, order);
  return { order, instructions: env.BANK_TRANSFER_DETAILS, reference: order.id, display: money(q.total, q.currency), mailedTo: mailed ? to : null };
}

export async function markPaid(env: AppEnv, orderId: string, bankCountry: string | null, origin: string | null = null) {
  const order = await get<Order>(env.KV, `order:${orderId}`);
  if (!order) fail(404, "No such order.");
  if (origin) order.origin ??= origin;
  const user = await get<User>(env.KV, `user:${order.uid}`);
  if (!user) fail(404, "The buyer's account is gone.");
  const proof = proven({ instrument: bankCountry, billing: order.proof.billing ?? bankCountry }, order.claimedBand);
  order.proof = { ...order.proof, instrument: bankCountry, reason: proof.reason };
  return { ...(await issue(env, order, user)), proof };
}

/** The crew calls off an order nobody will pay: a bank transfer that never came, a card payment left half-done. */
export async function cancelOrder(env: AppEnv, orderId: string): Promise<Order> {
  const order = await get<Order>(env.KV, `order:${orderId}`);
  if (!order) fail(404, "No such order.");
  if (order.status !== "pending") fail(409, `This order is ${order.status}; only a waiting one can be called off.`);
  if (order.provider === "stripe" && order.providerRef?.startsWith("pi_")) await stripe(env, "POST", `payment_intents/${order.providerRef}/cancel`).catch(() => null);
  order.status = "cancelled";
  await saveOrder(env, order);
  return order;
}

export { inForce };
