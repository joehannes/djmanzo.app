<!--
  Money and licences, under Insights, for the same days: money a day in each
  currency it was paid in (never added across currencies), what was bought,
  how trials turned into purchases person by person, the licences given in
  these days and by which way, the codes and vouchers given away, and the
  licences that stand. Read from what KV lists beside each order, code,
  voucher and licence (`worker/sales.ts`). The headline figures (paid,
  trials, gifts) are in the tiles at the top of Insights, not again here.
-->
<script lang="ts">
  import { money as cash, type Currency } from "../../../shared/catalog";
  import Columns, { type ColumnItem } from "./Columns.svelte";
  import CsvButton from "./CsvButton.svelte";
  import RankList from "./RankList.svelte";
  import { amounts, noConversion, pct, plural, rate, shortDay } from "./stats";
  import type { Money } from "./types";
  /** A name kept in lower case, as a heading would say it: "pro" is "Pro", "gift voucher" is "Gift voucher". */
  const cap = (s: string) => (s ? s[0].toUpperCase() + s.slice(1) : s);

  let { m, against = "the days before" }: { m: Money; against?: string } = $props();

  const long = (d: string) => new Date(`${d}T00:00:00Z`).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });
  const daysOf = (value: (d: Money["daily"][number]) => number): ColumnItem[] => m.daily.map((d) => ({ key: d.day, label: shortDay(d.day), long: long(d.day), value: value(d) }));
  const SPLITS = [
    ["edition", "Edition"],
    ["plan", "Plan"],
    ["provider", "Paid through"],
  ] as const;
  const capped = $derived(
    [m.capped.orders && "orders (the first 10,000)", m.capped.promos && "promo codes (10,000)", m.capped.vouchers && "vouchers (20,000)", m.capped.licences && "licences (10,000)"].filter(Boolean) as string[],
  );
  const every = $derived(m.conversion[0]);
  const standing = $derived(m.licences.filter((l) => l.status === "active"));
  const otherStates = $derived(m.licences.filter((l) => l.status !== "active"));
  const n = (x: number) => x.toLocaleString("en-GB");
  const happened = $derived([m.trials.started ? `${plural(m.trials.started, "trial")} started` : "", m.gifts.taken ? `${plural(m.gifts.taken, "gift")} taken` : ""].filter(Boolean).join(", "));
</script>

