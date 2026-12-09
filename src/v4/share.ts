/**
 * Sharing djmanzo from a phone. A phone cannot run djmanzo, so on a phone the
 * Download key shares the download instead: the system's own share sheet
 * where there is one (every app the phone has, WhatsApp and Instagram
 * included), and the networks' own share addresses beside it, so a phone
 * without the sheet, or a visitor who wants one network at once, can still
 * pass it on. The message is in the visitor's language (`share.text`).
 */

/** Where a shared link lands: the home page's downloads, for the computer it is opened on. */
export function shareUrl(origin: string): string {
  return `${origin}/#download`;
}

/** A network the link can be sent to from its own share address. */
export interface Target {
  id: "whatsapp" | "telegram" | "x" | "facebook" | "threads" | "bluesky" | "reddit" | "linkedin" | "email";
  name: string;
  /** The address that opens the network's composer with the message in it. */
  href: (text: string, url: string, subject: string) => string;
}

const enc = encodeURIComponent;

/** WhatsApp first: the owner asked for it by name, and it is how most of the world shares a link. */
export const TARGETS: Target[] = [
  { id: "whatsapp", name: "WhatsApp", href: (text, url) => `https://wa.me/?text=${enc(`${text} ${url}`)}` },
  { id: "telegram", name: "Telegram", href: (text, url) => `https://t.me/share/url?url=${enc(url)}&text=${enc(text)}` },
  { id: "x", name: "X", href: (text, url) => `https://x.com/intent/post?text=${enc(text)}&url=${enc(url)}` },
  // Facebook and LinkedIn take the link only; the words come from the page's own preview.
  { id: "facebook", name: "Facebook", href: (_text, url) => `https://www.facebook.com/sharer/sharer.php?u=${enc(url)}` },
  { id: "threads", name: "Threads", href: (text, url) => `https://www.threads.net/intent/post?text=${enc(`${text} ${url}`)}` },
  { id: "bluesky", name: "Bluesky", href: (text, url) => `https://bsky.app/intent/compose?text=${enc(`${text} ${url}`)}` },
  { id: "reddit", name: "Reddit", href: (text, url, subject) => `https://www.reddit.com/submit?url=${enc(url)}&title=${enc(subject)}` },
  { id: "linkedin", name: "LinkedIn", href: (_text, url) => `https://www.linkedin.com/sharing/share-offsite/?url=${enc(url)}` },
  { id: "email", name: "E-mail", href: (text, url, subject) => `mailto:?subject=${enc(subject)}&body=${enc(`${text}\n\n${url}`)}` },
];

/**
 * The system's share sheet, when the browser has one. Resolves to "shared",
 * "dismissed" when the visitor closed the sheet (not an error to show), or
 * "unavailable" when there is no sheet and the networks' list is the way.
 */
export async function shareNatively(data: { title: string; text: string; url: string }): Promise<"shared" | "dismissed" | "unavailable"> {
  if (typeof navigator === "undefined" || !navigator.share) return "unavailable";
  if (navigator.canShare && !navigator.canShare(data)) return "unavailable";
  try {
    await navigator.share(data);
    return "shared";
  } catch (e) {
    return (e as DOMException)?.name === "AbortError" ? "dismissed" : "unavailable";
  }
}
