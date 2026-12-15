<!--
  The player away from the welcome page.

  The owner's rule: pressing the key on another page must not carry the
  reader off to the welcome page. So the player comes to them, as a sheet
  over what they were reading, with a close key. The video inside it is the
  same one playing on the welcome page -- the port lends it here and takes it
  back -- so nothing restarts and nothing stops.
-->
<script lang="ts">
  import { i18n, t } from "../i18n.svelte";
  import { BOOTH } from "../i18n/booth";
  import Playlist from "./Playlist.svelte";
  import { register } from "./port.svelte";
  import { stage } from "./stage.svelte";
  import { next, nowPlaying, prev, toggle, yt } from "./youtube.svelte";

  const w = $derived(BOOTH[i18n.lang]);
  let slot: HTMLDivElement | undefined = $state();

  /* While this sheet is up it holds the video; closing hands it straight back. */
  $effect(() => {
    register("overlay", slot ?? null);
    return () => register("overlay", null);
  });
</script>

{#if stage.overlay}
  <div class="sheet" role="dialog" aria-modal="false" aria-label={w.hw.track} data-player-overlay>
    <header>
      <strong>{nowPlaying()?.title ?? w.hw.track}</strong>
      <button class="shut" onclick={() => (stage.overlay = false)} aria-label={w.close}>×</button>
    </header>
    <div class="body">
      <div class="view">
        <div class="slot" bind:this={slot}></div>
        <div class="bar mono">
          <button onclick={prev} aria-label={w.groups.local}>⏮</button>
          <button onclick={toggle} aria-label={yt.playing ? t("hero.stop") : t("hero.play")}>{yt.playing ? "❚❚" : "▶"}</button>
          <button onclick={next} aria-label={w.groups.common}>⏭</button>
          <span class="now">{nowPlaying()?.artist ?? ""}</span>
        </div>
      </div>
      <Playlist inline />
    </div>
  </div>
{/if}

<style>
  .sheet {
    position: fixed;
    inset: auto 0 0;
    z-index: 11;
    max-height: min(86vh, 720px);
    display: grid;
    grid-template-rows: auto 1fr;
    padding: 12px 14px calc(70px + env(safe-area-inset-bottom));
    border-radius: 18px 18px 0 0;
    background: linear-gradient(180deg, color-mix(in srgb, var(--surface) 96%, transparent), var(--bg));
    box-shadow: 0 -24px 60px -20px #000, inset 0 1px 0 color-mix(in srgb, var(--accent) 30%, transparent);
    animation: rise 0.22s ease-out both;
  }
  @keyframes rise { from { translate: 0 18px; opacity: 0; } }
  @media (prefers-reduced-motion: reduce) { .sheet { animation: none; } }
  header { display: flex; align-items: center; gap: 10px; padding-bottom: 10px; }
  header strong { flex: 1 1 auto; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 14px; }
  .shut { width: 40px; height: 40px; border-radius: 10px; border: 1px solid var(--line); background: #0e1116; color: var(--text); font-size: 20px; line-height: 1; cursor: pointer; }
  .body { display: grid; grid-template-columns: minmax(220px, 34%) 1fr; gap: 14px; min-height: 0; overflow: auto; }
  .view { display: grid; gap: 8px; align-content: start; }
  .slot { aspect-ratio: 16 / 9; border-radius: 10px; background: #05070a; box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--accent) 40%, transparent); }
  .bar { display: flex; align-items: center; gap: 6px; }
  .bar button { width: 40px; height: 40px; border-radius: 9px; border: 1px solid color-mix(in srgb, var(--accent) 36%, var(--line)); background: #0e1116; color: var(--text); cursor: pointer; }
  .now { min-width: 0; flex: 1 1 auto; overflow: hidden; white-space: nowrap; text-overflow: ellipsis; font-size: 11px; opacity: 0.75; }
  @media (max-width: 720px) {
    .body { grid-template-columns: 1fr; }
  }
</style>
