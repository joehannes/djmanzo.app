<!--
  The main Download button: one press downloads the chosen system's default
  file (Linux .deb, Windows installer, macOS for Apple silicon) from the
  newest release; the arrow opens every file for that system, and a switch
  to another system. The bar's system menu sets the system and calls this
  button to attention: it glows and pulses for a moment.
-->
<script lang="ts">
  import { onMount } from "svelte";
  import { DEFAULT_KIND, SYSTEMS, SYSTEM_NAME, filesFor, latest, sizeOf, type File, type Latest, type System } from "./download";
  import { choice, start } from "./dlchoice.svelte";
  import { gsap, reduced } from "./motion";
  import { t, tOr } from "./i18n.svelte";
  import OsIcon from "./OsIcon.svelte";
  import { coverVideo } from "./player/port.svelte";
  import { TARGETS, shareNatively, shareUrl } from "./share";

  let { id = undefined }: { id?: string } = $props();

  let release = $state<(Latest & { error?: string }) | null>(null);
  let open = $state(false);

  /*
    The video stands down while this menu is open.

    Raising the menu does not work: it already asks for z-index 60, but the
    hero is an isolated stacking context, so everything inside it is painted
    at the hero's own level, and the player's video is a fixed frame outside
    the hero at a level of its own. No number inside the hero can rise above
    something outside it. Lowering the video would put it behind the deck.
    So the video is simply not painted while the menu is open -- it keeps
    playing, as it does for the deck's own groove picker, which hits this
    same wall.
  */
  $effect(() => coverVideo(open));
  let root: HTMLElement;
  let main: HTMLElement;

  const mine = $derived(release ? filesFor(release.files, choice.os) : []);
  const best = $derived(mine.find((f) => f.key === DEFAULT_KIND[choice.os]) ?? mine[0] ?? null);
  /** A file's kind in a few words, for the button: ".deb", "Apple silicon". */
  const short = (f: File) => tOr(`short.${f.key}`, f.label.replace(/^(macOS|Linux|Windows)(,\s*)?/, "").replace(/\s*\(.*\)$/, "") || f.name);
  /** A file's kind in full, for the menu: ".deb (Debian, Ubuntu)". */
  const kind = (f: File) => tOr(`kind.${f.key}`, f.label);

  /** A file: downloaded. None (the list not fetched, or nothing for this system): the menu, which says why. */
  function get(f: File | null) {
    open = !f;
    if (!f) return;
    location.assign(f.href);
    // The file is on its way: the page says so, and what comes with it (`Enjoy.svelte`).
    choice.downloaded = performance.now();
  }

  function setSystem(os: System) {
    choice.os = os;
    choice.phone = false;
  }

  /**
   * On a phone: djmanzo shared instead of downloaded. The system's share sheet
   * where there is one; where there is none, the menu with every network.
   */
  let copied = $state(false);
  const message = () => ({ title: t("share.subject"), text: t("share.text"), url: shareUrl(location.origin) });
  async function share() {
    const r = await shareNatively(message());
    if (r === "unavailable") open = true;
  }
  async function copy() {
    try {
      await navigator.clipboard.writeText(shareUrl(location.origin));
      copied = true;
      setTimeout(() => (copied = false), 4000);
    } catch {
      // The clipboard refused: the networks are still listed.
    }
  }

  // Called to attention by the bar's system menu. The click that chose the
  // system is still on its way up when the menu opens: it must not close it.
  let seen = 0;
  let openedAt = 0;
  $effect(() => {
    const n = choice.pulse;
    // Only a call made just now: a button shown later does not answer an old one.
    if (!n || n === seen || !main || performance.now() - n > 2500) return;
    seen = n;
    open = true;
    openedAt = performance.now();
    if (reduced()) return;
    gsap.fromTo(
      main,
      { boxShadow: "0 0 0 0 color-mix(in srgb, var(--accent) 70%, transparent)", scale: 1 },
      { boxShadow: "0 0 0 18px color-mix(in srgb, var(--accent) 0%, transparent)", scale: 1.06, duration: 0.7, ease: "power2.out", repeat: 3, yoyo: true },
    );
  });

  onMount(() => {
    start();
    void latest().then((r) => (release = r));
    const close = (e: MouseEvent) => {
      if (open && e.timeStamp > openedAt && !root.contains(e.target as Node)) open = false;
    };
    const esc = (e: KeyboardEvent) => e.key === "Escape" && (open = false);
    document.addEventListener("click", close);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("click", close);
      document.removeEventListener("keydown", esc);
    };
  });
</script>

