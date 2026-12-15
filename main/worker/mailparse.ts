/**
 * The words of an e-mail that arrived (`email` in `worker/index.ts`), out of
 * its MIME: the plain-text part, decoded from quoted-printable or base64 in
 * its own character set; failing that, the HTML part with its tags taken
 * out. Not a whole MIME library, and not meant to be one: enough that a
 * reply reads in Backstage as it was written, which raw MIME does not.
 */

interface Part {
  headers: Map<string, string>;
  body: string;
}

function split(raw: string): Part {
  const text = raw.replace(/\r\n/g, "\n");
  const blank = text.indexOf("\n\n");
  const head = blank < 0 ? text : text.slice(0, blank);
  const body = blank < 0 ? "" : text.slice(blank + 2);
  const headers = new Map<string, string>();
  // A header continues on lines that begin with white space.
  for (const line of head.replace(/\n[ \t]+/g, " ").split("\n")) {
    const colon = line.indexOf(":");
    if (colon > 0) headers.set(line.slice(0, colon).trim().toLowerCase(), line.slice(colon + 1).trim());
  }
  return { headers, body };
}

/** A header's parameter: `boundary` of `multipart/alternative; boundary="x"`. */
function param(value: string, name: string): string | null {
  const m = value.match(new RegExp(`(?:^|;)\\s*${name}\\s*=\\s*("([^"]*)"|[^;\\s]+)`, "i"));
  return m ? (m[2] ?? m[1]) : null;
}

function bytesOf(s: string): Uint8Array {
  return Uint8Array.from(s, (c) => c.charCodeAt(0) & 0xff);
}

function decodeIn(bytes: Uint8Array, charset: string | null): string {
  try {
    return new TextDecoder(charset || "utf-8").decode(bytes);
  } catch {
    return new TextDecoder("utf-8").decode(bytes);
  }
}

/** A part's body as text: its transfer encoding undone, in its character set. */
function decoded(p: Part): string {
  const encoding = (p.headers.get("content-transfer-encoding") ?? "").toLowerCase();
  const charset = param(p.headers.get("content-type") ?? "", "charset");
  if (encoding === "base64") {
    try {
      return decodeIn(bytesOf(atob(p.body.replace(/\s+/g, ""))), charset);
    } catch {
      return p.body;
    }
  }
  if (encoding === "quoted-printable") {
    const raw = p.body.replace(/=\n/g, "").replace(/=([0-9A-Fa-f]{2})/g, (_, h: string) => String.fromCharCode(parseInt(h, 16)));
    return decodeIn(bytesOf(raw), charset);
  }
  // 7bit, 8bit or none: the bytes as they came, read in their character set when it is not UTF-8.
  return charset && !/utf-?8/i.test(charset) ? decodeIn(bytesOf(p.body), charset) : p.body;
}

/** The text of an HTML part, roughly: paragraphs and line breaks kept, tags and entities gone. */
export function htmlText(html: string): string {
  return html
    .replace(/<(style|script|head)[\s\S]*?<\/\1>/gi, "")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(p|div|li|tr|h\d|blockquote)>/gi, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, "&")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/** The best text in a part: plain text first, then HTML, through nested multiparts. */
function best(p: Part, depth = 0): { text: string; kind: "plain" | "html" } | null {
  const type = (p.headers.get("content-type") ?? "text/plain").toLowerCase();
  if (type.startsWith("multipart/") && depth < 6) {
    const boundary = param(p.headers.get("content-type") ?? "", "boundary");
    if (!boundary) return null;
    const parts = p.body.split(`--${boundary}`).slice(1).filter((x) => !x.startsWith("--"));
    let html: { text: string; kind: "plain" | "html" } | null = null;
    for (const raw of parts) {
      const got = best(split(raw.replace(/^\n/, "")), depth + 1);
      if (got?.kind === "plain" && got.text.trim()) return got;
      if (got && !html) html = got;
    }
    return html;
  }
  if ((p.headers.get("content-disposition") ?? "").toLowerCase().startsWith("attachment")) return null;
  if (type.startsWith("text/plain")) return { text: decoded(p), kind: "plain" };
  if (type.startsWith("text/html")) return { text: htmlText(decoded(p)), kind: "html" };
  return null;
}

/** The words of a whole message, raw as it arrived. */
export function plainText(raw: string): string {
  const got = best(split(String(raw ?? "")));
  return (got?.text ?? "").replace(/\r/g, "").trim();
}
