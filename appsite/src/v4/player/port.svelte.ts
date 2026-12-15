/**
 * Where the one video is drawn.
 *
 * Slots register themselves; the port picks. That is deliberate. The first
 * version had each slot *claim* the video and *release* it in its effect's
 * cleanup, and because Svelte runs that cleanup before every re-run, the two
 * slots oscillated -- claim, release, claim -- until the page stopped with
 * `effect_update_depth_exceeded`. Registering is a write and nothing reads it
 * back, so nothing can self-trigger.
 *
 * Priority is fixed rather than first-come: the overlay is a deliberate
 * request to see the player over whatever is being read, so it outranks the
 * deck's own pane whenever it is up.
 */

export const slots = $state({
  /**
   * Set while the page has a menu open over the deck.
   *
   * The video is a fixed layer drawn on top of the page, so it cannot simply
   * be given a lower z-index than the groove picker: the picker lives inside
   * the stage, which opens its own stacking context, and anything that puts
   * the stage above the video hides the video behind the deck entirely. So
   * while a menu is open the video is not painted. It keeps playing -- the
   * sound does not stop and the clock does not pause -- it is only not drawn.
   */
  hidden: false,
  /** The film pane in the deck, on the welcome page. */
  film: null as HTMLElement | null,
  /** The sheet's own slot, on every other page. */
  overlay: null as HTMLElement | null,
});

/** The slot the video should cover now, or nothing while a menu is over it. */
export const target = (): HTMLElement | null => (slots.hidden ? null : (slots.overlay ?? slots.film));

/** A menu is open over the deck, or has closed again. */
export const coverVideo = (yes: boolean): void => {
  slots.hidden = yes;
};

/** A slot says where it is; passing null says it has gone. */
export function register(which: "film" | "overlay", el: HTMLElement | null): void {
  slots[which] = el;
}
