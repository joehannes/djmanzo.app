/**
 * The YouTube player: one of it, created once, never rebuilt.
 *
 * This is the part that failed three times before. Each attempt changed the
 * track by replacing the iframe -- first by swapping the element under the
 * player, then by rebuilding its `src`, then by wrapping it in a keyed block
 * to *force* recreation, which is the opposite of a fix. Recreating the
 * iframe races the API's own load: commands sent to a player that is being
 * torn down are dropped, so some tracks played and some did not.
 *
 * So: the host element is mounted once by the film pane and never unmounts,
 * one player is built on it, and a track change is `loadVideoById` -- a call
 * on a live player, with nothing destroyed. Anything asked for before the API
 * has loaded is queued and replayed on ready, so an early press is not lost.
 *
 * `onError` is load-bearing rather than defensive. A curated video can be
 * deleted, made private or marked not-embeddable at any time, so an error
 * marks that track dead, steps past it and carries on: one rotten id never
 * strands a listener on a black rectangle.
 */

import type { Track } from "./crate";

/** The player states we act on. */
const ENDED = 0;
const PLAYING = 1;
const PAUSED = 2;

interface YTPlayer {
  loadVideoById(id: string): void;
  playVideo(): void;
  pauseVideo(): void;
  stopVideo(): void;
  seekTo(seconds: number, allowSeekAhead: boolean): void;
  setVolume(v: number): void;
  getCurrentTime(): number;
  getDuration(): number;
}

interface YTApi {
  Player: new (el: HTMLElement, opts: Record<string, unknown>) => YTPlayer;
}

declare global {
  interface Window {
    YT?: YTApi;
    onYouTubeIframeAPIReady?: () => void;
  }
}

export const yt = $state({
  /** The API has loaded and the player exists. */
  ready: false,
  /** Playing, as the player reports it rather than as we asked for it. */
  playing: false,
  queue: [] as Track[],
  at: -1,
  /** Ids that answered with an error: deleted, private, or not embeddable. */
  dead: [] as string[],
  /** The last thing that went wrong, for the interface to say out loud. */
  trouble: "",
  /** Where the video is, in seconds, and how long it runs. */
  at_s: 0,
  length_s: 0,
});

/**
 * How far through the video we are, 0 to 1, for the deck's playhead.
 *
 * This is the honest limit of what a YouTube embed can tell a page. The
 * iframe is cross-origin, so there is no access to its audio: the waveform's
 * *shape* cannot be drawn from the video and nothing here pretends to. What
 * is real is the position, and that is what drives the playhead.
 */
export const progress = (): number => (yt.length_s > 0 ? Math.min(1, yt.at_s / yt.length_s) : 0);

/** Jump to a fraction of the way through. */
export function seekTo(fraction: number): void {
  whenReady(() => {
    const d = yt.length_s || 0;
    if (d > 0) player!.seekTo(Math.max(0, Math.min(1, fraction)) * d, true);
  });
}

let player: YTPlayer | null = null;
/** Asked for before the API was ready; replayed in order once it is. */
let pending: (() => void)[] = [];
let loading = false;

/** The track playing now, if any. */
export const nowPlaying = (): Track | null => yt.queue[yt.at] ?? null;

function whenReady(fn: () => void): void {
  if (player) fn();
  else pending.push(fn);
}

/** Load the IFrame API once, however often this is called. */
function loadApi(): void {
  if (loading || window.YT?.Player) return;
  loading = true;
  const tag = document.createElement("script");
  tag.src = "https://www.youtube.com/iframe_api";
  tag.async = true;
  document.head.append(tag);
}

/**
 * Build the one player, on an element the page keeps mounted. Calling it a
 * second time does nothing, because a second player would be the very bug
 * this module exists to avoid.
 */
