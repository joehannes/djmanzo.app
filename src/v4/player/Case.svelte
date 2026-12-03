<!--
  The case, drawn. Everything here is artwork: the object's outline, the
  sculpting that makes it read as moulded rather than filled, the recessed
  well the video window sits in, and the keys' own bevels.

  Nothing in this file is interactive. The controls, the readouts and the
  video are ordinary HTML placed over it from the same coordinates
  (`cases.ts`, `place()`), because an iframe cannot live inside SVG.
-->
<script lang="ts">
  import { BOX, CASES, type Case } from "./cases";
  import type { SkinId } from "../skins";

  /** `cases` lets a proposal set be rendered beside the shipped one, for choosing. */
  const { skin, accent, cases = CASES }: { skin: SkinId; accent: string; cases?: Record<SkinId, Case> } = $props();
  const c = $derived(cases[skin]);
  const [light, dark, lip] = $derived(c.tone);
  /** A part's paint, resolved against the case's own tones. */
  const paint = (p: string) => (p === "body" ? light : p === "shade" ? dark : p === "light" ? lip : p === "ink" ? c.ink : p);
  const uid = $derived(`case-${skin}`);
  const polka = $derived(c.finish === "polka");
  /* Trash polka is three colours and no modelling: black, white, one red. */
  const RED = "#c81e32";
  const INK = "#111113";
  const PAPER = "#efe9e1";
</script>

<svg
  class="art"
  viewBox="0 0 {BOX.w} {BOX.h}"
  preserveAspectRatio="xMidYMid meet"
  aria-hidden="true"
  focusable="false"
>
  <defs>
    <!-- The body: lit from the upper left, falling away to the lower right. -->
    <linearGradient id="{uid}-body" x1="0.15" y1="0" x2="0.8" y2="1">
      <stop offset="0" stop-color={lip} />
      <stop offset="0.22" stop-color={light} />
      <stop offset="0.75" stop-color={dark} />
      <stop offset="1" stop-color={dark} />
    </linearGradient>
    <!-- The specular: where the light actually sits on a curved shell. -->
    <radialGradient id="{uid}-spec" cx="0.3" cy="0.16" r="0.5">
      <stop offset="0" stop-color="#ffffff" stop-opacity="0.5" />
      <stop offset="0.55" stop-color="#ffffff" stop-opacity="0.09" />
      <stop offset="1" stop-color="#ffffff" stop-opacity="0" />
    </radialGradient>
    <!-- The rolled edge: a bright lip above, a dark underside below. -->
    <linearGradient id="{uid}-bevel" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#ffffff" stop-opacity="0.75" />
      <stop offset="0.4" stop-color="#ffffff" stop-opacity="0.12" />
      <stop offset="0.62" stop-color="#000000" stop-opacity="0.3" />
      <stop offset="1" stop-color="#000000" stop-opacity="0.85" />
    </linearGradient>
    <!-- A key's own dome. -->
    <radialGradient id="{uid}-key" cx="0.38" cy="0.3" r="0.75">
      <stop offset="0" stop-color={lip} />
      <stop offset="0.5" stop-color={light} />
      <stop offset="1" stop-color={dark} />
    </radialGradient>
    <!-- The well the screen is sunk into. -->
    <linearGradient id="{uid}-well" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#000000" stop-opacity="0.85" />
      <stop offset="1" stop-color="#000000" stop-opacity="0.35" />
    </linearGradient>
    <filter id="{uid}-cast" x="-20%" y="-20%" width="140%" height="150%">
      <feDropShadow dx="0" dy="10" stdDeviation="12" flood-color="#000" flood-opacity="0.55" />
    </filter>
    <clipPath id="{uid}-in"><path d={c.body} /></clipPath>
  </defs>

  <g filter={polka ? undefined : `url(#${uid}-cast)`}>
    <!-- The object itself. Flat where the finish is polka; modelled otherwise. -->
    <path d={c.body} fill={polka ? INK : `url(#${uid}-body)`} />
    <!-- Its detail. In polka the marks are the design; in sculpted they are under the light. -->
    <g clip-path="url(#{uid}-in)">
      {#each c.parts as part, i (i)}
        {#if part.stroke}
          <path
            d={part.d}
            fill="none"
            stroke={polka ? paint(part.paint) : paint(part.paint)}
            stroke-width={part.stroke}
            stroke-linecap={polka ? "butt" : "round"}
            opacity={part.opacity ?? 1}
          />
        {:else}
          <path d={part.d} fill={paint(part.paint)} opacity={part.opacity ?? 1} />
        {/if}
      {/each}
      {#if !polka}
        <!-- The light on the shell, over the detail so it reads as one surface. -->
        <path d={c.body} fill="url(#{uid}-spec)" />
      {/if}
    </g>
    {#if polka}
      <!-- One hard contour. No roll, no light: the edge is a cut, not a moulding. -->
      <path d={c.body} fill="none" stroke={PAPER} stroke-width="2" />
    {:else}
      <!-- The rolled edge, last, so nothing is drawn over it. -->
      <path d={c.body} fill="none" stroke="url(#{uid}-bevel)" stroke-width="3" />
      <path d={c.body} fill="none" stroke={accent} stroke-width="1" opacity="0.35" />
    {/if}

    <!-- The well the video window sinks into. -->
    <rect
      x={c.screen.x - 5}
      y={c.screen.y - 5}
      width={c.screen.w + 10}
      height={c.screen.h + 10}
      rx={polka ? 0 : (c.screen.r ?? 8) + 4}
      fill={polka ? PAPER : `url(#${uid}-well)`}
      stroke={polka ? RED : accent}
      stroke-width={polka ? 3 : 1}
      stroke-opacity={polka ? 1 : 0.45}
    />

    <!-- The keys, each domed and seated in its own shadow. -->
    {#each c.keys as k, i (i)}
      {#if polka}
        <!-- Stamped, not domed: a filled disc and a ring, as a rubber stamp prints. -->
        <circle cx={k.cx} cy={k.cy} r={k.r} fill={i === 0 ? RED : PAPER} />
        <circle cx={k.cx} cy={k.cy} r={k.r + 4} fill="none" stroke={PAPER} stroke-width="1.5" opacity="0.65" />
      {:else}
        <circle cx={k.cx} cy={k.cy} r={k.r + 2} fill="#000" opacity="0.45" />
        <circle cx={k.cx} cy={k.cy} r={k.r} fill="url(#{uid}-key)" />
        <circle cx={k.cx} cy={k.cy} r={k.r} fill="none" stroke="url(#{uid}-bevel)" stroke-width="1.6" />
      {/if}
    {/each}
  </g>
</svg>

<style>
  .art {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    pointer-events: none;
    overflow: visible;
  }
</style>
