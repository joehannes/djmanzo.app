/**
 * Outreach: the crew writing to people from Backstage, with a gift in hand.
 *
 * One campaign is one letter. A writer drafts it -- any of the AIs in
 * `worker/writers.ts`, or several side by side (`compare`) -- the crew edits
 * it, and it goes to a pasted list of contacts, each addressed by name,
 * each with vouchers minted for that person alone at the moment the letter
 * is sent.
 *
 * Three things are deliberate.
 *
 * The voucher is held to the address it is sent to (`for`), so a line
 * forwarded to a friend does not work for the friend: it is a gift to a
 * person, not a code on the internet. It is minted *at send*, not when the
 * campaign is written, so its clock starts when it reaches them.
 *
 * Nothing is sent twice. A contact is unique per campaign in the schema, and
 * sending walks only the ones still queued, so pressing send again after a
 * failure picks up where it stopped instead of writing to everyone again.
 *
 * The letters as each person read them are not kept -- only who was
 * written to, when, and what they were given, which is what the crew has
 * to answer for later. Replies are kept, because they are the point of
 * writing. Every writer's draft is kept too, used or not, failed or not
 * (`outreach_draft`), so which writers and models do well can be counted,
 * and a campaign's writer is the one whose draft the crew chose.
 */

import { z } from "zod";
import { domainOf, isFreeMail } from "../shared/freemail";
import type { AppEnv } from "./env";
import { fail } from "./http";
import { OverBudget } from "./model";
import { send as sendMail, mailOn } from "./mail";
import * as openrouter from "./openrouter";
import { list as kvList } from "./store";
import { make as makeVouchers, record as voucherRecord, type meta } from "./voucher";
import { askJson, plainly, provider, writerOf, writers, type WriterId } from "./writers";

export { jsonOut, writers } from "./writers";

/**
 * What each person a campaign writes to is given: signed lines held to their
 * address (`lines`), one code they may take `gift_most` times (`code`), one
 * code shared by everyone written to at their domain (`domain`; never for a
 * free-mail domain, whose people get their own), or nothing (`none`).
 */
export type GiftMode = "lines" | "code" | "domain" | "none";
export const GIFT_MODES: readonly GiftMode[] = ["lines", "code", "domain", "none"];

/** Who drafts: one of the writers of `worker/writers.ts`. */
export type Writer = WriterId;

export interface Campaign {
  id: string;
  name: string;
  subject: string;
  body: string;
  edition: string;
  modules: string | null;
  percent: number;
  per_contact: number;
  valid_days: number;
  created: number;
  by: string;
  gift_mode: GiftMode;
  /** How many times each code may be taken (`code`, `domain`). */
  gift_most: number;
  /** 1: a friend may take a person's code by naming them (`shared/giftlist.ts`). */
  gift_pass_on: number;
  /**
   * Who drafted the letter, as `writer:model` (`openrouter:<model>`), taken
   * on the server from the draft the crew chose (`outreach_draft`); empty
   * when the letter was written by hand.
   */
  writer: string;
}

export interface Contact {
  id: string;
  campaign: string;
  email: string;
  name: string;
  status: "queued" | "sent" | "failed";
  vouchers: string;
  /** The code they were given, when the campaign gives codes. */
  code: string | null;
  sent: number | null;
  error: string | null;
}

export interface Reply {
  id: string;
  campaign: string | null;
  email: string;
  subject: string;
  body: string;
  at: number;
  seen: number;
  /** When the crew answered from Backstage, what, and who. */
  answered: number | null;
  answer: string | null;
  answered_by: string | null;
  /** The writer of the draft that answer was made from, as `writer:model`, when it was. */
  answer_writer?: string | null;
}

/** One writer's draft, kept whether it was used or not (`migrations/0007_outreach_drafts.sql`). */
export interface Draft {
  id: string;
  kind: "letter" | "answer";
  campaign: string | null;
  reply: string | null;
  writer: string;
  model: string;
  about: string;
  tone: string;
  subject: string;
  body: string;
  ms: number;
  error: string | null;
  chosen: number;
  at: number;
}

/** The database, or a plain answer that this site has none set up. */
function db(env: AppEnv): D1Database {
  if (!env.DB) fail(503, "Outreach is not set up on this site yet.");
  return env.DB!;
}

const now = () => Math.floor(Date.now() / 1000);
const id = (p: string) => `${p}_${crypto.randomUUID().replace(/-/g, "").slice(0, 16)}`;

/** The longest a letter may be, so a runaway draft cannot be mailed to a list. */
export const MOST_BODY = 8000;
export const MOST_CONTACTS = 500;

/**
 * Read a pasted address book.
 *
 * People paste what they have: one address a line, "Name <a@b.c>", a CSV of
 * name and address, or a comma-separated run of addresses. All four are read
 * the same way, and anything without an @ in it is dropped rather than
 * guessed at.
 */