<div class="split" {id} bind:this={root} data-download-button data-os={choice.os}>
  <div class="face" bind:this={main}>
    {#if choice.phone}
      <button class="btn primary go" onclick={share} data-download-phone data-share>
        <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="18" cy="5" r="3" /><circle cx="6" cy="12" r="3" /><circle cx="18" cy="19" r="3" /><path d="m8.6 13.5 6.8 4M15.4 6.5l-6.8 4" /></svg>
        <span>{t("share.button")}</span>
      </button>
    {:else}
    <button class="btn primary go" onclick={() => get(best)} data-download-default={best?.key ?? ""}>
      <OsIcon os={choice.os} size={18} />
      <span>{t("dl.for", { os: SYSTEM_NAME[choice.os] })}{#if best}<span class="kind">{short(best)}</span>{/if}</span>
    </button>
    {/if}
    <button class="btn primary caret" aria-haspopup="menu" aria-expanded={open} aria-label={t("dl.more")} onclick={() => (open = !open)} data-download-more>
      <svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="m6 9 6 6 6-6" /></svg>
    </button>
  </div>
  {#if open}
    <div class="menu card" role="menu" aria-label={t("dl.files")}>
      {#if choice.phone}
        <div class="share" data-share-menu>
          <p class="dim small">{t("share.via")}</p>
          <div class="targets">
            {#each TARGETS as x (x.id)}
              {@const m = message()}
              <a role="menuitem" href={x.href(m.text, m.url, m.title)} target="_blank" rel="noopener noreferrer" data-share-target={x.id}>{x.name}</a>
            {/each}
            <button role="menuitem" onclick={copy} data-share-copy aria-live="polite">{copied ? t("dl.copied") : t("share.copy")}</button>
            <button role="menuitem" onclick={share} data-share-native>{t("share.more")}</button>
          </div>
          <p class="dim small">{t("dl.phone")}</p>
        </div>
      {/if}
      <div class="systems" role="group" aria-label={t("dl.system")}>
        {#each SYSTEMS as os (os)}
          <button role="menuitemradio" aria-checked={choice.os === os} class:on={choice.os === os} onclick={() => setSystem(os)} data-system={os} data-sound="scratch">
            <OsIcon {os} size={15} /> {SYSTEM_NAME[os]}
          </button>
        {/each}
      </div>
      {#if mine.length}
        <ul>
          {#each mine as f (f.key)}
            <li>
              <button role="menuitem" class="file" onclick={() => get(f)} data-download-kind={f.key} data-sound>
                <span>{kind(f)}{#if f.key === DEFAULT_KIND[choice.os]}<span class="tag">{t("dl.default")}</span>{/if}</span>
                <span class="mono dim">{sizeOf(f.size)}</span>
              </button>
            </li>
          {/each}
        </ul>
        {#if release?.version}<p class="ver mono dim">{t("dl.newest", { v: release.version })}</p>{/if}
      {:else if release?.error}
        <p class="dim small">{t("dl.unfetched")}</p>
      {:else if release}
        <p class="dim small">{t("dl.none", { os: SYSTEM_NAME[choice.os] })}</p>
      {:else}
        <p class="dim small">{t("dl.fetching")}</p>
      {/if}
    </div>
  {/if}
</div>

<style>
  .split {
    position: relative;
    display: inline-block;
  }
  .split:has(.menu) {
    z-index: 60;
  }
  .face {
    display: inline-flex;
    border-radius: 12px;
    /* Lifted off the photograph, so the one thing to press reads at a glance. */
    box-shadow: 0 10px 28px -10px rgb(0 0 0 / 0.7);
  }
  .go {
    display: inline-flex;
    align-items: center;
    gap: 10px;
    /* The halves meet square on the inside, whichever way the page reads. */
    border-start-end-radius: 0;
    border-end-end-radius: 0;
  }
  .kind {
    margin-inline-start: 8px;
    padding: 1px 8px;
    border-radius: 99px;
    background: color-mix(in srgb, var(--bg) 22%, transparent);
    font-size: 0.8em;
    font-weight: 600;
  }
  .caret {
    padding-inline: 12px;
    border-inline-start: 1px solid color-mix(in srgb, var(--bg) 35%, transparent);
    border-start-start-radius: 0;
    border-end-start-radius: 0;
  }
  .menu {
    position: absolute;
    z-index: 60;
    /* The look's surface over the page's own colour: solid, whatever the look. */
    background: linear-gradient(var(--surface), var(--surface)), var(--bg);
    backdrop-filter: blur(18px) saturate(0.6);
    box-shadow: 0 24px 60px rgb(0 0 0 / 0.55);
    top: calc(100% + 8px);
    inset-inline-start: 0;
    width: min(340px, calc(100vw - 32px));
    padding: 10px;
    display: grid;
    gap: 8px;
  }
  .systems {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: 4px;
    padding: 3px;
    border: 1px solid var(--line);
    border-radius: 10px;
  }
  .systems button {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 6px;
    padding: 7px 4px;
    border: 0;
    border-radius: 8px;
    background: transparent;
    color: var(--text);
    font: inherit;
    font-size: 13px;
    cursor: pointer;
  }
  .systems button.on {
    background: var(--accent);
    color: var(--bg);
  }
  ul {
    list-style: none;
    margin: 0;
    padding: 0;
    display: grid;
    gap: 2px;
  }
  .file {
    width: 100%;
    display: flex;
    justify-content: space-between;
    gap: 10px;
    padding: 9px 10px;
    border: 0;
    border-radius: 8px;
    background: transparent;
    color: var(--text);
    font: inherit;
    text-align: start;
    cursor: pointer;
  }
  .file:hover,
  .file:focus-visible {
    background: color-mix(in srgb, var(--accent) 14%, transparent);
  }
  .tag {
    margin-inline-start: 8px;
    padding: 0 7px;
    border-radius: 99px;
    border: 1px solid var(--accent);
    color: var(--accent);
    font-size: 11px;
  }
  .share {
    display: grid;
    gap: 6px;
  }
  .share p {
    margin: 2px 4px 0;
  }
  .targets {
    display: grid;
    grid-template-columns: repeat(2, 1fr);
    gap: 4px;
  }
  .targets a,
  .targets button {
    padding: 9px 10px;
    border: 1px solid var(--line);
    border-radius: 8px;
    background: transparent;
    color: var(--text);
    font: inherit;
    font-size: 14px;
    text-align: start;
    text-decoration: none;
    cursor: pointer;
  }
  .targets a:hover,
  .targets a:focus-visible,
  .targets button:hover,
  .targets button:focus-visible {
    background: color-mix(in srgb, var(--accent) 14%, transparent);
  }
  .ver {
    margin: 2px 4px 0;
    font-size: 12px;
  }
</style>
