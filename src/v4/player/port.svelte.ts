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
  /** The film pane in the deck, on the welcome page. */
  film: null as HTMLElement | null,
  /** The sheet's own slot, on every other page. */
  overlay: null as HTMLElement | null,
});

/** The slot the video should cover now. */
export const target = (): HTMLElement | null => slots.overlay ?? slots.film;

/** A slot says where it is; passing null says it has gone. */
export function register(which: "film" | "overlay", el: HTMLElement | null): void {
  slots[which] = el;
}
