/**
 * Where the player is, and the one key that reaches it from anywhere.
 *
 * There is no drawer any more. The booth *is* the player: the video, the
 * readout and the handles are its header, and it stands open on the welcome
 * page the way an instrument stands open. So on the welcome page the key
 * simply travels -- to the player, remembering where you were so it can put
 * you back. On every other page it must not navigate away, so the player
 * comes up as an overlay you can close. Either way the video keeps playing,
 * because the player itself is never unmounted (`youtube.svelte.ts`).
 */

export type Tab = "booth" | "crate";

export const stage = $state({
  /** The floating player, on every other page. */
  overlay: false,
  tab: "crate" as Tab,
  /** Where the reader was before the key took them to the player. */
  returnTo: null as number | null,
  /**
   * The groove both the deck's picker and the crate's chips are on. One value
   * rather than two, so choosing a groove on the deck narrows the crate and
   * choosing a chip in the crate moves the deck's picker: they were two
   * separate selections that silently disagreed.
   */
  groove: null as string | null,
});

/** Whether a smooth scroll is wanted, or the reader asked for less motion. */
const easy = (): ScrollBehavior => (matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth");

/**
 * Go to the player, remembering where we came from. Coming back scrolls to
 * exactly that point rather than to the top, which is the whole reason the
 * position is kept.
 */
export function toTheDeck(): void {
  const deck = document.querySelector("[data-stage]");
  if (!deck) return;
  stage.returnTo = window.scrollY;
  const top = deck.getBoundingClientRect().top + window.scrollY - 90;
  window.scrollTo({ top, behavior: easy() });
}

/** Put the reader back where they were before they were taken to the player. */
export function backFromTheDeck(): void {
  const was = stage.returnTo;
  stage.returnTo = null;
  if (was !== null) window.scrollTo({ top: was, behavior: easy() });
}

/** Whether the key has taken the reader to the player and can put them back. */
export const atTheDeck = (): boolean => stage.returnTo !== null;

/** The key's job depends on where it is pressed. */
export function pressKey(onHome: boolean, tab: Tab = "crate"): void {
  stage.tab = tab;
  if (onHome) {
    if (atTheDeck()) backFromTheDeck();
    else toTheDeck();
    return;
  }
  stage.overlay = !stage.overlay;
}
