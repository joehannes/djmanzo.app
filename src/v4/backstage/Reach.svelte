<!--
  How each outreach campaign did (`worker/campaigns.ts`), from the people
  on its list to the money paid with its codes, with the times people took
  to write back and the crew to answer; the writers side by side; and the
  people who wrote in unasked. Only what is kept is shown, and the page
  says what is not.
-->
<script lang="ts">
  import Columns from "./Columns.svelte";
  import { amounts, share, shortDay, span } from "./stats";
  import type { CampaignInsight, Insight } from "./types";

  let { data }: { data: Insight } = $props();

  const DAY = 86_400_000;
  /** Every day from a campaign's first send to its last (at most ninety), for its chart. */
  function sendDays(c: CampaignInsight): { days: string[]; values: number[] } {
    if (!c.sends.length) return { days: [], values: [] };
    const first = Date.parse(`${c.sends[0].day}T00:00:00Z`);
    const last = Date.parse(`${c.sends[c.sends.length - 1].day}T00:00:00Z`);
    const n = Math.min(90, Math.round((last - first) / DAY) + 1);
    const days = Array.from({ length: n }, (_, i) => new Date(first + i * DAY).toISOString().slice(0, 10));
    return { days, values: days.map((d) => c.sends.find((s) => s.day === d)?.sent ?? 0) };
  }
  const steps = (c: CampaignInsight) => [
    { step: "On the list", n: c.contacts, note: c.queued ? `${c.queued} waiting` : "" },
    { step: "Sent", n: c.sent, note: c.failed ? `${c.failed} failed` : "" },
    { step: "Wrote back", n: c.repliers, note: c.replies > c.repliers ? `${c.replies} messages` : "" },
    { step: "Answered", n: c.answeredPeople, note: c.unread ? `${c.unread} unread` : "" },
    ...(c.gift_mode !== "none" ? [{ step: "Codes taken", n: c.gift.taken, note: [c.gift.allowed ? `of ${c.gift.allowed}` : "", c.gift.passedOn ? `${c.gift.passedOn} passed on` : ""].filter(Boolean).join(", ") }] : []),
    ...(c.percent < 100 && c.gift_mode !== "none" ? [{ step: "Paid with its codes", n: c.orders, note: c.orders ? amounts(c.revenue) : "" }] : []),
  ];
  const capped = $derived([data.capped.vouchers && "vouchers (the first 20000)", data.capped.orders && "orders (the first 10000)", data.capped.records && "discount codes followed to their orders (the first 40)"].filter(Boolean) as string[]);
</script>

