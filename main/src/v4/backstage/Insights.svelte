<!--
  Insights, for the crew: how the site is doing, in the order the questions
  come. One range at the top drives everything (7, 30 or 90 days, this
  month, or two days of your own), set beside the period before only as far
  as that can be done honestly (`worker/insights.ts`: `periods`,
  `coverage`). Then five headline figures, a few plain sentences on what
  stands out, and the sections behind them: Traffic, Where they come from,
  What they do, Money and licences, Campaigns, Community, and How this is
  counted. Every chart has its table and a CSV; nothing of fewer than
  three visits reaches this page.
-->
<script lang="ts">
  import { api, post } from "../../lib/api";
  import Columns, { type ColumnItem } from "./Columns.svelte";
  import CsvButton from "./CsvButton.svelte";
  import Kpi from "./Kpi.svelte";
  import MoneyView from "./Money.svelte";
  import RankList, { type RankRow } from "./RankList.svelte";
  import { pageName, pressLabel, sourceName, whoName } from "./labels";
  import { apiQuery, offsetName, readRange, saveRange, toQuery, type RangeId, type RangeState } from "./range";
  import { compact, countAnd, delta, hourRange, ofVisits, pct, plural, rate, shortDay, trialsBeside, WEEKDAYS } from "./stats";
  import { againstName, kpis, takeaways } from "./takeaways";
  import type { InsightsAnswer, Report } from "./types";

  let { active, onpanel }: { active: boolean; onpanel: (panel: string) => void } = $props();

  const tz = -new Date().getTimezoneOffset();
  const store = (() => {
    try {
      return typeof localStorage === "undefined" ? null : localStorage;
    } catch {
      return null;
    }
  })();

  const first = readRange(typeof location === "undefined" ? "" : location.search, store);
  let range = $state<RangeState>(first);
  let data = $state<InsightsAnswer | null>(null);
  let loading = $state(false);
  let failed = $state<string | null>(null);
  let updated = $state<Date | null>(null);
  let asked = 0;

  // Two days of the crew's own, while they are being chosen.
  let customOpen = $state(first.range === "custom");
  let customFrom = $state(first.from ?? "");
  let customTo = $state(first.to ?? "");
  const today = new Date().toISOString().slice(0, 10);
  const oldest = new Date(Date.now() - 89 * 86_400_000).toISOString().slice(0, 10);

  async function load() {
    const mine = ++asked;
    loading = true;
    failed = null;
    try {
      const got = await api<InsightsAnswer>(`/api/admin/insights?${apiQuery(range, tz)}`);
      if (mine !== asked) return;
      data = got;
      updated = new Date();
      // A reading of the days before these is not a reading of these: it is put away, and one still on its way is not shown.
      adviceAsked++;
      advice = null;
      advising = false;
      adviceError = null;
    } catch (e) {
      if (mine !== asked) return;
      failed = (e as Error).message;
      // The days chosen could not be read: the figures of the days before them are not left under the new choice.
      data = null;
    } finally {
      if (mine === asked) loading = false;
    }
  }

  function choose(next: RangeState) {
    range = next;
    saveRange(next, store);
    try {
      const q = toQuery(next, location.search);
      q.set("panel", "insights");
      history.replaceState(history.state, "", `${location.pathname}?${q}`);
    } catch {
      /* the address is a nicety */
    }
    void load();
  }
  const pick = (id: RangeId) => {
    if (id === "custom") {
      customOpen = !customOpen;
      if (!customFrom) customFrom = data?.report.period.from ?? oldest;
      if (!customTo) customTo = data?.report.period.to ?? today;
      return;
    }
    customOpen = false;
    choose({ range: id, compare: range.compare });
  };
  function applyCustom(e: SubmitEvent) {
    e.preventDefault();
    if (!customFrom || !customTo) return;
    choose({ range: "custom", from: customFrom, to: customTo, compare: range.compare });
  }

  // Loaded the first time the panel is opened.
  let started = false;
  $effect(() => {
    if (active && !started) {
      started = true;
      void load();
    }
  });

  // --- The sections: open or closed as last left, all open on a wide screen at first, Traffic only on a phone.
  const SECTIONS = [
    ["ins-traffic", "Traffic"],
    ["ins-sources", "Where they come from"],
    ["ins-behaviour", "What they do"],
    ["ins-money", "Money and licences"],
    ["ins-campaigns", "Campaigns"],
    ["ins-community", "Community"],
    ["ins-method", "How this is counted"],
  ] as const;
  type SectionId = (typeof SECTIONS)[number][0];
  const OPEN_KEY = "djmanzo.insights.open";
  // Every section has its key from the start and is bound both ways: a section the crew opens stays
  // open however many others open with it (setting `open` one way let the page close it again).
  function firstOpen(): Record<SectionId, boolean> {
    const narrow = typeof matchMedia === "function" && matchMedia("(max-width: 620px)").matches;
    let kept: Record<string, boolean> = {};
    try {
      kept = JSON.parse(store?.getItem(OPEN_KEY) ?? "{}") ?? {};
    } catch {
      kept = {};
    }
    return Object.fromEntries(SECTIONS.map(([id]) => [id, typeof kept[id] === "boolean" ? kept[id] : id === "ins-method" ? false : narrow ? id === "ins-traffic" : true])) as Record<SectionId, boolean>;
  }
  let open = $state(firstOpen());
  function toggled(e: Event) {
    // Read the section itself: the binding may not have caught up when this runs.
    const d = e.currentTarget as HTMLDetailsElement;
    if (d.id in open) open[d.id as SectionId] = d.open;
    try {
      store?.setItem(OPEN_KEY, JSON.stringify(open));
    } catch {
      /* kept for this visit only */
    }
  }
  /**
   * How far down the screen what stays pinned over the page reaches: the site's bar, and Backstage's own
   * row of sections under it, which takes three rows on a phone (the page's scroll padding allows for one).
   */
  function pinnedBottom(): number {
    let bottom = 0;
    for (const e of document.querySelectorAll<HTMLElement>("header, nav")) {
      const cs = getComputedStyle(e);
      if (cs.position !== "fixed" && cs.position !== "sticky") continue;
      const r = e.getBoundingClientRect();
      // A sticky one sits at its `top` once the page has scrolled past it.
      const end = cs.position === "fixed" ? r.bottom : (parseFloat(cs.top) || 0) + r.height;
      if (end < innerHeight / 2) bottom = Math.max(bottom, end);
    }
    return bottom;
  }
  function jump(id: string) {
    if (id in open) open[id as SectionId] = true;
    const el = document.getElementById(id);
    if (!el) return;
    (el as HTMLDetailsElement).open = true;
    const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
    // The section's heading lands just under what is pinned, never behind it, where the focus goes too.
    scrollTo({ top: Math.max(0, el.getBoundingClientRect().top + scrollY - pinnedBottom() - 12), behavior: calm ? "auto" : "smooth" });
    el.querySelector("summary")?.focus({ preventScroll: true });
  }

  // --- The AI's second opinion, and the rules of thumb.
  let advice = $state<{ saw: string; change: string; why: string }[] | null>(null);
  let advisedBy = $state("");
  let advising = $state(false);
  let adviceError = $state<string | null>(null);
  let allIdeas = $state(false);
  let adviceAsked = 0;
  async function askAdvice() {
    const mine = ++adviceAsked;
    advising = true;
    adviceError = null;
    try {
      const got = await post<{ ideas: { saw: string; change: string; why: string }[]; by?: string }>("/api/admin/insights/advice", Object.fromEntries(new URLSearchParams(apiQuery(range, tz))));
      if (mine !== adviceAsked) return;
      advice = got.ideas;
      advisedBy = got.by ?? "";
    } catch (e) {
      if (mine === adviceAsked) adviceError = (e as Error).message;
    } finally {
      if (mine === adviceAsked) advising = false;
    }
  }

  // --- Words for the period.
  const day = (d: string) => shortDay(d);
  const long = (d: string) => {
    const t = new Date(`${d}T00:00:00Z`);
    return Number.isNaN(t.getTime()) ? d : t.toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });
  };
  const n = (x: number) => x.toLocaleString("en-GB");

  function context(r: Report): string {
    const p = r.period;
    const c = r.coverage;
    const parts = [`${day(p.from)} – ${day(p.to)}${p.partial ? " (today so far)" : ""}`];
    if (p.before) parts.push(`against ${day(p.before.from)} – ${day(p.before.to)}${p.partial ? ", to the same time of day" : ""}`);
    if (c.recorded && c.recorded > (p.before?.from ?? p.from)) parts.push(`visits recorded since ${day(c.recorded)}`);
    parts.push(`hours in your time, ${offsetName(p.tz)}`);
    if (updated) parts.push(`updated ${updated.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })}`);
    return parts.join(" · ");
  }
  function compareNote(r: Report): string | null {
    const c = r.coverage;
    if (r.period.why === "too-long") return "Visits are kept 90 days, so there is nothing whole to set beside this. Shop figures are not compared either.";
    if (r.period.why === "off") return null;
    if (c.why === "nothing") return "Nothing recorded yet: visits are counted from the first page someone opens.";
    if (c.why === "too-little") return `Visits were first recorded on ${day(c.recorded!)}: too little before to compare visits. Shop figures are compared in full.`;
    if (c.mode === "per-day") return `Visits were first recorded on ${day(c.recorded!)}, so visits are compared a day at a time over the ${plural(c.beforeDays, "recorded day")} before.`;
    return null;
  }

  const r = $derived(data?.report ?? null);
  const m = $derived(data?.money ?? null);
  const tiles = $derived(r ? kpis(r, m) : []);
  const said = $derived(r ? takeaways(r, m) : []);
  // "Too few to read into" is said once, above, as what stands out; not again as a thing to try.
  const ideas = $derived((data?.ideas ?? []).filter((i) => i.area !== "too early"));
  const against = $derived(r ? againstName(r) : "");
  const csvRange = $derived(r ? { from: r.period.from, to: r.period.to } : { from: "", to: "" });

  // Traffic.
  const dailyItems = $derived<ColumnItem[]>(
    r
      ? r.daily.map((d, i) => ({
          key: d.day,
          label: day(d.day),
          long: long(d.day),
          value: d.visits,
          before: d.before,
          beforeLong: r.period.before && i < r.period.before.days ? long(new Date(Date.parse(`${r.period.before.from}T00:00:00Z`) + i * 86_400_000).toISOString().slice(0, 10)) : undefined,
          partial: r.period.partial && i === r.daily.length - 1,
          unrecorded: r.coverage.recorded == null || d.day < r.coverage.recorded,
        }))
      : [],
  );
  const hourItems = $derived<ColumnItem[]>(r ? r.hours.map((v, h) => ({ key: String(h), label: String(h), long: hourRange(h), value: v })) : []);
  function busiest(r: Report): string | null {
    const out: string[] = [];
    let best = -1;
    let at = 0;
    for (let h = 0; h < 24; h++) {
      const two = r.hours[h] + r.hours[(h + 1) % 24];
      if (two > best) [best, at] = [two, h];
    }
    if (best >= 3) out.push(`${String(at).padStart(2, "0")}:00–${String((at + 2) % 24).padStart(2, "0")}:00`);
    const w = r.weekdays.reduce((b, v, i) => (v > r.weekdays[b] ? i : b), 0);
    if (r.weekdays[w] >= 3) out.push(`${WEEKDAYS[w]}s`);
    return out.length ? `Busiest: ${out.join(" and ")}.` : null;
  }
  const perVisit = (f: { pages: number; viewed: number }) => (f.viewed ? f.pages / f.viewed : null);
  const oneOnly = (f: { single: number; viewed: number }) => (f.viewed ? f.single / f.viewed : null);

  // Where they come from.
  const sourceRows = $derived(r?.sources ?? []);

  const WHO = [
    ["country", "Country"],
    ["lang", "Language"],
    ["device", "Device"],
    ["look", "Look"],
  ] as const;
  const whoRows = (kind: (typeof WHO)[number][0]): RankRow[] => {
    if (!r) return [];
    const rows = r.who[kind];
    const top = rows.filter((x) => x.value != null).slice(0, 5);
    const rest = rows.filter((x) => x.value != null).slice(5).reduce((a, x) => a + x.visits, 0) + (rows.find((x) => x.value == null)?.visits ?? 0);
    const out: RankRow[] = top.map((x) => ({ key: String(x.value), name: whoName(kind, x.value), title: x.value || undefined, value: x.visits, text: `${Math.round((x.visits / Math.max(1, r.now.visits)) * 100)}%` }));
    if (rest >= 3) out.push({ key: "~other", name: "Other", value: rest, text: `${Math.round((rest / Math.max(1, r.now.visits)) * 100)}%`, other: true });
    return out;
  };

  // What they do.
  const did = $derived<RankRow[]>(
    r
      ? (
          [
            ["looked at the features", r.now.features],
            ["looked at the prices", r.now.pricing],
            ["pressed download", r.now.download],
            ["pressed “Try free”", r.now.trial],
            ["started a checkout", r.now.checkout],
            ["started signing in", r.now.signin],
          ] as const
        ).map(([name, v]) => ({ key: name, name: name[0].toUpperCase() + name.slice(1), value: v, text: countAnd(v, r.now.visits) }))
      : [],
  );
  const pressRows = $derived<RankRow[]>(r ? r.clicks.map((c) => ({ key: c.what ?? "~other", name: pressLabel(c.what), title: c.what ?? undefined, value: c.visits, text: plural(c.visits, "visit"), other: c.what == null })) : []);
  const sectionRows = $derived<RankRow[]>(
    r
      ? [...r.sections]
          .filter((s) => s.share != null)
          .sort((a, b) => (b.share ?? 0) - (a.share ?? 0))
          .map((s) => ({ key: s.section, name: s.section, value: s.share ?? 0, text: `${Math.round((s.share ?? 0) * 100)}%` }))
      : [],
  );
  let allPages = $state(false);
  const missed = $derived(r ? r.searches.filter((s) => s.found === 0) : []);
  const found = $derived(r ? r.searches.filter((s) => s.found !== 0) : []);

  // Community.
  const COMMUNITY: Record<string, string> = { posts: "New posts", comments: "Comments", packs: "Packs listed", ratings: "Ratings", "pack downloads": "Pack downloads" };

  // Campaigns, with what their own vouchers were taken: a gift when it gives the edition, a discount code when it takes part off.
  // (Promo codes name a campaign in words of the crew's own, never an outreach campaign, so they are not counted here.)
  const campaignTaken = (id: string) => m?.vouchers.filter((v) => v.campaign === id).reduce((a, v) => a + v.taken, 0) ?? 0;
  const when = (ms: number) => new Date(ms).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
