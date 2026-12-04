<!--
  The key that opens the player, on every page.

  On the welcome page it takes the reader to the deck and remembers where
  they were, so closing puts them back rather than at the top. Anywhere else
  it must not navigate away from what they were reading, so the player comes
  up as an overlay instead.
-->
<script lang="ts">
  import { i18n } from "../i18n.svelte";
  import { BOOTH } from "../i18n/booth";
  import { pressKey, stage } from "./stage.svelte";
  import { yt } from "./youtube.svelte";

  const { onHome }: { onHome: boolean } = $props();
  const w = $derived(BOOTH[i18n.lang]);
  const showing = $derived(onHome ? stage.open : stage.overlay);
</script>

<div class="key-row" class:away={showing} data-stage-key>
  <button class="key" class:on={showing && stage.tab === "booth"} onclick={() => pressKey(onHome, "booth")} aria-expanded={showing && stage.tab === "booth"}>
    <span aria-hidden="true">⌁</span><span class="label">{w.open.replace(/^[^\p{L}]+/u, "")}</span>
  </button>
  <button class="key crate" class:on={showing && stage.tab === "crate"} onclick={() => pressKey(onHome, "crate")} aria-expanded={showing && stage.tab === "crate"}>
    <span aria-hidden="true">♪</span><span class="label">{w.hw.track}</span>
    {#if yt.playing}<span class="live" aria-hidden="true"></span>{/if}
  </button>
</div>

<style>
  /*
    While the player is showing, the drawer carries its own tabs -- stuck to
    the top of it -- and its own way out, so this row stands down rather than
    float over whatever the drawer happens to be showing. On a phone it was
    landing on the search field.
  */
  .key-row.away { opacity: 0; pointer-events: none; transform: translateY(8px); }
  @media (prefers-reduced-motion: no-preference) {
    .key-row { transition: opacity 0.18s, transform 0.18s; }
  }
  .key-row {
    position: fixed;
    inset: auto auto max(12px, env(safe-area-inset-bottom)) 50%;
    translate: -50% 0;
    z-index: 35;
    display: flex;
    gap: 6px;
    padding: 5px;
    border-radius: 999px;
    background: #0c0e12e6;
    backdrop-filter: blur(10px);
    box-shadow: 0 12px 34px -12px #000, inset 0 0 0 1px color-mix(in srgb, var(--accent) 30%, transparent);
  }
  .key {
    display: flex;
    align-items: center;
    gap: 7px;
    /* 44px tall: the smallest target the guidelines accept on a phone. */
    /* 46, not 44: the border and rounding take a pixel off the measured box. */
    min-height: 46px;
    padding: 0 16px;
    border: 0;
    border-radius: 999px;
    background: none;
    color: var(--text);
    font: 600 13px/1 var(--display, system-ui);
    cursor: pointer;
    white-space: nowrap;
  }
  .key.on {
    background: linear-gradient(180deg, color-mix(in srgb, var(--accent) 92%, #fff), var(--accent));
    color: var(--on-accent, #06131a);
    box-shadow:
      inset 0 1px 0 color-mix(in srgb, #fff 45%, transparent),
      0 0 22px -6px color-mix(in srgb, var(--accent) 75%, transparent);
  }
  .key:not(.on):hover {
    background: #ffffff0d;
  }
  .key:active { translate: 0 1px; }
  .key:focus-visible { outline: 2px solid var(--accent); outline-offset: 3px; }
  .live {
    width: 7px;
    height: 7px;
    border-radius: 50%;
    background: #2bff7a;
    box-shadow: 0 0 8px #2bff7a;
  }
  @media (max-width: 520px) {
    .label { display: none; }
    .key { padding: 0 18px; }
  }
</style>
