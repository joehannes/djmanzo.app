/**
 * A gift code's list: who may take one code, and how often.
 *
 * One code, many people. The crew pastes addresses and whole domains (or a
 * CSV export with a number beside each), and the code may be taken only by
 * someone the list admits. Each entry has its own allowance: `x@school.edu`
 * three times, everyone at `*@school.edu` forty times between them.
 *
 * Passing it on is the crew's choice per code. When it is allowed, someone
 * not on the list may still take the code by naming whoever passed it to
 * them: a listed address, or a listed domain. The take is charged to that
 * entry, so a friend uses up the gifter's allowance and the list's total is
 * never exceeded. The gifter is named, not proven: anyone who knows a listed
 * address or domain can name it. The allowance is what bounds that.
 *
 * Everything here is pure, so the store, `/redeem`, the box office, the tests
 * and Backstage's explanation read a list the same way. The list is kept by
 * the store (`worker/voucher.ts`), never signed into the code: a code handed
 * to forty people must not carry the other thirty-nine addresses.
 */

/** One line of the list: an address or a pattern, and how many takes it allows. */
export interface ListEntry {
  /** `a@b.org`, `*@b.org` (anyone at b.org), `*@*.b.org` (b.org and every subdomain), or a glob such as `dj.*@b.org`. */
  who: string;
  most: number;
}

export interface GiftList {
  entries: ListEntry[];
  /** The allowance of an entry the list gave no number for. */
  most: number;
  /** Someone not on the list may take it by naming whoever passed it on; the take is charged to that entry. */
  passOn: boolean;
}

/** The longest list one code carries, and the most one entry may allow. */
export const MOST_ENTRIES = 5000;
export const MOST_PER_ENTRY = 10000;

