/**
 * Outreach: the crew writing to people from Backstage, with a gift in hand.
 *
 * One campaign is one letter. Claude drafts it on the owner's key
 * (`worker/model.ts`), the crew edits it, and it goes to a pasted list of
 * contacts -- each addressed by name, each with vouchers minted for that
 * person alone at the moment the letter is sent.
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
 * The letters themselves are not kept -- only who was written to, when, and
 * what they were given, which is what the crew has to answer for later.
 * Replies are kept, because they are the point of writing.
 */

import type { AppEnv } from "./env";
import { fail } from "./http";
import { anthropic, modelFor, openrouterJson, provider, workersJson } from "./model";
import { z } from "zod";
import { send as sendMail, mailOn } from "./mail";
import { make as makeVouchers } from "./voucher";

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
}

export interface Contact {
  id: string;
  campaign: string;
  email: string;
  name: string;
  status: "queued" | "sent" | "failed";
  vouchers: string;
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
export function fillIn(body: string, who: { email: string; name: string }, lines: string[]): string {
  const name = who.name?.trim() || who.email.split("@")[0];
  let out = String(body).replaceAll("{name}", name).replaceAll("{email}", who.email);
  const block = lines.join("\n");
  if (out.includes("{vouchers}")) out = out.replaceAll("{vouchers}", block);
  else if (lines.length) out = `${out.trimEnd()}\n\n${block}`;
  return out;
}

/** What a drafted letter has to look like, whoever wrote it. */
const LETTER = z.object({ subject: z.string(), body: z.string() });

/**
 * Ask the AI for a letter, or to work on the one the crew has.
 *
 * Whichever provider the owner has chosen answers (`AI_PROVIDER`): Claude on
 * their key, a free model through OpenRouter, or Cloudflare's Workers AI. The
 * instructions are the same for all three, and all three are held to the same
 * shape, so switching provider changes the bill and not the behaviour.
 */
export async function draft(env: AppEnv, ask: { about: string; tone?: string; body?: string; subject?: string }): Promise<{ subject: string; body: string }> {
  const who = provider(env);
  if (who === "off") fail(400, "No AI is set up. Choose a provider in Backstage, or set AI_PROVIDER on the Worker.");
  const rules = [
    "You are writing one e-mail for djmanzo, DJ and karaoke software.",
    "It goes to many people, each addressed by name, so write {name} exactly where the name belongs.",
    "Write {vouchers} on its own line where the gift lines should be printed.",
    "Plain text only: no markdown, no headings, no links other than djmanzo.app.",
    "Do not invent features. Do not promise anything about dates or prices.",
    "Keep it short: a greeting, why you are writing, the gift, one line about what to do with it, a sign-off.",
    'Answer as JSON only: {"subject": "...", "body": "..."}.',
  ].join(" ");
  const said = [
    ask.body ? `Work on this draft rather than starting again:\nSubject: ${ask.subject ?? ""}\n\n${ask.body}` : "",
    `What it is about: ${ask.about}`,
    ask.tone ? `Tone: ${ask.tone}` : "",
  ].filter(Boolean).join("\n\n");

  let got: { subject: string; body: string } | null = null;
  if (who === "claude") {
    const client = anthropic(env);
    const model = await modelFor(env, client, "BLOG_MODEL");
    const r = await client.messages.create({ model, max_tokens: 1600, system: rules, messages: [{ role: "user", content: said }] });
    const text = r.content.map((c) => (c.type === "text" ? c.text : "")).join("").trim();
    const m = text.match(/\{[\s\S]*\}/);
    if (m) {
      try {
        got = LETTER.parse(JSON.parse(m[0]));
      } catch {
        got = null;
      }
    }
  } else if (who === "openrouter") {
    got = await openrouterJson(env, LETTER, [{ role: "system", content: rules }, { role: "user", content: said }], 1600);
  } else {
    got = await workersJson(env, LETTER, [{ role: "system", content: rules }, { role: "user", content: said }], 1600);
  }
  if (!got) fail(502, "The model did not answer with a letter. Try again, or choose another model.");
  return { subject: String(got!.subject ?? "").slice(0, 200), body: String(got!.body ?? "").slice(0, MOST_BODY) };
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
  };
  await db(env).prepare(
    "INSERT INTO outreach_campaign (id, name, subject, body, edition, modules, percent, per_contact, valid_days, created, by) VALUES (?,?,?,?,?,?,?,?,?,?,?)",
  ).bind(c.id, c.name, c.subject, c.body, c.edition, c.modules, c.percent, c.per_contact, c.valid_days, c.created, c.by).run();
  // One statement per contact, in one batch: a half-written list is worse than none.
  await db(env).batch(
    people.map((p) =>
      db(env).prepare("INSERT OR IGNORE INTO outreach_contact (id, campaign, email, name) VALUES (?,?,?,?)").bind(id("to"), c.id, p.email, p.name),
    ),
  );
  return { campaign: c, contacts: people.length };
}

/**
 * Send what is still queued.
 *
 * Each person gets their own vouchers, minted now, held to their address and
 * good for the campaign's own number of days. A send that fails is written
 * down against that contact and the walk carries on: one bad address does
 * not stop a list.
 */
