/**
 * The type on the player's readouts, per language. The skin decides the
 * chassis's shape (`looks.ts`, `CHASSIS`); the language decides what is set
 * on it. Shape is where the visitor is; type is what they read.
 *
 * Winamp's readout was a bitmap face, which only ever had to spell English.
 * A site that speaks seventeen languages cannot copy that, so each script
 * gets the nearest thing it can honestly have: a monospaced face where the
 * script has one, the system's own where it does not.
 *
 * Two rules are load-bearing rather than decorative:
 *
 * - **A joined or stacked script is never letter-spaced.** Arabic letters
 *   join; Devanagari and Thai stack their marks. Spacing them apart breaks
 *   the word into pieces, which is why `track` is `normal` for those.
 * - **A script without capitals is not capitalised.** Most of the world's
 *   writing has no case at all, so `caps` is false for it and a label is set
 *   as it is written. Where it is true, `toLocaleUpperCase(lang)` does it,
 *   which is also what gets Turkish's dotted I right.
 */

import { LANG_INFO, type Lang } from "./i18n/strings";

export interface PlayerType {
  /** The face the readouts are set in. */
  stack: string;
  /** Letter-spacing on the readouts; `normal` where spacing breaks the script. */
  track: string;
  /** Whether this script has capitals to set a label in. */
  caps: boolean;
}

/** A monospaced Latin stack, for the digits every language's readout shares. */
const MONO = 'ui-monospace, "SFMono-Regular", "DejaVu Sans Mono", "Liberation Mono", monospace';

const LATIN: PlayerType = { stack: MONO, track: "0.08em", caps: true };

export const PLAYER_TYPE: Record<Lang, PlayerType> = {
  // Latin scripts: a mono face, spaced as a hardware display spaces its labels.
  en: LATIN,
  es: LATIN,
  pt: LATIN,
  de: LATIN,
  fr: LATIN,
  it: LATIN,
  id: LATIN,
  sw: LATIN,
  vi: LATIN,
  // Turkish is Latin and cased, but its I is not English's: toLocaleUpperCase("tr") is what sets it.
  tr: LATIN,
  // CJK: no case, and a face that has the characters. Spaced a little, as a Japanese display does.
  ja: { stack: `${MONO}, "Hiragino Sans", "Noto Sans JP", "Yu Gothic", sans-serif`, track: "0.04em", caps: false },
  zh: { stack: `${MONO}, "PingFang SC", "Noto Sans SC", "Microsoft YaHei", sans-serif`, track: "0.04em", caps: false },
  ko: { stack: `${MONO}, "Apple SD Gothic Neo", "Noto Sans KR", "Malgun Gothic", sans-serif`, track: "0.04em", caps: false },
  // Devanagari and Thai stack their marks above and below: spacing the letters apart breaks them off.
  hi: { stack: '"Noto Sans Devanagari", "Nirmala UI", "Kohinoor Devanagari", sans-serif', track: "normal", caps: false },
  th: { stack: '"Noto Sans Thai", "Leelawadee UI", "Thonburi", sans-serif', track: "normal", caps: false },
  // Arabic joins its letters; Hebrew does not, but neither has capitals.
  ar: { stack: '"Noto Naskh Arabic", "Geeza Pro", "Segoe UI", sans-serif', track: "normal", caps: false },
  he: { stack: '"Noto Sans Hebrew", "Arial Hebrew", "Segoe UI", sans-serif', track: "normal", caps: false },
};

/**
 * Whether this language is read right to left.
 *
 * The chassis is **not** mirrored for it, and that is deliberate: `.screen`
 * and `.buttons` are held at `direction: ltr` because gear reads left to
 * right in every booth in the world. A mixer in Cairo still has its low band
 * on the left. What does follow the language is the prose on the case — the
 * title that moves across the head — so this is read for that and not for
 * the layout.
 */
export const rtl = (lang: Lang): boolean => LANG_INFO[lang].rtl === true;

/**
 * A label as the chassis prints it: in capitals where the script has them,
 * as written where it does not.
 */
export function stamp(text: string, lang: Lang): string {
  return PLAYER_TYPE[lang].caps ? text.toLocaleUpperCase(lang) : text;
}

/** The custom properties the language sets on the player. */
export function playerVars(lang: Lang): Record<string, string> {
  const t = PLAYER_TYPE[lang];
  return { "--lcd-face": t.stack, "--lcd-track": t.track };
}
