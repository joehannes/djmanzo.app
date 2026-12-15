<!--
  The playlist, hanging off the player's own handle.

  It replaced the cue button, because a cue on a video the page cannot hear
  is a button that lies: there is nothing to listen ahead to. What a visitor
  actually wants beside the play key is what is going to be played, so that
  is what is there.

  Two states, and the second is the whole reason for the first. Closed over
  the list it is a running order: what is playing, what follows, and a way to
  drop anything. Pressed into adding, the crate's finder unfolds underneath
  with its search and its frame previews. The finder is only on while adding,
  so the common case -- glancing at what is next -- is not a search box and a
  grid of strangers.

  The shape is cut rather than boxed. A rectangle hanging under a round key
  reads as a menu from another application; the notch and the clipped corners
  make it one piece with the instrument it hangs from.
-->
<script lang="ts">
  import { i18n, t } from "../i18n.svelte";
  import { BOOTH } from "../i18n/booth";
  import type { Track } from "./crate";
  import Crate from "./Crate.svelte";
  import { dropAt, enqueue, jumpTo, nowPlaying, yt } from "./youtube.svelte";

  /**
   * `inline` is the floating player's copy: the same list and the same
   * finder, but sitting in the sheet's flow instead of hanging off a key, so
   * there is no popover inside a popover.
   */
  const { onclose, inline = false }: { onclose?: () => void; inline?: boolean } = $props();

  let adding = $state(false);
  let sheet = $state<HTMLElement | null>(null);

  const w = $derived(BOOTH[i18n.lang]);
  const cw = $derived(w.crate);
  const caps = (s: string) => s.toLocaleUpperCase(i18n.lang);

  /** Adding is the only state that needs the room; the running order is short. */
  function add(track: Track) {
    enqueue(track);
  }

  /** Escape closes, and a press outside it closes: it is a menu, not a page. */
  function key(e: KeyboardEvent) {
    if (inline || !onclose) return;
    if (e.key === "Escape") {
      e.stopPropagation();
      onclose();
    }
  }
  function away(e: PointerEvent) {
    const el = sheet;
    if (inline || !onclose || !el) return;
    const t = e.target as Node;
    if (!el.contains(t) && !(t instanceof Element && t.closest("[data-list-key]"))) onclose();
  }
</script>

<svelte:window on:keydown={key} on:pointerdown={away} />

<div
  class="sheet"
  class:inline
  class:adding
  bind:this={sheet}
  role="dialog"
  aria-label={caps(w.hw.track)}
  data-playlist
