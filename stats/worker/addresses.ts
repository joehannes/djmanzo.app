/**
 * Checking a pasted address list before a letter goes to it.
 *
 * A list bought, exported or typed by hand is full of dead addresses, and
 * sending to them is not merely wasted: mail providers read a high bounce
 * rate as the mark of a spammer and start putting *everything* from the
 * domain in the junk folder. So the list is read before it is written to.
 *
 * Everything here is free and needs no account. There is no mailbox probe --
 * the SMTP handshake that tells you whether an individual inbox exists needs
 * a service and a key, and most large providers answer it with a shrug
 * anyway. What is checked is what can be checked honestly:
 *
 * - the shape of the address;
 * - whether the domain can receive mail at all, by asking DNS for its MX
 *   records over Cloudflare's own resolver;
 * - whether the domain is one of the throwaway services;
 * - whether it is a role address (info@, sales@) rather than a person;
 * - whether it looks like a near-miss of a common domain, which is where a
 *   hand-typed list goes wrong most often.
 *
 * A verdict is never stronger than the evidence: `bad` is only for what
 * cannot receive mail, `risky` for what can but probably should not be
 * written to, and `unknown` when DNS itself could not be reached, which must
 * never be mistaken for a bad address.
 */

export type Verdict = "ok" | "risky" | "bad" | "unknown";

export interface Checked {
  email: string;
  verdict: Verdict;
  why: string;
  /** A near-miss of a common domain, where one is likely. */
  meant?: string;
}

/** Throwaway mailbox services: deliverable, and gone within the hour. */
const THROWAWAY = new Set([
  "mailinator.com", "guerrillamail.com", "10minutemail.com", "tempmail.com", "temp-mail.org",
  "yopmail.com", "trashmail.com", "sharklasers.com", "getnada.com", "dispostable.com",
  "maildrop.cc", "fakeinbox.com", "throwawaymail.com", "mohmal.com", "moakt.com",
]);

/** Addresses that reach a desk rather than a person; a personal letter to one reads badly. */
const ROLES = new Set([
  "info", "admin", "office", "contact", "sales", "support", "help", "billing",
  "noreply", "no-reply", "donotreply", "postmaster", "webmaster", "abuse", "hello", "team",
]);

/** The domains a hand-typed list most often lands near. */
const COMMON = [
  "gmail.com", "googlemail.com", "outlook.com", "hotmail.com", "live.com", "yahoo.com",
  "icloud.com", "me.com", "proton.me", "protonmail.com", "gmx.de", "web.de", "aol.com",
];

export const SHAPE = /^[^\s@,;<>]+@[^\s@,;<>]+\.[A-Za-z]{2,}$/;

/** How many single-character edits turn one word into another, up to a point. */
export function distance(a: string, b: string): number {
  if (a === b) return 0;
  if (Math.abs(a.length - b.length) > 2) return 9;
  const prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let last = prev[0];
    prev[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const t = prev[j];
      prev[j] = Math.min(prev[j] + 1, prev[j - 1] + 1, last + (a[i - 1] === b[j - 1] ? 0 : 1));
      last = t;
    }
  }
  return prev[b.length];
}

/** The common domain this one is probably a slip of, if any. */
export function didYouMean(domain: string): string | undefined {
  if (COMMON.includes(domain)) return undefined;
  for (const c of COMMON) if (distance(domain, c) <= 2) return c;
  return undefined;
}

/**
 * What this domain has to receive mail with.
 *
 * Asked over DNS-over-HTTPS, which the Worker can reach and a DNS library
 * cannot.
 *
 * The three answers are not two. A domain with an MX record is set up for
 * mail. A domain with only an A record technically still takes mail by the
 * old rule, but in practice that is a website and nothing behind it -- and
 * it is exactly the shape of a typo-squatted domain, which is why `gmial.com`
 * was being waved through as fine. It gets its own answer rather than being
 * folded into either side.
 */
export type Reach = "mx" | "web-only" | "none";

export async function canReceive(domain: string): Promise<Reach | null> {
  const ask = async (type: "MX" | "A") => {
    const r = await fetch(`https://cloudflare-dns.com/dns-query?name=${encodeURIComponent(domain)}&type=${type}`, {
      headers: { accept: "application/dns-json" },
    }).catch(() => null);
    if (!r?.ok) return null;
    const body = (await r.json().catch(() => null)) as { Answer?: { type: number }[] } | null;
    if (!body) return null;
    return (body.Answer ?? []).length > 0;
  };
  const mx = await ask("MX");
  if (mx === null) return null;
  if (mx) return "mx";
  const a = await ask("A");
  if (a === null) return null;
  return a ? "web-only" : "none";
}

/** Read a whole list, asking DNS once per domain rather than once per address. */
export async function check(emails: string[]): Promise<Checked[]> {
  const domains = new Map<string, Reach | null>();
  for (const e of emails) {
    const d = e.split("@")[1]?.toLowerCase();
    if (d && !domains.has(d)) domains.set(d, await canReceive(d));
  }
  return emails.map((email) => {
    const at = email.lastIndexOf("@");
    const local = email.slice(0, at).toLowerCase();
    const domain = email.slice(at + 1).toLowerCase();
    if (!SHAPE.test(email)) return { email, verdict: "bad" as const, why: "not an address" };
    const meant = didYouMean(domain);
    if (THROWAWAY.has(domain)) return { email, verdict: "risky" as const, why: "a throwaway mailbox" };
    const reach = domains.get(domain);
    const hint = meant ? { meant: `${local}@${meant}` } : {};
    if (reach === "none") return { email, verdict: "bad" as const, why: "the domain cannot receive mail", ...hint };
    if (reach === null) return { email, verdict: "unknown" as const, why: "the domain could not be looked up", ...hint };
    if (reach === "web-only") return { email, verdict: "risky" as const, why: meant ? "a website with no mail server — and it looks like a slip" : "a website with no mail server", ...hint };
    if (meant) return { email, verdict: "risky" as const, why: "looks like a slip", meant: `${local}@${meant}` };
    if (ROLES.has(local.replace(/[.+].*$/, ""))) return { email, verdict: "risky" as const, why: "a desk, not a person" };
    return { email, verdict: "ok" as const, why: "the domain takes mail" };
  });
}
