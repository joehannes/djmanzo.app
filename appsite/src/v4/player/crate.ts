/**
 * The crate: what the player can be asked to play.
 *
 * The list is data rather than markup on purpose. A hand-made list of YouTube
 * ids rots -- videos are deleted, made private, or marked not-embeddable --
 * so the ids live here, the player reports any that fail (`youtube.svelte.ts`,
 * `onError`), and `scripts/crate-check.mjs` can be run against this file at
 * any time to find the dead ones before a visitor does.
 */

export interface Track {
  /** The YouTube id. */
  id: string;
  title: string;
  artist: string;
  /** Genre ids from `lib/genres.ts`, so the crate can filter by the region's own grooves. */
  genres: string[];
  /** Roughly when it is from, for the era filter. */
  era: "80s" | "90s" | "00s" | "10s" | "current" | "evergreen";
}

/**
 * Whether a track is worship or gospel. The owner asked for these to be
 * preferred by default (`crate.preferWorship`), so the test is named rather
 * than inlined, and it is a sort order rather than a filter: nothing is ever
 * hidden by it.
 */
export const isWorship = (t: Track): boolean => t.genres.includes("christian") || t.genres.includes("gospel") || t.genres.includes("worship");
