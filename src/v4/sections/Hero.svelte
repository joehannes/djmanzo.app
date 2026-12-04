<!--
  The first screen: a photograph of the kind of night the visitor plays,
  drifting at its own depth, the promise in one line, Download one click
  away — and a deck, playing the skin's music on press, its waveform drawn
  on the GPU from what is playing and what is about to.
-->
<script lang="ts">
  import { onMount } from "svelte";
  import { GENRE_BY_ID } from "../../lib/genres";
  import { art, skin, region } from "../region.svelte";
  import { flavourOf } from "../../../shared/flavours";

  // The visitor's own country inside their region's look (shared/flavours.ts).
  const flavour = $derived(flavourOf(region.country));
  /** Its welcome in its own script, when the page speaks its language. */
  const own = $derived(flavour?.native?.lang === i18n.lang ? flavour.native : null);
  const countryName = (code: string) => {
    try {
      return new Intl.DisplayNames([LANG_INFO[i18n.lang].tag], { type: "region" }).of(code) ?? code;
    } catch {
      return code;
    }
  };
  /** The country's music, a list of genre names, joined the visitor's language's way ("techno, house und Schlager"). */
  const sceneIn = (scene: string) => {
    if (i18n.lang === "en") return scene;
    try {
      return new Intl.ListFormat(LANG_INFO[i18n.lang].tag, { type: "conjunction" }).format(scene.split(/, | and /));
    } catch {
      return scene;
    }
  };
  import { beatClock, deck, keyOf, play, setGenre, speed, stop, tempoOf, toggle } from "../sound.svelte";
  import { getEngine, hasEngine } from "../../lib/audio/engine";
  import { gsap, lean, reduced, ScrollTrigger } from "../motion";
  import { href } from "../router";
  import { choice } from "../dlchoice.svelte";
  import { LANG_INFO, i18n, t } from "../i18n.svelte";
  import { WELCOME } from "../i18n/welcome";
  import { JOURNEY } from "../i18n/journey";
  import DownloadButton from "../DownloadButton.svelte";
  import Wave from "../wave/Wave.svelte";
  import Booth from "../booth/Booth.svelte";
  import { booth } from "../booth/booth.svelte";
  import { BOOTH } from "../i18n/booth";
  import { TRACKS } from "../player/tracks";
  import { isWorship } from "../player/crate";
  import { nowPlaying, playQueue, progress, seekTo, toggle as ytToggle, next as ytNext, prev as ytPrev, stop as ytStop, yt } from "../player/youtube.svelte";
  import { coverVideo, register } from "../player/port.svelte";
  import { backFromTheDeck, stage } from "../player/stage.svelte";
  import Crate from "../player/Crate.svelte";
  import { bankOfGenres } from "../skins";

  let hero: HTMLElement;
  let photo: HTMLElement;
  let glow: HTMLElement;
  let title: HTMLElement;
  let ctas: HTMLElement;
  /** The welcome for where the visitor plays, in the language they read. */
  const welcome = $derived(WELCOME[region.skin][i18n.lang]);
  const genre = $derived(GENRE_BY_ID[deck.genre] ?? GENRE_BY_ID.house);
  const key = $derived(keyOf(genre));
  const bw = $derived(BOOTH[i18n.lang]);
  const caps = (s: string) => s.toLocaleUpperCase(i18n.lang);
  /** The look's grooves in three groups — the region's own (the visitor's country's first), the world's, and specials — those with a loop. */
  const grooves = $derived(bankOfGenres(skin(), region.country));
  let genreMenu = $state(false);
  /** On a phone the welcome is folded to a few lines, so the Download key is on the first screen; "More" unfolds it. */
  let whole = $state(false);
  let genrePicker: HTMLElement;

  function chooseGenre(id: string) {
    setGenre(id);
    genreMenu = false;
  }

  /** The deck's tempo as its display shows it: how far the pitch fader and the jog have moved it. */
  const tempoText = $derived(`${speed.rate >= 1 ? "+" : "−"}${Math.abs((speed.rate - 1) * 100).toFixed(1)}%`);
  /**
   * The crate, in the order the player will take it: worship first where the
   * owner's preference is on, which is a sort rather than a filter -- nothing
   * is ever hidden by it. The seed has no worship track yet, because every
   * one tried answered 404; the order is here waiting for them.
   */
  let preferWorship = $state(true);
  const crate = $derived(
    [...TRACKS].sort((a, b) => (preferWorship ? Number(isWorship(b)) - Number(isWorship(a)) : 0)),
  );
  /**
   * The film pane does not own the video: it asks the port for it
   * (`port.svelte.ts`). The overlay on other pages asks for the same one, so
   * the two never fight and nothing is rebuilt when either appears.
   */
  let film: HTMLDivElement | undefined = $state();
  /* While the groove picker is open the video stands aside, still playing. */
  $effect(() => coverVideo(genreMenu));
  $effect(() => {
    register("film", film ?? null);
    return () => register("film", null);
  });
  /** Starting the video stops the deck's own loop: two things playing at once is nobody's idea. */
  function startCrate() {
    if (deck.playing) stop();
    playQueue(crate, 0);
  }

  /**
   * Which thing the deck is driving. Once a record is picked the video is the
   * source, and the transport, the playhead and the readouts all follow it
   * rather than the demo loop.
   */
  const onVideo = $derived(yt.at >= 0);
  /** Playing, whichever source is live. */
  const live = $derived(onVideo ? yt.playing : deck.playing);
  /** The playhead: the video's real position, or the loop's fixed sketch. */
  const head = $derived(onVideo ? progress() : 0.42);
  /** A clock, as a deck prints one. */
  const clock = (sec: number) => {
    if (!Number.isFinite(sec) || sec < 0) return "--:--";
    const m = Math.floor(sec / 60);
    return `${m}:${String(Math.floor(sec % 60)).padStart(2, "0")}`;
  };

  /** Play or pause whichever source is live. */
  function transport() {
    if (onVideo) ytToggle();
    else toggle();
  }
  /**
   * Cue, as a CDJ does it: back to the top and stopped. On the video that is
   * a seek to zero and a pause, which is the same gesture on a different
   * machine.
   */
  function cueVideo() {
    seekTo(0);
    if (yt.playing) ytToggle();
  }

  /** Which beat of the bar it is on, for the display's counter; −1 at rest. */
  let beatNo = $state(-1);
  $effect(() => {
    if (!deck.playing) {
      beatNo = -1;
      return;
    }
    let frame = 0;
    const count = () => {
      const c = beatClock();
      beatNo = c && hasEngine() ? Math.floor((getEngine().ctx.currentTime - c.one) / c.beat) % 4 : -1;
      frame = requestAnimationFrame(count);
    };
    frame = requestAnimationFrame(count);
    return () => cancelAnimationFrame(frame);
  });

  /**
   * The cue button, as on a CDJ: pressed while the deck plays, back to the
   * top and stopped; pressed while it is stopped, it plays for as long as it
   * is held.
   */
  let cueing = false;
  function cueDown() {
    if (cueing) return;
    if (deck.playing) return stop();
    cueing = true;
    play();
  }
  function cueUp() {
    if (!cueing) return;
    cueing = false;
    stop();
  }

  // A new look fades its photograph in.
  let shown: string | null = null;
  $effect(() => {
    const id = region.skin;
    if (shown && shown !== id && photo && !reduced()) gsap.fromTo(photo, { opacity: 0.15 }, { opacity: 1, duration: 0.9, ease: "power2.out" });
    shown = id;
  });

  // While the Download row is in the strip at the foot of the screen where the booth's and the
  // assistant's keys float, the page says so (`data-cta-in-view`): on a phone those keys stand
  // aside rather than cover it (v4.css). Anywhere else on screen the row and the keys do not meet.
  onMount(() => {
    const root = document.documentElement;
    const FOOT = 96;
    let seen: IntersectionObserver | null = null;
    const watch = () => {
      seen?.disconnect();
      seen = new IntersectionObserver(
        ([e]) => {
          if (e.isIntersecting) root.dataset.ctaInView = "";
          else delete root.dataset.ctaInView;
        },
        { rootMargin: `-${Math.max(0, innerHeight - FOOT)}px 0px 0px 0px` },
      );
      seen.observe(ctas);
    };
    watch();
    addEventListener("resize", watch);
    return () => {
      removeEventListener("resize", watch);
      seen?.disconnect();
      delete root.dataset.ctaInView;
    };
  });

  onMount(() => {
    const undoLean = lean(hero, [
      { el: photo, depth: 18 },
      { el: glow, depth: -30 },
    ]);
    const closeGenreMenu = (e: PointerEvent) => {
      if (genreMenu && genrePicker && !genrePicker.contains(e.target as Node)) genreMenu = false;
    };
    const closeGenreMenuWithKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") genreMenu = false;
    };
    document.addEventListener("pointerdown", closeGenreMenu);
    document.addEventListener("keydown", closeGenreMenuWithKey);
    if (reduced()) return () => {
      undoLean();
      document.removeEventListener("pointerdown", closeGenreMenu);
      document.removeEventListener("keydown", closeGenreMenuWithKey);
    };
    const ctx = gsap.context(() => {
      gsap.from(title.querySelectorAll(".line > span"), { yPercent: 110, duration: 1.1, ease: "power4.out", stagger: 0.09, delay: 0.1 });
      gsap.from("[data-hero-rise]", { y: 24, opacity: 0, duration: 0.9, ease: "power3.out", stagger: 0.08, delay: 0.45 });
      gsap.to(photo, { yPercent: 14, scale: 1.08, ease: "none", scrollTrigger: { trigger: hero, start: "top top", end: "bottom top", scrub: true } });
      // The words drift up and fade as the page scrolls; the Download key and its menu move with them but
      // stay solid, so the menu is never a veil over the deck behind it.
      gsap.to("[data-hero-copy]", { yPercent: -18, ease: "none", scrollTrigger: { trigger: hero, start: "top top", end: "bottom top", scrub: true } });
      gsap.to("[data-hero-fade]", { opacity: 0.2, ease: "none", scrollTrigger: { trigger: hero, start: "top top", end: "bottom top", scrub: true } });
    }, hero);
    return () => {
      undoLean();
      ctx.revert();
      ScrollTrigger.refresh();
      document.removeEventListener("pointerdown", closeGenreMenu);
      document.removeEventListener("keydown", closeGenreMenuWithKey);
    };
  });
