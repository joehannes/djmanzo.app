<!--
  What has just landed in djmanzo, on the welcome page.

  The features page lists everything the application does; this band says
  what is *new*, so a visitor who looked a month ago sees that it moved. It
  reads the application's own release notes (`/api/release-notes`, djmanzo's
  contracts/release-notes.json) rather than a list kept here, so it cannot
  fall behind the application or claim something that was not released: a
  version appears here because djmanzo shipped it.

  Only feature versions are shown -- a minor, x.y.0 -- newest first. Patches
  are fixes and belong on the releases page, not on a band announcing news.
-->
<script lang="ts">
  import { onMount } from "svelte";
  import { LANG_INFO, i18n, t } from "../i18n.svelte";
  import { href } from "../router";

  interface Note {
    version: string;
    date: string;
    built: boolean;
    title: Partial<Record<keyof typeof LANG_INFO, string>>;
    notes: Partial<Record<keyof typeof LANG_INFO, string[]>>;
  }

  let all = $state<Note[] | null>(null);

  /** A feature version: the third number is zero. */
  const isFeature = (v: string) => /^\d+\.\d+\.0$/.test(v);
  /** The visitor's language, else English, which every note has. */
  const say = <T,>(m: Partial<Record<keyof typeof LANG_INFO, T>>): T | undefined => m[i18n.lang] ?? m.en;

  const latest = $derived.by(() => (all ?? []).filter((n) => isFeature(n.version)).slice(0, 3));

  onMount(() => {
    // A refusal's body is read too: one left unread holds the request open.
    fetch("/api/release-notes")
      .then(async (r) => (r.ok ? r.json() : (await r.text(), [])))
      .then((r: Note[]) => (all = r), () => (all = []));
  });
</script>

{#if latest.length}
  <section class="landed" aria-labelledby="landed-title">
    <span class="art" aria-hidden="true"></span>
    <div class="wrap">
      <div class="head">
        <h2 class="h3" id="landed-title" data-reveal>{t("landed.title")}</h2>
        <a class="all" href={href("releases")}>{t("landed.all")}</a>
      </div>
      <ul class="rows">
        {#each latest as n, i (n.version)}
          <li data-reveal class:lead={i === 0}>
            <span class="tag mono">v{n.version}</span>
            <b>{say(n.title)}</b>
            {#if i === 0}
              <ul class="lines">
                {#each (say(n.notes) ?? []).slice(0, 2) as line (line)}<li>{line}</li>{/each}
              </ul>
            {/if}
          </li>
        {/each}
      </ul>
    </div>
  </section>
{/if}

<style>
  /*
    The band is loud on purpose: a halftone field, a hard diagonal cut and a
    slab of the accent behind the newest version, in the poster register the
    rest of the page borrows from. The colours are the region's own, so it
    changes with the skin rather than carrying a palette of its own.
  */
  .landed {
    position: relative;
    isolation: isolate;
    padding: clamp(28px, 5vw, 56px) 0;
    overflow: clip;
  }
  .art {
    position: absolute;
    inset: 0;
    z-index: -1;
    background:
      radial-gradient(circle at 1px 1px, color-mix(in srgb, var(--accent) 36%, transparent) 1px, transparent 1.6px) 0 0 / 7px 7px,
      linear-gradient(103deg, color-mix(in srgb, var(--accent) 13%, transparent) 0 42%, transparent 42.4%);
    opacity: 0.55;
    mask-image: linear-gradient(90deg, #000 0 72%, transparent);
  }
  .head {
    display: flex;
    align-items: baseline;
    gap: 14px;
    flex-wrap: wrap;
    margin-bottom: 16px;
  }
  .head .all {
    margin-inline-start: auto;
    font-size: 13px;
    color: var(--accent);
  }
  .rows { list-style: none; margin: 0; padding: 0; display: grid; gap: 10px; }
  .rows > li {
    display: grid;
    grid-template-columns: auto 1fr;
    gap: 10px 12px;
    align-items: baseline;
    padding: 12px 14px;
    border-radius: 12px;
    background: color-mix(in srgb, var(--bg) 78%, transparent);
    box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--accent) 22%, transparent);
  }
  .rows > li.lead {
    background: linear-gradient(100deg, color-mix(in srgb, var(--accent) 20%, var(--bg)), color-mix(in srgb, var(--bg) 88%, transparent) 62%);
    box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--accent) 46%, transparent), 0 0 24px color-mix(in srgb, var(--accent) 16%, transparent);
  }
  .tag {
    font-size: 11px;
    letter-spacing: 0.08em;
    padding: 3px 8px;
    border-radius: 999px;
    color: var(--ink);
    background: color-mix(in srgb, var(--accent) 30%, transparent);
    box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--accent) 52%, transparent);
    white-space: nowrap;
  }
  .rows b { font-size: clamp(15px, 1.5vw, 18px); line-height: 1.3; }
  .lines { grid-column: 2; list-style: none; margin: 6px 0 0; padding: 0; display: grid; gap: 5px; }
  .lines li { font-size: 13.5px; line-height: 1.5; opacity: 0.86; }
  .lines li::before { content: "▸ "; color: var(--accent); }
  @media (max-width: 560px) {
    .rows > li { grid-template-columns: 1fr; }
    .lines { grid-column: 1; }
  }
</style>
