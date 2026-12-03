/**
 * One drawer for the booth and the crate, and one key that opens it from
 * anywhere.
 *
 * The rule the owner set: on the welcome page the key takes you *to* the
 * player, remembering where you were so it can put you back; on every other
 * page it must not navigate away, so the player comes up as an overlay you
 * can close. Either way the video keeps playing, because the player itself is
 * never unmounted -- it lives in the deck and the overlay borrows a view of
 * it (`youtube.svelte.ts`).
 */

export type Tab = "booth" | "crate";

export const stage = $state({
  /** The drawer under the deck, on the welcome page. */
  open: false,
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
 * Open the drawer and go to the player, remembering where we came from.
 * Closing scrolls back to exactly that point rather than to the top, which
 * is the whole reason the position is kept.
 */
export function toTheDeck(): void {
  const deck = document.querySelector("[data-stage]");
  if (!deck) return;
  stage.returnTo = window.scrollY;
  stage.open = true;
  // Let the drawer lay out before measuring where to stop.
  requestAnimationFrame(() => {
    const top = deck.getBoundingClientRect().top + window.scrollY - 90;
    window.scrollTo({ top, behavior: easy() });
  });
}

/** Close the drawer and put the reader back where they were. */
export function backFromTheDeck(): void {
  stage.open = false;
  const was = stage.returnTo;
  stage.returnTo = null;
  if (was !== null) window.scrollTo({ top: was, behavior: easy() });
}

/** The key's job depends on where it is pressed. */
export function pressKey(onHome: boolean, tab: Tab = "crate"): void {
  if (onHome) {
    if (stage.open && stage.tab === tab) backFromTheDeck();
    else {
      stage.tab = tab;
      if (stage.open) return;
      toTheDeck();
    }
    return;
  }
  if (stage.overlay && stage.tab === tab) stage.overlay = false;
  else {
    stage.tab = tab;
    stage.overlay = true;
  }
}
