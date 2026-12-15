<!--
  One figure per day (or per hour) as columns, drawn in CSS pixels so a
  column is never wider than 24 px, with a 4 px rounded top and a square
  foot. The period before, when there is one, is a line in the dim ink, not
  a second colour; today, counted so far, is an outline. A hairline grid
  with three clean ticks; the axis names the first, middle and last day.

  Every number is reachable three ways: a tooltip on hover, the same
  tooltip from the keyboard (Tab to the chart, then the arrow keys, Home and
  End; Escape hides it), said aloud to a screen reader as the keys move,
  and a table under "Show as table", with a CSV.
  Nothing moves on its own, so reduced motion has nothing to stop.
-->
<script lang="ts" module>
  export interface ColumnItem {
    key: string;
    /** On the axis: "24 Nov", "18". */
    label: string;
    /** In the tooltip and the table: "Tue 24 Nov". */
    long: string;
    value: number;
    /** The same point of the period before: null where there is nothing to set beside it. */
    before?: number | null;
    beforeLong?: string;
    /** Today, counted so far. */
    partial?: boolean;
    /** A day before visits were recorded at all. */
    unrecorded?: boolean;
  }
</script>

<script lang="ts">
  import CsvButton from "./CsvButton.svelte";
  import { axisWidth, compact, niceMax } from "./stats";

  let {
    id,
    title,
    items,
    unit = "",
    say = (n: number) => n.toLocaleString("en-GB"),
    tick = compact,
    beforeName = "the days before",
    ticks,
    height = 140,
    empty = "None in these days.",
    csv,
    note = "",
    valueName,
    csvValue = (n: number) => n,
    keyName = "Day",
  }: {
    id: string;
    title: string;
    items: ColumnItem[];
    unit?: string;
    say?: (n: number) => string;
    /** A number on the y axis: short, so "1.5M" stays inside the chart where "1,500,000" ran off its left edge. */
    tick?: (n: number) => string;
    beforeName?: string;
    /** Which items the x axis names; the first, middle and last when not said. */
    ticks?: number[];
    height?: number;
    empty?: string;
    csv?: { name: string; from: string; to: string };
    note?: string;
    /** The value column's head in the table and the CSV, when the unit does not say it: "Money (EUR)". */
    valueName?: string;
    /** A value as the CSV keeps it: money in whole units of its currency, never in cents a spreadsheet would read as euros. */
    csvValue?: (n: number) => number;
    /** What one column is, as the table and the CSV head it: "Day", or "Hour" (never guessed from the count: 24 days are days). */
    keyName?: string;
  } = $props();

  const uid = $props.id();
  let width = $state(0);
  let active = $state<number | null>(null);
  let keyed = $state(false);
  /** Where the mouse last was: the page scrolling under a mouse standing still makes the browser say it entered a column. */
  let pointer = { x: NaN, y: NaN };
  function hover(i: number, e: PointerEvent) {
    const still = e.clientX === pointer.x && e.clientY === pointer.y;
    pointer = { x: e.clientX, y: e.clientY };
    // While the keyboard reads the chart, only a mouse that moves takes over.
    if (keyed && still) return;
    keyed = false;
    active = i;
  }
  let table = $state(false);

  const TOP = 8;
  const FOOT = 22;
  const hasBefore = $derived(items.some((d) => d.before != null));
  const total = $derived(items.reduce((a, d) => a + d.value, 0));
  const blank = $derived(!total && !items.some((d) => d.before));
  const top = $derived(niceMax(items.flatMap((d) => [d.value, d.before ?? 0])));
  /** Grid lines with a number each: a middle one only when it is a whole number (a scale of 1 has none). */
  const gridAt = $derived(top % 2 ? [0, top] : [0, top / 2, top]);
  /** The y axis as wide as its longest number needs. */
  const AXIS = $derived(axisWidth(gridAt.map(tick)));
  const plotW = $derived(Math.max(0, width - AXIS));
  const plotH = $derived(height - TOP - FOOT);
  const slot = $derived(items.length ? plotW / items.length : 0);
  const bar = $derived(Math.max(2, Math.min(24, slot - 2)));
  const y = (v: number) => TOP + plotH - (v / top) * plotH;
  const cx = (i: number) => AXIS + slot * i + slot / 2;
  const axisTicks = $derived(ticks ?? (items.length > 2 ? [0, Math.floor((items.length - 1) / 2), items.length - 1] : items.map((_, i) => i)));
  const unitOf = (n: number) => (unit ? ` ${unit}` : "");
  const cap = (s: string) => (s ? s[0].toUpperCase() + s.slice(1) : s);
  /** The table's and the CSV's heads: what each column is, in words. */
  const heads = $derived([keyName, valueName ?? (unit ? cap(unit) : "Value"), ...(hasBefore ? [cap(beforeName)] : [])]);

  /** A column with a 4 px rounded top and a square foot. */
  function column(i: number, v: number): string {
    const x = cx(i) - bar / 2;
    const h = Math.max(1, (v / top) * plotH);
    const yy = TOP + plotH - h;
    const r = Math.min(4, bar / 2, h);
    const base = TOP + plotH;
    return `M${x},${base}V${yy + r}Q${x},${yy} ${x + r},${yy}H${x + bar - r}Q${x + bar},${yy} ${x + bar},${yy + r}V${base}Z`;
  }

  /** The period before as steps, broken where there is nothing to set beside. */
  const beforePath = $derived.by(() => {
    let d = "";
    let open = false;
    items.forEach((it, i) => {
      if (it.before == null) {
        open = false;
        return;
      }
      const x0 = AXIS + slot * i;
      const yy = y(it.before);
      d += open ? `V${yy}H${x0 + slot}` : `M${x0},${yy}H${x0 + slot}`;
      open = true;
    });
    return d;
  });

  /** Runs of days before recording began, as bands. */
  const bands = $derived.by(() => {
    const out: { from: number; to: number }[] = [];
    items.forEach((it, i) => {
      if (!it.unrecorded) return;
      const last = out[out.length - 1];
      if (last && last.to === i - 1) last.to = i;
      else out.push({ from: i, to: i });
    });
    return out;
  });

  const busiest = $derived(items.reduce((b, d, i) => (d.value > (items[b]?.value ?? -1) ? i : b), 0));
  const summary = $derived(
    blank
      ? `${title}: ${empty}`
      : `${title}, ${items[0]?.long} to ${items[items.length - 1]?.long}: ${say(total)}${unitOf(total)} in all, most on ${items[busiest]?.long} (${say(items[busiest]?.value ?? 0)}). Use the arrow keys to read each.`,
  );

  function key(e: KeyboardEvent) {
    const n = items.length;
    if (!n) return;
    const at = active ?? n - 1;
    const to = e.key === "ArrowRight" ? Math.min(n - 1, at + 1) : e.key === "ArrowLeft" ? Math.max(0, at - 1) : e.key === "Home" ? 0 : e.key === "End" ? n - 1 : null;
    if (e.key === "Escape") {
      active = null;
      return;
    }
    if (to == null) return;
    e.preventDefault();
    keyed = true;
    active = to;
  }

  /** One column in words, as a screen reader is told it when the arrow keys reach it. */
  const spoken = (d: ColumnItem) =>
    `${d.long}: ${say(d.value)}${unitOf(d.value)}${d.partial ? " so far" : ""}${d.before != null ? `; ${beforeName}: ${say(d.before)}` : ""}${d.unrecorded ? "; not recorded yet" : ""}`;

  const tipLeft = $derived(active == null ? 0 : Math.min(Math.max(cx(active), 80), Math.max(80, width - 80)));
  // A day goes into the CSV as 2026-12-14, which a spreadsheet reads as a date; an hour as its words.
  const csvRows = $derived(items.map((d) => [/^\d{4}-\d{2}-\d{2}$/.test(d.key) ? d.key : d.long, csvValue(d.value), ...(hasBefore ? [d.before == null ? "" : csvValue(d.before)] : [])]));