export function mount(host: HTMLElement): void {
  if (player) return;

  const build = (): void => {
    if (player || !window.YT?.Player) return;
    player = new window.YT.Player(host, {
      width: "100%",
      height: "100%",
      playerVars: {
        playsinline: 1,
        rel: 0,
        modestbranding: 1,
        origin: location.origin,
      },
      events: {
        onReady: () => {
          yt.ready = true;
          // The API has no time event, so the clock is read on a timer. 4 Hz is
          // enough for a playhead and cheap enough to leave running.
          setInterval(() => {
            if (!player) return;
            try {
              yt.at_s = player.getCurrentTime() ?? 0;
              yt.length_s = player.getDuration() ?? 0;
            } catch {
              // The player can be mid-load; the next tick will do.
            }
          }, 250);
          const queued = pending;
          pending = [];
          for (const fn of queued) fn();
        },
        onStateChange: (e: { data: number }) => {
          if (e.data === PLAYING) yt.playing = true;
          else if (e.data === PAUSED) yt.playing = false;
          else if (e.data === ENDED) {
            yt.playing = false;
            next();
          }
        },
        onError: () => {
          const bad = nowPlaying();
          if (bad) {
            if (!yt.dead.includes(bad.id)) yt.dead.push(bad.id);
            yt.trouble = bad.title;
          }
          yt.playing = false;
          next();
        },
      },
    });
  };

  if (window.YT?.Player) build();
  else {
    const earlier = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      earlier?.();
      build();
    };
    loadApi();
  }
}

/** Put a list in the queue and start on one of them. */
export function playQueue(tracks: Track[], at = 0): void {
  yt.queue = tracks;
  yt.at = at;
  const t = tracks[at];
  if (!t) return;
  whenReady(() => player!.loadVideoById(t.id));
}

/**
 * Put one more record at the end of the list.
 *
 * A playlist is something you add to while it plays, so this never reloads
 * what is sounding. The one exception is an empty or finished list, where
 * adding is plainly a request to hear it: then it starts.
 */
export function enqueue(track: Track): void {
  if (yt.queue.some((t) => t.id === track.id)) return;
  yt.queue = [...yt.queue, track];
  if (yt.at < 0) jumpTo(yt.queue.length - 1);
}

/** Play the record at this place in the list. */
export function jumpTo(i: number): void {
  const t = yt.queue[i];
  if (!t) return;
  yt.at = i;
  yt.trouble = "";
  whenReady(() => player!.loadVideoById(t.id));
}

/**
 * Take one out of the list.
 *
 * Removing something earlier in the list would otherwise shift what is
 * playing out from under the mark, so the mark moves with it. Removing the
 * record that is playing leaves the sound alone and moves the mark to what
 * took its place, which is what the next press of the keys will reach.
 */
export function dropAt(i: number): void {
  if (i < 0 || i >= yt.queue.length) return;
  yt.queue = yt.queue.filter((_, k) => k !== i);
  if (!yt.queue.length) {
    yt.at = -1;
    return;
  }
  if (i < yt.at) yt.at -= 1;
  else if (i === yt.at) yt.at = Math.min(yt.at, yt.queue.length - 1);
}

/** Move to the next track that is not already known to be dead. */
function step(by: number): void {
  if (!yt.queue.length) return;
  let i = yt.at;
  for (let tried = 0; tried < yt.queue.length; tried += 1) {
    i = (i + by + yt.queue.length) % yt.queue.length;
    const t = yt.queue[i];
    if (t && !yt.dead.includes(t.id)) {
      yt.at = i;
      whenReady(() => player!.loadVideoById(t.id));
      return;
    }
  }
  // Everything queued is dead: say so rather than looping for ever.
  yt.trouble = "nothing here can be played";
  yt.playing = false;
}

export const next = (): void => step(1);
export const prev = (): void => step(-1);

export const play = (): void => whenReady(() => player!.playVideo());
export const pause = (): void => whenReady(() => player!.pauseVideo());
export const toggle = (): void => (yt.playing ? pause() : play());
export const stop = (): void =>
  whenReady(() => {
    player!.stopVideo();
    yt.playing = false;
  });
