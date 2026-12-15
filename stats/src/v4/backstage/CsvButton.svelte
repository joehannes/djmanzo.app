<!--
  A table's numbers as a CSV file, for a spreadsheet: every cell through
  `csvCell` (quoted, and never read as a formula), named after the table
  and the days it covers.
-->
<script lang="ts">
  import { csvCell } from "./csv";

  let { name, from, to, header, rows }: { name: string; from: string; to: string; header: string[]; rows: (string | number | null)[][] } = $props();

  const file = $derived(`djmanzo-insights-${name}-${from}-${to}.csv`);

  function save() {
    const text = [header, ...rows].map((r) => r.map(csvCell).join(",")).join("\r\n") + "\r\n";
    const url = URL.createObjectURL(new Blob([text], { type: "text/csv;charset=utf-8" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = file;
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
</script>

<button type="button" class="csv" onclick={save} aria-label="Download these numbers as CSV ({file})" data-csv={name}>CSV</button>

<style>
  .csv {
    background: none;
    border: 0;
    padding: 2px 0;
    color: var(--dim);
    font: 500 12px/1.4 var(--body);
    text-decoration: underline;
    text-underline-offset: 3px;
    cursor: pointer;
  }
  .csv:hover,
  .csv:focus-visible {
    color: var(--text);
  }
</style>