export async function send(env: AppEnv, campaignId: string, by: string, limit = 50): Promise<{ sent: number; failed: number; left: number }> {
  if (!mailOn(env)) fail(400, "Set RESEND_API_KEY and MAIL_FROM on the Worker before sending.");
  const c = await campaign(env, campaignId);
  if (!c) fail(404, "No such campaign.");
  const rows = await db(env).prepare("SELECT * FROM outreach_contact WHERE campaign = ? AND status = 'queued' LIMIT ?").bind(campaignId, Math.min(200, limit)).all<Contact>();
  let sent = 0;
  let failed = 0;
  for (const to of rows.results ?? []) {
    try {
      const made = await makeVouchers(
        env,
        {
          edition: c.edition,
          modules: c.modules ?? undefined,
          percent: c.percent,
          count: c.per_contact,
          for: [to.email],
          until: now() + c.valid_days * 86400,
          note: `${c.name} · ${to.email}`,
        },
        by,
      );
      const lines = made.map((v) => v.line);
      const ok = await sendMail(env, to.email, { subject: c.subject, text: fillIn(c.body, to, lines), ...(env.OUTREACH_REPLY_TO?.trim() ? { replyTo: env.OUTREACH_REPLY_TO.trim() } : {}) });
      if (!ok) throw new Error("the message was not accepted");
      await db(env).prepare("UPDATE outreach_contact SET status='sent', vouchers=?, sent=?, error=NULL WHERE id=?")
        .bind(made.map((v) => v.payload.id).join(","), now(), to.id).run();
      sent += 1;
    } catch (e) {
      failed += 1;
      await db(env).prepare("UPDATE outreach_contact SET status='failed', error=? WHERE id=?").bind(String((e as Error)?.message ?? e).slice(0, 300), to.id).run();
    }
  }
  const left = (await db(env).prepare("SELECT COUNT(*) AS n FROM outreach_contact WHERE campaign=? AND status='queued'").bind(campaignId).first<{ n: number }>())?.n ?? 0;
  return { sent, failed, left };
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
  };
  await db(env).prepare("INSERT INTO outreach_reply (id, campaign, email, subject, body, at, seen) VALUES (?,?,?,?,?,?,0)")
    .bind(r.id, r.campaign, r.email, r.subject, r.body, r.at).run();
  return r;
}

/**
 * What Backstage shows: every campaign with how its list stands, the replies
 * newest first, and each voucher's own state read from KV, where taking one
 * is recorded (`worker/voucher.ts`).
 */
export async function dashboard(env: AppEnv): Promise<Record<string, unknown>> {
  const camps = (await db(env).prepare("SELECT * FROM outreach_campaign ORDER BY created DESC LIMIT 50").all<Campaign>()).results ?? [];
  const counts = (await db(env).prepare("SELECT campaign, status, COUNT(*) AS n FROM outreach_contact GROUP BY campaign, status").all<{ campaign: string; status: string; n: number }>()).results ?? [];
  const replies = (await db(env).prepare("SELECT * FROM outreach_reply ORDER BY at DESC LIMIT 100").all<Reply>()).results ?? [];
  const given = (await db(env).prepare("SELECT campaign, vouchers FROM outreach_contact WHERE vouchers <> ''").all<{ campaign: string; vouchers: string }>()).results ?? [];

  const ids = new Map<string, string>();
  for (const g of given) for (const v of g.vouchers.split(",").filter(Boolean)) ids.set(v, g.campaign);
  // KV holds one record per voucher; read only the ones this section gave out.
  const taken: Record<string, { used: number; left: number; withdrawn: number }> = {};
  for (const [vid, cid] of ids) {
    const rec = (await env.KV.get(`voucher:${vid}`, "json")) as { taken?: unknown[]; withdrawn?: boolean } | null;
    const t = taken[cid] ?? (taken[cid] = { used: 0, left: 0, withdrawn: 0 });
    if (rec?.withdrawn) t.withdrawn += 1;
    else if (rec?.taken?.length) t.used += 1;
    else t.left += 1;
  }
  return {
    campaigns: camps.map((c) => ({
      ...c,
      queued: counts.find((x) => x.campaign === c.id && x.status === "queued")?.n ?? 0,
      sent: counts.find((x) => x.campaign === c.id && x.status === "sent")?.n ?? 0,
      failed: counts.find((x) => x.campaign === c.id && x.status === "failed")?.n ?? 0,
      vouchers: taken[c.id] ?? { used: 0, left: 0, withdrawn: 0 },
    })),
    replies,
    mailReady: mailOn(env),
    replyTo: env.OUTREACH_REPLY_TO?.trim() || env.IMPRINT_EMAIL?.trim() || "",
    aiProvider: provider(env),
    claudeReady: provider(env) !== "off",
  };
}

export async function contacts(env: AppEnv, cid: string): Promise<Contact[]> {
  return ((await db(env).prepare("SELECT * FROM outreach_contact WHERE campaign=? ORDER BY status, email LIMIT 1000").bind(cid).all<Contact>()).results ?? []);
}

export async function markSeen(env: AppEnv, rid: string): Promise<void> {
  await db(env).prepare("UPDATE outreach_reply SET seen=1 WHERE id=?").bind(rid).run();
}
