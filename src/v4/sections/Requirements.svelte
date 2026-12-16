<!--
  System requirements: for every computer the least that runs djmanzo
  usefully and what carries a whole night reliably, then each system's own
  floor, measured on the program DJs download (`i18n/requirements.ts`, and
  docs/WEBSITE.md for how). Sits just above the downloads, which link here.
-->
<script lang="ts">
  import { onMount } from "svelte";
  import { i18n } from "../i18n.svelte";
  import { REQUIREMENTS } from "../i18n/requirements";
  import { SYSTEM_NAME, osOf, type Os } from "../download";
  import OsIcon from "../OsIcon.svelte";

  const w = $derived(REQUIREMENTS[i18n.lang]);
  const ROWS = ["cpu", "memory", "disk", "graphics", "screen", "sound"] as const;
  const SYSTEMS = ["mac", "windows", "linux"] as const;

  let mine = $state<Os>("other");
  const order = $derived([...SYSTEMS].sort((a, b) => Number(b === mine) - Number(a === mine)));
  onMount(() => (mine = osOf(navigator.userAgent)));
</script>

<section class="section requirements" id="requirements" aria-labelledby="req-title">
  <div class="wrap">
    <p class="eyebrow" data-reveal>{w.eyebrow}</p>
    <h2 class="h2" id="req-title" data-split>{w.title}</h2>
    <p class="lead" data-reveal>{w.lead}</p>

    <h3 class="mono part" data-reveal>{w.hw}</h3>
    <table class="card table" data-reveal data-requirements>
      <thead>
        <tr>
          <th scope="col"><span class="sr-only">{w.hw}</span></th>
          <th scope="col" class="tier">{w.useful}</th>
          <th scope="col" class="tier strong">{w.reliable}</th>
        </tr>
      </thead>
      <tbody>
        {#each ROWS as id (id)}
          {@const [label, useful, reliable] = w.rows[id]}
          <tr data-row={id}>
            <th scope="row">{label}</th>
            <td data-tier={w.useful}>{useful}</td>
            <td data-tier={w.reliable} class="strong">{reliable}</td>
          </tr>
        {/each}
      </tbody>
    </table>

    <h3 class="mono part" data-reveal>{w.bySystem}</h3>
    <div class="systems" data-reveal>
      {#each order as os (os)}
        {@const s = w.os[os]}
        <article class="card system" class:mine={os === mine} data-system={os}>
          <h4><OsIcon {os} size={18} /> {SYSTEM_NAME[os]}</h4>
          <dl>
            <dt>{w.useful}</dt>
            <dd>{s.useful}</dd>
            <dt>{w.reliable}</dt>
            <dd class="strong">{s.reliable}</dd>
          </dl>
          <p class="note">{s.note}</p>
        </article>
      {/each}
    </div>

    <ul class="notes" data-reveal>
      {#each w.notes as n (n)}
        <li>{n}</li>
      {/each}
    </ul>
    <p class="measured" data-reveal>{@html w.measured}</p>
  </div>
</section>

<style>
  .part {
    font-size: 11px;
    letter-spacing: 0.14em;
    text-transform: uppercase;
    color: var(--dim);
    font-weight: 500;
    margin: 44px 0 12px;
  }
  .table {
    width: 100%;
    border-collapse: separate;
    border-spacing: 0;
    padding: 0;
    overflow: hidden;
  }
  .table th,
  .table td {
    text-align: start;
    vertical-align: top;
    padding: 14px 18px;
    border-bottom: 1px solid var(--line);
    font-size: 15px;
    line-height: 1.45;
  }
  .table tbody tr:last-child th,
  .table tbody tr:last-child td {
    border-bottom: 0;
  }
  .table tbody th {
    font-weight: 600;
    white-space: nowrap;
    width: 1%;
  }
  .table td {
    color: var(--dim);
  }
  .table .strong {
    color: var(--text, inherit);
  }
  .tier {
    font: 600 12px/1.3 var(--body);
    letter-spacing: 0.08em;
    text-transform: uppercase;
    color: var(--dim);
  }
  .tier.strong {
    color: var(--accent);
  }
  .systems {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 12px;
  }
  .system {
    display: grid;
    align-content: start;
    gap: 10px;
    padding: 18px;
    transition: border-color 0.2s;
  }
  .system.mine {
    border-color: var(--accent);
  }
  h4 {
    display: flex;
    align-items: center;
    gap: 8px;
    margin: 0;
    font: var(--display-weight, 600) 18px/1.2 var(--display);
  }
  dl {
    display: grid;
    gap: 4px;
    margin: 0;
  }
  dt {
    font: 600 11px/1.3 var(--body);
    letter-spacing: 0.08em;
    text-transform: uppercase;
    color: var(--dim);
  }
  dt:nth-of-type(2) {
    color: var(--accent);
  }
  dd {
    margin: 0 0 8px;
    font-size: 15px;
    line-height: 1.45;
    color: var(--dim);
  }
  dd.strong {
    color: var(--text, inherit);
  }
  .note {
    margin: 0;
    font-size: 13px;
    line-height: 1.5;
    color: var(--dim);
  }
  .notes {
    margin: 28px 0 0;
    padding-inline-start: 18px;
    display: grid;
    gap: 8px;
    max-width: 52rem;
    color: var(--dim);
    font-size: 14px;
    line-height: 1.5;
  }
  .measured {
    margin: 20px 0 0;
    max-width: 52rem;
    font-size: 13px;
    line-height: 1.55;
    color: var(--dim);
  }
  .measured :global(b) {
    color: var(--text, inherit);
  }
  @media (max-width: 900px) {
    .systems {
      grid-template-columns: 1fr;
    }
  }
  /* On a phone the table becomes one card per line, each tier named. */
  @media (max-width: 640px) {
    .table thead {
      display: none;
    }
    .table,
    .table tbody,
    .table tr,
    .table th,
    .table td {
      display: block;
      width: auto;
    }
    .table tr {
      padding: 12px 16px;
      border-bottom: 1px solid var(--line);
    }
    .table tbody tr:last-child {
      border-bottom: 0;
    }
    .table th,
    .table td {
      padding: 0;
      border: 0;
      white-space: normal;
    }
    .table tbody th {
      margin-bottom: 6px;
    }
    .table td::before {
      content: attr(data-tier);
      display: block;
      font: 600 11px/1.3 var(--body);
      letter-spacing: 0.08em;
      text-transform: uppercase;
      color: var(--dim);
      margin-top: 6px;
    }
    .table td.strong::before {
      color: var(--accent);
    }
  }
</style>