</script>

<section class="hero" bind:this={hero} id="top" aria-labelledby="hero-title">
  <div class="photo-wrap" aria-hidden="true">
    <div class="photo" bind:this={photo} style:background-image={`url(${art("hero")})`} data-hero-photo></div>
    <div class="glow" bind:this={glow}></div>
    <div class="motif" data-motif></div>
    <div class="shade"></div>
  </div>

  <div class="wrap copy" data-hero-copy>
    <!-- The words fade as the page scrolls (their own wrappers, apart from their entrance); the Download row does not. -->
    <div data-hero-fade>
    {#if flavour}
      <p class="local" data-hero-rise data-local={region.country}>
        <span class="flag" aria-hidden="true">{#each flavour.colours as c (c)}<i style:background={c}></i>{/each}</span>
        <b>{own?.hello ?? flavour.hello}</b> {countryName(region.country!)} · {own?.scene ?? sceneIn(flavour.scene)}
      </p>
    {/if}
    <p class="eyebrow" data-hero-rise>{t("hero.eyebrow")}</p>
    <h1 class="h1" id="hero-title" bind:this={title}>
      <span class="line"><span>{welcome.l1}</span></span>
      <span class="line"><span class="accent">{welcome.l2}</span></span>
    </h1>
    <p class="lead" class:full={whole} id="hero-lead" data-hero-rise data-welcome={`${region.skin}.${i18n.lang}`}>{welcome.lead}</p>
    <button class="more" aria-expanded={whole} aria-controls="hero-lead" onclick={() => (whole = !whole)} data-hero-more>{whole ? t("hero.less") : t("hero.more")}</button>
    </div>
    <div class="ctas" data-hero-rise bind:this={ctas}>
      <DownloadButton id="get" />
      <a class="btn ghost" href={href("pricing")}>{t("hero.pricing")}</a>
    </div>
    <div data-hero-fade>
      <p class="note mono" data-hero-rise>{t(`note.${choice.phone ? "phone" : choice.os}`)} {t("hero.free")}</p>
      <p class="from" data-hero-rise><a href={href("compare", ["virtualdj"])} data-from-rival="virtualdj">{JOURNEY[i18n.lang].cards.compare.t.replace("{software}", "VirtualDJ")} →</a></p>
    </div>
  </div>

  <div class="wrap deckwrap" data-hero-rise>
    <!--
      The stage the deck stands on. Everything here is this skin's own
      ornament (`looks.ts`) brought forward: the band it already uses between
      sections is hung above and below, its woven tile fills the ground, and
      its symbol is set large and faint at two corners. The deck itself is not
      redrawn -- it is dressed.
    -->
    <div class="stage" data-stage>
      <span class="stage-art" aria-hidden="true"></span>
      <span class="stage-mark tl" aria-hidden="true"></span>
      <span class="stage-mark br" aria-hidden="true"></span>
    <div class="deck card" data-deck data-deck-source={deck.source}>
      <div class="transport">
        <div class="buttons">
          <button
            class="cue"
            class:lit={!live}
            onpointerdown={() => (onVideo ? cueVideo() : cueDown())}
            onpointerup={() => !onVideo && cueUp()}
            onpointerleave={() => !onVideo && cueUp()}
            onpointercancel={() => !onVideo && cueUp()}
            onkeydown={(e) => (e.key === "Enter" || e.key === " ") && !e.repeat && (e.preventDefault(), onVideo ? cueVideo() : cueDown())}
            onkeyup={(e) => (e.key === "Enter" || e.key === " ") && !onVideo && cueUp()}
            title={bw.hw.cue}
            aria-label={bw.hw.cue}
            data-cue>CUE</button
          >
          <button data-track="deck:play" class="play" class:on={live} class:busy={deck.loading} aria-busy={deck.loading} onclick={transport} aria-label={live ? t("hero.stop") : t("hero.play")} data-play>
            <svg viewBox="0 0 34 18" width="30" height="16" aria-hidden="true"><path d="M2 2v14l11-7z" /><rect x="19" y="2" width="4.5" height="14" rx="1" /><rect x="27" y="2" width="4.5" height="14" rx="1" /></svg>
          </button>
        </div>
        <div class="screen mono">
          <!--
            The readouts follow whichever source is live. On the deck's own
            loop they are what they always were. On a video they show what a
            cross-origin embed can actually tell us -- position, length and
            state. BPM and key are left blank there on purpose: the iframe
            gives no access to its audio, so neither can be measured, and a
            wrong BPM on a DJ's display is worse than an honest dash.
          -->
          {#if onVideo}
            <div class="cell bpm" aria-live="off"><span class="k">TIME</span><b data-elapsed>{clock(yt.at_s)}</b></div>
            <div class="cell"><span class="k">LEFT</span><b>{clock(Math.max(0, yt.length_s - yt.at_s))}</b></div>
            <div class="cell"><span class="k">SOURCE</span><b>YOUTUBE</b></div>
          {:else}
            <div class="cell bpm" aria-live="polite"><span class="k">BPM</span><b data-bpm>{tempoOf(genre.id).toFixed(1)}</b></div>
            <div class="cell"><span class="k">KEY</span><b>{key.camelot}</b><span class="v">{key.name}</span></div>
            <div class="cell"><span class="k">TEMPO</span><b data-tempo-shown>{tempoText}</b></div>
            <div class="cell" aria-hidden="true"><span class="k">BEAT</span><span class="count">{#each [0, 1, 2, 3] as b (b)}<i class:on={beatNo === b} class:one={b === 0}></i>{/each}</span></div>
          {/if}
          <div class="cell track" bind:this={genrePicker}>
            <span class="k">{caps(bw.hw.track)}</span>
            <button class="genre-trigger" aria-haspopup="dialog" aria-expanded={genreMenu} onclick={() => (genreMenu = !genreMenu)} data-genre-trigger>
              <span>{genre.emoji} {genre.name}</span><span class="genre-caret" aria-hidden="true">⌄</span>
            </button>
            {#if genreMenu}
              <div class="genre-picker card" role="dialog" aria-label={t("hero.grooves")} data-genre-picker>
                <div class="picker-head"><span class="mono">{caps(bw.hw.pick)}</span><button class="picker-close" onclick={() => (genreMenu = false)} aria-label={bw.hw.closePick}>×</button></div>
                <div class="picker-groups">
                  {#each (["local", "common", "special"] as const).filter((k) => grooves[k].length) as k (k)}
                    <div class="picker-group" data-groove-group={k}>
                      <span class="mono dim gl">{bw.groups[k]}</span>
                      <div class="picker-chips">
                        {#each grooves[k] as g (g)}
                          <button class="chip" aria-pressed={deck.genre === g} onclick={() => { chooseGenre(g); stage.groove = g; }} data-groove={g}>{GENRE_BY_ID[g].emoji} {GENRE_BY_ID[g].name}</button>
                        {/each}
                      </div>
                    </div>
                  {/each}
                </div>
              </div>
            {/if}
          </div>
        </div>
      </div>
      <div class="screening">
        <!--
          The video sits beside the waveform rather than in a drawer, so what
          is playing cannot be closed away from the thing playing it. Its
          frame carries the skin's own band along the head.
        -->
        <div class="film" data-film class:live={yt.ready && yt.at >= 0}>
          <span class="film-band" aria-hidden="true"></span>
          <!--
            The host the player is built on, mounted once and never replaced.
            Rebuilding it is what broke playback three times before.
          -->
          <div class="film-slot"><div bind:this={film}></div></div>
          {#if yt.at < 0}
            <button class="film-start" onclick={startCrate}>
              <span class="film-idle mono">{genre.emoji}<br />{genre.name}</span>
              <span class="film-go mono">▶ {bw.open}</span>
            </button>
          {/if}
          {#if yt.at >= 0}
            <div class="film-bar mono">
              <button class="film-key" onclick={ytPrev} aria-label={bw.groups.local}>⏮</button>
              <button class="film-key" onclick={ytToggle} aria-label={yt.playing ? t("hero.stop") : t("hero.play")}>{yt.playing ? "❚❚" : "▶"}</button>
              <button class="film-key" onclick={ytNext} aria-label={bw.groups.common}>⏭</button>
              <span class="film-now">{nowPlaying()?.artist ?? ""} — {nowPlaying()?.title ?? ""}</span>
            </div>
          {/if}
          {#if yt.trouble}
            <p class="film-trouble mono" role="status">{yt.trouble}</p>
          {/if}
        </div>
      {#if onVideo}
        <!--
          A video gives a page no access to its audio, so there is no waveform
          to draw and none is faked here. What stands in its place is this
          skin's own ornament, moving slowly, which is decoration and says so.
          The one honest thing in it is the rule along the foot: that is the
          real position, and it can be dragged to seek.
        -->
        <div class="flourish" aria-hidden="true">
          <span class="flourish-weave"></span>
          <span class="flourish-mark"></span>
          <span class="flourish-band"></span>
        </div>
        <input
          class="seek"
          type="range"
          min="0"
          max="1000"
          value={Math.round(head * 1000)}
          oninput={(e) => seekTo(Number((e.currentTarget as HTMLInputElement).value) / 1000)}
          aria-label={t("hero.wave")}
          data-seek
        />
      {:else}
        <div class="strip">
          <Wave mode="bands" colours={skin().bands} span={7} playhead={head} label={t("hero.wave")} />
          <span class="tag past mono" aria-hidden="true">{t("hero.played")}</span>
          <span class="tag next mono" aria-hidden="true">{t("hero.coming")}</span>
        </div>
      {/if}
      </div>
      <div class="under">
        <p class="caption">{deck.playing ? t("hero.playing") : t("hero.idle")}</p>
        <button class:open={stage.open} class="booth-toggle" aria-expanded={stage.open} aria-controls="deck-drawer" onclick={() => { stage.tab = "booth"; stage.open = !stage.open; }} data-booth-toggle>
          <span class="booth-toggle-icon" aria-hidden="true">⌁</span><span>{stage.open ? bw.close : bw.open}</span><span class="booth-toggle-caret" aria-hidden="true">⌄</span>
        </button>
      </div>
      <!--
        One drawer under the deck for the booth and the crate, opened by the
        key that floats on every page (`StageKey.svelte`). Keeping them in one
        place is what lets the key mean the same thing everywhere.
      -->
      {#if stage.open}
        <div class="drawer" id="deck-drawer">
          <div class="drawer-tabs" role="tablist">
            <button role="tab" aria-selected={stage.tab === "booth"} class:on={stage.tab === "booth"} onclick={() => (stage.tab = "booth")}>{bw.open.replace(/^[^\p{L}]+/u, "")}</button>
            <button role="tab" aria-selected={stage.tab === "crate"} class:on={stage.tab === "crate"} onclick={() => (stage.tab = "crate")}>{bw.hw.track}</button>
            <!-- The way out travels with the tabs, so it is in reach at any depth. -->
            <button class="drawer-shut" onclick={() => backFromTheDeck()} aria-label={bw.close} title={bw.close}>
              <svg viewBox="0 0 16 16" width="15" height="15" aria-hidden="true"><path d="M3 3l10 10M13 3L3 13" stroke="currentColor" stroke-width="2" stroke-linecap="round" fill="none" /></svg>
            </button>
          </div>
          {#if stage.tab === "booth"}<Booth />{:else}<Crate />{/if}
        </div>
      {/if}
    </div>
    </div>
  </div>
</section>

<style>
  .picker-group {
    display: grid;
    grid-template-columns: 76px 1fr;
    gap: 8px;
    align-items: start;
  }
  .picker-group .gl {
    font-size: 10px;
    letter-spacing: 0.1em;
    text-transform: uppercase;
    padding-top: 7px;
  }
  .under {
    display: flex;
    gap: 12px;
    align-items: center;
    justify-content: space-between;
    flex-wrap: wrap;
  }
  .under .caption {
    margin: 0;
  }
  .play.busy {
    animation: busy 0.9s ease-in-out infinite alternate;
  }
  @keyframes busy {
    to {
      opacity: 0.55;
    }
  }
  @media (prefers-reduced-motion: reduce) {
    .play.busy {
      animation: none;
      opacity: 0.6;
    }
  }
  .local {
    display: inline-flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 8px;
    margin: 0 0 14px;
    padding-block: 6px;
    padding-inline: 8px 12px;
    border-radius: 999px;
    border: 1px solid color-mix(in srgb, var(--accent) 35%, var(--line));
    background: color-mix(in srgb, var(--bg) 55%, transparent);
    backdrop-filter: blur(6px);
    font-size: 13px;
    color: var(--dim);
  }
  .local b {
    color: var(--text);
    font-family: var(--display);
    font-weight: var(--display-weight, 600);
  }
  .flag {
    display: inline-flex;
    border-radius: 3px;
    overflow: hidden;
    box-shadow: 0 0 0 1px rgba(255, 255, 255, 0.18);
  }
  .flag i {
    width: 7px;
    height: 14px;
  }
  /* The skin's symbol, large and slow, at the edge of the photograph (`looks.ts`): at the end of the line, opposite the words. */
  .motif {
    position: absolute;
    inset-inline-end: -6vw;
    top: 8vh;
    width: min(52vw, 640px);
    aspect-ratio: 1;
    background: var(--motif) center / contain no-repeat;
    opacity: 0.18;
    mix-blend-mode: screen;
    animation: turn 120s linear infinite;
    pointer-events: none;
  }
  @keyframes turn {
    to {
      rotate: 360deg;
    }
  }
  @media (prefers-reduced-motion: reduce) {
    .motif {
      animation: none;
    }
  }
  .hero {
    position: relative;
    min-height: max(720px, 100svh);
    display: grid;
    grid-template-rows: 1fr auto;
    padding-top: calc(var(--bar) + 40px);
    /*
      Clip, not hidden. Both trim the photo and glow bleeds the same way, but
      `hidden` makes this section a scroll container, which stops the drawer's
      tabs from sticking to the top of the window; `clip` does not.
    */
    overflow: clip;
    isolation: isolate;
  }
  .photo-wrap {
    position: absolute;
    inset: 0;
    z-index: -1;
  }
  .photo {
    position: absolute;
    inset: -40px;
    background-size: cover;
    background-position: center 40%;
    transform-origin: center;
  }
  .glow {
    position: absolute;
    width: 60vmax;
    height: 60vmax;
    inset-inline-end: -20vmax;
    top: -20vmax;
    background: radial-gradient(circle, color-mix(in srgb, var(--accent) 22%, transparent), transparent 60%);
    mix-blend-mode: screen;
  }
  .shade {
    position: absolute;
    inset: 0;
    background:
      linear-gradient(90deg, color-mix(in srgb, var(--bg) 92%, transparent) 0%, color-mix(in srgb, var(--bg) 55%, transparent) 45%, transparent 75%),
      linear-gradient(0deg, var(--bg) 2%, color-mix(in srgb, var(--bg) 30%, transparent) 40%, color-mix(in srgb, var(--bg) 40%, transparent) 100%);
  }
  @media (max-width: 720px) {
    .shade {
      background: linear-gradient(180deg, color-mix(in srgb, var(--bg) 70%, transparent) 0%, color-mix(in srgb, var(--bg) 82%, transparent) 50%, var(--bg) 100%);
    }
  }
  .copy {
    align-self: center;
    padding-bottom: 32px;
    /* It moves with the pointer, so it is a layer of its own: above the deck, so the Download menu opens over it. */
    position: relative;
    z-index: 2;
  }
  .line {
    display: block;
    overflow: hidden;
    padding-bottom: 0.06em;
  }
  .line > span {
    display: inline-block;
  }
  .accent {
    color: var(--accent);
  }
  .ctas {
    position: relative;
    z-index: 5;
    display: flex;
    flex-wrap: wrap;
    gap: 12px;
    margin-top: 30px;
  }
  .note {
    font-size: 12px;
    color: var(--dim);
    margin: 14px 0 0;
  }
  .from {
    margin: 8px 0 0;
    font-size: 14px;
  }
  .from a {
    color: var(--accent);
    text-underline-offset: 3px;
  }
  .deckwrap {
    padding-bottom: 40px;
  }
  /* The deck: a CDJ's top plate, dark and a little glossy over the photograph. */
  .deck {
    --lcd: color-mix(in srgb, var(--accent) 45%, #c8f6ff);
    background:
      repeating-linear-gradient(90deg, rgb(255 255 255 / 0.012) 0 1px, transparent 1px 3px),
      linear-gradient(180deg, color-mix(in srgb, #1d1d22 90%, transparent), color-mix(in srgb, #0e0e11 94%, transparent));
    backdrop-filter: blur(18px) saturate(1.3);
    border-color: rgb(255 255 255 / 0.09);
    padding: 14px;
    color: #ececf1;
    box-shadow:
      inset 0 1px 0 rgb(255 255 255 / 0.08),
      0 30px 80px -20px rgb(0 0 0 / 0.75);
  }
  /*
    The keys sit on their own line, centred over the case, with the readout
    spanning the full width beneath them. Laid out as one row they could not
    be centred: the readout is wide enough to push the keys off to one side,
    which is what it used to do.
  */
  .transport {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 12px;
    margin-bottom: 12px;
  }
  .transport > .screen { width: 100%; }
  /* Gear reads left to right in every language: the buttons and the display are not mirrored. */
  .buttons {
    direction: ltr;
    display: flex;
    gap: 10px;
    flex: none;
  }
  /* Cue and play: round rubber buttons with a ring of light, orange and green as on the players in every booth. */
  .cue,
  .play {
    --ring: #ff9a1f;
    width: 56px;
    height: 56px;
    border-radius: 50%;
    border: 0;
    display: grid;
    place-items: center;
    cursor: pointer;
    flex: none;
    color: #e9e9ee;
    background: radial-gradient(circle at 50% 35%, #34343a, #1b1b1f 70%);
    box-shadow:
      0 0 0 3px color-mix(in srgb, var(--ring) 22%, #111),
      0 3px 0 #050506,
      0 6px 14px rgb(0 0 0 / 0.5),
      inset 0 1px 0 rgb(255 255 255 / 0.12);
    transition:
      box-shadow 0.2s,
      transform 0.06s;
    touch-action: manipulation;
    user-select: none;
  }
  .cue {
    font: 700 12px/1 var(--mono, monospace);
    letter-spacing: 0.08em;
  }
  .play {
    --ring: #2bff7a;
  }
  .cue:active,
  .play:active {
    transform: translateY(2px);
  }
  .cue.lit,
  .play.on {
    box-shadow:
      0 0 0 3px var(--ring),
      0 0 18px 2px color-mix(in srgb, var(--ring) 55%, transparent),
      0 3px 0 #050506,
      inset 0 1px 0 rgb(255 255 255 / 0.12);
  }
  .cue.lit {
    color: var(--ring);
  }
  .play svg {
    fill: currentColor;
  }
  .play.on svg {
    fill: var(--ring);
  }
  .cue:focus-visible,
  .play:focus-visible {
    outline: 2px solid var(--accent);
    outline-offset: 4px;
  }
  /* The player's display: what is loaded, its tempo and key, and the beat it is on. */
  .screen {
    direction: ltr;
    display: flex;
    flex-wrap: wrap;
    gap: 6px 18px;
    align-items: flex-end;
    padding: 8px 14px;
    border-radius: 8px;
    background: linear-gradient(180deg, #07111a, #04080d);
    box-shadow:
      inset 0 0 0 1px rgb(255 255 255 / 0.07),
      inset 0 2px 10px #000;
    color: var(--lcd);
    font-variant-numeric: tabular-nums;
  }
  .cell {
    display: grid;
    gap: 2px;
  }
  .cell .k {
    font-size: 9px;
    letter-spacing: 0.16em;
    opacity: 0.55;
  }
  .cell b {
    font-weight: 600;
    font-size: 15px;
    text-shadow: 0 0 8px color-mix(in srgb, var(--lcd) 60%, transparent);
  }
  .cell.bpm b {
    font-size: 24px;
    line-height: 1;
  }
  .cell .v {
    font-size: 10px;
    text-transform: uppercase;
    letter-spacing: 0.06em;
    opacity: 0.75;
  }
  .count {
    display: flex;
    gap: 4px;
    padding: 4px 0;
  }
  .count i {
    width: 14px;
    height: 7px;
    border-radius: 1.5px;
    background: color-mix(in srgb, var(--lcd) 14%, transparent);
  }
  .count i.on {
    background: var(--lcd);
    box-shadow: 0 0 8px var(--lcd);
  }
  .count i.one.on {
    background: var(--accent);
    box-shadow: 0 0 10px var(--accent);
  }
  .track {
    position: relative;
  }
  .genre-trigger {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    max-width: 100%;
    padding-block: 3px;
    padding-inline: 5px 7px;
    border: 1px solid color-mix(in srgb, var(--accent) 38%, transparent);
    border-radius: 5px;
    color: var(--accent);
    background: linear-gradient(110deg, color-mix(in srgb, var(--accent) 18%, transparent), transparent 68%);
    box-shadow: inset 0 1px 0 rgb(255 255 255 / 0.1), 0 0 14px color-mix(in srgb, var(--accent) 12%, transparent);
    font: inherit;
    cursor: pointer;
    transition: border-color 0.15s, background 0.15s, transform 0.12s;
  }
  .genre-trigger:hover,
  .genre-trigger[aria-expanded="true"] {
    border-color: var(--accent);
    background: linear-gradient(110deg, color-mix(in srgb, var(--accent) 32%, transparent), transparent 75%);
  }
  .genre-trigger:active { transform: translateY(1px); }
  .genre-trigger:focus-visible,
  .picker-close:focus-visible { outline: 2px solid var(--accent); outline-offset: 3px; }
  .genre-caret { font-size: 15px; line-height: 0.5; opacity: 0.8; }
  .genre-picker {
    position: absolute;
    z-index: 20;
    top: calc(100% + 12px);
    right: 0;
    width: min(540px, calc(100vw - 56px));
    padding: 12px;
    border-color: color-mix(in srgb, var(--accent) 38%, var(--line));
    background:
      radial-gradient(circle at 90% 0, color-mix(in srgb, var(--accent) 20%, transparent), transparent 40%),
      repeating-linear-gradient(90deg, rgb(255 255 255 / 0.018) 0 1px, transparent 1px 3px),
      linear-gradient(150deg, rgb(35 35 42 / 0.98), rgb(12 12 15 / 0.98));
    box-shadow: 0 22px 45px -16px #000, 0 0 30px color-mix(in srgb, var(--accent) 20%, transparent);
    animation: picker-in 0.18s ease-out both;
  }
  @keyframes picker-in { from { opacity: 0; transform: translateY(-6px) scale(0.98); } to { opacity: 1; transform: none; } }
  .picker-head {
    display: flex;
    justify-content: space-between;
    align-items: center;
    margin-bottom: 10px;
    color: var(--lcd);
    font-size: 10px;
    letter-spacing: 0.14em;
  }
  .picker-close {
    width: 25px;
    height: 25px;
    padding: 0;
    border: 1px solid var(--line);
    border-radius: 50%;
    background: rgb(0 0 0 / 0.2);
    color: #fff;
    font: 300 21px/1 sans-serif;
    cursor: pointer;
  }
  .picker-groups { display: grid; gap: 9px; }
  .picker-chips { display: flex; flex-wrap: wrap; gap: 6px; }
  .picker-chips .chip {
    min-height: 30px;
    font-size: 13px;
    padding: 0 12px;
    color: #e6e6ec;
    border: 0;
    background: linear-gradient(180deg, #2a2a30, #1d1d22);
    box-shadow: inset 0 1px 0 rgb(255 255 255 / 0.09), 0 2px 0 #050506;
    transition: transform 0.06s, box-shadow 0.15s;
  }
  .picker-chips .chip:hover { background: linear-gradient(180deg, #33333a, #222228); }
  .picker-chips .chip:active { transform: translateY(1px); }
  .picker-chips .chip[aria-pressed="true"] {
    color: #fff;
    box-shadow: inset 0 0 0 1px var(--accent), inset 0 0 12px color-mix(in srgb, var(--accent) 35%, transparent), 0 0 12px color-mix(in srgb, var(--accent) 35%, transparent), 0 2px 0 #050506;
  }
  /*
    The stage. The skin already carries a woven tile, a band and a symbol
    (`looks.ts`); on the rest of the page they sit at low opacity behind the
    words. Here they are brought forward and composed into a frame, so the
    deck reads as standing inside its region rather than floating on a dark
    page.
  */
  .stage {
    position: relative;
    isolation: isolate;
    padding: clamp(14px, 2.4vw, 34px);
    border-radius: 22px;
  }
  .stage-art {
    position: absolute;
    inset: 0;
    z-index: -1;
    border-radius: inherit;
    overflow: hidden;
    background:
      var(--divider) repeat-x top center / auto 42px,
      var(--divider) repeat-x bottom center / auto 42px,
      var(--pattern) repeat top left / var(--pattern-size) var(--pattern-size),
      var(--glow),
      linear-gradient(180deg, color-mix(in srgb, var(--surface) 72%, transparent), color-mix(in srgb, var(--bg) 86%, transparent));
    box-shadow:
      inset 0 0 0 1px color-mix(in srgb, var(--accent) 34%, transparent),
      inset 0 0 70px -10px color-mix(in srgb, var(--accent) 22%, transparent),
      0 30px 80px -30px #000;
  }
  /* The band is drawn the right way up at the head and inverted at the foot. */
  .stage-art::after {
    content: "";
    position: absolute;
    inset: auto 0 0;
    height: 42px;
    background: var(--divider) repeat-x bottom center / auto 42px;
    transform: scaleY(-1);
    transform-origin: bottom;
    opacity: 0.85;
  }
  /* The skin's symbol, large and faint, at two opposite corners. */
  .stage-mark {
    position: absolute;
    z-index: -1;
    width: clamp(90px, 13vw, 190px);
    aspect-ratio: 1;
    background: var(--motif) no-repeat center / contain;
    opacity: 0.17;
    pointer-events: none;
  }
  .stage-mark.tl {
    top: -14px;
    inset-inline-start: -16px;
    rotate: -8deg;
  }
  .stage-mark.br {
    bottom: -18px;
    inset-inline-end: -16px;
    rotate: 172deg;
  }
  /*
    The waveform and the video share a row: the video is a fixed pane and the
    waveform takes what is left, so what is playing sits beside the picture of
    it rather than behind a drawer that can be shut.
  */
  .screening {
    display: grid;
    grid-template-columns: minmax(180px, 23%) 1fr;
    gap: 12px;
    align-items: stretch;
  }
  .film {
    position: relative;
    border-radius: 12px;
    overflow: hidden;
    background: linear-gradient(180deg, #06070a, #020304);
    box-shadow:
      inset 0 0 0 1px color-mix(in srgb, var(--accent) 45%, transparent),
      inset 0 2px 14px #000;
  }
  /* The skin's own band along the head of the frame, as a title card carries one. */
  .film-band {
    position: absolute;
    inset: 0 0 auto;
    height: 14px;
    background: var(--divider) repeat-x center / auto 14px;
    opacity: 0.9;
  }
  .film-slot {
    position: absolute;
    inset: 14px 0 0;
    display: grid;
    place-items: center;
  }
  .film-idle {
    margin: 0;
    padding: 0 10%;
    text-align: center;
    font-size: 12px;
    line-height: 2;
    letter-spacing: 0.12em;
    text-transform: uppercase;
    color: color-mix(in srgb, var(--accent) 70%, #cfd6dd);
    opacity: 0.65;
  }
  @media (max-width: 720px) {
    .screening {
      grid-template-columns: 1fr;
    }
    .film {
      aspect-ratio: 16 / 9;
    }
    .stage-mark {
      opacity: 0.12;
    }
  }

  /* The film's own transport, over the picture rather than beside it. */
  .film-slot > div,
  /* The iframe is built by YouTube's own API at run time, so Svelte's scoping
     never sees it and the selector has to escape the component. */
  .film-slot :global(iframe) {
    width: 100%;
    height: 100%;
    border: 0;
    display: block;
  }
  .film-start {
    position: absolute;
    inset: 14px 0 0;
    display: grid;
    place-items: center;
    gap: 10px;
    border: 0;
    background: none;
    cursor: pointer;
    color: inherit;
  }
  .film-go {
    font-size: 10px;
    letter-spacing: 0.12em;
    padding: 5px 12px;
    border-radius: 999px;
    color: var(--on-accent, #06131a);
    background: var(--accent);
    box-shadow: 0 2px 12px color-mix(in srgb, var(--accent) 50%, transparent);
  }
  .film-bar {
    position: absolute;
    inset: auto 0 0;
    display: flex;
    align-items: center;
    gap: 6px;
    padding: 6px 8px;
    background: linear-gradient(180deg, transparent, #000c 40%);
  }
  .film-key {
    flex: none;
    width: 34px;
    height: 34px;
    display: grid;
    place-items: center;
    border: 1px solid color-mix(in srgb, var(--accent) 42%, transparent);
    border-radius: 9px;
    background: linear-gradient(180deg, #1a1f27, #0a0d12);
    color: #e8eef4;
    font-size: 11px;
    cursor: pointer;
    box-shadow:
      inset 0 1px 0 #ffffff1a,
      0 2px 0 #04060a;
    transition: translate 0.08s, border-color 0.16s;
  }
  .film-key:hover { border-color: color-mix(in srgb, var(--accent) 70%, transparent); }
  .film-key:active { translate: 0 2px; box-shadow: inset 0 1px 0 #ffffff14; }
  .film-key:focus-visible {
    outline: 2px solid var(--accent);
    outline-offset: 2px;
  }
  .film-now {
    min-width: 0;
    flex: 1 1 auto;
    overflow: hidden;
    white-space: nowrap;
    text-overflow: ellipsis;
    font-size: 10px;
    opacity: 0.85;
  }
  /* Said out loud rather than shown as a black rectangle. */
  .film-trouble {
    position: absolute;
    inset: auto 8px 44px;
    margin: 0;
    padding: 5px 8px;
    border-radius: 6px;
    background: #2a0f12e6;
    color: #ffc9ce;
    font-size: 10px;
    line-height: 1.4;
  }

  /* The drawer under the deck: booth and crate, one at a time. */
  .drawer {
    margin-top: 12px;
    padding: 12px;
    border-radius: 14px;
    background: color-mix(in srgb, var(--bg) 86%, transparent);
    box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--accent) 26%, transparent);
  }
  .drawer-tabs {
    display: flex;
    gap: 6px;
    margin-bottom: 10px;
    /* Stays in reach however far down the drawer the reader has gone. */
    position: sticky;
    top: calc(var(--bar) + 8px);
    z-index: 3;
    padding: 6px 0;
    background: color-mix(in srgb, var(--bg) 92%, transparent);
    backdrop-filter: blur(6px);
  }
  .drawer-shut {
    margin-inline-start: auto;
    min-width: 44px;
    min-height: 44px;
    border-radius: 10px;
    border: 0;
    cursor: pointer;
    display: grid;
    place-items: center;
    color: var(--ink);
    background: color-mix(in srgb, var(--accent) 14%, transparent);
    box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--accent) 34%, transparent);
  }
  .drawer-shut:hover { background: color-mix(in srgb, var(--accent) 24%, transparent); }
  .drawer-tabs button {
    position: relative;
    min-height: 44px;
    padding: 0 20px;
    border-radius: 999px;
    border: 1px solid color-mix(in srgb, var(--accent) 24%, var(--line));
    background:
      linear-gradient(180deg, color-mix(in srgb, var(--accent) 9%, #12161c), #0b0e13);
    color: var(--text);
    font: 600 12px/1 var(--display, system-ui);
    letter-spacing: 0.04em;
    cursor: pointer;
    box-shadow:
      inset 0 1px 0 color-mix(in srgb, #fff 9%, transparent),
      0 2px 0 #05070a;
    transition: translate 0.08s, box-shadow 0.16s, background 0.16s;
  }
  .drawer-tabs button:hover {
    border-color: color-mix(in srgb, var(--accent) 48%, var(--line));
  }
  .drawer-tabs button:active {
    translate: 0 2px;
    box-shadow: inset 0 1px 0 color-mix(in srgb, #fff 6%, transparent);
  }
  .drawer-tabs button.on {
    background: linear-gradient(180deg, color-mix(in srgb, var(--accent) 94%, #fff), var(--accent));
    color: var(--on-accent, #06131a);
    border-color: transparent;
    box-shadow:
      inset 0 1px 0 color-mix(in srgb, #fff 42%, transparent),
      0 2px 0 color-mix(in srgb, var(--accent) 45%, #000),
      0 0 20px -4px color-mix(in srgb, var(--accent) 62%, transparent);
  }
  /* A lit rule under the chosen tab, as a channel strip marks its selection. */
  .drawer-tabs button.on::after {
    content: "";
    position: absolute;
    inset: auto 22% -7px;
    height: 2px;
    border-radius: 2px;
    background: var(--accent);
    box-shadow: 0 0 10px var(--accent);
  }
  /* The floating key sits at the foot: keep the page clear of it. */
  :global(main[data-page="home"]) {
    padding-bottom: 86px;
  }

  /*
    What stands where the waveform was while a video plays. It is ornament,
    not instrumentation: the skin's own weave, its symbol turning slowly, and
    its band drifting sideways. Nothing here is measured from the sound,
    because nothing can be.
  */
  .flourish {
    position: relative;
    height: clamp(96px, 16vh, 150px);
    border-radius: 10px;
    overflow: hidden;
    background: linear-gradient(180deg, #080a0e, #04060a);
    box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--accent) 24%, transparent);
  }
  .flourish span { position: absolute; inset: 0; }
  .flourish-weave {
    background: var(--pattern) repeat center / var(--pattern-size) var(--pattern-size);
    opacity: 0.5;
  }
  .flourish-mark {
    background: var(--motif) no-repeat center / contain;
    opacity: 0.22;
    animation: turn 64s linear infinite;
  }
  .flourish-band {
    inset: auto 0 0;
    height: 42px;
    background: var(--divider) repeat-x center / auto 42px;
    opacity: 0.8;
    animation: drift 40s linear infinite;
  }
  @keyframes turn { to { rotate: 360deg; } }
  @keyframes drift { to { background-position-x: 1200px; } }
  @media (prefers-reduced-motion: reduce) {
    .flourish-mark, .flourish-band { animation: none; }
  }
  /* The one measured thing on it: where the video actually is. */
  .seek {
    appearance: none;
    width: 100%;
    height: 22px;
    margin: 6px 0 0;
    background: none;
    cursor: pointer;
  }
  .seek::-webkit-slider-runnable-track {
    height: 4px;
    border-radius: 999px;
    background: color-mix(in srgb, var(--accent) 24%, #1a1d22);
  }
  .seek::-moz-range-track {
    height: 4px;
    border-radius: 999px;
    background: color-mix(in srgb, var(--accent) 24%, #1a1d22);
  }
  .seek::-webkit-slider-thumb {
    appearance: none;
    width: 14px;
    height: 14px;
    margin-top: -5px;
    border-radius: 50%;
    background: var(--accent);
    box-shadow: 0 0 10px color-mix(in srgb, var(--accent) 70%, transparent);
  }
  .seek::-moz-range-thumb {
    width: 14px;
    height: 14px;
    border: 0;
    border-radius: 50%;
    background: var(--accent);
  }
  .seek:focus-visible { outline: 2px solid var(--accent); outline-offset: 3px; }

  .strip {
    position: relative;
    height: clamp(90px, 13vw, 140px);
    border-radius: 10px;
    background: linear-gradient(180deg, #06090d, #020304);
    box-shadow:
      inset 0 0 0 1px rgb(255 255 255 / 0.07),
      inset 0 2px 12px #000,
      0 0 0 4px #0b0b0e;
    overflow: hidden;
  }
  .tag {
    position: absolute;
    top: 8px;
    font-size: 10px;
    letter-spacing: 0.14em;
    text-transform: uppercase;
    color: var(--dim);
  }
  .tag.past {
    left: 10px;
  }
  .tag.next {
    right: 10px;
  }
  .caption {
    margin: 10px 2px 0;
    font-size: 13px;
    color: var(--dim);
  }
  .booth-toggle {
    position: relative;
    isolation: isolate;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 9px;
    min-width: min(100%, 230px);
    margin: 4px auto -30px;
    padding: 10px 20px;
    border: 1px solid color-mix(in srgb, var(--accent) 42%, var(--line));
    border-radius: 0 0 999px 999px;
    color: #f4f1f5;
    background: linear-gradient(120deg, color-mix(in srgb, var(--accent) 26%, rgb(15 15 19 / 0.92)), color-mix(in srgb, var(--accent-2) 20%, rgb(15 15 19 / 0.92)));
    box-shadow: 0 11px 22px -13px #000, inset 0 1px 0 rgb(255 255 255 / 0.22), 0 0 20px color-mix(in srgb, var(--accent) 14%, transparent);
    backdrop-filter: blur(12px);
    font: 600 13px/1 var(--font, inherit);
    cursor: pointer;
    overflow: hidden;
    transition: transform 0.25s ease, box-shadow 0.25s ease, margin 0.3s ease;
  }
  .booth-toggle::before {
    content: "";
    position: absolute;
    z-index: -1;
    inset: -150% 25%;
    background: linear-gradient(110deg, transparent 35%, rgb(255 255 255 / 0.34) 50%, transparent 65%);
    transform: rotate(8deg) translateX(-100%);
    transition: transform 0.7s ease;
  }
  .booth-toggle:hover::before,
  .booth-toggle.open::before { transform: rotate(8deg) translateX(120%); }
  .booth-toggle:hover,
  .booth-toggle.open {
    transform: translateY(3px);
    box-shadow: 0 15px 26px -13px #000, inset 0 1px 0 rgb(255 255 255 / 0.3), 0 0 28px color-mix(in srgb, var(--accent) 32%, transparent);
  }
  .booth-toggle.open { margin-bottom: -6px; }
  .booth-toggle-icon { color: var(--accent); font-size: 21px; line-height: 0.5; text-shadow: 0 0 10px var(--accent); }
  .booth-toggle-caret { transition: transform 0.25s ease; }
  .booth-toggle.open .booth-toggle-caret { transform: rotate(180deg); }
  .booth-toggle:focus-visible { outline: 2px solid var(--accent); outline-offset: 3px; }
  @media (max-width: 720px) {
    .genre-picker { right: auto; left: 0; }
    .picker-group { grid-template-columns: 1fr; gap: 4px; }
    .picker-group .gl { padding-top: 0; }
  }
  @media (prefers-reduced-motion: reduce) {
    .genre-picker { animation: none; }
    .booth-toggle, .booth-toggle::before, .booth-toggle-caret { transition: none; }
  }
  .more {
    display: none;
  }
  @media (max-width: 640px) {
    .lead:not(.full) {
      display: -webkit-box;
      -webkit-box-orient: vertical;
      -webkit-line-clamp: 4;
      line-clamp: 4;
      overflow: hidden;
    }
    .more {
      display: inline-block;
      margin: -6px 0 14px;
      padding: 4px 0;
      border: 0;
      background: none;
      color: var(--accent);
      font: 600 14px var(--body);
      text-decoration: underline;
      text-underline-offset: 3px;
      cursor: pointer;
    }
  }
  /* The small print over the photograph: a shade behind it, whatever the photograph has there. */
  .eyebrow,
  .note {
    text-shadow: 0 1px 10px rgb(0 0 0 / 0.85);
  }
</style>