</script>

<!-- A change against the period before, in a table: the arrow in the good or bad ink and never alone.
     The Worker sends no "before" of fewer than 3 visits (it says null), so that is said in words. -->
{#snippet change(now: number, before: number | null)}
  {#if before == null}<span class="muted">was under 3</span>{:else}
    {@const d = delta(now, before, { against })}
    {#if d.dir}<span class="arrow {d.dir}" aria-hidden="true">{d.dir === "up" ? "▲" : "▼"}</span>{/if}
    <span class="sr">{d.said}</span><span aria-hidden="true">{d.text}</span>
  {/if}
{/snippet}

<div class="insights" aria-busy={loading} class:busy={loading && !!data}>
  <!-- The range: one row of controls over everything it scopes. -->
  <div class="rangebar" role="group" aria-label="Which days">
    <div class="chips">
      {#each [["7d", "7 days"], ["30d", "30 days"], ["90d", "90 days"], ["month", "This month"], ["custom", "Custom"]] as [id, name] (id)}
        <button type="button" class="chip" aria-pressed={range.range === id} aria-expanded={id === "custom" ? customOpen : undefined} onclick={() => pick(id as RangeId)} data-range={id}>{name}</button>
      {/each}
      <label class="compare">
        <input type="checkbox" checked={range.compare} onchange={(e) => choose({ ...range, compare: (e.currentTarget as HTMLInputElement).checked })} data-compare />
        Compare with the period before
      </label>
    </div>
    {#if customOpen}
      <form class="custom" onsubmit={applyCustom} data-custom>
        <label>From <input type="date" bind:value={customFrom} min={oldest} max={today} required /></label>
        <label>To <input type="date" bind:value={customTo} min={oldest} max={today} required /></label>
        <button class="btn ghost small">Show these days</button>
        <span class="small muted">Visits are kept 90 days. Days run midnight to midnight UTC.</span>
      </form>
    {/if}
    <p class="context small muted" aria-live="polite" data-insights-context>
      {#if r}{context(r)}{:else if loading}Reading the numbers…{/if}
    </p>
  </div>

  {#if failed}
    <div class="failed" role="alert" data-insights-error>
      <p><b>Could not load the statistics.</b> <span class="small muted">{failed}</span></p>
      <button type="button" class="btn ghost small" onclick={load}>Try again</button>
    </div>
  {/if}

  {#if !r}
    {#if !failed}
      <div class="kpis" aria-hidden="true">
        {#each Array(5) as _, i (i)}<div class="skeleton tile"></div>{/each}
      </div>
      <div class="skeleton line"></div>
      <div class="skeleton line short"></div>
    {/if}
  {:else}
    {@const note = compareNote(r)}
    <div class="kpis" data-insights-stats>
      {#each tiles as k (k.id)}<Kpi {k} partial={r.period.partial} onopen={jump} />{/each}
    </div>
    {#if note}<p class="small muted" data-insights-before>{note}</p>{:else if r.period.before}<p class="small muted" data-insights-before>Under each figure, {against}. Orders count on the day they were paid; test payments are left out.</p>{/if}

    <section class="standout" aria-labelledby="ins-standout">
      <div class="standout-head">
        <h3 class="h3" id="ins-standout">What stands out</h3>
        <button type="button" class="btn ghost small" onclick={askAdvice} disabled={advising || !r.now.visits} data-insights-advice>{advising ? "Reading…" : "Ask the AI for a second opinion"}</button>
      </div>
      <ul class="said" data-takeaways>
        {#each said as t (t.text)}
          <li>{t.text} <button type="button" class="to" onclick={() => jump(t.anchor)}>→ {t.section}</button></li>
        {/each}
      </ul>
      {#if adviceError}<p class="small muted" role="alert">{adviceError}</p>{/if}
      {#if advice}
        <div class="advice" data-advice>
          {#if advisedBy}<p class="small muted" data-insights-advised>A second opinion, read by {advisedBy} from these numbers and the shop's. It can be wrong.</p>{/if}
          <ol>
            {#each advice as a, i (i)}<li><b>{a.saw}</b><br />{a.change} <span class="muted">— {a.why}</span></li>{/each}
          </ol>
        </div>
      {/if}
      {#if ideas.length}
        <details class="try" data-insights-ideas>
          <summary>What to try ({ideas.length})</summary>
          <ul>
            {#each allIdeas ? ideas : ideas.slice(0, 3) as idea, i (i)}
              <li><b>{idea.saw}</b> {idea.idea}</li>
            {/each}
          </ul>
          {#if ideas.length > 3}<button type="button" class="tool" onclick={() => (allIdeas = !allIdeas)}>{allIdeas ? "Show fewer" : `Show ${ideas.length - 3} more`}</button>{/if}
          <p class="small muted">Rules of thumb read from the numbers: where to look, not what is true.</p>
        </details>
      {/if}
    </section>

    <nav class="jump" aria-label="Sections">
      <span class="small muted">Jump to</span>
      {#each SECTIONS as [id, name] (id)}<button type="button" class="chip small-chip" onclick={() => jump(id)}>{name}</button>{/each}
    </nav>

    <!-- Traffic -->
    <details id="ins-traffic" class="sec" bind:open={open["ins-traffic"]} ontoggle={toggled}>
      <summary><h3 class="h3">Traffic</h3><span class="small muted">{plural(r.now.visits, "visit")}</span></summary>
      {#if r.coverage.recorded == null}
        <p class="muted" data-traffic-empty>Nothing recorded yet: visits are counted from the first page someone opens.</p>
      {:else if !r.now.visits}
        <p class="muted" data-traffic-empty>No visits in these days.</p>
      {:else}
        <Columns
          id="daily"
          title="Visits a day"
          items={dailyItems}
          unit="visits"
          beforeName={against}
          csv={{ name: "daily", ...csvRange }}
          note={r.period.partial ? `Today is counted so far${dailyItems.some((d) => d.before != null) ? ", and set beside the same hours before" : ""}. Days run midnight to midnight UTC.` : "Days run midnight to midnight UTC."}
        />
        {@const busy = busiest(r)}
        <div class="two">
          <div>
            <Columns id="hours" title="When they come, by the hour ({offsetName(r.period.tz)})" items={hourItems} unit="visits" keyName="Hour" ticks={[0, 6, 12, 18, 23]} height={120} csv={{ name: "hours", ...csvRange }} />
          </div>
          <div>
            <h4>Which days</h4>
            <RankList
              id="weekdays"
              label="Visits by weekday"
              top={7}
              inline
              rows={WEEKDAYS.map((w, i) => ({ key: w, name: w, value: r.weekdays[i], text: n(r.weekdays[i]) }))}
              csv={{ name: "weekdays", ...csvRange, header: ["Weekday", "Visits"], rows: WEEKDAYS.map((w, i) => [w, r.weekdays[i]]) }}
            />
          </div>
        </div>
        <p class="line" data-traffic-line>
          {#if busy}{busy}{/if}
          Pages a visit <b>{perVisit(r.now)?.toFixed(1) ?? "—"}</b>{#if r.before && perVisit(r.before) != null}{" "}<span class="muted">(was {perVisit(r.before)!.toFixed(1)})</span>{/if}
          · One page and gone <b>{oneOnly(r.now) == null ? "—" : `${Math.round(oneOnly(r.now)! * 100)}%`}</b>{#if r.before && oneOnly(r.before) != null}{" "}<span class="muted">(was {Math.round(oneOnly(r.before)! * 100)}%)</span>{/if}
        </p>
      {/if}
    </details>

    <!-- Where they come from -->
    <details id="ins-sources" class="sec" bind:open={open["ins-sources"]} ontoggle={toggled}>
      <summary><h3 class="h3">Where they come from</h3><span class="small muted">{plural(sourceRows.length, "source")}</span></summary>
      {#if !r.now.visits}
        <p class="muted">No visits in these days.</p>
      {:else}
        <table class="rows" data-sources>
          <thead><tr><th scope="col">Source</th><th scope="col" class="num">Visits</th><th scope="col" class="num">Share</th>{#if r.coverage.mode === "whole"}<th scope="col" class="num">Change</th>{/if}<th scope="col" class="num">Pressed download</th></tr></thead>
          <tbody>
            {#each sourceRows as s (s.value ?? "~other")}
              <tr class:faint={s.value == null || s.value === ""}>
                <th scope="row" class="name">{sourceName(s.value)}<span class="bar" aria-hidden="true"><span style:width={pct(s.visits, sourceRows[0]?.visits)}></span></span></th>
                <td class="num" data-label="visits">{n(s.visits)}</td>
                <td class="num" data-label="of all">{Math.round((s.visits / Math.max(1, r.now.visits)) * 100)}%</td>
                {#if r.coverage.mode === "whole"}<td class="num" data-label={s.before == null ? "" : "against before"}>{@render change(s.visits, s.before)}</td>{/if}
                <td class="num" data-label="pressed download">{s.download == null ? `under 3 of ${n(s.visits)}` : rate(s.download, s.visits)}</td>
              </tr>
            {/each}
          </tbody>
        </table>
        <div class="tools">
          <CsvButton name="sources" {...csvRange} header={["Source", "Visits", "Share", "Before", "Pressed download"]} rows={sourceRows.map((s) => [sourceName(s.value), s.visits, Math.round((s.visits / Math.max(1, r.now.visits)) * 100) / 100, s.before, s.download])} />
        </div>
        {#if r.coverage.mode !== "whole" && r.period.before}<p class="small muted">Change by site is shown only when the period before was recorded throughout.</p>{/if}
        <div class="who" data-who>
          {#each WHO as [kind, name] (kind)}
            {@const rows = whoRows(kind)}
            <div>
              <h4>{name}</h4>
              <RankList id={kind} label="Visits by {name.toLowerCase()}" {rows} top={6} of={r.now.visits} csv={{ name: kind, ...csvRange, header: [name, "Visits"], rows: rows.map((x) => [x.name, x.value]) }} />
            </div>
          {/each}
        </div>
      {/if}
    </details>

    <!-- What they do -->
    <details id="ins-behaviour" class="sec" bind:open={open["ins-behaviour"]} ontoggle={toggled}>
      <summary><h3 class="h3">What they do</h3><span class="small muted">{rate(r.now.download, r.now.visits)} pressed download</span></summary>
      {#if !r.now.visits}
        <p class="muted">No visits in these days.</p>
      {:else}
        {@const before = r.before && r.coverage.mode !== "none" ? r.before : null}
        <h4>The journey</h4>
        <ol class="journey" data-journey>
          <li><span>Visits</span><span class="bar" aria-hidden="true"><span style:width="100%"></span></span><b>{n(r.now.visits)}</b></li>
          <li>
            <span>Pressed download</span><span class="bar" aria-hidden="true"><span style:width={pct(r.now.download, r.now.visits)}></span></span><b>{n(r.now.download)}</b>
            <span class="rate" data-journey-download>{ofVisits(r.now.download, r.now.visits)}{#if before}{" "}<span class="muted">(was {rate(before.download, before.visits)})</span>{/if}</span>
          </li>
          <li class="shopline" aria-hidden="true"><span>in the shop, the same days · not followed person by person</span></li>
          <li>
            <span>Trials started</span><span class="bar" aria-hidden="true"><span style:width={pct(m?.trials.started ?? 0, r.now.visits)}></span></span><b>{m?.trials.started ?? 0}</b>
            <span class="rate" data-journey-trials>{trialsBeside(m?.trials.started ?? 0, r.now.download) ?? "\u00a0"}</span>
          </li>
          <li>
            <span>Bought or given</span><span class="bar" aria-hidden="true"><span style:width={pct((m?.paid ?? 0) + (m?.gifts.taken ?? 0), r.now.visits)}></span></span><b>{(m?.paid ?? 0) + (m?.gifts.taken ?? 0)}</b>
            <span class="rate">{plural(m?.paid ?? 0, "paid order")}, {plural(m?.gifts.taken ?? 0, "gift")} taken</span>
          </li>
        </ol>
        {#if m?.conversion[0]}
          {@const w = m.conversion[0].windows.find((x) => x.days === 30)}
          {#if w}<p class="small muted">Trials that bought, person by person: {w.trials ? `${rate(w.paid, w.trials)} within 30 days, of the ${plural(w.trials, "trial")} at least that old` : "no trial is 30 days old yet"}. A visit is never tied to an order, so the shop's steps are set beside the visits, not counted through them.</p>{/if}
        {/if}

        <div class="two">
          <div>
            <h4>What visits did <span class="small muted">(a visit can do several)</span></h4>
            <RankList id="did" label="What visits did" rows={did} top={6} of={r.now.visits} />
          </div>
          <div>
            <h4>Pressed</h4>
            <RankList id="pressed" label="Buttons pressed, by visits" rows={pressRows} top={10} empty="Nothing pressed by three visits or more." csv={{ name: "presses", ...csvRange, header: ["Pressed", "Name kept", "Visits", "Times"], rows: r.clicks.map((c) => [pressLabel(c.what), c.what, c.visits, c.times]) }} />
          </div>
        </div>

        <h4>Pages</h4>
        {#if r.pages.length}
          <table class="rows" data-insights-pages>
            <thead><tr><th scope="col">Page</th><th scope="col" class="num">Visits</th>{#if r.coverage.mode === "whole"}<th scope="col" class="num">Change</th>{/if}<th scope="col" class="num">Time on it</th><th scope="col" class="num">Came in here</th><th scope="col" class="num">Left from here</th></tr></thead>
            <tbody>
              {#each allPages ? r.pages : r.pages.slice(0, 10) as p (p.path ?? "~other")}
                <tr class:faint={p.path == null}>
                  <th scope="row" class="name"><span class="mono">{pageName(p.path)}</span><span class="bar" aria-hidden="true"><span style:width={pct(p.visits, r.pages[0]?.visits)}></span></span></th>
                  <td class="num" data-label="visits">{n(p.visits)}</td>
                  {#if r.coverage.mode === "whole"}<td class="num" data-label={p.before == null ? "" : "against before"}>{@render change(p.visits, p.before)}</td>{/if}
                  <td class="num" data-label="on it">{p.seconds == null ? "—" : `${Math.round(p.seconds)} s`}</td>
                  <td class="num" data-label="came in" data-came-in>{p.entries == null ? "fewer than 3" : n(p.entries)}</td>
                  <td class="num" data-label="left">{p.exits == null ? "fewer than 3" : countAnd(p.exits, p.visits)}</td>
                </tr>
              {/each}
            </tbody>
          </table>
          <div class="tools">
            {#if r.pages.length > 10}<button type="button" class="tool" aria-expanded={allPages} onclick={() => (allPages = !allPages)}>{allPages ? "Show fewer" : `Show all ${r.pages.length}`}</button>{/if}
            <CsvButton name="pages" {...csvRange} header={["Page", "Visits", "Views", "Before", "Seconds", "Came in", "Left"]} rows={r.pages.map((p) => [pageName(p.path), p.visits, p.views, p.before, p.seconds, p.entries, p.exits])} />
          </div>
        {:else}<p class="small muted">No page had three visits or more.</p>{/if}

        <div class="two">
          <div data-insights-searches>
            <h4>Searched and found nothing</h4>
            {#if missed.length}
              <ul class="words">{#each missed as s (s.where + s.words)}<li><b>“{s.words}”</b> <span class="muted">on <span class="mono">{s.where}</span> · {plural(s.visits, "visit")}</span></li>{/each}</ul>
            {:else}<p class="small muted">Nothing that three visits or more searched for came up empty.</p>{/if}
            <h4>Searched</h4>
            {#if found.length}
              <ul class="words">{#each found.slice(0, 10) as s (s.where + s.words)}<li>“{s.words}” <span class="muted">on <span class="mono">{s.where}</span> · {plural(s.visits, "visit")}{s.found != null ? ` · found ${s.found}` : ""}</span></li>{/each}</ul>
            {:else}<p class="small muted">No search made by three visits or more.</p>{/if}
            {#if r.few.searches}<p class="small muted">And {plural(r.few.searches, "other search", "other searches")}, each by fewer than 3 visits, not listed.</p>{/if}
          </div>
          <div data-insights-asks>
            <h4>Asked the assistant</h4>
            {#if r.asks.length}
              <ul class="words">{#each r.asks.slice(0, 5) as a (a.words)}<li>“{a.words}” <span class="muted">· {plural(a.visits, "visit")}</span></li>{/each}</ul>
            {:else}<p class="small muted">No question asked by three visits or more.</p>{/if}
            {#if r.few.asks}<p class="small muted">And {plural(r.few.asks, "other question")}, each by fewer than 3 visits, not listed.</p>{/if}
            <h4>How far down the home page</h4>
            <RankList id="home" label="How far down the home page visits read" rows={sectionRows} top={8} of={1} empty={r.homeVisits ? "No section reached by three visits or more." : "No home page visits in these days."} />
          </div>
        </div>
      {/if}
    </details>

    <!-- Money and licences -->
    <details id="ins-money" class="sec" bind:open={open["ins-money"]} ontoggle={toggled}>
      <summary><h3 class="h3">Money and licences</h3><span class="small muted">{plural(m?.paid ?? 0, "paid order")}</span></summary>
      {#if m}<MoneyView {m} {against} />{/if}
    </details>

    <!-- Campaigns -->
    <details id="ins-campaigns" class="sec" bind:open={open["ins-campaigns"]} ontoggle={toggled}>
      <summary><h3 class="h3">Campaigns</h3><span class="small muted">{r.campaigns.length ? "the latest, since each began" : "none yet"}</span></summary>
      {#if r.campaigns.length}
        <ul class="camps" data-insights-campaigns>
          {#each r.campaigns as c (c.id)}
            {@const taken = campaignTaken(c.id)}
            <li>
              <p><b>{c.name}</b> <span class="small muted">· {c.lastSent ? `last sent ${when(c.lastSent)}` : `made ${when(c.created)}, nothing sent yet`}</span></p>
              <ol class="steps">
                <li><b>{c.sent}</b> sent</li>
                <li><b>{c.wroteBack}</b> wrote back{#if c.sent >= 20}{" "}<span class="muted">({rate(c.wroteBack, c.sent)})</span>{/if}</li>
                <li data-campaign-taken><b>{n(taken)}</b> {c.percent >= 100 ? (taken === 1 ? "gift" : "gifts") : taken === 1 ? "discount code" : "discount codes"} taken</li>
              </ol>
              <p class="small muted">{c.failed ? `${c.failed} failed · ` : ""}{c.queued ? `${c.queued} waiting · ` : ""}since it began, not only these days <button type="button" class="to" onclick={() => onpanel("outreach")}>Open in Outreach →</button></p>
            </li>
          {/each}
        </ul>
      {:else}
        <p class="muted">No campaigns yet. <button type="button" class="to" onclick={() => onpanel("outreach")}>Write to venues and DJs with a gift, in Outreach →</button></p>
      {/if}
    </details>

    <!-- Community -->
    <details id="ins-community" class="sec" bind:open={open["ins-community"]} ontoggle={toggled}>
      <summary><h3 class="h3">Community</h3><span class="small muted">Outboard and Talkback</span></summary>
      {#if r.community.some((c) => c.now || c.before)}
        <div class="figs" data-community>
          {#each r.community as c (c.what)}
            {@const d = delta(c.now, c.before, { against })}
            <div><span>{COMMUNITY[c.what] ?? c.what}</span><b>{compact(c.now)}</b>{#if c.before != null}<small>{#if d.dir}<span class="arrow {d.dir}" aria-hidden="true">{d.dir === "up" ? "▲" : "▼"}</span>{/if} {d.text}{c.now !== c.before ? ` · was ${compact(c.before)}` : ""}</small>{/if}</div>
          {/each}
        </div>
      {:else}<p class="muted" data-community>Nothing new in Outboard or Talkback in these days.</p>{/if}
    </details>

    <!-- How this is counted -->
    <details id="ins-method" class="sec" bind:open={open["ins-method"]} ontoggle={toggled}>
      <summary><h3 class="h3">How this is counted</h3></summary>
      <ul class="method small">
        <li>Kept without knowing who anyone is: no cookie, nothing stored in their browser, no address kept. A visit is one browser's day, under a key that changes every day, so it never spans two UTC days. Browsers that ask not to be followed, and robots, are not counted.</li>
        <li>Days run midnight to midnight UTC; hours and weekdays are in your browser's time ({offsetName(r.period.tz)}).</li>
        <li>Any site, country, language, device, look, page, search, question or press of fewer than 3 visits is folded into “Other”, or left out when even that is under 3, each visit counted once in it. Hours, weekdays, days and what visits did (looked at the prices, pressed download, started a checkout) are totals of the whole site, so they can be 1 or 2.</li>
        <li>Visits are kept 90 days, so a period longer than 45 days has nothing whole before it. Where the period before was only partly recorded, visits are compared a day at a time (a week of it at least), otherwise not at all.</li>
        <li>Shop figures are kept for good and compared in full. Orders count when they were paid; test payments, rehearsals and crew grants are not sales. Money stays in its own currency.</li>
        <li>No visit is tied to an account or an order: nothing joins them, by design. “Sent” means the mail service took the letter.</li>
        {#if m?.capped.orders}<li>Orders are read from the first 10,000: the shop's figures are lower bounds.</li>{/if}
      </ul>
    </details>
  {/if}
</div>

<style>
  .insights {
    --good: #0aac23;
    --bad: #dc3c3d;
    --good: light-dark(#0a7d1e, #0aac23);
    --bad: light-dark(#c42b2c, #dc3c3d);
    display: grid;
    gap: 16px;
    min-width: 0;
  }
  .insights.busy > :not(.rangebar) {
    opacity: 0.6;
    transition: opacity 0.15s;
  }
  @media (prefers-reduced-motion: reduce) {
    .insights.busy > :not(.rangebar) {
      transition: none;
    }
  }
  .rangebar {
    display: grid;
    gap: 8px;
  }
  .chips {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    align-items: center;
  }
  .compare {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    margin-left: 8px;
    font-size: 14px;
    cursor: pointer;
  }
  .compare input {
    width: auto !important;
    margin: 0;
    accent-color: var(--accent);
  }
  .custom {
    display: flex;
    flex-wrap: wrap;
    gap: 8px 12px;
    align-items: center;
  }
  .custom label {
    display: inline-flex;
    gap: 6px;
    align-items: center;
    font-size: 14px;
  }
  .custom input {
    width: auto !important;
    min-width: 0;
  }
  .context {
    margin: 0;
  }
  .failed {
    display: flex;
    flex-wrap: wrap;
    gap: 8px 16px;
    align-items: center;
    padding: 10px 14px;
    border-radius: 10px;
    border: 1px solid var(--line);
    border-left: 4px solid var(--bad);
    background: var(--raised);
  }
  .failed p {
    margin: 0;
  }
  .kpis {
    display: grid;
    grid-template-columns: repeat(5, minmax(0, 1fr));
    gap: 10px;
  }
  @media (max-width: 980px) {
    .kpis {
      grid-template-columns: repeat(3, minmax(0, 1fr));
    }
  }
  @media (max-width: 620px) {
    .kpis {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }
    .kpis > :global(:last-child) {
      grid-column: 1 / -1;
    }
  }
  .skeleton {
    border-radius: 12px;
    background: var(--raised);
  }
  .skeleton.tile {
    height: 150px;
  }
  .skeleton.line {
    height: 14px;
    width: 70%;
  }
  .skeleton.line.short {
    width: 45%;
  }
  .standout {
    display: grid;
    gap: 8px;
  }
  .standout-head {
    display: flex;
    flex-wrap: wrap;
    gap: 8px 16px;
    align-items: center;
    justify-content: space-between;
  }
  /* What visitors typed (a search, a question, a site's name) can be one long word: it wraps, never widens the page. */
  .said {
    margin: 0;
    padding-left: 20px;
    display: grid;
    gap: 6px;
    max-width: 80ch;
    overflow-wrap: anywhere;
  }
  .to {
    background: none;
    border: 0;
    padding: 0;
    color: var(--dim);
    font: inherit;
    font-size: 0.9em;
    text-decoration: underline;
    text-underline-offset: 3px;
    cursor: pointer;
    white-space: nowrap;
  }
  .to:hover,
  .to:focus-visible {
    color: var(--text);
  }
  .advice ol,
  .try ul {
    margin: 6px 0;
    padding-left: 20px;
    display: grid;
    gap: 8px;
    max-width: 80ch;
    overflow-wrap: anywhere;
  }
  .advice p,
  .try p {
    margin: 4px 0;
  }
  .try summary {
    cursor: pointer;
    font-weight: 600;
  }
  .jump {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
    align-items: center;
  }
  .small-chip {
    min-height: 30px;
    padding: 0 12px;
    font-size: 13px;
  }
  .sec {
    border-top: 1px solid var(--line);
    padding-top: 14px;
    min-width: 0;
  }
  .sec > summary {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    gap: 4px 12px;
    cursor: pointer;
    list-style: none;
    margin-bottom: 12px;
  }
  .sec > summary::-webkit-details-marker {
    display: none;
  }
  .sec > summary::before {
    content: "▸";
    color: var(--dim);
    font-size: 14px;
    transition: transform 0.15s;
  }
  .sec[open] > summary::before {
    transform: rotate(90deg);
  }
  @media (prefers-reduced-motion: reduce) {
    .sec > summary::before {
      transition: none;
    }
  }
  .sec > summary:focus-visible {
    outline: 2px solid var(--text);
    outline-offset: 4px;
    border-radius: 4px;
  }
  .sec > summary .h3 {
    display: inline;
  }
  h4 {
    margin: 16px 0 8px;
    font-size: 15px;
  }
  .two {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(min(100%, 320px), 1fr));
    gap: 8px 32px;
    align-items: start;
    margin-top: 24px;
  }
  .two h4:first-child {
    margin-top: 0;
  }
  .line {
    margin: 8px 0 0;
    font-size: 14px;
  }
  .who {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(min(100%, 240px), 1fr));
    gap: 8px 32px;
    margin-top: 12px;
  }
  /* Tables that read as rows: on a phone each row is two lines, no column hidden behind a scroll. */
  .rows {
    width: 100%;
    border-collapse: collapse;
    font-size: 14px;
  }
  .rows th,
  .rows td {
    padding: 8px 12px 8px 0;
    border-bottom: 1px solid color-mix(in srgb, var(--text) 8%, transparent);
    text-align: left;
    vertical-align: top;
  }
  .rows thead th {
    font-size: 12px;
    font-weight: 600;
    color: var(--dim);
    white-space: nowrap;
  }
  .rows .num {
    text-align: right;
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
  }
  .rows .name {
    font-weight: 400;
    min-width: 0;
    width: 40%;
    overflow-wrap: anywhere;
  }
  .rows .bar {
    display: block;
    height: 12px;
    margin-top: 4px;
  }
  .rows .bar span,
  .journey .bar span {
    display: block;
    height: 100%;
    border-radius: 0 4px 4px 0;
    background: var(--accent);
  }
  .rows tr.faint .name {
    color: var(--dim);
    font-style: italic;
  }
  .rows tr.faint .bar span {
    background: color-mix(in srgb, var(--dim) 60%, transparent);
  }
  @media (max-width: 620px) {
    .rows thead {
      position: absolute;
      width: 1px;
      height: 1px;
      overflow: hidden;
      clip: rect(0 0 0 0);
    }
    .rows,
    .rows tbody {
      display: block;
    }
    .rows tr {
      display: flex;
      flex-wrap: wrap;
      gap: 2px 10px;
      padding: 8px 0;
      border-bottom: 1px solid color-mix(in srgb, var(--text) 8%, transparent);
    }
    .rows th,
    .rows td {
      display: block;
      padding: 0;
      border: 0;
    }
    .rows .name {
      width: 100%;
    }
    .rows .num {
      text-align: left;
      font-size: 13px;
    }
    .rows td.num::after {
      content: " " attr(data-label);
      color: var(--dim);
    }
  }
  .tools {
    display: flex;
    flex-wrap: wrap;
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
  .journey {
    list-style: none;
    margin: 0;
    padding: 0;
    display: grid;
    gap: 8px;
    max-width: 720px;
  }
  .journey li {
    display: grid;
    grid-template-columns: minmax(110px, 160px) minmax(0, 1fr) auto;
    gap: 2px 12px;
    align-items: center;
    font-size: 14px;
  }
  .journey .bar {
    height: 12px;
  }
  .journey b {
    text-align: right;
    font-variant-numeric: tabular-nums;
  }
  .journey .rate {
    grid-column: 2 / -1;
    font-size: 12px;
  }
  .journey .shopline {
    display: block;
    padding: 4px 0;
    border-top: 1px dashed var(--line);
    font-size: 12px;
    color: var(--dim);
  }
  .words {
    margin: 0;
    padding-left: 18px;
    display: grid;
    gap: 4px;
    font-size: 14px;
    overflow-wrap: anywhere;
  }
  .camps {
    list-style: none;
    margin: 0;
    padding: 0;
    display: grid;
    gap: 12px;
  }
  .camps > li {
    padding: 12px 14px;
    border-radius: 10px;
    background: var(--raised);
  }
  .camps p {
    margin: 0;
  }
  .steps {
    list-style: none;
    padding: 0;
    margin: 8px 0;
    display: flex;
    flex-wrap: wrap;
    gap: 6px 24px;
    font-size: 14px;
  }
  .figs {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(140px, 1fr));
    gap: 8px;
  }
  .figs div {
    display: grid;
    gap: 2px;
    padding: 10px 12px;
    border-radius: 10px;
    background: var(--raised);
  }
  .figs b {
    font-size: 1.4rem;
  }
  .figs span,
  .figs small {
    font-size: 12px;
    color: var(--dim);
  }
  .arrow {
    font-size: 0.75em;
    margin-right: 3px;
  }
  .arrow.up {
    color: var(--good);
  }
  .arrow.down {
    color: var(--bad);
  }
  .method {
    margin: 0;
    padding-left: 18px;
    display: grid;
    gap: 6px;
    max-width: 80ch;
  }
  .muted {
    color: var(--dim);
  }
  .small {
    font-size: 12px;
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
