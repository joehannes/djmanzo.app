<!--
  The crate: what the player can be asked to play. Searching, the region's own
  grooves as chips, an era filter, and the queue. It holds no player of its
  own -- it hands a list to the one in the deck, which is why closing the
  crate cannot stop the sound.
-->
<script lang="ts">
  import { GENRE_BY_ID } from "../../lib/genres";
  import { i18n, t } from "../i18n.svelte";
  import { region, skin } from "../region.svelte";
  import { bankOfGenres } from "../skins";
  import { isWorship, type Track } from "./crate";
  import { TRACKS } from "./tracks";
  import { nowPlaying, playQueue, yt } from "./youtube.svelte";

  /** The region's own grooves, as the deck's picker offers them. */
  const grooves = $derived(bankOfGenres(skin(), region.country));
  const chips = $derived([...grooves.local, ...grooves.common].slice(0, 8));

  let find = $state("");
  let groove = $state<string | null>(null);
  let era = $state<Track["era"] | null>(null);
  /** The owner's preference: worship first. A sort, never a filter. */
  let worshipFirst = $state(true);

  /** Letters in order, not necessarily together, so "dspto" finds Despacito. */
  function loose(needle: string, hay: string): boolean {
    const n = needle.toLowerCase();
    const h = hay.toLowerCase();
    let i = 0;
    for (const ch of h) if (ch === n[i]) i += 1;
    return i === n.length;
  }

  const shown = $derived.by(() => {
    let list = TRACKS.filter((tr) => !yt.dead.includes(tr.id));
    if (groove) list = list.filter((tr) => tr.genres.includes(groove!));
    if (era) list = list.filter((tr) => tr.era === era);
    if (find.trim()) list = list.filter((tr) => loose(find.trim(), `${tr.artist} ${tr.title}`));
    return worshipFirst ? [...list].sort((a, b) => Number(isWorship(b)) - Number(isWorship(a))) : list;
  });

  const ERAS: Track["era"][] = ["80s", "90s", "00s", "10s", "current", "evergreen"];
  const caps = (s: string) => s.toLocaleUpperCase(i18n.lang);
</script>

<div class="crate">
  <div class="find">
    <input
      type="search"
      bind:value={find}
      placeholder={t("hero.grooves")}
      aria-label={t("hero.grooves")}
      data-crate-find
    />
    <label class="worship mono">
      <input type="checkbox" bind:checked={worshipFirst} />
      <span>{caps("worship first")}</span>
    </label>
  </div>

  <div class="chips" role="group">
    <button class="chip" class:on={groove === null} onclick={() => (groove = null)}>{caps("all")}</button>
    {#each chips as g (g)}
      {#if GENRE_BY_ID[g]}
        <button class="chip" class:on={groove === g} onclick={() => (groove = groove === g ? null : g)} data-groove={g}>
          {GENRE_BY_ID[g].emoji} {GENRE_BY_ID[g].name}
        </button>
      {/if}
    {/each}
  </div>

  <div class="chips eras" role="group">
    {#each ERAS as e (e)}
      <button class="chip small" class:on={era === e} onclick={() => (era = era === e ? null : e)}>{e}</button>
    {/each}
  </div>

  <ul class="records">
    {#each shown as tr, i (tr.id)}
      <li class:playing={nowPlaying()?.id === tr.id}>
        <button onclick={() => playQueue(shown, i)}>
          <span class="rec-title">{tr.title}</span>
          <span class="rec-artist">{tr.artist}</span>
          <span class="rec-era mono">{tr.era}</span>
        </button>
      </li>
    {:else}
      <li class="none mono">{caps("nothing here")}</li>
    {/each}
  </ul>

  {#if yt.dead.length}
    <p class="gone mono">{yt.dead.length} {caps("could not be played and were set aside")}</p>
  {/if}
</div>

<style>
  .crate { display: grid; gap: 10px; min-height: 0; }
  .find { display: flex; gap: 10px; align-items: center; flex-wrap: wrap; }
  .find input[type="search"] {
    flex: 1 1 180px;
    min-width: 0;
    padding: 9px 12px;
    border-radius: 9px;
    border: 1px solid color-mix(in srgb, var(--accent) 34%, var(--line));
    background: #0b0d11;
    color: var(--text);
    font: inherit;
  }
  .worship { display: flex; align-items: center; gap: 6px; font-size: 10px; letter-spacing: 0.08em; opacity: 0.85; cursor: pointer; }
  .chips { display: flex; flex-wrap: wrap; gap: 6px; }
  .chip {
    padding: 6px 11px;
    border-radius: 999px;
    border: 1px solid color-mix(in srgb, var(--accent) 28%, var(--line));
    background: #11141a;
    color: var(--text);
    font-size: 12px;
    cursor: pointer;
  }
  .chip.small { font-size: 10px; padding: 4px 9px; letter-spacing: 0.06em; }
  .chip.on { background: var(--accent); color: var(--on-accent, #06131a); border-color: transparent; }
  .records { list-style: none; margin: 0; padding: 0; display: grid; gap: 4px; overflow: auto; max-height: min(42vh, 320px); }
  .records li button {
    width: 100%;
    display: grid;
    grid-template-columns: 1fr auto;
    gap: 2px 10px;
    text-align: start;
    padding: 8px 10px;
    border-radius: 8px;
    border: 0;
    background: #0e1116;
    color: var(--text);
    cursor: pointer;
  }
  .records li.playing button { background: color-mix(in srgb, var(--accent) 22%, #0e1116); }
  .rec-title { font-weight: 600; font-size: 13px; }
  .rec-artist { grid-column: 1; font-size: 11px; opacity: 0.68; }
  .rec-era { grid-row: 1 / span 2; align-self: center; font-size: 10px; opacity: 0.55; }
  .none, .gone { margin: 0; font-size: 11px; opacity: 0.6; padding: 6px 2px; }
</style>