<div class="money" data-money>
  {#if m.currencies.length}
    <div class="charts">
      {#each m.currencies as c (c)}
        <Columns id="money-{c}" title="Money a day, {c}" items={daysOf((d) => d.revenue[c] ?? 0)} say={(v) => cash(v, c as Currency)} tick={(v) => cash(v, c as Currency)} valueName="Money ({c})" csvValue={(v) => v / 100} height={120} csv={{ name: `money-${c.toLowerCase()}`, from: m.since, to: m.to }} />
      {/each}
    </div>
  {:else}
    <p data-money-none>Nothing paid in these days.{happened ? ` ${happened[0].toUpperCase()}${happened.slice(1)}.` : ""}</p>
  {/if}
  {#if m.trials.started}
    <Columns id="trials" title="Trials a day" items={daysOf((d) => d.trials)} unit="trials" height={100} csv={{ name: "trials", from: m.since, to: m.to }} />
  {/if}

  {#if m.paid}
    <h4>What was bought</h4>
    <div class="splits">
      {#each SPLITS as [k, name] (k)}
        <table data-money-by={k}>
          <thead><tr><th scope="col">{name}</th><th scope="col" class="num">Orders</th><th scope="col" class="num">Money</th></tr></thead>
          <tbody>{#each m.by[k] as s (s.value)}<tr><td>{s.value}</td><td class="num">{s.orders}</td><td class="num">{amounts(s.revenue)}</td></tr>{/each}</tbody>
        </table>
      {/each}
    </div>
    <div><CsvButton name="bought" from={m.since} to={m.to} header={["By", "Value", "Orders", "Money"]} rows={SPLITS.flatMap(([k, name]) => m.by[k].map((s) => [name, s.value, s.orders, amounts(s.revenue)]))} /></div>
  {/if}

  <h4>Trials that turned into purchases</h4>
  {#if every && every.windows.some((w) => w.trials)}
    <ul class="meters" data-money-conversion>
      {#each every.windows as w (w.days)}
        <li>
          <span>Within {w.days} days</span>
          <span class="meter" aria-hidden="true"><span style:width={pct(w.paid, w.trials)}></span></span>
          <span class="num">{w.trials ? `${rate(w.paid, w.trials)}${w.trials >= 20 ? ` (${w.paid} of ${w.trials})` : ""}` : "none old enough"}</span>
        </li>
      {/each}
    </ul>
    {#if m.conversion.length > 2}
      <details class="by">
        <summary class="small">By edition</summary>
        <ul class="plain small" data-money-conversion-by>
          {#each m.conversion.slice(1) as c (c.edition)}
            <li><b>{cap(c.edition)}</b>: {c.windows.map((w) => `${w.days} days ${w.trials ? rate(w.paid, w.trials) : "—"}`).join(" · ")}</li>
          {/each}
        </ul>
      </details>
    {/if}
    <p class="small muted">Every trial on record, not only these days: each counted for a window once it is that old. A purchase counts when the same account paid after the trial began and within the window, not in test mode.</p>
  {:else}
    <p class="small muted" data-money-conversion>{noConversion(m.conversion)}</p>
  {/if}

  <div class="two">
    <div>
      <h4>Licences given in these days, by way</h4>
      <RankList id="ways" label="Licences given, by way" rows={m.licencesBy.map((w) => ({ key: w.way, name: cap(w.way), value: w.count, text: n(w.count) }))} empty="None given in these days." csv={{ name: "licences-by-way", from: m.since, to: m.to, header: ["Way", "Licences"], rows: m.licencesBy.map((w) => [w.way, w.count]) }} />
    </div>
    <div>
      <h4>Licences that stand</h4>
      <RankList id="standing" label="Licences that stand, by edition" rows={standing.map((l) => ({ key: l.edition, name: cap(l.edition), value: l.count, text: n(l.count) }))} empty="None yet." />
      {#if standing.length || otherStates.length}<p class="small muted" data-money-licences>Active and not a rehearsal; all time.{otherStates.length ? ` Also: ${otherStates.map((l) => `${l.count} ${l.edition} ${l.status}`).join(", ")}.` : ""}</p>{/if}
    </div>
  </div>

  <h4>Codes and vouchers given away <span class="small muted">(all time)</span></h4>
  {#if m.promos.length}
    <div class="scroll">
      <table class="list" data-money-promos>
        <caption class="small muted">Promo codes, by campaign</caption>
        <thead><tr><th scope="col">Campaign</th><th scope="col" class="num">Codes</th><th scope="col" class="num">Codes used</th><th scope="col" class="num">Times used</th><th scope="col" class="num">Switched off</th><th scope="col" class="num">Run out</th></tr></thead>
        <tbody>{#each m.promos as p (p.campaign ?? "")}<tr><th scope="row">{p.campaign ?? "no campaign"}</th><td class="num" data-label={p.codes === 1 ? "code" : "codes"}>{p.codes}</td><td class="num" data-label="used">{p.used}</td><td class="num" data-label={(p.allowed ?? p.uses) === 1 ? "time used" : "times used"}>{p.uses}{p.allowed == null ? "" : ` of ${p.allowed}`}</td><td class="num" data-label="switched off">{p.off}</td><td class="num" data-label="run out">{p.expired}</td></tr>{/each}</tbody>
      </table>
    </div>
  {/if}
  {#if m.vouchers.length}
    <div class="scroll">
      <table class="list" data-money-vouchers>
        <caption class="small muted">Gift vouchers, by campaign</caption>
        <thead><tr><th scope="col">Campaign</th><th scope="col" class="num">Given</th><th scope="col" class="num">Taken</th><th scope="col" class="num">Passed on</th><th scope="col" class="num">Withdrawn</th></tr></thead>
        <tbody>{#each m.vouchers as v (v.campaign ?? "")}<tr><th scope="row">{v.name ?? v.campaign ?? "no campaign (bought gifts, the crew's)"}</th><td class="num" data-label="given">{v.given}</td><td class="num" data-label="taken">{v.taken} of {v.allowed}</td><td class="num" data-label="passed on">{v.passedOn}</td><td class="num" data-label="withdrawn">{v.withdrawn}</td></tr>{/each}</tbody>
      </table>
    </div>
  {/if}
  {#if !m.promos.length && !m.vouchers.length}<p class="small muted">No codes or vouchers yet.</p>{/if}

  <ul class="foot small muted" data-money-test>
    <li>Test payments left out: {m.test.orders}{m.test.orders ? ` (${amounts(m.test.revenue)})` : ""}. Marked since 12 December 2026; an older one cannot be told from a real one and counts as paid.</li>
    {#if m.refunded.orders}<li>Refunded in these days: {plural(m.refunded.orders, "order")} ({amounts(m.refunded.revenue)}).</li>{/if}
    <li>Money stays in its own currency and is never added across currencies. A subscription's renewals are not orders and are not counted.{m.before ? ` Shop figures are set beside ${against}.` : ""}</li>
    {#if capped.length}<li data-money-capped>Read from the first of each: {capped.join(", ")}. Those figures are lower bounds.</li>{/if}
  </ul>
</div>

<style>
  .money {
    display: grid;
    gap: 4px;
    min-width: 0;
  }
  h4 {
    margin: 16px 0 8px;
    font-size: 15px;
  }
  p {
    margin: 0 0 8px;
  }
  .charts {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(min(100%, 320px), 1fr));
    gap: 0 28px;
  }
  .two {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(min(100%, 280px), 1fr));
    gap: 8px 32px;
    align-items: start;
  }
  .splits {
    display: flex;
    flex-wrap: wrap;
    align-items: flex-start;
    gap: 8px 28px;
  }
  .meters {
    list-style: none;
    margin: 0;
    padding: 0;
    display: grid;
    gap: 8px;
    max-width: 560px;
  }
  .meters li {
    display: grid;
    grid-template-columns: 110px minmax(0, 1fr) 9.5em;
    gap: 12px;
    align-items: center;
    font-size: 14px;
  }
  .meters .num {
    text-align: right;
  }
  /* On a phone the meter takes a line of its own under its words. */
  @media (max-width: 520px) {
    .meters li {
      grid-template-columns: minmax(0, 1fr) auto;
      gap: 4px 12px;
    }
    .meter {
      grid-row: 2;
      grid-column: 1 / -1;
    }
  }
  .meter {
    display: block;
    height: 8px;
    border-radius: 4px;
    background: var(--line);
    overflow: hidden;
  }
  .meter span {
    display: block;
    height: 100%;
    border-radius: 4px;
    background: var(--accent);
  }
  .by summary {
    cursor: pointer;
    color: var(--dim);
  }
  .plain {
    margin: 6px 0;
    padding-left: 18px;
    display: grid;
    gap: 4px;
  }
  .scroll {
    overflow-x: auto;
  }
  table {
    border-collapse: collapse;
    font-size: 14px;
    line-height: 1.5;
    margin-bottom: 8px;
  }
  caption {
    text-align: left;
    padding: 0 0 4px;
  }
  th {
    text-align: left;
    font-weight: 600;
    white-space: nowrap;
  }
  th,
  td {
    padding: 4px 12px 4px 0;
    border-bottom: 1px solid color-mix(in srgb, var(--text) 10%, transparent);
  }
  .num {
    text-align: right;
    font-variant-numeric: tabular-nums;
  }
  tbody th {
    font-weight: 400;
    white-space: normal;
  }
  /* On a phone a code or voucher table is a list: the campaign on a line of its own, then every
     figure with its name, so no column hides behind a sideways scroll. */
  @media (max-width: 620px) {
    .list {
      display: block;
      width: 100%;
    }
    .list caption {
      display: block;
    }
    .list thead {
      position: absolute;
      width: 1px;
      height: 1px;
      overflow: hidden;
      clip: rect(0 0 0 0);
    }
    .list tbody {
      display: block;
    }
    .list tr {
      display: flex;
      flex-wrap: wrap;
      gap: 2px 12px;
      padding: 8px 0;
      border-bottom: 1px solid color-mix(in srgb, var(--text) 10%, transparent);
    }
    .list th,
    .list td {
      display: block;
      padding: 0;
      border: 0;
    }
    .list tbody th {
      width: 100%;
      font-weight: 600;
      overflow-wrap: anywhere;
    }
    .list .num {
      text-align: left;
      font-size: 13px;
    }
    .list td.num::after {
      content: " " attr(data-label);
      color: var(--dim);
    }
  }
  .foot {
    margin: 12px 0 0;
    padding-left: 18px;
    display: grid;
    gap: 4px;
  }
  .muted {
    color: var(--dim);
  }
  .small {
    font-size: 12px;
  }
</style>
