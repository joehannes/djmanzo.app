<!--
  Money and licences, under Insights, for the same period: what was paid
  and when, for what and through whom, how trials turned into purchases,
  how the codes and vouchers given away were taken, and the licences that
  stand. Read from what KV lists beside each order, code, voucher and
  licence (`worker/sales.ts`); money stays in its own currency.
-->
<script lang="ts">
  import { money as cash, type Currency } from "../../../shared/catalog";
  import Bars from "./Bars.svelte";
  import { amounts, share } from "./stats";
  import type { Money } from "./types";

  let { m }: { m: Money } = $props();

  const days = $derived(m.daily.map((d) => d.day));
  const SPLITS = [
    ["edition", "Edition"],
    ["plan", "Plan"],
    ["provider", "Paid through"],
  ] as const;
  const capped = $derived(
    [m.capped.orders && "orders (the first 10000)", m.capped.promos && "promo codes (10000)", m.capped.vouchers && "vouchers (20000)", m.capped.licences && "licences (10000)"].filter(Boolean) as string[],
  );
</script>

<section class="money" data-money>
  <h3 class="h3">Money and licences</h3>
  <p class="small muted">
    For the same days, from what is kept beside each order, code, voucher and licence. Money stays in its own currency and is never added across currencies. An order counts on the day it was paid (one placed before 12 December 2026, on the day it was placed). A subscription's renewals are not orders and are not counted. No visit is tied to a purchase: nothing joins the two, by design.
  </p>
  <div class="stats" data-money-stats>
    <div><b>{amounts(m.revenue)}</b><span>taken</span></div>
    <div><b>{m.paid}</b><span>paid orders</span></div>
    <div><b>{m.trials.started}</b><span>trials started</span></div>
    <div><b>{m.refunded.orders}</b><span>refunded{m.refunded.orders ? ` · ${amounts(m.refunded.revenue)}` : ""}</span></div>
    <div data-money-test><b>{m.test.orders}</b><span>test payments left out{m.test.orders ? ` · ${amounts(m.test.revenue)}` : ""}</span></div>
  </div>
  <p class="small muted">Test payments are left out of every figure once they are marked (since 12 December 2026); an older one cannot be told from a real one without opening the order, and is counted as paid.</p>

  <div class="charts">
    {#each m.currencies.length ? m.currencies : ["EUR"] as c (c)}
      <Bars id={`money-${c}`} title={`Money a day, ${c}`} {days} values={m.daily.map((d) => d.revenue[c] ?? 0)} say={(n) => cash(n, c as Currency)} />
    {/each}
    <Bars id="trials" title="Trials a day" {days} values={m.daily.map((d) => d.trials)} />
  </div>

  <h4>What was bought</h4>
  {#if m.paid}
    <div class="splits">
      {#each SPLITS as [k, name] (k)}
        <table data-money-by={k}>
          <thead><tr><th>{name}</th><th>Orders</th><th>Money</th></tr></thead>
          <tbody>{#each m.by[k] as s (s.value)}<tr><td>{s.value}</td><td>{s.orders}</td><td>{amounts(s.revenue)}</td></tr>{/each}</tbody>
        </table>
      {/each}
    </div>
  {:else}<p class="small muted">Nothing paid in this period.</p>{/if}

  <h4>Trials into purchases</h4>
  <div class="scroll">
    <table data-money-conversion>
      <thead><tr><th>Trial of</th>{#each m.conversion[0]?.windows ?? [] as w (w.days)}<th>Paid within {w.days} days</th>{/each}</tr></thead>
      <tbody>
        {#each m.conversion as c (c.edition)}
          <tr><td>{c.edition}</td>{#each c.windows as w (w.days)}<td>{#if w.trials}<b>{share(w.paid, w.trials)}</b> <span class="muted">{w.paid} of {w.trials}</span>{:else}<span class="muted">—</span>{/if}</td>{/each}</tr>
        {/each}
      </tbody>
    </table>
  </div>
  <p class="small muted">Every trial on record, each counted for a window only once it is that old; a purchase counts when the same account paid after the trial began and within the window, not in test mode.</p>

  <h4>Codes and vouchers given away</h4>
  {#if m.promos.length}
    <div class="scroll">
      <table data-money-promos>
        <thead><tr><th>Promo codes of</th><th>Codes</th><th>Used</th><th>Uses</th><th>Switched off</th><th>Run out</th></tr></thead>
        <tbody>{#each m.promos as p (p.campaign ?? "")}<tr><td>{p.campaign ?? "no campaign"}</td><td>{p.codes}</td><td>{p.used} <span class="muted">{share(p.used, p.codes)}</span></td><td>{p.uses}{p.allowed == null ? " of no limit" : ` of ${p.allowed}`}</td><td>{p.off}</td><td>{p.expired}</td></tr>{/each}</tbody>
      </table>
    </div>
  {/if}
  {#if m.vouchers.length}
    <div class="scroll">
      <table data-money-vouchers>
        <thead><tr><th>Vouchers of</th><th>Given</th><th>Taken</th><th>Passed on</th><th>Withdrawn</th></tr></thead>
        <tbody>{#each m.vouchers as v (v.campaign ?? "")}<tr><td>{v.name ?? v.campaign ?? "no campaign (bought gifts, the crew's)"}</td><td>{v.given}</td><td>{v.taken} of {v.allowed} <span class="muted">{share(v.taken, v.allowed)}</span></td><td>{v.passedOn}</td><td>{v.withdrawn}</td></tr>{/each}</tbody>
      </table>
    </div>
  {/if}
  {#if !m.promos.length && !m.vouchers.length}<p class="small muted">No codes or vouchers yet.</p>{/if}

  <h4>Licences that stand</h4>
  {#if m.licences.length}
    <table data-money-licences>
      <thead><tr><th>Edition</th><th>State</th><th>Licences</th></tr></thead>
      <tbody>{#each m.licences as l (`${l.edition}|${l.status}`)}<tr><td>{l.edition}</td><td>{l.status}</td><td>{l.count}</td></tr>{/each}</tbody>
    </table>
    <p class="small muted">Rehearsals left out. "Active" is the licence's state; whether its term has run out is written in each licence and not read here.</p>
  {:else}<p class="small muted">No licences yet.</p>{/if}

  {#if capped.length}<p class="notice small" data-money-capped>Read from the first of each: {capped.join(", ")}. The figures from those lists are lower bounds.</p>{/if}
</section>

<style>
  .money {
    margin-top: 24px;
    padding-top: 12px;
    border-top: 1px solid var(--line);
  }
  h4 {
    margin: 18px 0 6px;
    font-size: 15px;
  }
  .stats {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(130px, 1fr));
    gap: 8px;
    margin-bottom: 8px;
  }
  .stats div {
    display: grid;
    padding: 10px;
    border-radius: 10px;
    background: var(--raised);
    min-width: 0;
  }
  .stats b {
    font-size: 1.2rem;
    overflow-wrap: anywhere;
  }
  .stats span {
    font-size: 12px;
    color: var(--dim);
  }
  .charts {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(240px, 1fr));
    gap: 0 20px;
  }
  .splits {
    display: flex;
    flex-wrap: wrap;
    /* Each table its own height: stretched to the longest, a two-row table spreads its rows apart. */
    align-items: flex-start;
    gap: 8px 28px;
  }
  .scroll {
    overflow-x: auto;
  }
  table {
    border-collapse: collapse;
    font-size: 14px;
    line-height: 1.5;
    font-variant-numeric: tabular-nums;
    margin-bottom: 8px;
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
  .muted {
    color: var(--dim);
  }
  .small {
    font-size: 12px;
  }
  .notice {
    padding: 8px 12px;
    border-left: 4px solid var(--accent-2);
    background: color-mix(in srgb, var(--accent-2) 12%, var(--surface));
  }
</style>
