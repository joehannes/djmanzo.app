<!--
  One headline figure (a stat tile): what it is, the number, how it moved
  against the period before with an arrow that is never the only sign of
  it, what it was, and a small line of it day by day ending in a dot.
  The whole tile is a button to the section that explains it.
-->
<script lang="ts">
  import type { Kpi } from "./takeaways";

  let { k, partial = false, onopen }: { k: Kpi; partial?: boolean; onopen: (anchor: string) => void } = $props();

  let width = $state(0);
  const H = 28;
  const most = $derived(Math.max(1, ...k.spark));
  const pts = $derived(k.spark.map((v, i) => [k.spark.length > 1 ? 4 + (i / (k.spark.length - 1)) * (width - 8) : width / 2, 4 + (H - 8) * (1 - v / most)] as const));
  const line = $derived(pts.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(" "));
  const end = $derived(pts[pts.length - 1]);
</script>

<button type="button" class="kpi" data-kpi={k.id} onclick={() => onopen(k.anchor)}>
  <span class="label">{k.label}</span>
  <span class="value" data-kpi-value>{k.value}</span>
  {#if k.sub}<span class="sub">{k.sub}</span>{/if}
  {#if k.delta.text}
    <span class="delta" data-delta>
      {#if k.delta.dir}<span class="arrow {k.delta.dir}" aria-hidden="true">{k.delta.dir === "up" ? "▲" : "▼"}</span>{/if}
      <span aria-hidden="true" class:faint={!k.delta.dir}>{k.delta.text === "—" ? "— not comparable" : k.delta.text}</span>
      <span class="sr">{k.delta.said}</span>
    </span>
  {/if}
  {#if k.was}<span class="was" data-was>{k.was}</span>{/if}
  <span class="spark" bind:clientWidth={width} aria-hidden="true">
    {#if width && k.spark.length}
      <svg {width} height={H}>
        <polyline points={line} />
        {#if end}<circle cx={end[0]} cy={end[1]} r="4" class:hollow={partial} />{/if}
      </svg>
    {/if}
  </span>
</button>

<style>
  .kpi {
    display: flex;
    flex-direction: column;
    align-items: stretch;
    gap: 2px;
    min-width: 0;
    padding: 12px 14px 10px;
    border-radius: 12px;
    border: 1px solid var(--line);
    background: var(--raised);
    color: var(--text);
    text-align: left;
    font: inherit;
    cursor: pointer;
    container: kpi / inline-size;
  }
  .kpi:hover {
    border-color: color-mix(in srgb, var(--text) 30%, var(--line));
  }
  .kpi:focus-visible {
    outline: 2px solid var(--text);
    outline-offset: 2px;
  }
  .label {
    font-size: 0.85rem;
    line-height: 1.3;
    color: var(--dim);
  }
  /* Two tiles side by side on a phone: "Pressed download" takes two lines there, so every narrow
     tile keeps room for two and the figures of a row stay level. */
  @container kpi (max-width: 130px) {
    .label {
      min-height: 2.6em;
    }
  }
  .value {
    font: 600 clamp(1.6rem, 6vw, 2rem) / 1.15 var(--body);
    letter-spacing: -0.02em;
    overflow-wrap: anywhere;
  }
  .sub {
    font-size: 0.85rem;
    overflow-wrap: anywhere;
  }
  .delta,
  .was {
    font-size: 0.8rem;
    line-height: 1.4;
  }
  .delta {
    display: flex;
    align-items: baseline;
    gap: 4px;
    margin-top: 4px;
  }
  .arrow {
    font-size: 0.7rem;
  }
  .arrow.up {
    color: var(--good);
  }
  .arrow.down {
    color: var(--bad);
  }
  .faint,
  .was {
    color: var(--dim);
  }
  /* At the foot of the tile, so the lines of a row of tiles sit level. */
  .spark {
    display: block;
    height: 28px;
    margin-top: auto;
    padding-top: 6px;
    box-sizing: content-box;
  }
  svg {
    display: block;
  }
  polyline {
    fill: none;
    stroke: var(--dim);
    stroke-width: 1.5;
    stroke-linejoin: round;
    stroke-linecap: round;
  }
  circle {
    fill: var(--accent);
    stroke: var(--raised);
    stroke-width: 2;
  }
  circle.hollow {
    fill: var(--raised);
    stroke: var(--accent);
    stroke-width: 1.5;
  }
  .sr {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip: rect(0 0 0 0);
    white-space: nowrap;
  }
</style>
