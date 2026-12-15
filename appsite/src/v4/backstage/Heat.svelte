<!--
  When people visit: the week's days across, the day's hours down, in UTC,
  each square as deep in the look's accent as that hour was busy. It is
  tall rather than wide so it reads on a phone at full size. Each square
  says its day, hour and visits on hover; the busy hours are listed under
  it with their numbers.
-->
<script lang="ts">
  import { WEEKDAYS, hourRange, shade } from "./stats";

  let { heat }: { heat: { weekday: number; hour: number; visits: number }[] } = $props();

  const CELL = 30;
  const ROW = 12;
  const LEFT = 34;
  const TOP = 16;
  const most = $derived(Math.max(0, ...heat.map((h) => h.visits)));
  const at = (d: number, h: number) => heat.find((x) => x.weekday === d && x.hour === h)?.visits ?? 0;
  const busiest = $derived([...heat].sort((a, b) => b.visits - a.visits || a.weekday - b.weekday || a.hour - b.hour).slice(0, 8));
</script>

<figure class="heat" data-insights-heat>
  <figcaption><b>When people visit</b> <span class="muted">· by weekday and hour, UTC</span></figcaption>
  {#if most}
    <svg viewBox="0 0 {LEFT + 7 * CELL} {TOP + 24 * ROW}" role="img" aria-label={`Visits by weekday and hour, UTC. Busiest: ${busiest.slice(0, 3).map((b) => `${WEEKDAYS[b.weekday]} ${hourRange(b.hour)}, ${b.visits}`).join("; ")}.`}>
      {#each WEEKDAYS as w, d (w)}<text class="label" x={LEFT + d * CELL + CELL / 2} y="10" text-anchor="middle">{w.slice(0, 3)}</text>{/each}
      {#each Array.from({ length: 24 }, (_, h) => h) as h (h)}
        {#if h % 3 === 0}<text class="label" x={LEFT - 6} y={TOP + h * ROW + ROW - 3} text-anchor="end">{String(h).padStart(2, "0")}:00</text>{/if}
        {#each WEEKDAYS as w, d (w)}
          {@const v = at(d, h)}
          <rect class="cell" class:none={!v} x={LEFT + d * CELL + 1} y={TOP + h * ROW + 1} width={CELL - 2} height={ROW - 2} rx="2" fill-opacity={v ? shade(v, most) : undefined}>
            <title>{w} {hourRange(h)} UTC: {v} {v === 1 ? "visit" : "visits"}</title>
          </rect>
        {/each}
      {/each}
    </svg>
    <details class="numbers">
      <summary class="small">The busiest hours</summary>
      <ol class="small">{#each busiest as b (`${b.weekday}-${b.hour}`)}<li>{WEEKDAYS[b.weekday]} {hourRange(b.hour)}: {b.visits}</li>{/each}</ol>
    </details>
  {:else}
    <p class="small muted">No visits in this period.</p>
  {/if}
</figure>

<style>
  .heat {
    margin: 12px 0;
    max-width: 380px;
  }
  figcaption {
    font-size: 13px;
    margin-bottom: 4px;
  }
  svg {
    display: block;
    width: 100%;
    height: auto;
  }
  .label {
    font: 9px var(--mono);
    fill: var(--dim);
  }
  .cell {
    fill: var(--accent);
  }
  .cell.none {
    fill: var(--line);
    fill-opacity: 0.45;
  }
  .cell:hover {
    stroke: var(--text);
    stroke-width: 1.5;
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
</style>
