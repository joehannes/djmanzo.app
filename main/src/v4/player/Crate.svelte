<!--
  The crate: what the player can be asked to play. Searching, the region's own
  grooves as chips, an era filter, and the queue. It holds no player of its
  own -- it hands a list to the one in the deck, which is why closing the
  crate cannot stop the sound.
-->
<script lang="ts">
  import { GENRE_BY_ID } from "../../lib/genres";
  import { i18n, t } from "../i18n.svelte";
  import { BOOTH } from "../i18n/booth";
  import { region, skin } from "../region.svelte";
  import { bankOfGenres } from "../skins";
  import { isWorship, type Track } from "./crate";
  import { TRACKS } from "./tracks";
  import { nowPlaying, playQueue, yt } from "./youtube.svelte";

  /**
   * What a record does when it is chosen here.
   *
   * In the playlist this adds to the list rather than replacing it, which is
   * what "adding items" means; on its own the crate still hands the whole
   * list over, as it did when it was a drawer.
   */
  const { onpick }: { onpick?: (track: Track) => void } = $props();
  import { stage } from "./stage.svelte";
  import { deck, setGenre } from "../sound.svelte";

  /** The region's own grooves, as the deck's picker offers them. */
  const grooves = $derived(bankOfGenres(skin(), region.country));
  const chips = $derived([...grooves.local, ...grooves.common].slice(0, 8));

  let find = $state("");
  /**
   * The groove is the deck's own (`deck.genre`), which is also what the booth
   * prints on its vinyl label. One value, so the picker, the booth and these
   * chips can never disagree; `stage.groove` only records whether the crate
   * is filtering by it or showing everything.
   */
  const groove = $derived(stage.groove);
  function pickGroove(g: string | null) {
    stage.groove = stage.groove === g ? null : g;
    if (g && deck.genre !== g) setGenre(g);
  }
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

  /**
   * The still shown for a video, and the walk through its frames on hover.
   *
   * Every YouTube video has three preview frames at `1.jpg`, `2.jpg` and
   * `3.jpg`, taken a quarter, a half and three quarters of the way through.
   * Stepping them under the pointer gives the glance-through without asking
   * the API for anything -- the search is the only call that spends quota.
   * A visitor who asked for less motion gets the still and nothing else.
   */
  let step = $state<Record<string, number>>({});
  let walking: Record<string, ReturnType<typeof setInterval>> = {};
  const frame = (id: string): string => {
    const n = step[id] ?? 0;
    return n === 0 ? `https://i.ytimg.com/vi/${id}/mqdefault.jpg` : `https://i.ytimg.com/vi/${id}/${n}.jpg`;
  };
  function walk(id: string) {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches || walking[id]) return;
    step = { ...step, [id]: 1 };
    walking[id] = setInterval(() => {
      step = { ...step, [id]: ((step[id] ?? 0) % 3) + 1 };
    }, 600);
  }
  function rest(id: string) {
    clearInterval(walking[id]);
    delete walking[id];
    step = { ...step, [id]: 0 };
  }

  /**
   * Searching YouTube itself, not just the records already carried.
   *
   * The key lives on the Worker (`/api/crate/search`), because a Data API key
   * in page JavaScript is a key anyone can lift and spend. Without a key set
   * the endpoint answers `no-key` and this says so rather than looking broken.
   */
  let asking = $state(false);
  let found = $state<Track[]>([]);
  let why = $state("");
  let asked = $state("");

  /**
   * What to look for when nobody has typed anything: the groove being played,
   * in the visitor's own language, with the region's name behind it. Searching
   * for "Merengue" alone returns the world; "Merengue mix" returns what a DJ
   * would actually reach for.
   */
  const standing = $derived.by(() => {
    const g = GENRE_BY_ID[groove ?? deck.genre];
    return g ? `${g.name} mix` : "";
  });
  /** What is actually asked for: what was typed, else the standing query. */
  const query = $derived(find.trim().length >= 2 ? find.trim() : standing);

  $effect(() => {
    const q = query;
    if (q.length < 2) {
      found = [];
      why = "";
      return;
    }
    if (q === asked) return;
    const timer = setTimeout(async () => {
      asked = q;
      asking = true;
      why = "";
      try {
        const r = await fetch(`/api/crate/search?q=${encodeURIComponent(q)}`);
        const body = (await r.json()) as { results?: { id: string; title: string; artist: string }[]; reason?: string };
        found = (body.results ?? []).map((v) => ({ ...v, genres: [], era: "current" as const }));
        why = body.reason ?? "";
      } catch {
        found = [];
        why = "offline";
      } finally {
        asking = false;
      }
    }, find.trim().length >= 2 ? 300 : 0);
    return () => clearTimeout(timer);
  });
  const caps = (s: string) => s.toLocaleUpperCase(i18n.lang);
  const cw = $derived(BOOTH[i18n.lang].crate);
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
      <span>{caps(cw.worshipFirst)}</span>
    </label>
  </div>

  <div class="chips" role="group">
    <button class="chip" class:on={groove === null} onclick={() => (stage.groove = null)}>{caps(cw.all)}</button>
    {#each chips as g (g)}
      {#if GENRE_BY_ID[g]}
        <button class="chip" class:on={groove === g} onclick={() => pickGroove(g)} data-groove={g}>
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

  <div class="from-yt">
    <p class="head mono">
      {caps(cw.from)} · {query}
      {#if asking}<span class="dots" aria-hidden="true">…</span>{/if}
    </p>
    {#if why === "no-key"}
      <p class="why mono">{caps(cw.noKey)}</p>
    {:else if why}
      <p class="why mono">{caps(cw.unreachable)}</p>
    {:else if found.length}
      <!--
        Stills rather than a list. The frame under the pointer walks
        YouTube's own three preview frames (1.jpg, 2.jpg, 3.jpg), which every
        video has and which cost no API quota -- the search itself is 100
        units of a 10,000 a day allowance, so nothing else here spends any.
      -->
      <ul class="grid">
        {#each found as tr, i (tr.id)}
          <li class:playing={nowPlaying()?.id === tr.id}>
            <button
              onclick={() => (onpick ? onpick(tr) : playQueue(found, i))}
              onpointerenter={() => walk(tr.id)}
              onpointerleave={() => rest(tr.id)}
              onfocus={() => walk(tr.id)}
              onblur={() => rest(tr.id)}
            >
              <span class="cap">{tr.title}</span>
              <span class="still">
                <img src={frame(tr.id)} alt="" loading="lazy" decoding="async" width="320" height="180" />
              </span>
              <span class="by mono">{tr.artist}</span>
            </button>
          </li>
        {/each}
      </ul>
    {:else if !asking}
      <p class="why mono">{caps(cw.nothingFound)}</p>
    {/if}
  </div>

  <ul class="records">
    {#each shown as tr, i (tr.id)}
      <li class:playing={nowPlaying()?.id === tr.id}>
        <button onclick={() => (onpick ? onpick(tr) : playQueue(shown, i))}>
          <span class="rec-title">{tr.title}</span>
          <span class="rec-artist">{tr.artist}</span>
          <span class="rec-era mono">{tr.era}</span>
        </button>
      </li>
    {:else}
      <li class="none mono">{caps(cw.nothingHere)}</li>
    {/each}
  </ul>

  {#if yt.dead.length}
    <p class="gone mono">{yt.dead.length} {caps(cw.setAside)}</p>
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
  .from-yt { border-top: 1px solid color-mix(in srgb, var(--accent) 22%, var(--line)); padding-top: 8px; display: grid; gap: 6px; }
  /* Stills, titled above, as a record shop racks its sleeves. */
  .grid { list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: repeat(auto-fill, minmax(132px, 1fr)); gap: 10px; overflow: auto; max-height: min(46vh, 340px); }
  .grid button {
    width: 100%;
    display: grid;
    gap: 4px;
    padding: 0;
    border: 0;
    background: none;
    color: var(--text);
    cursor: pointer;
    text-align: start;
  }
  .grid .cap {
    font-size: 11px;
    line-height: 1.3;
    font-weight: 600;
    display: -webkit-box;
    -webkit-line-clamp: 2;
    line-clamp: 2;
    -webkit-box-orient: vertical;
    overflow: hidden;
    min-height: 2.6em;
  }
  .grid .still {
    display: block;
    aspect-ratio: 16 / 9;
    border-radius: 8px;
    overflow: hidden;
    background: #05070a;
    box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--accent) 26%, transparent);
  }
  .grid .still img { width: 100%; height: 100%; object-fit: cover; display: block; transition: scale 0.25s; }
  .grid button:hover .still img, .grid button:focus-visible .still img { scale: 1.06; }
  .grid button:focus-visible .still { outline: 2px solid var(--accent); outline-offset: 2px; }
  .grid .by { font-size: 9px; letter-spacing: 0.06em; opacity: 0.6; overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
  .grid li.playing .still { box-shadow: inset 0 0 0 2px var(--accent), 0 0 16px -4px var(--accent); }
  .from-yt .head { margin: 0; font-size: 10px; letter-spacing: 0.14em; opacity: 0.6; display: flex; gap: 6px; }
  .why { margin: 0; font-size: 10px; line-height: 1.5; opacity: 0.55; }
</style>