const DOMAIN = /^(\*\.)?([a-z0-9*](?:[a-z0-9*-]{0,61}[a-z0-9*])?\.)*[a-z0-9-]*[a-z][a-z0-9-]*\.[a-z]{2,}$|^\*\.[a-z]{2,}$/;
const LOCAL = /^[a-z0-9!#$%&'*+/=?^_`{|}~.-]{1,64}$/;

/**
 * One entry as the list keeps it, or null when it is not one.
 *
 * `b.org`, `@b.org` and `*@b.org` are all "anyone at b.org"; `*.b.org` is
 * b.org and its subdomains. A pattern must end in a real top-level domain,
 * so `*@*` (everybody) is never an entry: a code for everybody needs no list.
 */
export function entryOf(raw: string): string | null {
  let s = String(raw ?? "")
    .trim()
    .toLowerCase()
    .replace(/^["'<\s]+|["'>\s]+$/g, "")
    .replace(/^mailto:/, "");
  if (!s) return null;
  if (!s.includes("@")) s = `*@${s}`;
  if (s.startsWith("@")) s = `*${s}`;
  const at = s.lastIndexOf("@");
  const local = s.slice(0, at);
  const domain = s.slice(at + 1);
  if (!local || !LOCAL.test(local) || !domain || !DOMAIN.test(domain)) return null;
  // The last label is literal: `*@*.edu` is every .edu address, `*@*.*` is nobody's business.
  if (domain.split(".").pop()!.includes("*")) return null;
  return `${local}@${domain}`;
}

/** Whether an entry names one address rather than many. */
export const isAddress = (who: string) => !who.includes("*");

function globRe(glob: string): RegExp {
  const at = glob.lastIndexOf("@");
  const part = (p: string, star: string) => p.split("*").map((x) => x.replace(/[.+?^${}()|[\]\\/]/g, "\\$&")).join(star);
  const local = part(glob.slice(0, at), "[^@]*");
  const domain = glob.slice(at + 1);
  // `*.b.org` admits b.org itself as well as its subdomains.
  const d = domain.startsWith("*.") ? `(?:[a-z0-9-]+\\.)*${part(domain.slice(2), "[a-z0-9-]*")}` : part(domain, "[a-z0-9-]*");
  return new RegExp(`^${local}@${d}$`);
}

/** Whether `who` (an entry) admits `email`. */
export function admits(who: string, email: string): boolean {
  const e = String(email ?? "").trim().toLowerCase();
  if (!e.includes("@")) return false;
  return isAddress(who) ? who === e : globRe(who).test(e);
}

/** How narrow a pattern is: the more it spells out, the more it is about this person. */
const narrowness = (who: string) => (isAddress(who) ? Infinity : who.replace(/\*/g, "").length);

/**
 * Read a pasted list or a CSV export.
 *
 * One entry a line, or several separated by commas, semicolons or tabs. A
 * whole number on a line is the allowance of every entry on it
 * (`x@school.edu, 3`); a line without one takes `most`. `Name <a@b.org>`
 * is read as the address, names and a header row are passed over, and the
 * same entry twice keeps the larger allowance. What looked meant as an
 * entry and was not one comes back in `refused`, to be shown.
 */
export function readList(text: string, most: number): { entries: ListEntry[]; refused: string[] } {
  const fallback = clampMost(most);
  const out = new Map<string, number>();
  const refused: string[] = [];
  for (const line of String(text ?? "").split(/[\r\n]+/)) {
    if (!line.trim()) continue;
    const cells = line
      .replace(/[^<>,;\t]*<\s*([^>\s]+)\s*>/g, "$1")
      .split(/[,;\t]+/)
      .map((c) => c.trim().replace(/^["']|["']$/g, "").trim())
      .filter(Boolean);
    const number = cells.find((c) => /^\d{1,6}$/.test(c));
    const allowance = number ? clampMost(Number(number)) : fallback;
    for (const c of cells) {
      if (/^\d{1,6}$/.test(c)) continue;
      // A word with no @ and no dot is a name or a column heading, not a domain.
      if (!c.includes("@") && !/^\*?\.?[^\s.]+\.[^\s]+$/.test(c)) continue;
      const who = entryOf(c);
      if (!who) {
        if (refused.length < 50) refused.push(c);
        continue;
      }
      out.set(who, Math.max(out.get(who) ?? 0, allowance));
    }
  }
  const entries = [...out].map(([who, n]) => ({ who, most: n }));
  if (entries.length > MOST_ENTRIES) refused.push(`${entries.length - MOST_ENTRIES} entries past the first ${MOST_ENTRIES}`);
  return { entries: entries.slice(0, MOST_ENTRIES), refused };
}

export function clampMost(n: number): number {
  const v = Math.round(Number(n));
  return Number.isFinite(v) ? Math.min(MOST_PER_ENTRY, Math.max(1, v)) : 1;
}

/** The entry that admits this address itself: the address if it is listed, else the narrowest pattern that admits it. */
export function entryFor(list: GiftList, email: string | null | undefined): ListEntry | null {
  if (!email) return null;
  let best: ListEntry | null = null;
  for (const e of list.entries) {
    if (!admits(e.who, email)) continue;
    if (!best || narrowness(e.who) > narrowness(best.who)) best = e;
  }
  return best;
}

/**
 * The entry a friend points to by naming who passed the code on: a listed
 * address, an address a listed pattern admits, or, typed as a domain
 * (`school.edu`, `@school.edu`), a listed pattern for that domain. A bare
 * domain never points to one listed address: naming `b.org` is not naming
 * `sam@b.org`.
 */
export function entryNamed(list: GiftList, named: string | null | undefined): ListEntry | null {
  const n = String(named ?? "").trim().toLowerCase().replace(/^\*?@/, "");
  if (!n) return null;
  if (n.includes("@")) return entryFor(list, n);
  if (!/^[a-z0-9.-]+\.[a-z]{2,}$/.test(n)) return null;
  // A pattern whose domain admits that domain, whatever it asks of the part before the @; a listed address is never matched by its domain alone.
  let best: ListEntry | null = null;
  for (const e of list.entries) {
    if (isAddress(e.who) || !admits(`*@${e.who.slice(e.who.lastIndexOf("@") + 1)}`, `x@${n}`)) continue;
    if (!best || narrowness(e.who) > narrowness(best.who)) best = e;
  }
  return best;
}

/** One recorded take, as far as the list cares: which entry it was charged to. */
export interface Charged {
  uid: string;
  via?: string | null;
}

/** How many takes each entry has had. */
export function usedBy(takes: readonly Charged[]): Map<string, number> {
  const n = new Map<string, number>();
  for (const t of takes) if (t.via) n.set(t.via, (n.get(t.via) ?? 0) + 1);
  return n;
}

export type ListJudgement =
  | { ok: true; via: string; friend: boolean; left: number }
  | { ok: false; reason: string; canName: boolean };

/**
 * Whether this person may take the code now, and which entry pays for it.
 *
 * Their own address first: a listed address, or the narrowest pattern that
 * admits it, while it has takes left. Then, when passing on is allowed and
 * they named someone, that person's entry. A person already charged to an
 * entry keeps that entry: asking twice is not two takes.
 */
export function judgeList(list: GiftList, takes: readonly Charged[], who: { uid: string; email: string | null | undefined }, named?: string | null): ListJudgement {
  const had = takes.find((t) => t.uid === who.uid && t.via);
  const used = usedBy(takes);
  const room = (e: ListEntry) => e.most - (used.get(e.who) ?? 0);
  if (had?.via) {
    const e = list.entries.find((x) => x.who === had.via);
    return { ok: true, via: had.via, friend: !entryFor(list, who.email), left: e ? room(e) : 0 };
  }
  const own = entryFor(list, who.email);
  if (own && room(own) > 0) return { ok: true, via: own.who, friend: false, left: room(own) - 1 };
  const full = own ? `The takes for ${isAddress(own.who) ? "your address" : own.who.replace(/^\*@/, "your domain, ")} are all used (${own.most}).` : "";
  if (!list.passOn) {
    return { ok: false, canName: false, reason: full || "This gift code is held to a list of addresses and domains, and the address you signed in with is not on it." };
  }
  if (!String(named ?? "").trim()) {
    return {
      ok: false,
      canName: true,
      reason: `${full ? `${full} ` : "The address you signed in with is not on this code's list. "}If somebody on the list passed it to you, name them: their e-mail address, or their domain.`,
    };
  }
  const theirs = entryNamed(list, named);
  if (!theirs) return { ok: false, canName: true, reason: "Nobody by that address or domain is on this code's list. Check how they spell it." };
  if (room(theirs) <= 0) return { ok: false, canName: true, reason: `The takes that person's entry allows are all used (${theirs.most}).` };
  return { ok: true, via: theirs.who, friend: true, left: room(theirs) - 1 };
}

/** The whole list's allowance, and how much of it is used. */
export function totals(list: GiftList, takes: readonly Charged[]): { allowed: number; used: number; addresses: number; patterns: number } {
  const used = usedBy(takes);
  let u = 0;
  for (const e of list.entries) u += Math.min(e.most, used.get(e.who) ?? 0);
  return {
    allowed: list.entries.reduce((n, e) => n + e.most, 0),
    used: u,
    addresses: list.entries.filter((e) => isAddress(e.who)).length,
    patterns: list.entries.filter((e) => !isAddress(e.who)).length,
  };
}

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/**
 * What a code does, in sentences for the crew, beside the code in Backstage:
 * who may take it, how often, what passing it on does, and what djmanzo
 * itself makes of it.
 */
export function explain(c: { gives: "gift" | "discount"; what: string; percent: number; until?: number | null; list?: GiftList | null; held?: number; takes?: number }): string[] {
  const out: string[] = [];
  out.push(c.gives === "gift" ? `Gives ${c.what} outright, bought once, with nothing to pay.` : `Takes ${c.percent} % off ${c.what} at the box office.`);
  const l = c.list;
  if (l) {
    const addresses = l.entries.filter((e) => isAddress(e.who)).length;
    const patterns = l.entries.filter((e) => !isAddress(e.who));
    const parts = [addresses ? plural(addresses, "address", "addresses") : "", patterns.length ? plural(patterns.length, "domain pattern") : ""].filter(Boolean).join(" and ");
    const odd = l.entries.some((e) => e.most !== l.most);
    out.push(`One code for ${parts}. Whoever signs in with a listed address, or one a pattern admits (${patterns.slice(0, 3).map((e) => e.who).join(", ") || "none"}${patterns.length > 3 ? ", …" : ""}), may take it.`);
    out.push(`Each entry allows ${plural(l.most, "take")}${odd ? " unless the list gave it its own number" : ""}: an address is one person's allowance, a pattern is shared by everyone it admits. Each person takes it once.`);
    out.push(
      l.passOn
        ? "Passing it on is allowed: someone not on the list may take it by naming who gave it to them (a listed address, or a listed domain). That take is charged to the gifter's entry, so the list's total is never exceeded. The gifter is named, not proven."
        : "Passing it on is not allowed: only people the list admits can take it, whoever they forward it to.",
    );
    out.push("djmanzo cannot read the list, so it sends anyone who pastes the code to the site's redeem page, where they sign in.");
  } else if (c.held) {
    out.push(`Held to ${plural(c.held, "named account or address", "named accounts and addresses")}: only they can take it, once each.`);
  } else {
    out.push(c.gives === "gift" ? "Anybody holding it can take it, and djmanzo wears it offline without asking the site: treat the code as the gift itself." : "Anybody holding it can use it, once per person.");
  }
  if (c.until) out.push(`It can be taken until ${new Date(c.until * 1000).toISOString().slice(0, 10)}.`);
  if (c.takes !== undefined) out.push(c.takes ? `Taken ${plural(c.takes, "time")} so far.` : "Not taken yet.");
  return out;
}
