<!--
  The one key that reaches the player, on every page.

  There used to be two, because there used to be two tabs in a drawer. The
  drawer is gone -- the booth is the player and stands open -- so there is one
  destination and one key. On the welcome page it travels to the player and
  remembers where the reader was, so the next press puts them back. Anywhere
  else it must not navigate away from what they were reading, so the player
  comes up as an overlay instead.
-->
<script lang="ts">
  import { i18n } from "../i18n.svelte";
  import { BOOTH } from "../i18n/booth";
  import { atTheDeck, pressKey, stage } from "./stage.svelte";
  import { yt } from "./youtube.svelte";

  const { onHome }: { onHome: boolean } = $props();
  const w = $derived(BOOTH[i18n.lang]);
  const showing = $derived(onHome ? atTheDeck() : stage.overlay);
</script>

<div class="key-row" data-stage-key>
  <button class="key crate" class:on={showing} onclick={() => pressKey(onHome)} aria-expanded={showing}>
    <span aria-hidden="true">{showing ? "↩" : "♪"}</span>
    <span class="label">{showing ? w.crate.back : w.crate.player}</span>
    {#if yt.playing}<span class="live" aria-hidden="true"></span>{/if}
  </button>
</div>

<style>
  .key-row {
    position: fixed;
    inset: auto auto max(12px, env(safe-area-inset-bottom)) 50%;
    translate: -50% 0;
    z-index: 9;
    display: flex;
    gap: 8px;
  }
  .key {
    position: relative;
    display: inline-flex;
    align-items: center;
    gap: 8px;
    min-height: 46px;
    padding: 0 18px;
    font: inherit;
    font-size: 13px;
    font-weight: 600;
    color: var(--ink, #f3ece4);
    cursor: pointer;
    border: 0;
    border-radius: 999px;
    background: linear-gradient(180deg, color-mix(in srgb, var(--accent) 22%, #121014), #0c0a0d);
    box-shadow:
      inset 0 0 0 1px color-mix(in srgb, var(--accent) 48%, transparent),
      0 10px 28px rgb(0 0 0 / 0.5);
  }
  .key.on {
    background: linear-gradient(180deg, color-mix(in srgb, var(--accent) 42%, #121014), #0c0a0d);
  }
  .key:hover {
    background: linear-gradient(180deg, color-mix(in srgb, var(--accent) 34%, #121014), #0c0a0d);
  }
  .key:focus-visible {
    outline: 2px solid var(--accent);
    outline-offset: 3px;
  }
  /* A lit pip while something is sounding, so the key says the player is live. */
  .live {
    position: absolute;
    top: 7px;
    right: 9px;
    width: 7px;
    height: 7px;
    border-radius: 50%;
    background: #2bff7a;
    box-shadow: 0 0 8px #2bff7a;
  }
  @media (prefers-reduced-motion: no-preference) {
    .key { transition: background 0.2s; }
  }
</style>