export function readContacts(text: string): { email: string; name: string }[] {
  const out = new Map<string, string>();
  for (const raw of String(text ?? "").split(/[\n\r]+/)) {
    const line = raw.trim();
    if (!line) continue;
    // "Name <address>", one or many on the line.
    const angled = [...line.matchAll(/([^<,;]*)<\s*([^>\s]+@[^>\s]+)\s*>/g)];
    if (angled.length) {
      for (const m of angled) {
        const email = m[2].trim().toLowerCase();
        const name = m[1].replace(/^[\s,;"']+|[\s,;"']+$/g, "");
        if (email.includes("@")) out.set(email, name || out.get(email) || "");
      }
      continue;
    }
    // "name, address" or "address, name" or a run of bare addresses.
    const parts = line.split(/[,;\t]+/).map((p) => p.trim()).filter(Boolean);
    const mails = parts.filter((p) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(p));
    const words = parts.filter((p) => !mails.includes(p));
    if (mails.length === 1) {
      out.set(mails[0].toLowerCase(), words.join(" ").replace(/^["']|["']$/g, ""));
    } else {
      for (const m of mails) if (!out.has(m.toLowerCase())) out.set(m.toLowerCase(), "");
    }
  }
  return [...out].map(([email, name]) => ({ email, name })).slice(0, MOST_CONTACTS);
}

/**
 * Fill a letter in for one person.
 *
 * `{name}` is who it is to, falling back to the part of the address before
 * the @ when they pasted no name, because "Dear ," is worse than "Dear sam".
 * `{vouchers}` is where the lines go; a letter that forgets to ask for them
 * gets them at the end rather than silently giving nothing away.
 */
export function fillIn(body: string, who: { email: string; name: string }, lines: string[], gift: { code?: string | null; link?: string | null } = {}): string {
  const name = who.name?.trim() || who.email.split("@")[0];
  let out = String(body).replaceAll("{name}", name).replaceAll("{email}", who.email);
  // A letter that places the code or its link itself has said what the gift is; the block is not added on top.
  const placed = (!!gift.code && out.includes("{code}")) || (!!gift.link && out.includes("{link}"));
  out = out.replaceAll("{code}", gift.code ?? "").replaceAll("{link}", gift.link ?? "");
  const block = lines.join("\n");
  if (out.includes("{vouchers}")) out = out.replaceAll("{vouchers}", block);
  else if (lines.length && !placed) out = `${out.trimEnd()}\n\n${block}`;
  return out;
}

/**
 * The lines that print a code in a letter: the code, where to take it, and
 * what it allows, in words the person can act on. Pure, for the tests.
 */
export function codeBlock(c: Pick<Campaign, "gift_most" | "gift_pass_on">, email: string, code: string, link: string, sharedDomain: string | null): string[] {
  const out = [`Your gift code: ${code}`, `Take it here: ${link}`];
  if (sharedDomain) out.push(`Everyone at ${sharedDomain} can take it with their ${sharedDomain} address: ${c.gift_most} ${c.gift_most === 1 ? "time" : "times"} in all.`);
  else if (c.gift_most > 1) out.push(`It can be taken ${c.gift_most} times.`);
  if (c.gift_pass_on) out.push(`Pass it on if you like: whoever takes it names ${sharedDomain ? `${sharedDomain}, or the address it was sent to,` : `you (${email})`} as the one who gave it.`);
  return out;
}

// --- Who writes ------------------------------------------------------------------------

/** What a writer is asked for: the writer and model, and this site's address (OpenRouter shows it the owner). */
interface Ask {
  writer?: string | null;
  model?: string | null;
  origin?: string;
  /** For OpenRouter, how many free models may be tried: fewer when several writers are asked at once. */
  tries?: number;
}

/**
 * One answer from the writer asked for (else the site's preferred one), as
 * a JSON object with the fields `want` names, and who wrote it beside it:
 * the writer's id, the model that answered, and both as `writer:model`.
 */
async function write(env: AppEnv, ask: Ask, system: string, said: string, want: ("subject" | "body")[]): Promise<{ out: Record<string, string>; writer: WriterId; model: string; by: string }> {
  const id = (String(ask.writer ?? "").trim() || writers(env).preferred) as WriterId | null;
  if (!id) fail(400, `No writer is set up: set an OpenRouter key (free at ${openrouter.KEYS_PAGE}), or another writer's key under AI writers.`);
  const w = writerOf(id);
  if (!w) fail(400, `There is no writer called ${id}.`);
  const schema = z.object(Object.fromEntries(want.map((k) => [k, z.string()])) as Record<string, z.ZodString>);
  try {
    const { value, model } = await askJson(env, w.id, schema, [{ role: "system", content: system }, { role: "user", content: said }], { model: ask.model, origin: ask.origin, tries: ask.tries, maxTokens: 1600 });
    const by = `${w.id}:${model}`;
    if (!value) fail(502, `${w.label} (${model}) did not answer with ${want.join(" and ")}. Try again, or another writer.`);
    return { out: Object.fromEntries(want.map((k) => [k, String(value[k])])), writer: w.id, model, by };
  } catch (e) {
    if (e instanceof OverBudget) fail(429, "Today's free Workers AI is used up; try another writer, or again tomorrow.");
    throw e;
  }
}

/** Keep drafts as they came, used or not, in one batch: those of a writer this site has (not a request that named none). */
async function keep(env: AppEnv, drafts: Draft[]): Promise<void> {
  const known = drafts.filter((d) => writerOf(d.writer));
  if (!known.length) return;
  await db(env).batch(
    known.map((d) =>
      db(env)
        .prepare("INSERT INTO outreach_draft (id, kind, campaign, reply, writer, model, about, tone, subject, body, ms, error, chosen, at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)")
        .bind(d.id, d.kind, d.campaign, d.reply, d.writer, d.model, d.about, d.tone, d.subject, d.body, d.ms, d.error, d.chosen, d.at),
    ),
  );
}

/** A draft as it is kept: what came back, or what went wrong, with how long it took. */
function drafted(kind: Draft["kind"], ask: Ask & { about?: string; tone?: string; reply?: string | null }, ms: number, got: { writer: string; model: string; subject?: string; body?: string } | null, error: string | null): Draft {
  const w = writerOf(ask.writer);
  return {
    id: id("draft"),
    kind,
    campaign: null,
    reply: ask.reply ?? null,
    writer: got?.writer ?? w?.id ?? String(ask.writer ?? "").slice(0, 40),
    model: got?.model ?? String(ask.model ?? "").slice(0, 160),
    about: String(ask.about ?? "").slice(0, 2000),
    tone: String(ask.tone ?? "").slice(0, 200),
    subject: got?.subject ?? "",
    body: got?.body ?? "",
    ms: Math.max(0, Math.round(ms)),
    error: error ? error.slice(0, 500) : null,
    chosen: 0,
    at: now(),
  };
}

/** What the crew asks a writer for a letter with. */
export interface LetterAsk extends Ask {
  about: string;
  tone?: string;
  body?: string;
  subject?: string;
  gift?: GiftMode | null;
}

/** The rules and the request for a letter, as every writer is given them. */
function letterPrompt(ask: LetterAsk): { rules: string; said: string } {
  const gifted = ask.gift !== "none";
  const rules = [
    "You are writing one e-mail for djmanzo, DJ and karaoke software.",
    "It goes to many people, each addressed by name, so write {name} exactly where the name belongs.",
    gifted ? "Write {vouchers} on its own line where the gift should be printed: the site prints each person's gift code and where to take it there." : "There is no gift in this letter; do not promise one.",
    "Plain text only: no markdown, no headings, no links other than djmanzo.app.",
    "Do not invent features. Do not promise anything about dates or prices.",
    "Keep it short: a greeting, why you are writing, the gift, one line about what to do with it, a sign-off.",
    "Answer as JSON only, nothing before or after it: {\"subject\": \"...\", \"body\": \"...\"}.",
  ].join(" ");
  const said = [
    ask.body ? `Work on this draft rather than starting again:\nSubject: ${ask.subject ?? ""}\n\n${ask.body}` : "",
    `What it is about: ${ask.about}`,
    ask.tone ? `Tone: ${ask.tone}` : "",
  ].filter(Boolean).join("\n\n");
  return { rules, said };
}

/** A draft, and for a failed one the status this site answers with (not kept). */
type Made = Draft & { status?: number };

/** One letter from one writer, timed, ready to keep. A failure comes back as a draft with what went wrong, not as an exception. */
async function oneLetter(env: AppEnv, ask: LetterAsk): Promise<Made> {
  const t0 = Date.now();
  const { rules, said } = letterPrompt(ask);
  try {
    const { out, writer, model } = await write(env, ask, rules, said, ["subject", "body"]);
    return drafted("letter", ask, Date.now() - t0, { writer, model, subject: out.subject.slice(0, 200), body: out.body.slice(0, MOST_BODY) }, null);
  } catch (e) {
    const p = plainly(writerOf(ask.writer) ?? { label: "The writer", keysPage: openrouter.KEYS_PAGE }, e);
    return { ...drafted("letter", ask, Date.now() - t0, null, p.text), status: p.status };
  }
}

/**
 * Ask a writer for a letter, or to work on the one the crew has. The draft
 * is kept (`outreach_draft`), and its id comes back with it: a campaign
 * made from it names it, and takes its writer from what was kept.
 */
export async function draft(env: AppEnv, ask: LetterAsk): Promise<{ subject: string; body: string; by: string; draft: string; ms: number }> {
  const d = await oneLetter(env, { ...ask, writer: String(ask.writer ?? "").trim() || writers(env).preferred });
  await keep(env, [d]);
  if (d.error) fail(d.status ?? 502, d.error);
  return { subject: d.subject, body: d.body, by: `${d.writer}:${d.model}`, draft: d.id, ms: d.ms };
}

/** At most this many writers are asked at once: each is up to three fetches, and a request may make fifty. */
export const COMPARE_MOST = 4;
/** OpenRouter's free models tried per writer in a comparison (each a fetch), its free router among them. */
const COMPARE_TRIES = 3;

/**
 * The same letter, or the same answer to a reply, asked of several writers
 * at once and laid side by side. Each draft is kept, failed ones with what
 * went wrong; none is chosen until the crew uses one.
 *
 * Bounded for Workers Free's fifty subrequests: four writers at most, each
 * at most three fetches (its model list when not kept, then the answer, and
 * once more when a model refuses JSON mode), OpenRouter held to three of
 * its free models, so a comparison makes at most sixteen fetches beside the
 * one batch that keeps the drafts.
 */
export async function compare(
  env: AppEnv,
  ask: { kind?: string; reply?: string; about?: string; tone?: string; subject?: string; body?: string; gift?: GiftMode | null; hint?: string; writers?: unknown; origin?: string },
): Promise<{ drafts: Made[] }> {
  const picks = (Array.isArray(ask.writers) ? ask.writers : [])
    .map((p) => (typeof p === "string" ? { writer: p } : (p as { writer?: unknown; model?: unknown })))
    .map((p) => ({ writer: String(p?.writer ?? "").trim(), model: String(p?.model ?? "").trim() || null }))
    .filter((p, i, all) => all.findIndex((q) => q.writer === p.writer && q.model === p.model) === i);
  if (!picks.length) fail(400, "Pick the writers to compare.");
  if (picks.length > COMPARE_MOST) fail(400, `Compare at most ${COMPARE_MOST} writers at once.`);
  for (const p of picks) if (!writerOf(p.writer)) fail(400, `There is no writer called ${p.writer}.`);
  const kind = ask.kind === "answer" ? "answer" : "letter";
  if (kind === "letter" && !String(ask.about ?? "").trim()) fail(400, "Say what the letter is about.");
  const r = kind === "answer" ? await replyOf(env, String(ask.reply ?? "")) : null;
  const settled = await Promise.allSettled(
    picks.map((p) =>
      kind === "answer"
        ? oneAnswer(env, r!, { ...p, hint: ask.hint, origin: ask.origin, tries: COMPARE_TRIES })
        : oneLetter(env, { ...p, about: String(ask.about), tone: ask.tone, subject: ask.subject, body: ask.body, gift: ask.gift, origin: ask.origin, tries: COMPARE_TRIES }),
    ),
  );
  // oneLetter and oneAnswer keep a failure as a draft rather than throw; anything else that went wrong is kept the same way.
  const drafts: Made[] = settled.map((s, i) => (s.status === "fulfilled" ? s.value : drafted(kind, { ...picks[i], reply: r?.id ?? null }, 0, null, plainly({ label: picks[i].writer, keysPage: "" }, s.reason).text)));
  await keep(env, drafts);
  return { drafts };
}

/** Write a campaign down with its contacts. */
export async function create(env: AppEnv, spec: Record<string, unknown>, by: string): Promise<{ campaign: Campaign; contacts: number }> {
  const subject = String(spec.subject ?? "").trim();
  const body = String(spec.body ?? "").trim();
  if (!subject) fail(400, "The letter needs a subject.");
  if (!body) fail(400, "The letter needs something in it.");
  if (body.length > MOST_BODY) fail(400, "That letter is too long to send.");
  const people = readContacts(String(spec.contacts ?? ""));
  if (!people.length) fail(400, "No addresses were found in that list.");
  const percent = Math.min(100, Math.max(1, Math.round(Number(spec.percent ?? 100))));
  const per = Math.min(10, Math.max(1, Math.round(Number(spec.per_contact ?? 1))));
  const days = Math.min(730, Math.max(1, Math.round(Number(spec.valid_days ?? 90))));
  const mode = (GIFT_MODES as readonly string[]).includes(String(spec.gift_mode)) ? (spec.gift_mode as GiftMode) : "lines";
  const most = Math.min(1000, Math.max(1, Math.round(Number(spec.gift_most ?? 1)) || 1));
  const c: Campaign = {
    id: id("camp"),
    name: String(spec.name ?? subject).slice(0, 120),
    subject: subject.slice(0, 200),
    body,
    edition: String(spec.edition ?? "pro"),
    modules: spec.modules ? String(spec.modules) : null,
    percent,
    per_contact: per,
    valid_days: days,
    created: now(),
    by,
    gift_mode: mode,
    gift_most: most,
    gift_pass_on: spec.gift_pass_on ? 1 : 0,
    // Who drafted it is what the server kept, not what the browser says: the draft the crew chose, if any.
    writer: "",
  };
  const chosen = spec.draft ? await db(env).prepare("SELECT * FROM outreach_draft WHERE id=? AND kind='letter' AND error IS NULL").bind(String(spec.draft)).first<Draft>() : null;
  if (chosen) c.writer = `${chosen.writer}:${chosen.model}`.slice(0, 160);
  if (c.edition === "hobbyist" && mode !== "none") fail(400, "The Hobbyist edition is free for everybody; give another edition, or no gift.");
  await db(env).prepare(
    "INSERT INTO outreach_campaign (id, name, subject, body, edition, modules, percent, per_contact, valid_days, created, by, gift_mode, gift_most, gift_pass_on, writer) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
  ).bind(c.id, c.name, c.subject, c.body, c.edition, c.modules, c.percent, c.per_contact, c.valid_days, c.created, c.by, c.gift_mode, c.gift_most, c.gift_pass_on, c.writer).run();
  // One statement per contact, in one batch: a half-written list is worse than none. The chosen draft is marked in it.
  await db(env).batch([
    ...people.map((p) =>
      db(env).prepare("INSERT OR IGNORE INTO outreach_contact (id, campaign, email, name) VALUES (?,?,?,?)").bind(id("to"), c.id, p.email, p.name),
    ),
    ...(chosen ? [db(env).prepare("UPDATE outreach_draft SET chosen=1, campaign=COALESCE(campaign, ?) WHERE id=?").bind(c.id, chosen.id)] : []),
  ]);
  return { campaign: c, contacts: people.length };
}

/** What one person is given as their letter goes: the voucher ids, the code if any, the lines printed, and the code and link for `{code}` and `{link}`. */
async function giftFor(env: AppEnv, c: Campaign, to: Contact, by: string, origin: string): Promise<{ ids: string[]; code: string | null; lines: string[]; link: string | null }> {
  const base = { edition: c.edition, modules: c.modules ?? undefined, percent: c.percent, until: now() + c.valid_days * 86400, campaign: c.id };
  if (c.gift_mode === "none") return { ids: [], code: null, lines: [], link: null };
  if (c.gift_mode === "lines") {
    const made = await makeVouchers(env, { ...base, count: c.per_contact, for: [to.email], note: `${c.name} · ${to.email}` }, by);
    return { ids: made.map((v) => v.payload.id), code: null, lines: made.map((v) => v.line), link: null };
  }
  const domain = domainOf(to.email);
  const shared = c.gift_mode === "domain" && !!domain && !isFreeMail(domain) ? domain : null;
  // One code per domain and campaign: the first person there to be written to has it made; the rest are given the same.
  const kept = shared ? `outreach:domain:${c.id}:${shared}` : null;
  let rec = kept ? await env.KV.get(kept).then((id) => (id ? voucherRecord(env, id) : null)) : null;
  if (!rec) {
    const who = shared ? `*@${shared}` : to.email;
    [rec] = await makeVouchers(env, { ...base, count: 1, list: { entries: [{ who, most: c.gift_most }], most: c.gift_most, passOn: !!c.gift_pass_on }, note: `${c.name} · ${shared ?? to.email}`.slice(0, 280) }, by);
    if (kept) await env.KV.put(kept, rec.payload.id);
  }
  const code = rec.payload.id;
  const link = `${origin}/redeem?id=${encodeURIComponent(code)}`;
  return { ids: [code], code, lines: codeBlock(c, to.email, code, link, shared), link };
}

/**
 * Send what is still queued.
 *
 * Each person is given what the campaign gives, made now, so its clock
 * starts when it reaches them: their own signed lines, their own code, or
 * their domain's code. A send that fails is written down against that
 * contact and the walk carries on: one bad address does not stop a list.
 */
export async function send(env: AppEnv, campaignId: string, by: string, limit = 50, origin = "https://djmanzo.app"): Promise<{ sent: number; failed: number; left: number }> {
  if (!mailOn(env)) fail(400, "Set RESEND_API_KEY and MAIL_FROM on the Worker before sending.");
  const c = await campaign(env, campaignId);
  if (!c) fail(404, "No such campaign.");
  const rows = await db(env).prepare("SELECT * FROM outreach_contact WHERE campaign = ? AND status = 'queued' LIMIT ?").bind(campaignId, Math.min(200, limit)).all<Contact>();
  let sent = 0;
  let failed = 0;
  for (const to of rows.results ?? []) {
    try {
      // A gift made on a try that then failed to send is given again on the next, not made twice.
      const had = to.vouchers ? { ids: to.vouchers.split(",").filter(Boolean), code: to.code } : null;
      const gift = had?.ids.length ? await again(env, c, to, had, origin) : await giftFor(env, c, to, by, origin);
      await db(env).prepare("UPDATE outreach_contact SET vouchers=?, code=? WHERE id=?").bind(gift.ids.join(","), gift.code, to.id).run();
      const ok = await sendMail(env, to.email, { subject: c.subject, text: fillIn(c.body, to, gift.lines, { code: gift.code, link: gift.link }), ...(env.OUTREACH_REPLY_TO?.trim() ? { replyTo: env.OUTREACH_REPLY_TO.trim() } : {}) });
      if (!ok) throw new Error("the message was not accepted");
      await db(env).prepare("UPDATE outreach_contact SET status='sent', sent=?, error=NULL WHERE id=?").bind(now(), to.id).run();
      sent += 1;
    } catch (e) {
      failed += 1;
      await db(env).prepare("UPDATE outreach_contact SET status='failed', error=? WHERE id=?").bind(String((e as Error)?.message ?? e).slice(0, 300), to.id).run();
    }
  }
  const left = (await db(env).prepare("SELECT COUNT(*) AS n FROM outreach_contact WHERE campaign=? AND status='queued'").bind(campaignId).first<{ n: number }>())?.n ?? 0;
  return { sent, failed, left };
}

/** The gift a contact was already given, printed again for a second try. */
async function again(env: AppEnv, c: Campaign, to: Contact, had: { ids: string[]; code: string | null }, origin: string) {
  if (had.code) {
    const link = `${origin}/redeem?id=${encodeURIComponent(had.code)}`;
    const domain = domainOf(to.email);
    const shared = c.gift_mode === "domain" && !!domain && !isFreeMail(domain) ? domain : null;
    return { ids: had.ids, code: had.code, lines: codeBlock(c, to.email, had.code, link, shared), link };
  }
  const recs = await Promise.all(had.ids.map((id) => voucherRecord(env, id)));
  return { ids: had.ids, code: null, lines: recs.filter((r) => !!r).map((r) => r!.line), link: null };
}

export async function campaign(env: AppEnv, cid: string): Promise<Campaign | null> {
  return await db(env).prepare("SELECT * FROM outreach_campaign WHERE id = ?").bind(cid).first<Campaign>();
}

/** Put a queued or failed contact back in the queue, so a send can be tried again. */
export async function requeue(env: AppEnv, cid: string): Promise<number> {
  const r = await db(env).prepare("UPDATE outreach_contact SET status='queued', error=NULL WHERE campaign=? AND status='failed'").bind(cid).run();
  return r.meta?.changes ?? 0;
}

/**
 * A reply arriving from the mail route.
 *
 * It is matched to a campaign by the address it came from -- the most recent
 * one that address was written to -- so a dashboard can show a reply beside
 * the letter that drew it. An address nobody wrote to is still kept: it is a
 * person writing in, which is worth seeing.
 */
export async function reply(env: AppEnv, from: string, subject: string, body: string): Promise<Reply> {
  const email = String(from ?? "").trim().toLowerCase();
  const was = await db(env).prepare("SELECT campaign FROM outreach_contact WHERE email=? AND status='sent' ORDER BY sent DESC LIMIT 1").bind(email).first<{ campaign: string }>();
  const r: Reply = {
    id: id("re"),
    campaign: was?.campaign ?? null,
    email,
    subject: String(subject ?? "").slice(0, 300),
    body: String(body ?? "").slice(0, 20000),
    at: now(),
    seen: 0,
    answered: null,
    answer: null,
    answered_by: null,
  };
  await db(env).prepare("INSERT INTO outreach_reply (id, campaign, email, subject, body, at, seen) VALUES (?,?,?,?,?,?,0)")
    .bind(r.id, r.campaign, r.email, r.subject, r.body, r.at).run();
  return r;
}

/** What KV's voucher list says of each voucher, read in one walk: what it was taken, of what it allows. */
async function voucherStates(env: AppEnv): Promise<Map<string, ReturnType<typeof meta>>> {
  const keys = await kvList<ReturnType<typeof meta>>(env.KV, "voucher:", 20000);
  return new Map(keys.filter((k) => k.metadata).map((k) => [k.name.slice(8), k.metadata!]));
}

/** How the gifts of a set of contacts stand: codes and lines given, how often taken, of how many, passed on, withdrawn. */
export function giftState(ids: readonly string[], states: Map<string, ReturnType<typeof meta>>) {
  const out = { given: 0, taken: 0, allowed: 0, used: 0, unused: 0, passedOn: 0, withdrawn: 0 };
  for (const id of new Set(ids)) {
    const m = states.get(id);
    if (!m) continue;
    out.given += 1;
    out.taken += m.t;
    out.allowed += "a" in m && m.a ? m.a : 1;
    out.passedOn += "s" in m && m.s ? m.s : 0;
    if (m.r) out.withdrawn += 1;
    else if (m.t) out.used += 1;
    else out.unused += 1;
  }
  return out;
}

/**
 * What Backstage shows: every campaign with how its list stands (queued,
 * sent, failed, when it last went out), how its gifts stand (given, taken of
 * how many, passed on), its replies (all, and those nobody has read), and
 * the replies themselves, newest first, with what the crew answered.
 */
export async function dashboard(env: AppEnv): Promise<Record<string, unknown>> {
  const camps = (await db(env).prepare("SELECT * FROM outreach_campaign ORDER BY created DESC LIMIT 50").all<Campaign>()).results ?? [];
  const counts = (await db(env).prepare("SELECT campaign, status, COUNT(*) AS n, MAX(sent) AS last FROM outreach_contact GROUP BY campaign, status").all<{ campaign: string; status: string; n: number; last: number | null }>()).results ?? [];
  const replies = (await db(env).prepare("SELECT * FROM outreach_reply ORDER BY at DESC LIMIT 200").all<Reply>()).results ?? [];
  const heard = (await db(env).prepare("SELECT campaign, COUNT(*) AS n, SUM(CASE WHEN seen = 0 THEN 1 ELSE 0 END) AS unseen, SUM(CASE WHEN answered IS NOT NULL THEN 1 ELSE 0 END) AS answered FROM outreach_reply GROUP BY campaign").all<{ campaign: string | null; n: number; unseen: number; answered: number }>()).results ?? [];
  const given = (await db(env).prepare("SELECT campaign, vouchers FROM outreach_contact WHERE vouchers <> ''").all<{ campaign: string; vouchers: string }>()).results ?? [];
  const states = await voucherStates(env);
  const byCampaign = new Map<string, string[]>();
  for (const g of given) byCampaign.set(g.campaign, [...(byCampaign.get(g.campaign) ?? []), ...g.vouchers.split(",").filter(Boolean)]);
  const n = (cid: string, status: string) => counts.find((x) => x.campaign === cid && x.status === status)?.n ?? 0;
  const unread = heard.reduce((t, h) => t + (h.unseen ?? 0), 0);
  return {
    campaigns: camps.map((c) => {
      const gift = giftState(byCampaign.get(c.id) ?? [], states);
      const h = heard.find((x) => x.campaign === c.id);
      return {
        ...c,
        queued: n(c.id, "queued"),
        sent: n(c.id, "sent"),
        failed: n(c.id, "failed"),
        lastSent: counts.find((x) => x.campaign === c.id && x.status === "sent")?.last ?? null,
        gift,
        // The first part's figures, as the dashboard read them before.
        vouchers: { used: gift.used, left: gift.unused, withdrawn: gift.withdrawn },
        replies: { all: h?.n ?? 0, unseen: h?.unseen ?? 0, answered: h?.answered ?? 0 },
      };
    }),
    // The person's own words beside the whole message, so the inbox reads without the letter they quoted back.
    replies: replies.map((r) => ({ ...r, own: ownWords(r.body).slice(0, 4000) })),
    unread,
    mailReady: mailOn(env),
    replyTo: env.OUTREACH_REPLY_TO?.trim() || env.IMPRINT_EMAIL?.trim() || "",
    aiProvider: provider(env),
    claudeReady: !!env.ANTHROPIC_API_KEY,
    writers: writers(env),
    keysPage: openrouter.KEYS_PAGE,
  };
}

/** One campaign's contacts, each with how their gift stands. */
export async function contacts(env: AppEnv, cid: string): Promise<(Contact & { taken: number; allowed: number })[]> {
  const rows = (await db(env).prepare("SELECT * FROM outreach_contact WHERE campaign=? ORDER BY status, email LIMIT 1000").bind(cid).all<Contact>()).results ?? [];
  const states = rows.some((r) => r.vouchers) ? await voucherStates(env) : new Map();
  return rows.map((r) => {
    const g = giftState(r.vouchers.split(",").filter(Boolean), states);
    return { ...r, taken: g.taken, allowed: g.allowed };
  });
}

export async function markSeen(env: AppEnv, rid: string, seen = true): Promise<void> {
  await db(env).prepare("UPDATE outreach_reply SET seen=? WHERE id=?").bind(seen ? 1 : 0, rid).run();
}

async function replyOf(env: AppEnv, rid: string): Promise<Reply> {
  const r = await db(env).prepare("SELECT * FROM outreach_reply WHERE id=?").bind(rid).first<Reply>();
  if (!r) fail(404, "No such reply.");
  return r;
}

/** What a person wrote, without the letter they are quoting back: the lines before "On … wrote:" and the `>` lines. */
export function ownWords(body: string): string {
  const lines = String(body ?? "").split(/\r?\n/);
  const out: string[] = [];
  for (const line of lines) {
    if (/^\s*>/.test(line)) break;
    if (/^\s*(On|Am|Le|El|Il|Em|Op)\b.{4,200}(wrote|schrieb|a écrit|escribió|ha scritto|escreveu|schreef)\s*:?\s*$/i.test(line)) break;
    if (/^-{2,}\s*(Original Message|Ursprüngliche Nachricht)/i.test(line)) break;
    out.push(line);
  }
  return out.join("\n").trim() || String(body ?? "").trim();
}

/** One answer to a reply from one writer, with the letter it answers as context; timed, ready to keep. */
async function oneAnswer(env: AppEnv, r: Reply, ask: Ask & { hint?: string }): Promise<Made> {
  const t0 = Date.now();
  const kept = { ...ask, about: ask.hint ?? "", reply: r.id };
  try {
    const c = r.campaign ? await campaign(env, r.campaign) : null;
    const rules = [
      "You answer one e-mail for the crew of djmanzo, DJ and karaoke software.",
      "Plain text only, short and warm, in the language the person wrote in. No markdown.",
      "Answer what they asked. Do not invent features, dates, prices or promises; where you do not know, say the crew will find out.",
      "Sign off as the djmanzo crew.",
      "Answer as JSON only, nothing before or after it: {\"body\": \"...\"}.",
    ].join(" ");
    const said = [
      c ? `They are answering this letter we sent:\nSubject: ${c.subject}\n\n${c.body.slice(0, 3000)}` : "",
      `What they wrote (subject: ${r.subject}):\n${ownWords(r.body).slice(0, 6000)}`,
      ask.hint ? `What the crew wants to say: ${ask.hint}` : "",
    ].filter(Boolean).join("\n\n");
    const { out, writer, model } = await write(env, ask, rules, said, ["body"]);
    return drafted("answer", kept, Date.now() - t0, { writer, model, body: out.body.slice(0, MOST_BODY) }, null);
  } catch (e) {
    const p = plainly(writerOf(ask.writer) ?? { label: "The writer", keysPage: openrouter.KEYS_PAGE }, e);
    return { ...drafted("answer", kept, Date.now() - t0, null, p.text), status: p.status };
  }
}

/** Ask a writer for an answer to a reply. The draft is kept, and its id comes back: the answer sent from it names it. */
export async function draftAnswer(env: AppEnv, rid: string, ask: Ask & { hint?: string }): Promise<{ body: string; by: string; draft: string; ms: number }> {
  const r = await replyOf(env, rid);
  const d = await oneAnswer(env, r, { ...ask, writer: String(ask.writer ?? "").trim() || writers(env).preferred });
  await keep(env, [d]);
  if (d.error) fail(d.status ?? 502, d.error);
  return { body: d.body, by: `${d.writer}:${d.model}`, draft: d.id, ms: d.ms };
}

/** Send the crew's answer to a reply, and keep what was said and by whom. */
export async function answer(env: AppEnv, rid: string, a: { subject?: string; body?: string; draft?: string }, by: string): Promise<Reply> {
  if (!mailOn(env)) fail(400, "Set RESEND_API_KEY and MAIL_FROM before answering from here.");
  const r = await replyOf(env, rid);
  const body = String(a.body ?? "").trim();
  if (!body) fail(400, "The answer needs something in it.");
  if (body.length > MOST_BODY) fail(400, "That answer is too long to send.");
  const subject = String(a.subject ?? "").trim() || (/^re:/i.test(r.subject) ? r.subject : `Re: ${r.subject || "your message"}`);
  // Answered to the campaign's Reply-To too, so a second answer comes back here like the first.
  const ok = await sendMail(env, r.email, { subject: subject.slice(0, 200), text: body, ...(env.OUTREACH_REPLY_TO?.trim() ? { replyTo: env.OUTREACH_REPLY_TO.trim() } : {}) });
  if (!ok) fail(502, "The mail service did not take the answer; nothing was sent.");
  const at = now();
  // The writer is the draft's, as kept, when the answer was made from one drafted for this reply.
  const from = a.draft ? await db(env).prepare("SELECT * FROM outreach_draft WHERE id=? AND kind='answer' AND reply=? AND error IS NULL").bind(String(a.draft), rid).first<Draft>() : null;
  const writer = from ? `${from.writer}:${from.model}`.slice(0, 160) : null;
  await db(env).batch([
    db(env).prepare("UPDATE outreach_reply SET answered=?, answer=?, answered_by=?, answer_writer=?, seen=1 WHERE id=?").bind(at, body, by, writer, rid),
    ...(from ? [db(env).prepare("UPDATE outreach_draft SET chosen=1 WHERE id=?").bind(from.id)] : []),
  ]);
  return { ...r, answered: at, answer: body, answered_by: by, answer_writer: writer, seen: 1 };
}