</script>

<svelte:window onpointermove={(e) => (pointer = { x: e.clientX, y: e.clientY })} />

<figure class="columns" data-chart={id}>
  <figcaption>
    <b>{title}</b>
    {#if hasBefore && !blank}
      <span class="legend" aria-hidden="true"><i class="swatch"></i>these days <i class="line"></i>{beforeName}</span>
    {/if}
  </figcaption>
  {#if blank}
    <p class="empty small muted" data-chart-empty>{empty}</p>
  {:else}
    <div class="plot" bind:clientWidth={width} style:height="{height}px">
      {#if width}
        <!-- One Tab stop for the chart; the arrow keys move between its columns (a roving focus inside one group). -->
        <!-- svelte-ignore a11y_no_noninteractive_tabindex, a11y_no_noninteractive_element_interactions -->
        <svg
          {width}
          {height}
          role="group"
          tabindex="0"
          aria-label={summary}
          aria-describedby={active != null ? `${uid}-tip` : undefined}
          onkeydown={key}
          onfocus={() => {
            keyed = true;
            active ??= items.length - 1;
          }}
          onblur={() => {
            keyed = false;
            active = null;
          }}
          onpointerleave={() => {
            if (!keyed) active = null;
          }}
        >
          <defs>
            <pattern id="{uid}-hatch" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
              <line x1="0" y1="0" x2="0" y2="6" class="hatch" />
            </pattern>
          </defs>
          {#each bands as b (b.from)}
            <rect x={AXIS + slot * b.from} y={TOP} width={slot * (b.to - b.from + 1)} height={plotH} fill="url(#{uid}-hatch)" />
            {#if slot * (b.to - b.from + 1) > 110}<text class="band-label" x={AXIS + slot * b.from + 6} y={TOP + 14}>not recorded yet</text>{/if}
          {/each}
          {#each gridAt as t (t)}
            <line class="grid" x1={AXIS} x2={width} y1={Math.round(y(t)) + 0.5} y2={Math.round(y(t)) + 0.5} />
            <text class="tick y" x={AXIS - 6} y={y(t) + 4} text-anchor="end">{tick(t)}</text>
          {/each}
          {#if active != null}
            <rect class="hover" x={AXIS + slot * active} y={TOP} width={slot} height={plotH} />
          {/if}
          {#each items as d, i (d.key)}
            {#if d.value > 0}
              <path d={column(i, d.value)} class="bar" class:partial={d.partial} class:on={active === i && keyed} />
            {/if}
          {/each}
          {#if beforePath}<path d={beforePath} class="before" />{/if}
          {#each axisTicks as i (i)}
            {#if items[i]}
              <text class="tick" x={cx(i)} y={height - 6} text-anchor={i === 0 && items.length > 1 ? "start" : i === items.length - 1 && items.length > 1 ? "end" : "middle"} dx={i === 0 && items.length > 1 ? -slot / 2 + 2 : i === items.length - 1 && items.length > 1 ? slot / 2 - 2 : 0}>{items[i].label}</text>
            {/if}
          {/each}
          {#each items as d, i (d.key)}
            <rect
              class="hit"
              x={AXIS + slot * i}
              y="0"
              width={slot}
              height={height - FOOT + 4}
              role="presentation"
              onpointerenter={(e) => hover(i, e)}
            />
          {/each}
        </svg>
        {#if active != null && items[active]}
          {@const d = items[active]}
          <div class="tip" role="tooltip" id="{uid}-tip" style:left="{tipLeft}px">
            <b>{say(d.value)}{unitOf(d.value)}</b>{#if d.partial}<span> so far</span>{/if}
            <span class="muted">{d.long}</span>
            {#if d.before != null}<span class="muted">{beforeName}: {say(d.before)}{d.beforeLong ? ` (${d.beforeLong})` : ""}</span>{/if}
            {#if d.unrecorded}<span class="muted">not recorded yet</span>{/if}
          </div>
        {/if}
      {/if}
    </div>
    <!-- What the arrow keys reach, said aloud as it changes: the tooltip is for the eye. -->
    <p class="sr" aria-live="polite" data-chart-said>{keyed && active != null && items[active] ? spoken(items[active]) : ""}</p>
  {/if}
  {#if note}<p class="small muted note">{note}</p>{/if}
  <div class="tools">
    <button type="button" class="tool" aria-expanded={table} aria-controls="{uid}-table" onclick={() => (table = !table)} data-chart-table-toggle>{table ? "Hide the table" : "Show as table"}</button>
    {#if csv}<CsvButton name={csv.name} from={csv.from} to={csv.to} header={heads} rows={csvRows} />{/if}
  </div>
  {#if table}
    <div class="scroll" id="{uid}-table">
      <table data-chart-table>
        <thead><tr>{#each heads as h, i (i)}<th scope="col" class:num={i > 0}>{h}</th>{/each}</tr></thead>
        <tbody>
          {#each items as d (d.key)}
            <tr><td>{d.long}{d.partial ? " (so far)" : ""}{d.unrecorded ? " (not recorded)" : ""}</td><td class="num">{say(d.value)}</td>{#if hasBefore}<td class="num">{d.before == null ? "—" : say(d.before)}</td>{/if}</tr>
          {/each}
        </tbody>
      </table>
    </div>
  {/if}
</figure>

<style>
  .columns {
    margin: 0 0 12px;
    min-width: 0;
  }
  figcaption {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    gap: 4px 16px;
    font-size: 14px;
    margin-bottom: 6px;
  }
  .legend {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    font-size: 12px;
    color: var(--dim);
  }
  .swatch {
    display: inline-block;
    width: 10px;
    height: 10px;
    border-radius: 2px 2px 0 0;
    background: var(--accent);
  }
  .line {
    display: inline-block;
    width: 16px;
    height: 0;
    margin-left: 8px;
    border-top: 2px solid var(--dim);
  }
  .plot {
    position: relative;
    width: 100%;
  }
  svg {
    display: block;
    overflow: visible;
    font-family: var(--body);
  }
  svg:focus-visible {
    outline: 2px solid var(--text);
    outline-offset: 4px;
    border-radius: 4px;
  }
  .grid {
    stroke: var(--line);
    stroke-width: 1;
  }
  .tick {
    fill: var(--dim);
    font-size: 11px;
    font-variant-numeric: tabular-nums;
  }
  .bar {
    fill: var(--accent);
  }
  .bar.partial {
    fill: color-mix(in srgb, var(--accent) 18%, transparent);
    stroke: var(--accent);
    stroke-width: 1.5;
  }
  .bar.on {
    stroke: var(--text);
    stroke-width: 2;
  }
  .before {
    fill: none;
    stroke: var(--dim);
    stroke-width: 2;
    stroke-linejoin: round;
    stroke-linecap: round;
  }
  .hover {
    fill: color-mix(in srgb, var(--text) 7%, transparent);
  }
  .hit {
    fill: transparent;
  }
  .hatch {
    stroke: var(--line);
    stroke-width: 2;
  }
  .band-label {
    fill: var(--dim);
    font-size: 11px;
  }
  .tip {
    position: absolute;
    top: 0;
    transform: translate(-50%, -100%);
    display: grid;
    gap: 2px;
    min-width: 120px;
    max-width: 220px;
    padding: 8px 10px;
    border-radius: 8px;
    border: 1px solid var(--line);
    background: var(--surface);
    box-shadow: 0 8px 24px -12px #000;
    font-size: 12px;
    line-height: 1.35;
    pointer-events: none;
    z-index: 3;
  }
  .sr {
    position: absolute;
    width: 1px;
    height: 1px;
    margin: 0;
    overflow: hidden;
    clip: rect(0 0 0 0);
    white-space: nowrap;
  }
  .tip b {
    font-size: 15px;
    color: var(--text);
  }
  .empty {
    margin: 4px 0 8px;
  }
  .note {
    margin: 6px 0 0;
  }
  .tools {
    display: flex;
    flex-wrap: wrap;
    gap: 6px 14px;
    margin-top: 6px;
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
  .scroll {
    overflow-x: auto;
    max-height: 320px;
    overflow-y: auto;
    margin-top: 6px;
  }
  table {
    border-collapse: collapse;
    font-size: 13px;
  }
  th,
  td {
    padding: 3px 14px 3px 0;
    text-align: left;
    border-bottom: 1px solid color-mix(in srgb, var(--text) 8%, transparent);
  }
  .num {
    text-align: right;
    font-variant-numeric: tabular-nums;
  }
  .muted {
    color: var(--dim);
  }
  .small {
    font-size: 12px;
  }
</style>