>
  <span class="notch" aria-hidden="true"></span>
  <span class="mark" aria-hidden="true"></span>

  <div class="head">
    <span class="mono ttl">{caps(w.hw.track)}</span>
    <span class="mono n">{yt.queue.length}</span>
    <button
      class="add"
      class:on={adding}
      aria-pressed={adding}
      onclick={() => (adding = !adding)}
      data-playlist-add
    >
      {adding ? "×" : "+"}<span>{adding ? cw.done : cw.add}</span>
    </button>
  </div>

  {#if yt.queue.length}
    <ol class="rows">
      {#each yt.queue as tr, i (tr.id)}
        <li class:on={i === yt.at} class:gone={yt.dead.includes(tr.id)}>
          <button class="go" onclick={() => jumpTo(i)} title={`${tr.artist} — ${tr.title}`}>
            <span class="pip mono" aria-hidden="true">{i === yt.at ? "▶" : i + 1}</span>
            <span class="who">
              <b>{tr.title}</b>
              <span class="by mono">{tr.artist}</span>
            </span>
          </button>
          <button class="out" onclick={() => dropAt(i)} aria-label={cw.remove} title={cw.remove}>
            <svg viewBox="0 0 16 16" width="13" height="13" aria-hidden="true"
              ><path d="M3 3l10 10M13 3L3 13" stroke="currentColor" stroke-width="2" stroke-linecap="round" fill="none" /></svg
            >
          </button>
        </li>
      {/each}
    </ol>
  {:else}
    <p class="bare mono">{cw.nothingHere}</p>
  {/if}

  {#if adding}
    <!--
      The finder, only while adding. It reports each pick here instead of
      taking the player over, so choosing four records in a row builds a list
      rather than restarting the sound four times.
    -->
    <div class="finding">
      <Crate onpick={add} />
    </div>
  {/if}
</div>

<style>
  /*
    Cut, not boxed. The sheet hangs from the handle on a notch, with the two
    corners on its open side taken off, so it reads as part of the instrument
    rather than a menu borrowed from somewhere else. The skin's own symbol
    sits in the corner behind it.
  */
  .sheet {
    position: absolute;
    z-index: 30;
    inset: calc(100% + 12px) 0 auto auto;
    width: min(380px, calc(100vw - 32px));
    max-height: min(62vh, 540px);
    overflow: auto;
    overscroll-behavior: contain;
    padding: 12px 12px 14px;
    isolation: isolate;
    color: var(--ink, #f4efe9);
    background: linear-gradient(170deg, color-mix(in srgb, var(--accent) 16%, #0d0a0c) 0%, #0b0809 58%);
    box-shadow:
      inset 0 0 0 1px color-mix(in srgb, var(--accent) 44%, transparent),
      0 22px 60px rgb(0 0 0 / 0.6);
    clip-path: polygon(0 14px, 14px 0, calc(100% - 26px) 0, 100% 26px, 100% 100%, 26px 100%, 0 calc(100% - 26px));
  }
  .sheet.adding {
    width: min(560px, calc(100vw - 32px));
    max-height: min(74vh, 680px);
  }
  /* In the floating player it is not a popover: it is simply the list. */
  .sheet.inline,
  .sheet.inline.adding {
    position: static;
    width: auto;
    max-height: none;
    overflow: visible;
    padding: 0;
    background: none;
    box-shadow: none;
    clip-path: none;
  }
  .sheet.inline .notch,
  .sheet.inline .mark {
    display: none;
  }
  /* The tongue that joins the sheet to the key it hangs from. */
  .notch {
    position: absolute;
    top: -9px;
    right: 26px;
    width: 26px;
    height: 10px;
    background: color-mix(in srgb, var(--accent) 52%, #0b0809);
    clip-path: polygon(50% 0, 100% 100%, 0 100%);
  }
  .mark {
    position: absolute;
    z-index: -1;
    inset: auto -30px -34px auto;
    width: 170px;
    aspect-ratio: 1;
    background: var(--motif) center / contain no-repeat;
    opacity: 0.14;
    pointer-events: none;
  }

  .head {
    display: flex;
    align-items: center;
    gap: 10px;
    margin-bottom: 10px;
  }
  .ttl {
    font-size: 11px;
    letter-spacing: 0.12em;
    color: var(--accent);
  }
  .n {
    font-size: 11px;
    opacity: 0.6;
  }
  .add {
    margin-inline-start: auto;
    display: inline-flex;
    align-items: center;
    gap: 6px;
    min-height: 34px;
    padding: 0 12px;
    font: inherit;
    font-size: 12px;
    color: inherit;
    cursor: pointer;
    border: 0;
    border-radius: 999px;
    background: color-mix(in srgb, var(--accent) 18%, transparent);
    box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--accent) 46%, transparent);
  }
  .add.on {
    background: color-mix(in srgb, var(--accent) 34%, transparent);
  }
  .add:hover {
    background: color-mix(in srgb, var(--accent) 28%, transparent);
  }

  .rows {
    list-style: none;
    margin: 0;
    padding: 0;
    display: grid;
    gap: 4px;
  }
  .rows > li {
    display: grid;
    grid-template-columns: 1fr auto;
    align-items: center;
    border-radius: 9px;
    background: color-mix(in srgb, #fff 4%, transparent);
  }
  .rows > li.on {
    background: color-mix(in srgb, var(--accent) 22%, transparent);
    box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--accent) 50%, transparent);
  }
  .rows > li.gone {
    opacity: 0.4;
    text-decoration: line-through;
  }
  .go {
    display: grid;
    grid-template-columns: 22px 1fr;
    gap: 9px;
    align-items: center;
    min-height: 44px;
    padding: 5px 4px 5px 9px;
    text-align: start;
    font: inherit;
    color: inherit;
    background: none;
    border: 0;
    cursor: pointer;
    min-width: 0;
  }
  .pip {
    font-size: 11px;
    opacity: 0.7;
    text-align: center;
  }
  .who {
    min-width: 0;
    display: grid;
  }
  .who b {
    font-size: 13px;
    font-weight: 600;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .by {
    font-size: 10.5px;
    opacity: 0.62;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .out {
    min-width: 38px;
    min-height: 38px;
    margin-inline-end: 4px;
    display: grid;
    place-items: center;
    color: inherit;
    opacity: 0.5;
    background: none;
    border: 0;
    border-radius: 8px;
    cursor: pointer;
  }
  .out:hover {
    opacity: 1;
    background: color-mix(in srgb, var(--accent) 24%, transparent);
  }
  .bare {
    margin: 2px 0 0;
    font-size: 11px;
    letter-spacing: 0.08em;
    opacity: 0.5;
  }
  .finding {
    margin-top: 12px;
    padding-top: 12px;
    border-top: 1px solid color-mix(in srgb, var(--accent) 26%, transparent);
  }
  @media (max-width: 560px) {
    .sheet,
    .sheet.adding {
      position: fixed;
      inset: auto 8px calc(8px + env(safe-area-inset-bottom)) 8px;
      width: auto;
      max-height: 72vh;
    }
    .notch {
      display: none;
    }
  }
</style>