<section class="reach-insight" data-outreach-insight>
  <h3>How the campaigns did</h3>
  <p class="small muted">
    Only what is kept is counted. "Sent" means the mail service took the letter: nothing reports delivery or opening. A reply belongs to the newest campaign its address was sent, and only the last answer to a reply is kept. Times run from a person's letter to their first reply, and from a reply to the crew's answer.
  </p>
  {#each data.campaigns as c, i (c.id)}
    <details class="camp" open={i === 0} data-insight-campaign={c.id}>
      <summary>
        <b>{c.name}</b>
        <span class="muted small">{c.sent} sent · {share(c.replyRate)} wrote back{c.orders ? ` · ${amounts(c.revenue)}` : ""}</span>
      </summary>
      <ul class="funnel" data-insight-funnel>
        {#each steps(c) as s (s.step)}
          <li><span>{s.step}</span><span class="bar"><span style:width={`${c.contacts ? Math.min(100, Math.round((s.n / c.contacts) * 100)) : 0}%`}></span></span><span class="n">{s.n}{#if s.note}<span class="muted">{" · "}{s.note}</span>{/if}</span></li>
        {/each}
      </ul>
      <div class="stats" data-insight-rates>
        <div><b>{share(c.replyRate)}</b><span>of those sent wrote back</span></div>
        <div><b>{span(c.firstReply.median)}</b><span>to a first reply{c.firstReply.n ? ` (median of ${c.firstReply.n})` : ""}</span></div>
        <div><b>{share(c.answerRate)}</b><span>of replies answered</span></div>
        <div><b>{span(c.toAnswer.median)}</b><span>to an answer{c.toAnswer.n ? ` (median of ${c.toAnswer.n})` : ""}</span></div>
        {#if c.percent < 100 && c.gift_mode !== "none"}<div><b>{amounts(c.revenue)}</b><span>paid with its codes</span></div>{/if}
      </div>
      {#if c.sends.length}
        {@const sd = sendDays(c)}
        <Columns id={`sends-${c.id}`} title="Letters sent a day" unit="letters" height={100} items={sd.days.map((d, i) => ({ key: d, label: shortDay(d), long: shortDay(d), value: sd.values[i] }))} />
      {/if}
      <div class="two">
        <div>
          <h4>Why letters failed</h4>
          {#if c.failures.length}<ul class="plain small" data-insight-failures>{#each c.failures as f (f.error)}<li>{f.error} <span class="muted">· {f.n}</span></li>{/each}</ul>{:else}<p class="small muted">None failed.</p>{/if}
        </div>
        <div>
          <h4>By the recipients' domain</h4>
          {#if c.domains.length}
            <table class="small" data-insight-domains>
              <thead><tr><th>Domain</th><th>Sent</th><th>Wrote back</th></tr></thead>
              <tbody>{#each c.domains as d (d.domain)}<tr><td>{d.domain}</td><td>{d.sent}</td><td>{d.repliers} <span class="muted">{share(d.repliers, d.sent)}</span></td></tr>{/each}</tbody>
            </table>
          {:else}<p class="small muted">Nothing sent yet.</p>{/if}
        </div>
      </div>
    </details>
  {:else}
    <p class="small muted">No campaign yet.</p>
  {/each}

  <h4>The writers side by side</h4>
  {#if data.writers.length}
    <div class="scroll">
      <table data-insight-writers>
        <thead>
          <tr><th>Writer</th><th>Campaigns</th><th>Sent</th><th>Wrote back</th><th>Gifts taken</th><th>Letters offered</th><th>Chosen</th><th>Seconds a letter</th><th>Failed</th><th>Answers offered</th><th>Chosen</th></tr>
        </thead>
        <tbody>
          {#each data.writers as w (w.writer)}
            <tr data-insight-writer={w.writer || "hand"}>
              <td>{w.label}</td><td>{w.campaigns}</td><td>{w.sent}</td><td>{share(w.replyRate)}</td><td>{share(w.takeRate)}{#if w.allowed}<span class="muted">{" "}{w.taken} of {w.allowed}</span>{/if}</td>
              <td>{w.letters.offered}</td><td>{w.letters.chosen}</td><td>{w.letters.seconds ?? "—"}</td><td>{w.letters.errors + w.answers.errors}</td><td>{w.answers.offered}</td><td>{w.answers.chosen}</td>
            </tr>
          {/each}
        </tbody>
      </table>
    </div>
    <p class="small muted">A campaign's writer is the one whose draft the crew chose; letters written by hand count under "By hand". Seconds are those of drafts that came back; failures are counted apart.</p>
  {:else}<p class="small muted">No drafts or campaigns yet.</p>{/if}

  <h4>Written to us unasked</h4>
  <p class="small" data-insight-inbound>
    {#if data.inbound.replies}
      {data.inbound.replies} {data.inbound.replies === 1 ? "message" : "messages"} from {data.inbound.people} {data.inbound.people === 1 ? "person" : "people"} no campaign wrote to · {data.inbound.unread} unread · {data.inbound.answered} answered{data.inbound.toAnswer.n ? `, in ${span(data.inbound.toAnswer.median)} (median)` : ""}.
    {:else}
      <span class="muted">Nobody has written in without a letter yet.</span>
    {/if}
  </p>
  {#if capped.length}<p class="notice small">Read from the first of each: {capped.join(", ")}. Those figures are lower bounds.</p>{/if}
</section>

<style>
  .reach-insight {
    margin-top: 18px;
  }
  .camp {
    margin: 8px 0;
    padding: 10px 12px;
    border-radius: 10px;
    background: var(--raised);
  }
  .camp > summary {
    cursor: pointer;
    display: flex;
    flex-wrap: wrap;
    gap: 4px 10px;
    align-items: baseline;
  }
  h4 {
    margin: 14px 0 6px;
    font-size: 14px;
  }
  .funnel {
    list-style: none;
    padding: 0;
    margin: 10px 0;
    display: grid;
    gap: 6px;
  }
  .funnel li {
    display: grid;
    grid-template-columns: minmax(90px, 150px) minmax(60px, 1fr) minmax(0, auto);
    gap: 10px;
    align-items: center;
    font-size: 13px;
  }
  .bar {
    height: 8px;
    border-radius: 4px;
    background: color-mix(in srgb, var(--accent) 14%, transparent);
    overflow: hidden;
  }
  .bar > span {
    display: block;
    height: 100%;
    border-radius: 4px;
    background: var(--accent);
  }
  .n {
    font-variant-numeric: tabular-nums;
    overflow-wrap: anywhere;
  }
  .stats {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(120px, 1fr));
    gap: 8px;
  }
  .stats div {
    display: grid;
    padding: 8px 10px;
    border-radius: 8px;
    background: var(--surface);
    min-width: 0;
  }
  .stats b {
    font-size: 1.1rem;
    overflow-wrap: anywhere;
  }
  .stats span {
    font-size: 12px;
    color: var(--dim);
  }
  .two {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
    gap: 0 20px;
  }
  .plain {
    padding-left: 18px;
    margin: 0;
  }
  .scroll {
    overflow-x: auto;
  }
  table {
    border-collapse: collapse;
    font-size: 13px;
    line-height: 1.5;
    font-variant-numeric: tabular-nums;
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
