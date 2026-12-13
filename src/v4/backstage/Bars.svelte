<!--
  One figure a day as columns, in the look's own accent: the chart the
  visits a day were drawn as, kept for every daily series in Backstage.
  Each column says its day and number on hover (its whole height is the
  target, not only the painted part), and every number is in the table
  under it. The columns stretch to the width; the words sit outside the
  drawing, so they stay their size on a phone.
-->
<script lang="ts">
  import { niceMax, shortDay } from "./stats";

  let {
    title,
    days,
    values,
    say = (n: number) => String(n),
    id = "",
  }: { title: string; days: string[]; values: number[]; say?: (n: number) => string; id?: string } = $props();

  const W = 12;
  // A short run (a campaign sent over two days) keeps the columns a fortnight's chart has, rather than one column the width of the page;
  // its first and last dates take the same width, so they stand under their own columns.
  const FEW = 14;
  const part = $derived(days.length && days.length < FEW ? `${Math.round((days.length / FEW) * 1000) / 10}%` : undefined);
  const top = $derived(niceMax(values));
  const total = $derived(values.reduce((a, b) => a + b, 0));
  const busiest = $derived(values.reduce((best, v, i) => (v > values[best] ? i : best), 0));
  const summary = $derived(total ? `${title}, ${shortDay(days[0])} to ${shortDay(days[days.length - 1])}: most on ${shortDay(days[busiest])}, ${say(values[busiest])}.` : `${title}: none in this period.`);
</script>

<figure class="chart" data-chart={id || undefined}>
  <figcaption><b>{title}</b>{#if total}<span class="muted">{" · "}scale to {say(top)}</span>{/if}</figcaption>
  <svg viewBox="0 0 {Math.max(1, days.length) * W} 64" preserveAspectRatio="none" role="img" aria-label={summary} style:width={part} class:few={!!part}>
    <line class="base" x1="0" x2={days.length * W} y1="63.5" y2="63.5" vector-effect="non-scaling-stroke" />
    {#each days as d, i (d)}
      {@const h = values[i] ? Math.max(2, (values[i] / top) * 62) : 0}
      <g class="col">
        <title>{d}: {say(values[i] ?? 0)}</title>
        <rect class="hit" x={i * W} y="0" width={W} height="64" />
        {#if h}<rect class="bar" x={i * W + 1.5} y={64 - h} width={W - 3} height={h} rx="1.5" />{/if}
      </g>
    {/each}
  </svg>
  {#if days.length === 1}<div class="x small muted"><span>{shortDay(days[0])}</span></div>
  {:else if days.length}<div class="x small muted" style:width={part} class:few={!!part}><span>{shortDay(days[0])}</span><span>{shortDay(days[days.length - 1])}</span></div>{/if}
  <details class="numbers">
    <summary class="small">The numbers</summary>
    <div class="scroll">
      <table>
        <tbody>{#each days as d, i (d)}{#if values[i]}<tr><td class="mono">{d}</td><td>{say(values[i])}</td></tr>{/if}{:else}<tr><td>—</td></tr>{/each}</tbody>
      </table>
      {#if !total}<p class="small muted">None in this period.</p>{/if}
    </div>
  </details>
</figure>

<style>
  .chart {
    margin: 12px 0;
    min-width: 0;
  }
  figcaption {
    font-size: 13px;
    margin-bottom: 4px;
  }
  svg {
    display: block;
    width: 100%;
    height: 72px;
  }
  /* A short run and its two dates share one width, wide enough for both dates, so each date sits under its own column. */
  .few {
    min-width: 120px;
    max-width: 100%;
  }
  .base {
    stroke: var(--line);
    stroke-width: 1;
  }
  .hit {
    fill: transparent;
  }
  .bar {
    fill: var(--accent);
  }
  .col:hover .bar {
    fill: var(--text);
  }
  .col:hover .hit {
    fill: color-mix(in srgb, var(--text) 6%, transparent);
  }
  .x {
    display: flex;
    justify-content: space-between;
    font-variant-numeric: tabular-nums;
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
  td {
    padding: 2px 12px 2px 0;
  }
  .mono {
    font-family: var(--mono);
  }
</style>
