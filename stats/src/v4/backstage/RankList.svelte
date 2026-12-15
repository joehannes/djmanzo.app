<!--
  Ranked bars: one row per thing, its name and its number in text, and a
  thin bar under them to the same scale (12 px, a 4 px rounded end, square
  at the start). The numbers are all in the words, so the bars only help
  the eye; "Other" rows are in the dim ink. Rows past `top` wait behind
  "Show all".
-->
<script lang="ts" module>
  export interface RankRow {
    key: string;
    name: string;
    /** The machine name or more detail, on hover. */
    title?: string;
    value: number;
    /** What the number says: "38%", "12 visits". */
    text: string;
    /** A second, quieter note after it: "▲ +12". */
    note?: string;
    other?: boolean;
  }
</script>

<script lang="ts">
  import CsvButton from "./CsvButton.svelte";
  import { pct } from "./stats";

  let {
    rows,
    label,
    top = 8,
    of,
    empty = "None in these days.",
    csv,
    id,
    inline = false,
  }: {
    rows: RankRow[];
    label: string;
    top?: number;
    /** The scale's whole: the largest row when not said. */
    of?: number;
    empty?: string;
    csv?: { name: string; from: string; to: string; header: string[]; rows: (string | number | null)[][] };
    id?: string;
    /** Name, bar and number on one line: for a short, fixed list such as the days of the week. */
    inline?: boolean;
  } = $props();

  let all = $state(false);
  const most = $derived(of ?? Math.max(0, ...rows.map((r) => r.value)));
  const shown = $derived(all ? rows : rows.slice(0, top));
</script>

{#if rows.length}
  <ul class="rank" class:inline aria-label={label} data-rank={id}>
    {#each shown as r (r.key)}
      <li class:other={r.other} title={r.title}>
        <span class="name">{r.name}</span>
        <span class="val">{r.text}{#if r.note}<span class="note">{" "}{r.note}</span>{/if}</span>
        <span class="bar" aria-hidden="true"><span style:width={pct(r.value, most)}></span></span>
      </li>
    {/each}
  </ul>
  <div class="tools">
    {#if rows.length > top}<button type="button" class="tool" aria-expanded={all} onclick={() => (all = !all)}>{all ? "Show fewer" : `Show all ${rows.length}`}</button>{/if}
    {#if csv}<CsvButton {...csv} />{/if}
  </div>
{:else}
  <p class="small muted">{empty}</p>
{/if}

<style>
  .rank {
    list-style: none;
    margin: 0;
    padding: 0;
    display: grid;
    gap: 8px;
  }
  li {
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto;
    gap: 2px 12px;
    font-size: 14px;
    line-height: 1.35;
  }
  .name {
    min-width: 0;
    overflow-wrap: anywhere;
  }
  .val {
    text-align: right;
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
  }
  .note {
    color: var(--dim);
    font-size: 12px;
  }
  .bar {
    grid-column: 1 / -1;
    display: block;
    height: 12px;
  }
  .bar span {
    display: block;
    height: 100%;
    min-width: 0;
    border-radius: 0 4px 4px 0;
    background: var(--accent);
  }
  .inline li {
    grid-template-columns: 6.5em minmax(0, 1fr) auto;
    align-items: center;
  }
  .inline .bar {
    grid-column: 2;
    grid-row: 1;
  }
  .inline .val {
    grid-column: 3;
    min-width: 2.5em;
  }
  .other .name {
    color: var(--dim);
    font-style: italic;
  }
  .other .bar span {
    background: color-mix(in srgb, var(--dim) 60%, transparent);
  }
  .tools {
    display: flex;
    gap: 6px 14px;
    margin-top: 8px;
  }
  .tool {
    background: none;
    border: 0;
    padding: 2px 0;
    color: var(--dim);
    font: 500 12px/1.4 var(--body);
    text-decoration: underline;
    text-underline-offset: 3px;
    cursor: pointer;
  }
  .tool:hover,
  .tool:focus-visible {
    color: var(--text);
  }
  .muted {
    color: var(--dim);
  }
  .small {
    font-size: 12px;
  }
</style>
