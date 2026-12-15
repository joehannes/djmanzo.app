/**
 * Names a person reads for what the statistics keep as machine names: a
 * button pressed (`download:windows`), a country (`AT`), a language (`de`),
 * a site visits came from ("" for none). The machine name stays beside it
 * in a title, so nothing is lost. Pure, and tested (`labels.test.ts`).
 */

const SYSTEMS: Record<string, string> = { windows: "Windows", mac: "macOS", macos: "macOS", linux: "Linux" };
const PROVIDERS: Record<string, string> = { github: "GitHub", google: "Google", apple: "Apple", microsoft: "Microsoft", discord: "Discord", paypal: "PayPal", card: "card" };
const PLANS: Record<string, string> = { perpetual: "lifetime", yearly: "yearly", monthly: "monthly" };

const cap = (s: string) => (s ? s[0].toUpperCase() + s.slice(1) : s);

/** A language's English name, or the code when it has none. */
export function languageName(code: string | null | undefined): string {
  if (!code) return "Not said";
  try {
    const n = new Intl.DisplayNames(["en"], { type: "language" }).of(code);
    return n && n !== code ? n : code;
  } catch {
    return code;
  }
}

/** A country's English name from its two letters, or the code when it has none. */
export function countryName(code: string | null | undefined): string {
  if (!code) return "Not said";
  try {
    const n = new Intl.DisplayNames(["en"], { type: "region" }).of(code.toUpperCase());
    return n && n !== code ? n : code;
  } catch {
    return code;
  }
}

/** What a press on the site was, in words. */
export function pressLabel(name: string | null | undefined): string {
  if (name == null) return "Other presses";
  const [what, ...more] = name.split(":");
  const rest = more.join(":");
  switch (what) {
    case "download":
      return rest === "menu" ? "Download menu" : rest ? `Download for ${SYSTEMS[rest] ?? cap(rest)}` : "Download";
    case "checkout":
      return rest === "paypal" ? "Checkout with PayPal" : rest === "card" ? "Checkout by card" : rest ? `Checkout with ${PROVIDERS[rest] ?? cap(rest)}` : "Started a checkout";
    case "signin":
      return rest ? `Sign in with ${PROVIDERS[rest] ?? cap(rest)}` : "Sign in";
    case "edition":
      return rest ? `Chose the ${cap(rest)} edition` : name;
    case "plan":
      return rest ? `Chose ${PLANS[rest] ?? rest}` : name;
    case "trial":
      return "Pressed “Try free”";
    case "look":
      return rest ? `Switched the look to ${cap(rest)}` : name;
    case "language":
      return rest ? `Switched the language to ${languageName(rest)}` : name;
    case "deck":
      return rest === "play" ? "Played the deck" : rest ? `Deck: ${rest}` : name;
    case "deck part":
      return rest ? `Deck part ${rest}` : name;
    case "pad":
      return rest ? `Booth pad ${rest}` : name;
    case "night":
      return rest ? `Night ${rest}` : name;
    case "assistant":
      return rest === "open" ? "Opened the assistant" : name;
    case "out":
      return rest ? `Followed a link to ${rest}` : name;
    default:
      return name;
  }
}

/** A site visits came from: "" when none was said, null for the small ones together. */
export function sourceName(value: string | null): string {
  return value == null ? "Other sites (under 3 visits each)" : value === "" ? "Direct or unknown" : value;
}

/** A page: null for the pages under three visits each, together. */
export const pageName = (path: string | null) => (path == null ? "Other pages (under 3 visits each)" : path === "/" ? "/ (home page)" : path);

/** A device kind, a look, or a slice of a list of them: null is the small ones together. */
export function whoName(kind: "country" | "lang" | "device" | "look", value: string | null): string {
  if (value == null) return "Other (under 3 visits each)";
  if (kind === "country") return value ? countryName(value) : "Not said";
  if (kind === "lang") return value ? languageName(value) : "Not said";
  return value ? cap(value) : "Not said";
}
