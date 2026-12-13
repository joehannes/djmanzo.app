<!--
  A few figures a day as lines, one line each, for the sites people came
  from and the countries they were in. At most five lines, in a fixed
  order of colours that stay apart for colour-blind eyes on the site's
  dark looks (and the steps for a light one, picked by `light-dark`); the
  legend names each with its key, and its total, so no line is known by
  its colour alone. Every day is a hover target that reads out every line
  at once; the table under it has each number.
-->
<script lang="ts">
  import { niceMax, shortDay } from "./stats";

  let { title, days, series, id = "" }: { title: string; days: string[]; series: { name: string; values: number[] }[]; id?: string } = $props();

  const W = 20;
  const H = 72;
  const shown = $derived(series.slice(0, 5));
  const top = $derived(niceMax(shown.flatMap((s) => s.values)));
  const width = $derived(Math.max(1, days.length - 1) * W);
  const x = (i: number) => (days.length > 1 ? i * W : i * W + W / 2);
  const y = (v: number) => H - 2 - (v / top) * (H - 6);
  const points = (values: number[]) => (days.length > 1 ? values.map((v, i) => `${x(i)},${y(v)}`).join(" ") : `0,${y(values[0] ?? 0)} ${W},${y(values[0] ?? 0)}`);
  const summary = $derived(`${title}: ${shown.map((s) => `${s.name}, ${s.values.reduce((a, b) => a + b, 0)}`).join("; ") || "none"}.`);
</script>

<figure class="chart" data-chart={id || undefined}>
  <figcaption><b>{title}</b>{#if shown.length}<span class="muted">{" · "}scale to {top}</span>{/if}</figcaption>
  {#if shown.length}
    <ul class="legend">
      {#each shown as s, i (s.name)}<li><span class="key s{i}" aria-hidden="true"></span>{s.name} <span class="muted">{s.values.reduce((a, b) => a + b, 0)}</span></li>{/each}
    </ul>
    <svg viewBox="0 0 {width} {H}" preserveAspectRatio="none" role="img" aria-label={summary}>
      <line class="base" x1="0" x2={width} y1={H - 1.5} y2={H - 1.5} vector-effect="non-scaling-stroke" />
      {#each shown as s, i (s.name)}
        <polyline class="line s{i}" points={points(s.values)} vector-effect="non-scaling-stroke" />
      {/each}
      {#each days as d, i (d)}
        <g class="day">
          <title>{d}: {shown.map((s) => `${s.name} ${s.values[i] ?? 0}`).join(", ")}</title>
          <rect class="hit" x={days.length > 1 ? Math.max(0, x(i) - W / 2) : 0} y="0" width={days.length > 1 ? W : W} height={H} />
          <line class="cross" x1={x(i)} x2={x(i)} y1="0" y2={H} vector-effect="non-scaling-stroke" />
        </g>
      {/each}
    </svg>
    <div class="x small muted"><span>{shortDay(days[0])}</span><span>{shortDay(days[days.length - 1])}</span></div>
    <details class="numbers">
      <summary class="small">The numbers</summary>
      <div class="scroll">
        <table>
          <thead><tr><th>Day</th>{#each shown as s (s.name)}<th>{s.name}</th>{/each}</tr></thead>
          <tbody>
            {#each days as d, i (d)}
              {#if shown.some((s) => s.values[i])}<tr><td class="mono">{d}</td>{#each shown as s (s.name)}<td>{s.values[i] ?? 0}</td>{/each}</tr>{/if}
            {/each}
          </tbody>
        </table>
      </div>
    </details>
  {:else}
    <p class="small muted">None in this period.</p>
  {/if}
</figure>

<style>
  .chart {
    margin: 12px 0;
    min-width: 0;
  }
  figcaption {
    font-size: 13px;
  }
  svg {
    display: block;
    width: 100%;
    height: 88px;
    overflow: visible;
  }
  .base {
    stroke: var(--line);
  }
  .line {
    fill: none;
    stroke-width: 2;
    stroke-linejoin: round;
    stroke-linecap: round;
  }
  /* The categorical order, validated for colour-blind separation and 3:1 against the looks' surfaces. */
  .s0 { --c: #338ced; --c: light-dark(#257de0, #338ced); }
  .s1 { --c: #e76624; --c: light-dark(#f47230, #e76624); }
  .s2 { --c: #00a888; --c: light-dark(#00b894, #00a888); }
  .s3 { --c: #d28e05; --c: light-dark(#f2a600, #d28e05); }
  .s4 { --c: #e24d8b; --c: light-dark(#ee7fac, #e24d8b); }
  .line { stroke: var(--c); }
  .key {
    display: inline-block;
    width: 14px;
    height: 0;
    border-top: 2px solid var(--c);
    margin-inline-end: 6px;
    vertical-align: middle;
  }
  .hit {
    fill: transparent;
  }
  .cross {
    stroke: transparent;
    stroke-width: 1;
  }
  .day:hover .cross {
    stroke: var(--dim);
  }
  .legend {
    list-style: none;
    padding: 0;
    margin: 4px 0;
    display: flex;
    flex-wrap: wrap;
    gap: 4px 14px;
    font-size: 13px;
  }
  .x {
    display: flex;
    justify-content: space-between;
  }
  .muted {
    color: var(--dim);
  }
  .small {
    font-size: 12px;
  }
  .numbers summary {
    cursor: pointer;
    color: var(--dim);
  }
  .scroll {
    overflow-x: auto;
  }
  table {
    border-collapse: collapse;
    font-size: 13px;
    font-variant-numeric: tabular-nums;
  }
  th {
    text-align: left;
    font-weight: 600;
    white-space: nowrap;
  }
  th,
  td {
    padding: 2px 12px 2px 0;
  }
  .mono {
    font-family: var(--mono);
  }
</style>
