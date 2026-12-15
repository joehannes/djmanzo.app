<!--
  What the owner wrote in Notion for one part of the site — the newest
  features on the features page, the news on the releases page — drawn as
  cards: a picture where the entry has one, its version and date, its title
  and one line, and the rest of its words opening in place.

  The Worker reads Notion (`worker/notion.ts`) and keeps each entry's words
  as safe HTML (`shared/notionmd.ts`); nothing here talks to Notion. With
  nothing written, or Notion not connected, nothing shows: the page around
  it is whole without it.
-->
<script lang="ts">
  import { LANG_INFO, i18n, t } from "../i18n.svelte";
  import type { Key } from "../i18n/strings";

  interface Entry {
    id: string;
    slug: string;
    title: string;
    summary: string;
    version: string | null;
    date: string | null;
    highlight: boolean;
    picture: { src: string; alt: string } | null;
    html: string;
  }

  let { section, heading, max = 6 }: { section: "features" | "news"; heading: Key; max?: number } = $props();

  let entries = $state<Entry[]>([]);

  $effect(() => {
    const lang = i18n.lang;
    const stop = new AbortController();
    // A refusal's body is read too: one left unread holds the request open.
    fetch(`/api/content?section=${section}&lang=${lang}`, { signal: stop.signal })
      .then(async (r) => (r.ok ? ((await r.json()) as { entries?: Entry[] }) : (await r.text(), { entries: [] })))
      .then((r) => (entries = (r.entries ?? []).slice(0, max)))
      .catch(() => {});
    return () => stop.abort();
  });

  const when = (d: string) => {
    try {
      return new Intl.DateTimeFormat(LANG_INFO[i18n.lang].tag, { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(`${d}T00:00:00Z`));
    } catch {
      return d;
    }
  };

  /** The entry's own headings sit under the card's title: a page's `h2` is a card's `h4`. */
  const under = (html: string) => html.replace(/<(\/?)h([2-6])\b/g, (_, slash: string, n: string) => `<${slash}h${Math.min(6, Number(n) + 2)}`);
</script>

{#if entries.length}
  <section class="fresh wrap" aria-labelledby={`fresh-${section}`} data-fresh={section}>
    <h2 class="h3" id={`fresh-${section}`}>{t(heading)}</h2>
    <ul class="cards">
      {#each entries as e (e.id)}
        <li class="card entry" class:lit={e.highlight} id={`${section}-${e.slug}`} data-fresh-entry={e.slug}>
          {#if e.picture}
            <!-- The title and the line beside it say what the picture shows. -->
            <img src={e.picture.src} alt="" loading="lazy" decoding="async" />
          {/if}
          <div class="body">
            {#if e.version || e.date}
              <p class="meta mono">
                {#if e.version}<span class="tag">v{e.version.replace(/^v/, "")}</span>{/if}
                {#if e.date}<time datetime={e.date}>{when(e.date)}</time>{/if}
              </p>
            {/if}
            <h3>{e.title}</h3>
            {#if e.summary}<p class="summary">{e.summary}</p>{/if}
            {#if e.html.trim()}
              <details>
                <summary><span class="more">{t("fresh.more")}</span><span class="less">{t("fresh.less")}</span></summary>
                <div class="words notion">{@html under(e.html)}</div>
              </details>
            {/if}
          </div>
        </li>
      {/each}
    </ul>
  </section>
{/if}

<style>
  .fresh {
    padding-top: 36px;
    padding-bottom: 8px;
  }
  .cards {
    list-style: none;
    padding: 0;
    margin: 18px 0 0;
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(min(100%, 300px), 1fr));
    gap: 12px;
    align-items: start;
  }
  .entry {
    overflow: hidden;
    scroll-margin-top: calc(var(--bar) + 16px);
  }
  .entry.lit {
    border-color: color-mix(in srgb, var(--accent) 55%, var(--line));
  }
  img {
    display: block;
    width: 100%;
    aspect-ratio: 16 / 10;
    object-fit: cover;
    border-bottom: 1px solid var(--line);
  }
  .body {
    padding: 16px 18px 18px;
    display: grid;
    gap: 8px;
  }
  .meta {
    margin: 0;
    display: flex;
    flex-wrap: wrap;
    gap: 6px 12px;
    align-items: center;
    font-size: 12px;
    color: var(--dim);
  }
  .tag {
    color: var(--accent);
  }
  h3 {
    margin: 0;
    font: var(--display-weight, 600) 17px/1.3 var(--display);
  }
  .summary {
    margin: 0;
    font-size: 14px;
    line-height: 1.55;
    color: var(--dim);
  }
  summary {
    cursor: pointer;
    width: fit-content;
    min-height: 32px;
    display: inline-flex;
    align-items: center;
    font: 500 14px/1 var(--body);
    color: var(--accent);
    list-style: none;
  }
  summary::-webkit-details-marker {
    display: none;
  }
  summary::after {
    content: "";
    width: 7px;
    height: 7px;
    margin-inline-start: 8px;
    border: solid currentColor;
    border-width: 0 1.5px 1.5px 0;
    transform: translateY(-2px) rotate(45deg);
  }
  details[open] > summary::after {
    transform: translateY(2px) rotate(-135deg);
  }
  details[open] .more,
  details:not([open]) .less {
    display: none;
  }
  .words {
    font-size: 15px;
    line-height: 1.6;
    padding-top: 4px;
  }
  .words :global(p) {
    margin: 0.6em 0;
  }
  /* A page's own headings, under the card's title: a step down, never louder than it. */
  .words :global(:is(h4, h5, h6)) {
    margin: 1em 0 0.25em;
    font: 600 15px/1.3 var(--body);
  }
  @media (prefers-reduced-motion: no-preference) {
    summary::after {
      transition: transform 0.15s;
    }
  }
</style>
