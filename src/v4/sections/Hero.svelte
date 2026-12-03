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
  import { beatClock, deck, keyOf, play, setGenre, speed, stemLevels, stop, tempoOf, toggle } from "../sound.svelte";
  import { getEngine, hasEngine } from "../../lib/audio/engine";
  import { gsap, lean, reduced, ScrollTrigger } from "../motion";
  import { href } from "../router";
  import { choice } from "../dlchoice.svelte";
  import { LANG_INFO, i18n, t } from "../i18n.svelte";
  import { WELCOME } from "../i18n/welcome";
  import DownloadButton from "../DownloadButton.svelte";
  import Wave from "../wave/Wave.svelte";
  import Booth from "../booth/Booth.svelte";
  import { booth } from "../booth/booth.svelte";
  import { BOOTH } from "../i18n/booth";
  import { PLAYER } from "../i18n/player";
  import Case from "../player/Case.svelte";
  import { BOX, CASES, keysOf, meterOf, place, placeKey, type Role } from "../player/cases";
  import { stamp } from "../player";
  import { bankOfGenres } from "../skins";

  let hero: HTMLElement;
  let photo: HTMLElement;
  let glow: HTMLElement;
  let title: HTMLElement;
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
  /** Which beat of the bar it is on, for the display's counter; −1 at rest. */
  let beatNo = $state(-1);
  /** This skin's case: its slots, its lettering and the ink its readouts are lit in. */
  const kase = $derived(CASES[skin().id]);
  /** What each key is marked with, as a player marks its transport. */
  const KEY_GLYPH: Record<Role, string> = { cue: "CUE", play: "\u25b6", next: "\u23ed", prev: "\u23ee", stop: "\u25a0" };
  /** The case's own words, and the meter its skin fits. */
  const pw = $derived(PLAYER[i18n.lang]);
  const meterKind = $derived(meterOf(skin().id));
  /**
   * The level meter's three bands, read from what is actually playing
   * (`stemLevels`), never from a timer: at rest it reads nothing, which is
   * the truth. Up at once and down slowly, as a mixer's meters are, so a
   * drum hit is still seen between the hits.
   */
  let meter = $state<[number, number, number]>([0, 0, 0]);
  $effect(() => {
    if (!deck.playing) {
      beatNo = -1;
      meter = [0, 0, 0];
      return;
    }
    let frame = 0;
    let last = performance.now();
    const count = () => {
      const now = performance.now();
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      const c = beatClock();
      beatNo = c && hasEngine() ? Math.floor((getEngine().ctx.currentTime - c.one) / c.beat) % 4 : -1;
      if (hasEngine()) {
        const heard = stemLevels();
        meter = [
          Math.max(heard.bass, meter[0] - dt * 1.4),
          Math.max(heard.drums, meter[1] - dt * 1.4),
          Math.max(heard.rest, meter[2] - dt * 1.4),
        ];
      }
      frame = requestAnimationFrame(count);
    };
    frame = requestAnimationFrame(count);
    return () => cancelAnimationFrame(frame);
  });

  /** Every groove the picker offers, in the order it offers them. */
  const allGrooves = $derived([...grooves.local, ...grooves.common, ...grooves.special]);
  /** The groove a step along from the one playing, wrapping at the ends. */
  function step(by: number) {
    const list = allGrooves;
    if (!list.length) return;
    const at = list.indexOf(deck.genre);
    chooseGenre(list[(((at < 0 ? 0 : at) + by) % list.length + list.length) % list.length]);
  }
  /** What a key does. Cue is held rather than clicked, so it is handled apart. */
  function press(role: Role) {
    if (role === "play") toggle();
    else if (role === "next") step(1);
    else if (role === "prev") step(-1);
    else if (role === "stop") stop();
  }
  /** What a key is called, for a screen reader and for its tooltip. */
  function keyLabel(role: Role): string {
    if (role === "cue") return bw.hw.cue;
    if (role === "play") return deck.playing ? t("hero.stop") : t("hero.play");
    if (role === "stop") return bw.hush;
    return role === "next" ? bw.groups.common : bw.groups.local;
  }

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
    <div class="ctas" data-hero-rise>
      <DownloadButton id="get" />
      <a class="btn ghost" href={href("pricing")}>{t("hero.pricing")}</a>
    </div>
    <div data-hero-fade><p class="note mono" data-hero-rise>{t(`note.${choice.os}`)} {t("hero.free")}</p></div>
  </div>

  <div class="wrap deckwrap" data-hero-rise>
    <!--
      Declared once: every case's outline as a clip path in the element's own
      0..1 box, so one rule shapes the material whatever size the player is,
      and the bevel gradient that lights each outline from the top.
    -->
    <div class="deck card" data-deck data-deck-source={deck.source}>
      <div class="player" style:aspect-ratio="{BOX.w} / {BOX.h}" style:--lcd={kase.ink}>
        <!--
          The case is artwork and nothing else (`player/Case.svelte`). What a
          visitor touches is ordinary HTML, laid into the slots the same case
          declares, so a key lands on the key that is drawn and the video sits
          in the well that is cut for it.
        -->
        <Case skin={skin().id} accent={skin().tokens.accent} />

        <b class="mark" style={place(kase.mark.at)} style:font-family={kase.mark.stack} style:font-weight={kase.mark.weight} style:letter-spacing={kase.mark.track}>{kase.mark.text}</b>

        <!--
          The video window. It lives in the player rather than in a drawer, so
          nothing that opens or closes elsewhere can stop the sound.
        -->
        <div class="window" style={place(kase.screen)} style:border-radius="{(kase.screen.r ?? 8) / BOX.w * 100}%">
          <p class="idle mono">{stamp(pw.title, i18n.lang)}</p>
        </div>

        <!-- The readouts, sunk into the case the way a display is. -->
        <div class="screen mono" style={place(kase.lcd)}>
          <div class="cell bpm" aria-live="polite"><span class="k">BPM</span><b data-bpm>{tempoOf(genre.id).toFixed(1)}</b></div>
          <div class="cell"><span class="k">KEY</span><b>{key.camelot}</b></div>
          <div class="cell"><span class="k">TEMPO</span><b data-tempo-shown>{tempoText}</b></div>
          <div class="cell meter" data-meter={meterOf(skin().id)}>
            <span class="k">{stamp(pw.meter, i18n.lang)}</span>
            <span class="bars" role="img" aria-label={pw.meter}>
              {#each meter as level, i (i)}<i style:--level={level.toFixed(3)}></i>{/each}
            </span>
          </div>
        </div>

        <!-- The keys, each on the key the case draws, and each with a job. -->
        {#each keysOf(skin().id) as k (k.role)}
          <button
            class="key"
            class:lit={k.role === "cue" ? !deck.playing : k.role === "play" && deck.playing}
            data-role={k.role}
            style={placeKey(k)}
            onpointerdown={k.role === "cue" ? cueDown : undefined}
            onpointerup={k.role === "cue" ? cueUp : undefined}
            onpointerleave={k.role === "cue" ? cueUp : undefined}
            onpointercancel={k.role === "cue" ? cueUp : undefined}
            onclick={() => press(k.role)}
            aria-label={keyLabel(k.role)}
            title={keyLabel(k.role)}
            data-cue={k.role === "cue" ? "" : undefined}
            data-play={k.role === "play" ? "" : undefined}
            data-track={k.role === "play" ? "deck:play" : undefined}
          ><span aria-hidden="true">{KEY_GLYPH[k.role]}</span></button>
        {/each}

        <!-- The groove, named on the case, and its picker. -->
        <div class="track" bind:this={genrePicker}>
          <button class="genre-trigger mono" aria-haspopup="dialog" aria-expanded={genreMenu} onclick={() => (genreMenu = !genreMenu)} data-genre-trigger>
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
                        <button class="chip" aria-pressed={deck.genre === g} onclick={() => chooseGenre(g)} data-groove={g}>{GENRE_BY_ID[g].emoji} {GENRE_BY_ID[g].name}</button>
                      {/each}
                    </div>
                  </div>
                {/each}
              </div>
            </div>
          {/if}
        </div>
      </div>
      <div class="strip">
        <Wave mode="bands" colours={skin().bands} span={7} playhead={0.42} label={t("hero.wave")} />
        <span class="tag past mono" aria-hidden="true">{t("hero.played")}</span>
        <span class="tag next mono" aria-hidden="true">{t("hero.coming")}</span>
      </div>
      <div class="under">
        <p class="caption">{deck.playing ? t("hero.playing") : t("hero.idle")}</p>
        <button class:open={booth.open} class="booth-toggle" aria-expanded={booth.open} aria-controls="booth-console" onclick={() => (booth.open = !booth.open)} data-booth-toggle>
          <span class="booth-toggle-icon" aria-hidden="true">⌁</span><span>{booth.open ? bw.close : bw.open}</span><span class="booth-toggle-caret" aria-hidden="true">⌄</span>
        </button>
      </div>
      {#if booth.open}<Booth />{/if}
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
  @keyframes busy {
    to {
      opacity: 0.55;
    }
  }
  @media (prefers-reduced-motion: reduce) {
  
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
    overflow: hidden;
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
  .deckwrap {
    padding-bottom: 40px;
  }
  /* The deck: a CDJ's top plate, dark and a little glossy over the photograph. */
  /*
    The case. Its shape, frame and head band come from the skin
    (`looks.ts`, CHASSIS); the type on its readouts comes from the language
    (`player.ts`). Both arrive as custom properties set on the document, so
    this is plain inherited CSS rather than a selector that has to match
    across Svelte's scoping — which is the trap a per-skin player fell into
    before: `.player[data-shape=x] .child` cannot work, because parent and
    child carry different scope hashes.
  */
  .deck {
    /* Everything lit on the case is lit in the skin's own ink (`chassis.ts`). */
    --lcd: var(--win-ink, color-mix(in srgb, var(--accent) 45%, #c8f6ff));
    /*
      Not a case itself: a stack of windows, as Winamp was. The shaped player
      is one window and the waveform is another, which is what lets the player
      be cut to an outline at all -- a full-width case fights its own shape at
      the tapers, and a shaped skin needs room to be a shape.
    */
    background: none;
    border: 0;
    border-radius: 0;
    box-shadow: none;
    padding: 0;
    color: #ececf1;
    display: grid;
    gap: 12px;
  }
  /* The player: the window that is cut to this part of the world's object. */
  .player {
    position: relative;
    isolation: isolate;
    /* Room at the sides for an outline that tapers, and at the head for its band. */
    padding: 20px 44px 24px;
    width: min(100%, 720px);
  }
  /* The waveform is its own window, not inside the case. */
  /*
    The player. Its artwork is an SVG behind everything (`player/Case.svelte`)
    and these are the controls laid into the slots that same case declares, so
    a key lands on the key that is drawn and the video sits in the well cut
    for it. Everything is placed in percentages of the case's own 360 x 250
    box, which is why the whole thing scales as one object.
  */
  .player {
    position: relative;
    width: min(100%, 680px);
    margin-inline: auto;
    /* Everything on the case is sized against the case, so it scales as one object. */
    container-type: inline-size;
    container-name: player;
  }
  .player > :not(svg) {
    position: absolute;
  }
  /* The lettering the case carries, where a skin put its name instead of WINAMP. */
  .mark {
    display: flex;
    align-items: center;
    color: var(--lcd);
    font-size: clamp(7px, 1.5cqw, 11px);
    text-transform: uppercase;
    text-shadow: 0 1px 0 rgb(0 0 0 / 0.55);
    white-space: nowrap;
    overflow: hidden;
    pointer-events: none;
  }
  /* The video window, sunk into the case. */
  .window {
    display: grid;
    place-items: center;
    overflow: hidden;
    background: #04060a;
    box-shadow: inset 0 2px 10px #000;
  }
  .window .idle {
    margin: 0;
    color: var(--lcd);
    opacity: 0.4;
    font-size: clamp(7px, 1.4cqw, 10px);
    letter-spacing: var(--lcd-track, 0.08em);
    text-align: center;
    padding: 0 8%;
  }
  /* The readouts. Not mirrored for a right-to-left language: gear reads left to right. */
  .screen {
    direction: ltr;
    /*
      Its own container, measured both ways: the cases give it very different
      strips -- a wide rack panel, a narrow band across an oud's bowl -- and
      sizing the type against the strip itself is what keeps the readouts
      inside it instead of spilling over the case.
    */
    container-type: size;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 2%;
    padding: 0 3%;
    color: var(--lcd);
    font-family: var(--lcd-face, var(--mono, monospace));
    font-variant-numeric: tabular-nums;
    overflow: hidden;
    pointer-events: none;
  }
  .screen .cell {
    display: grid;
    gap: 1px;
    min-width: 0;
  }
  .screen .k {
    font-size: min(8px, 24cqh);
    letter-spacing: 0.1em;
    opacity: 0.55;
    white-space: nowrap;
  }
  .screen .cell b {
    font-weight: 600;
    font-size: min(14px, 40cqh);
    line-height: 1.05;
    text-shadow: 0 0 7px color-mix(in srgb, var(--lcd) 55%, transparent);
  }
  .screen .cell.bpm b {
    font-size: min(22px, 56cqh);
    line-height: 1;
  }
  /* The keys: the artwork draws them, this is what a finger lands on. */
  .key {
    display: grid;
    place-items: center;
    padding: 0;
    border: 0;
    border-radius: 50%;
    background: none;
    color: #fff;
    cursor: pointer;
    font: 600 clamp(5px, 1.2cqw, 9px) / 1 var(--mono, monospace);
    letter-spacing: 0.04em;
    text-shadow: 0 1px 2px rgb(0 0 0 / 0.8);
    touch-action: manipulation;
    -webkit-tap-highlight-color: transparent;
  }
  .key:active {
    transform: translateY(1px);
  }
  .key.lit {
    box-shadow:
      0 0 0 2px color-mix(in srgb, var(--lcd) 80%, transparent),
      0 0 14px 2px color-mix(in srgb, var(--lcd) 55%, transparent);
  }
  .key:focus-visible {
    outline: 2px solid var(--accent);
    outline-offset: 3px;
  }
  /* The groove, named under the case, with its picker. */
  .track {
    left: 0;
    right: 0;
    top: 100%;
    display: flex;
    justify-content: center;
    padding-top: 8px;
  }

  /*
    Touch. The drawn keys are small because the case is small, and on a phone
    the player can only be as wide as the phone. So the key keeps its drawn
    size and gets an invisible hit area around it.

    40px, not the 44px the guidelines ask for: the closest keys on these cases
    sit about 41px apart at phone width, so a 44px target would overlap its
    neighbour and send taps to the wrong key. Overlapping targets are a worse
    failure than four pixels under the minimum, so this takes the largest size
    that still keeps the keys apart.
  */
  .key::after {
    content: "";
    position: absolute;
    left: 50%;
    top: 50%;
    translate: -50% -50%;
    width: max(100%, 40px);
    height: max(100%, 40px);
    border-radius: 50%;
  }
  /*
    On a narrow case the level meter is the readout that goes. It is said
    rather than silently clipped: the strip hides overflow, so without this it
    would simply vanish off the end and look like a bug.
  */
  @container player (max-width: 420px) {
    .screen .cell.meter {
      display: none;
    }
  }
  /* Small type has a floor: 7px is unreadable on a phone. */
  .mark {
    font-size: clamp(9px, 1.5cqw, 11px);
  }
  .window .idle {
    font-size: clamp(9px, 1.4cqw, 10px);
  }

  .strip {
    border-radius: 10px;
    background: linear-gradient(180deg, #0a0a0d, #050507);
    box-shadow:
      inset 0 0 0 1px rgb(255 255 255 / 0.08),
      0 14px 30px -14px rgb(0 0 0 / 0.7);
    overflow: hidden;
  }
  /* The outlines and the bevel gradient live here and draw nothing themselves. */

  /*
    The object. `filter` on the wrapper rather than a shadow on the shell,
    because a box-shadow is clipped away with everything else outside the
    outline, while a drop-shadow filter follows the cut edge.
  */

  /* The controls sit above the object, and are not cut by it. */

  /*
    Bolted on: latches, grilles, screws, a pierced screen. Two layers is
    enough for every case here, and a case with none sets neither.
  */

  /* Gear reads left to right in every language: the buttons and the display are not mirrored. */

  /* Cue and play: round rubber buttons with a ring of light, orange and green as on the players in every booth. */

  /* A key cut as a diamond is the case turned, not its label: the glyph turns back. */

  /* The player's display: what is loaded, its tempo and key, and the beat it is on. */
  .screen {
    direction: ltr;
    /* Takes what is left beside the keys, and wraps inside itself if it must. */
    flex: 1 1 auto;
    min-width: 0;
    display: flex;
    flex-wrap: wrap;
    gap: 6px 18px;
    align-items: flex-end;
    padding: 8px 14px;
    border-radius: var(--win-radius, 8px);
    background: var(--win-bg, linear-gradient(180deg, #07111a, #04080d));
    box-shadow: var(--win-shadow, inset 0 0 0 1px rgb(255 255 255 / 0.07), inset 0 2px 10px #000);
    color: var(--lcd);
    font-family: var(--lcd-face, var(--mono, monospace));
    letter-spacing: var(--lcd-track, normal);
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
  /* The waveform, in the player's screen. */

  /* The head: the ornament strip, the moving title, what is running, the shade key. */

  @keyframes slide {
    from {
      transform: translateX(0);
    }
    to {
      transform: translateX(-50%);
    }
  }
  .shade {
    flex: none;
    width: 22px;
    height: 18px;
    display: grid;
    place-items: center;
    cursor: pointer;
    border: 1px solid rgb(255 255 255 / 0.14);
    border-radius: var(--key-radius, 2px);
    background: linear-gradient(180deg, #2a2a30, #161619);
    color: #cfcfd6;
    font-size: 10px;
    line-height: 1;
  }
  .shade:focus-visible {
    outline: 2px solid var(--accent);
    outline-offset: 2px;
  }
  /* Rolled up: only the head is left, and the booth key below stays reachable. */

  /*
    The level meter, read from what is actually playing. Each case shows it
    the way that object would: segments on the rack unit, a needle on the
    studio's VU, a dial on the painted radio, blossoms under the toran.
  */
  .cell.meter .bars {
    display: flex;
    align-items: flex-end;
    gap: 3px;
    height: 24px;
    padding: 2px 0;
    border-bottom: 1px solid color-mix(in srgb, var(--lcd) 30%, transparent);
  }
  .cell.meter .bars i {
    width: 5px;
    height: calc(6px + var(--level, 0) * 18px);
    background: linear-gradient(180deg, var(--lcd), color-mix(in srgb, var(--lcd) 35%, transparent));
    box-shadow: 0 0 6px color-mix(in srgb, var(--lcd) 45%, transparent);
    transition: height 0.05s linear;
  }
  /* The rack unit: discrete segments, as an LED ladder lights. */
  .cell.meter[data-meter="leds"] .bars i {
    width: 7px;
    background:
      repeating-linear-gradient(0deg, var(--lcd) 0 2px, transparent 2px 4px);
  }
  /* The boombox: tall thin bars, as its graphic equaliser draws them. */
  .cell.meter[data-meter="tall"] .bars i {
    width: 3px;
  }
  /* Neon: not bars but one lit line that swells. */
  .cell.meter[data-meter="scope"] .bars i {
    width: 7px;
    border-radius: 999px;
    height: calc(7px + var(--level, 0) * 14px);
    align-self: center;
  }
  /* Kente: the bands woven, each a different thread. */
  .cell.meter[data-meter="woven"] .bars i {
    width: 6px;
  }
  .cell.meter[data-meter="woven"] .bars i:nth-child(2) {
    background: linear-gradient(180deg, var(--accent-2, var(--lcd)), transparent);
  }
  /* Zellige: the level seen through a pierced brass screen. */
  .cell.meter[data-meter="pierced"] .bars i {
    width: 6px;
    background:
      radial-gradient(circle at 50% 50%, transparent 1px, var(--lcd) 1.2px) 0 0 / 3px 3px,
      linear-gradient(180deg, var(--lcd), transparent);
  }
  /* The toran: each band a marigold, rounded at the top. */
  .cell.meter[data-meter="bloom"] .bars i {
    width: 6px;
    border-radius: 999px 999px 2px 2px;
  }
  /* Tapa: the bands cut from shell, pale and rounded. */
  .cell.meter[data-meter="shell"] .bars i {
    width: 7px;
    border-radius: 999px 999px 0 0;
  }
  /* The painted radio: a dial with a needle across it, not a ladder. */
  .cell.meter[data-meter="dial"] .bars {
    border-bottom: 0;
    align-items: center;
    gap: 2px;
  }
  .cell.meter[data-meter="dial"] .bars i {
    width: 2px;
    height: 18px;
    background: var(--lcd);
    box-shadow: none;
    transform-origin: bottom center;
    transform: rotate(calc(-34deg + var(--level, 0) * 68deg));
  }
  /* The studio's VU: one needle that leans, the others its scale ticks. */
  .cell.meter[data-meter="needle"] .bars i {
    width: 2px;
    height: 20px;
    transform-origin: bottom center;
    transform: rotate(calc(-38deg + var(--level, 0) * 76deg));
    background: var(--lcd);
    box-shadow: none;
  }
  @media (prefers-reduced-motion: reduce) {

  }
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
