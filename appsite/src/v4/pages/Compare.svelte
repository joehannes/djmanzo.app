<!--
  djmanzo beside the software DJs already use, said fairly (the island's
  arena until 25 October). Each corner says what the other one does better
  — that is the part a visitor can trust the rest by. Only rows we are sure
  of are in the table; everything else is said in words, with its
  uncertainty.
-->
<script lang="ts">
  import { onMount } from "svelte";
  import { animate } from "../motion";
  import { i18n } from "../i18n.svelte";
  import { COMPARE, RIVALS, ROWS, type Rival } from "../i18n/compare";
  import { PRICING } from "../i18n/pricing";
  import { fill } from "../i18n/sections";
  import { href } from "../router";
  import { COLS, MARKS, PRICES, RIVAL_PAGES, dollars, isRivalSlug, type Col, type Mark } from "../../../shared/rivals";

  /** `/compare/virtualdj`: one rival beside djmanzo. `/compare`: all of them. */
  let { rest = [] }: { rest?: string[] } = $props();

  const w = $derived(COMPARE[i18n.lang]);
  const p = $derived(PRICING[i18n.lang]);
  /** The rival this page is about, or null for the whole table. */
  const focus = $derived(isRivalSlug(rest[0]) ? RIVAL_PAGES[rest[0]] : null);
  const cols = $derived<readonly Col[]>(focus ? ["djmanzo", focus] : COLS);
  const corners = $derived<readonly Rival[]>(focus ? RIVALS.filter((r) => r === focus) : RIVALS);
  let root: HTMLElement;
  onMount(() => animate(root));

  const mark = (v: Mark) => (v === true ? "✓" : v === false ? "—" : w[v]);
  /** What owning it all costs, in the reader's words: "$149 once · $298 for life". */
  function price(c: Col): string {
    const x = PRICES[c];
    if (x.free) return p.free;
    const parts: string[] = [];
    if (x.once) parts.push(`${dollars(x.once)} ${p.per.perpetual}`);
    if (x.lifetime) parts.push(`${dollars(x.lifetime)} ${p.per.lifetime}`);
    if (x.monthly) parts.push(`${dollars(x.monthly)} ${p.per.monthly}`);
    if (x.yearly) parts.push(`${dollars(x.yearly)} ${p.per.yearly}`);
    return parts.join(" · ");
  }
  const cell = (r: (typeof ROWS)[number], c: Col) => (r === "price" ? price(c) : mark(MARKS[r][COLS.indexOf(c)]));
</script>

<div class="compare" data-poster="ink" bind:this={root} data-compare data-compare-focus={focus ?? undefined}>
  <header class="head">
    <div class="wrap">
      <p class="eyebrow">{w.eyebrow}</p>
      {#if focus}
        <h1 class="h1">{fill(w.vs, { name: focus })}</h1>
        <p class="lead">{w.lead}</p>
      {:else}
        <h1 class="h1">{@html w.title}</h1>
        <p class="lead">{w.lead}</p>
      {/if}
    </div>
  </header>

  <div class="wrap body">
    <div class="scroll" data-reveal>
      <table class:pair={!!focus}>
        <thead>
          <tr><th></th>{#each cols as c, i (c)}<th class:us={i === 0}>{c}</th>{/each}</tr>
        </thead>
        <tbody>
          {#each ROWS as r (r)}
            <tr data-row={r}>
              <th scope="row">{w.rows[r]}</th>
              {#each cols as c, i (c)}<td class:us={i === 0} class:price={r === "price"}>{cell(r, c)}</td>{/each}
            </tr>
          {/each}
        </tbody>
      </table>
    </div>
    <p class="dim small">{@html fill(w.checked, { wishes: href("wishes") })}</p>

    <div class="corners" class:one={!!focus}>
      {#each corners as r (r)}
        <article class="corner" data-reveal>
          <h2>{fill(w.vs, { name: r })}</h2>
          <p><b>{fill(w.stronger, { name: r })}</b> {w.rivals[r][0]}</p>
          <p><b>{w.different}</b> {w.rivals[r][1]}</p>
          {#each Object.entries(RIVAL_PAGES) as [slug, col] (slug)}
            {#if col === r && !focus}<p><a href={href("compare", [slug])} data-rival-page={slug}>{fill(w.vs, { name: r })} →</a></p>{/if}
          {/each}
        </article>
      {/each}
    </div>

    <h2 class="h2">{w.notReady}</h2>
    <ul class="gaps">
      {#each w.gaps as g (g)}<li>{@html g}</li>{/each}
    </ul>
    <p class="closing">{@html fill(w.closing, { pricing: href("pricing") })}</p>
    {#if focus}<p class="closing"><a href={href("compare")} data-compare-all>{w.all} →</a></p>{/if}
  </div>
</div>

<style>
  .head {
    padding: calc(var(--bar) + 64px) 0 24px;
  }
  .body {
    padding-bottom: 80px;
  }
  .scroll {
    overflow-x: auto;
    border: 1px solid var(--line);
    border-radius: var(--radius);
    background: var(--surface);
  }
  table {
    width: 100%;
    min-width: 680px;
    border-collapse: collapse;
    font-size: 14px;
  }
  th,
  td {
    padding: 10px 12px;
    text-align: center;
    border-bottom: 1px solid var(--line);
  }
  tbody tr:last-child :is(th, td) {
    border-bottom: 0;
  }
  th[scope="row"] {
    text-align: start;
    font-weight: 500;
  }
  table.pair {
    min-width: 0;
  }
  td.price {
    font-size: 13px;
    white-space: nowrap;
  }
  table.pair td.price {
    white-space: normal;
  }
  .corner a,
  .closing a {
    color: var(--accent);
  }
  .corners.one {
    grid-template-columns: 1fr;
    max-width: 70ch;
  }
  .us {
    background: color-mix(in srgb, var(--accent) 14%, transparent);
    font-weight: 700;
  }
  .small {
    font-size: 13px;
    margin-top: 10px;
  }
  .small :global(a),
  .closing :global(a) {
    color: var(--accent);
  }
  .corners {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(min(100%, 280px), 1fr));
    gap: 16px;
    margin: 36px 0 48px;
  }
  .corner {
    padding: 18px;
    border-radius: var(--radius);
    border: 1px solid var(--line);
    background: var(--surface);
  }
  .corner h2 {
    margin: 0 0 8px;
    font-size: 1.1rem;
  }
  .corner p {
    font-size: 14px;
    color: var(--dim);
  }
  .corner b {
    color: var(--text);
  }
  .gaps {
    display: grid;
    gap: 8px;
    padding-inline-start: 1.2em;
  }
  .closing {
    margin-top: 24px;
    max-width: 70ch;
  }
</style>
