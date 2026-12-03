/**
 * Alternative cases, two per skin, drawn from the composite propositions in
 * `reports/Nine composite player propositions.md`.
 *
 * These are offered rather than shipped: the owner picks, and the chosen one
 * moves into `cases.ts`. Each is a freeform outline in the same 360 x 250 box
 * and renders through the same sculpting pipeline (`Case.svelte`), so they can
 * be compared fairly against one another and against what is in the player
 * now.
 *
 * Every case names its joint, because the research found that what separates
 * the regions is the joint rather than the silhouette.
 */

import type { Case } from "./cases";
import type { SkinId } from "../skins";

const MONO = 'ui-monospace, "DejaVu Sans Mono", monospace';

/** The first of each pair. */
export const FIRST: Record<SkinId, Case> = {
  // Seven stacked cells in a stepped flare; the one curve is the horn mouth.
  club: {
    metaphor: "The Seventh Day: seven cells, one round mouth",
    body: "M86 18 L274 18 L286 60 L300 60 L312 102 L326 102 L338 144 L352 144 L352 230 C352 238 346 242 338 242 L22 242 C14 242 8 238 8 230 L8 144 L22 144 L34 102 L48 102 L60 60 L74 60 Z",
    parts: [
      { d: "M74 60 L286 60 M60 102 L300 102 M48 144 L312 144 M34 186 L326 186", paint: "shade", stroke: 2, opacity: 0.45 },
      { d: "M8 230 L352 230", paint: "light", stroke: 2, opacity: 0.4 },
    ],
    screen: { x: 112, y: 70, w: 136, h: 78, r: 39 },
    lcd: { x: 70, y: 192, w: 220, h: 34, r: 3 },
    keys: [
      { cx: 44, cy: 196, r: 14 },
      { cx: 316, cy: 196, r: 14 },
      { cx: 44, cy: 166, r: 12 },
      { cx: 316, cy: 166, r: 12 },
    ],
    mark: { text: "SEVENTH DAY", at: { x: 100, y: 28, w: 160, h: 16 }, stack: MONO, weight: 700, track: "0.26em" },
    meter: "leds",
    ink: "#6dff96",
    tone: ["#4e525a", "#15171a", "#9ba1a9"],
  },

  // The pan's sunken dish over a staved barrel skirt.
  tropical: {
    metaphor: "One Piece, Twelve Voices: the dish and its skirt",
    body: "M52 106 C52 48 109 12 180 12 C251 12 308 48 308 106 C308 140 290 168 264 186 L276 234 C278 242 272 246 264 246 L96 246 C88 246 82 242 84 234 L96 186 C70 168 52 140 52 106 Z",
    parts: [
      { d: "M120 192 L112 240 M180 196 L180 240 M240 192 L248 240", paint: "shade", stroke: 3, opacity: 0.55 },
      { d: "M180 106 m-96 0 a96 96 0 0 1 22-60", paint: "light", stroke: 5, opacity: 0.5 },
      { d: "M180 106 m-74 0 a74 74 0 1 0 148 0 a74 74 0 1 0-148 0 Z", paint: "shade", opacity: 0.35 },
    ],
    screen: { x: 112, y: 66, w: 136, h: 78, r: 34 },
    lcd: { x: 92, y: 196, w: 176, h: 34, r: 4 },
    keys: [
      { cx: 76, cy: 128, r: 14 },
      { cx: 284, cy: 128, r: 14 },
      { cx: 180, cy: 34, r: 12 },
    ],
    mark: { text: "Doce Voces", at: { x: 108, y: 160, w: 144, h: 16 }, stack: '"Bricolage Grotesque", Georgia, serif', weight: 700, track: "0.02em" },
    meter: "dial",
    ink: "#ffd9a0",
    tone: ["#c08a4e", "#3a2210", "#efd3a8"],
  },

  // The fan: a two-sided blade on a handle that moves air.
  urban: {
    metaphor: "Whose Fan Is In His Hand: the blade and its handle",
    body: "M180 10 C96 10 28 58 28 112 C28 162 88 198 166 202 L182 238 C186 248 198 250 204 244 C210 238 208 228 202 222 L192 200 C266 192 332 156 332 110 C332 56 264 10 180 10 Z",
    parts: [
      { d: "M180 10 L180 198", paint: "shade", stroke: 2, opacity: 0.35 },
      { d: "M60 76 C86 46 130 28 180 28", paint: "light", stroke: 5, opacity: 0.5 },
      { d: "M168 206 L196 206", paint: "shade", stroke: 3, opacity: 0.6 },
    ],
    screen: { x: 110, y: 46, w: 140, h: 80, r: 10 },
    lcd: { x: 84, y: 142, w: 192, h: 38, r: 4 },
    keys: [
      { cx: 62, cy: 136, r: 14 },
      { cx: 298, cy: 136, r: 14 },
      { cx: 62, cy: 100, r: 12 },
      { cx: 298, cy: 100, r: 12 },
    ],
    mark: { text: "THROUGHLY PURGE", at: { x: 92, y: 26, w: 176, h: 14 }, stack: '"Anton", Impact, sans-serif', weight: 400, track: "0.04em" },
    meter: "tall",
    ink: "#ffbe4a",
    tone: ["#3c3d42", "#101113", "#8f9299"],
  },

  // The deze: a shallow gourd bowl, its rim ringed with buzzing elements.
  afro: {
    metaphor: "Bell and Pomegranate: the bowl and its ringed rim",
    body: "M180 16 C90 16 22 66 22 122 C22 168 66 206 132 218 L138 240 L222 240 L228 218 C294 206 338 168 338 122 C338 66 270 16 180 16 Z",
    parts: [
      { d: "M180 122 m-104 0 a104 104 0 0 1 24-66", paint: "light", stroke: 5, opacity: 0.5 },
      { d: "M138 240 L222 240", paint: "shade", stroke: 4, opacity: 0.6 },
      { d: "M180 122 m-84 0 a84 84 0 1 0 168 0 a84 84 0 1 0-168 0 Z", paint: "shade", opacity: 0.3 },
    ],
    screen: { x: 110, y: 62, w: 140, h: 80, r: 38 },
    lcd: { x: 96, y: 158, w: 168, h: 38, r: 10 },
    keys: [
      { cx: 54, cy: 122, r: 14 },
      { cx: 306, cy: 122, r: 14 },
      { cx: 180, cy: 36, r: 12 },
    ],
    mark: { text: "Dono", at: { x: 148, y: 198, w: 64, h: 16 }, stack: '"Syne", system-ui, sans-serif', weight: 800, track: "0.1em" },
    meter: "woven",
    ink: "#ffd27a",
    tone: ["#a2722f", "#35220c", "#e7c389"],
  },

  // A flat hanging plane with no cavity, and one drip-scale mouth.
  neon: {
    metaphor: "The Still Small Voice: a hung plane, one small mouth",
    body: "M62 30 L158 30 L168 12 L192 12 L202 30 L298 30 C316 30 326 40 326 58 L326 214 C326 230 316 240 298 240 L62 240 C44 240 34 230 34 214 L34 58 C34 40 44 30 62 30 Z",
    parts: [
      { d: "M34 58 L326 58", paint: "shade", stroke: 2, opacity: 0.5 },
      { d: "M180 216 m-9 0 a9 9 0 1 0 18 0 a9 9 0 1 0-18 0 Z", paint: "shade", opacity: 0.9 },
      { d: "M52 70 L52 226 M308 70 L308 226", paint: "light", stroke: 2, opacity: 0.35 },
    ],
    screen: { x: 112, y: 74, w: 136, h: 78, r: 6 },
    lcd: { x: 92, y: 166, w: 176, h: 32, r: 3 },
    keys: [
      { cx: 70, cy: 128, r: 13 },
      { cx: 290, cy: 128, r: 13 },
      { cx: 70, cy: 96, r: 11 },
    ],
    mark: { text: "まだ小さき声", at: { x: 96, y: 40, w: 168, h: 16 }, stack: '"Unbounded", system-ui, sans-serif', weight: 600, track: "0.08em" },
    meter: "scope",
    ink: "#86f2ff",
    tone: ["#2b2842", "#0c0b16", "#8d79d6"],
  },

  // A wide shallow bowl read as a dune section, its ribs to the tail.
  oasis: {
    metaphor: "The Ball Divided in Two: a shallow bowl, ribbed",
    body: "M20 106 C20 56 92 22 180 22 C268 22 340 56 340 106 L340 150 C340 200 268 234 180 234 C92 234 20 200 20 150 Z",
    parts: [
      { d: "M180 232 L52 92 M180 232 L96 70 M180 232 L180 60 M180 232 L264 70 M180 232 L308 92", paint: "shade", stroke: 2, opacity: 0.4 },
      { d: "M20 128 L340 128", paint: "light", stroke: 3, opacity: 0.45 },
      { d: "M44 100 C70 66 120 44 180 42", paint: "light", stroke: 5, opacity: 0.45 },
    ],
    screen: { x: 112, y: 58, w: 136, h: 78, r: 36 },
    lcd: { x: 86, y: 162, w: 188, h: 40, r: 10 },
    keys: [
      { cx: 54, cy: 150, r: 13 },
      { cx: 306, cy: 150, r: 13 },
      { cx: 54, cy: 112, r: 12 },
    ],
    mark: { text: "كرة مشطورة", at: { x: 110, y: 38, w: 140, h: 16 }, stack: '"Reem Kufi", system-ui, sans-serif', weight: 700, track: "0.06em" },
    meter: "pierced",
    ink: "#a6f0c8",
    tone: ["#8a6428", "#2c1d08", "#ddbd7f"],
  },

  // The pot: one mouth, and controls loaded onto the surface.
  monsoon: {
    metaphor: "Made Again Another Vessel: the pot and its loadings",
    body: "M180 12 C142 12 116 28 116 46 C116 58 126 68 142 74 C90 88 52 126 52 170 C52 210 110 240 180 240 C250 240 308 210 308 170 C308 126 270 88 218 74 C234 68 244 58 244 46 C244 28 218 12 180 12 Z",
    parts: [
      { d: "M142 74 C166 80 194 80 218 74", paint: "shade", stroke: 3, opacity: 0.55 },
      { d: "M88 130 C108 104 142 90 180 90", paint: "light", stroke: 5, opacity: 0.5 },
      { d: "M180 170 m-56 0 a56 56 0 1 0 112 0 a56 56 0 1 0-112 0 Z", paint: "shade", opacity: 0.3 },
    ],
    screen: { x: 116, y: 96, w: 128, h: 74, r: 32 },
    lcd: { x: 88, y: 190, w: 184, h: 36, r: 12 },
    keys: [
      { cx: 76, cy: 168, r: 13 },
      { cx: 284, cy: 168, r: 13 },
      { cx: 180, cy: 36, r: 12 },
    ],
    mark: { text: "और एक पात्र", at: { x: 104, y: 178, w: 152, h: 14 }, stack: '"Rozha One", Georgia, serif', weight: 400, track: "0.02em" },
    meter: "bloom",
    ink: "#ffd98a",
    tone: ["#9c3058", "#30101f", "#edc569"],
  },

  // The putorino: swelling at the middle, tapered to both ends, one mouth.
  pacific: {
    metaphor: "The Isles: a swelling tube with its central mouth",
    body: "M20 125 C20 110 30 100 50 96 L110 84 C132 58 228 58 250 84 L310 96 C330 100 340 110 340 125 C340 140 330 150 310 154 L250 166 C228 192 132 192 110 166 L50 154 C30 150 20 140 20 125 Z",
    parts: [
      { d: "M110 84 C130 96 230 96 250 84 M110 166 C130 154 230 154 250 166", paint: "shade", stroke: 3, opacity: 0.45 },
      { d: "M58 104 C80 94 100 90 112 88", paint: "light", stroke: 4, opacity: 0.5 },
      { d: "M132 70 L144 60 M180 64 L180 54 M228 70 L216 60", paint: "shade", stroke: 3, opacity: 0.5 },
    ],
    screen: { x: 122, y: 94, w: 116, h: 64, r: 30 },
    lcd: { x: 60, y: 196, w: 240, h: 30, r: 14 },
    keys: [
      { cx: 72, cy: 125, r: 13 },
      { cx: 288, cy: 125, r: 13 },
      { cx: 180, cy: 204, r: 11 },
    ],
    mark: { text: "NGĀ MOUTERE", at: { x: 104, y: 34, w: 152, h: 14 }, stack: '"Sora", system-ui, sans-serif', weight: 700, track: "0.16em" },
    meter: "shell",
    ink: "#9fe6cc",
    tone: ["#ad9472", "#342a1d", "#e8d6b8"],
  },

  // The rack slab: flat faces, tight radii, no visible fixings.
  studio: {
    metaphor: "The Certain Sound: a machined slab on the rack module",
    body: "M26 38 L334 38 C338 38 340 40 340 44 L340 206 C340 210 338 212 334 212 L26 212 C22 212 20 210 20 206 L20 44 C20 40 22 38 26 38 Z",
    parts: [
      { d: "M20 52 L340 52", paint: "light", stroke: 2, opacity: 0.4 },
      { d: "M20 198 L340 198", paint: "shade", stroke: 2, opacity: 0.5 },
      { d: "M258 66 L258 184 M272 66 L272 184 M286 66 L286 184 M300 66 L300 184 M314 66 L314 184", paint: "shade", stroke: 3, opacity: 0.35 },
    ],
    screen: { x: 108, y: 66, w: 136, h: 78, r: 3 },
    lcd: { x: 40, y: 156, w: 200, h: 36, r: 2 },
    keys: [
      { cx: 58, cy: 86, r: 14 },
      { cx: 58, cy: 122, r: 14 },
      { cx: 326, cy: 86, r: 12 },
      { cx: 326, cy: 122, r: 12 },
    ],
    mark: { text: "A CERTAIN SOUND", at: { x: 40, y: 134, w: 200, h: 14 }, stack: MONO, weight: 600, track: "0.2em" },
    meter: "needle",
    ink: "#d8f0a0",
    tone: ["#5d6066", "#24262a", "#a9aeb6"],
  },
};

/* Trash polka: black, white, one red. Nothing is modelled; everything is cut,
   stamped, brushed or torn. The silhouettes are deliberately angular and
   ragged, because the sculpted set proved that any rounded blob renders as the
   same shiny egg once a specular highlight is laid over it. */
const RED = "#c81e32";
const PAPER = "#efe9e1";
const SMOKE = "#6e6a66";

/** A ragged edge: a run of short alternating steps, as torn paper tears. */
const torn = (x1: number, y: number, x2: number, amp = 7, n = 14): string => {
  const step = (x2 - x1) / n;
  let d = `L${x1} ${y}`;
  for (let i = 1; i <= n; i += 1) {
    const dy = i % 2 ? amp : -amp * 0.6;
    d += ` L${(x1 + step * i).toFixed(1)} ${(y + dy).toFixed(1)}`;
  }
  return d;
};

/** The second of each pair, drawn as trash polka rather than as hardware. */
export const POLKA: Record<SkinId, Case> = {
  club: {
    metaphor: "Jericho, torn: a slab under a red diagonal",
    body: `M14 44 L120 22 L186 40 L252 18 L346 42 L346 196 ${torn(346, 196, 14, 9, 16)} Z`,
    parts: [
      { d: "M26 214 L330 40", paint: RED, stroke: 16, opacity: 1 },
      { d: "M40 48 L120 48 M40 62 L96 62 M40 76 L132 76", paint: PAPER, stroke: 3, opacity: 0.9 },
      { d: "M296 170 l14 14 l-14 14 l-14 -14 Z M250 182 l9 9 l-9 9 l-9 -9 Z", paint: RED, opacity: 1 },
      { d: "M60 190 h120 v6 h-120 Z", paint: SMOKE, opacity: 0.8 },
    ],
    screen: { x: 112, y: 76, w: 136, h: 78, r: 0 },
    lcd: { x: 70, y: 166, w: 180, h: 30, r: 0 },
    keys: [
      { cx: 44, cy: 130, r: 13 },
      { cx: 44, cy: 166, r: 13 },
      { cx: 316, cy: 130, r: 13 },
    ],
    mark: { text: "VII · JERICHO", at: { x: 100, y: 48, w: 160, h: 16 }, stack: MONO, weight: 700, track: "0.3em" },
    meter: "leds",
    ink: "#111113",
    tone: ["#1a1a1d", "#09090b", "#efe9e1"],
  },

  tropical: {
    metaphor: "One piece, struck: a cut disc under red bars",
    body: `M58 96 L92 40 L180 16 L268 40 L302 96 L292 160 L246 200 L252 236 ${torn(252, 236, 108, 7, 10)} L114 200 L68 160 Z`,
    parts: [
      { d: "M40 118 L320 100 M44 146 L324 128", paint: RED, stroke: 11, opacity: 1 },
      { d: "M180 108 m-70 0 a70 70 0 1 0 140 0 a70 70 0 1 0-140 0 Z", paint: PAPER, stroke: 2.5, opacity: 0.5 },
      { d: "M120 206 l0 34 M180 210 l0 30 M240 206 l0 34", paint: PAPER, stroke: 3, opacity: 0.75 },
      { d: "M286 46 l12 12 l-12 12 l-12 -12 Z", paint: RED, opacity: 1 },
    ],
    screen: { x: 112, y: 68, w: 136, h: 76, r: 0 },
    lcd: { x: 96, y: 158, w: 168, h: 30, r: 0 },
    keys: [
      { cx: 82, cy: 176, r: 13 },
      { cx: 278, cy: 176, r: 13 },
      { cx: 180, cy: 36, r: 11 },
    ],
    mark: { text: "DOCE · UNA PIEZA", at: { x: 96, y: 198, w: 168, h: 14 }, stack: MONO, weight: 700, track: "0.18em" },
    meter: "dial",
    ink: "#111113",
    tone: ["#1a1a1d", "#09090b", "#efe9e1"],
  },

  urban: {
    metaphor: "The fan, stamped: a blade, a bar, a serial",
    body: `M30 54 L140 20 L252 30 L336 58 L330 150 L214 186 L222 236 L186 236 L178 188 ${torn(178, 188, 36, 8, 10)} Z`,
    parts: [
      { d: "M24 118 L344 104", paint: RED, stroke: 18, opacity: 1 },
      { d: "M48 40 l0 28 M62 36 l0 36 M72 34 l0 22 M86 32 l0 40 M96 30 l0 26 M110 28 l0 34", paint: PAPER, stroke: 3, opacity: 0.85 },
      { d: "M196 206 h18 v30 h-18 Z", paint: RED, opacity: 1 },
      { d: "M258 150 l16 16 l-16 16 l-16 -16 Z", paint: PAPER, opacity: 0.9 },
    ],
    screen: { x: 110, y: 50, w: 140, h: 74, r: 0 },
    lcd: { x: 70, y: 142, w: 196, h: 30, r: 0 },
    keys: [
      { cx: 56, cy: 152, r: 13 },
      { cx: 304, cy: 76, r: 13 },
      { cx: 304, cy: 112, r: 13 },
    ],
    mark: { text: "PURGE · 03:12", at: { x: 150, y: 32, w: 150, h: 14 }, stack: MONO, weight: 700, track: "0.22em" },
    meter: "tall",
    ink: "#111113",
    tone: ["#1a1a1d", "#09090b", "#efe9e1"],
  },

  afro: {
    metaphor: "Bell and pomegranate, cut: a lobed black with a red zigzag",
    body: `M44 112 L78 44 L150 22 L180 44 L210 22 L282 44 L316 112 L300 180 L232 216 L180 196 L128 216 L60 180 Z`,
    parts: [
      { d: "M30 150 l28 -28 l28 28 l28 -28 l28 28 l28 -28 l28 28 l28 -28 l28 28 l28 -28 l28 28", paint: RED, stroke: 9, opacity: 1 },
      { d: "M74 60 h44 v12 h-44 Z M130 48 h30 v12 h-30 Z", paint: PAPER, opacity: 0.85 },
      { d: "M180 196 l0 24", paint: PAPER, stroke: 3, opacity: 0.7 },
      { d: "M268 170 m-9 0 a9 9 0 1 0 18 0 a9 9 0 1 0-18 0 Z", paint: RED, opacity: 1 },
    ],
    screen: { x: 112, y: 62, w: 136, h: 76, r: 0 },
    lcd: { x: 92, y: 158, w: 176, h: 30, r: 0 },
    keys: [
      { cx: 64, cy: 136, r: 13 },
      { cx: 296, cy: 136, r: 13 },
      { cx: 180, cy: 34, r: 11 },
    ],
    mark: { text: "DONO", at: { x: 148, y: 146, w: 64, h: 14 }, stack: MONO, weight: 700, track: "0.3em" },
    meter: "woven",
    ink: "#111113",
    tone: ["#1a1a1d", "#09090b", "#efe9e1"],
  },

  neon: {
    metaphor: "Still small voice: a hung sheet, one red column",
    body: `M70 24 L166 24 L180 8 L194 24 L290 24 L306 46 L306 198 ${torn(306, 198, 54, 8, 12)} L54 46 Z`,
    parts: [
      { d: "M236 30 h30 v186 h-30 Z", paint: RED, opacity: 1 },
      { d: "M74 44 h120 v4 h-120 Z M74 56 h80 v4 h-80 Z", paint: PAPER, opacity: 0.8 },
      { d: "M180 206 m-8 0 a8 8 0 1 0 16 0 a8 8 0 1 0-16 0 Z", paint: PAPER, opacity: 0.95 },
      { d: "M84 190 L204 190", paint: SMOKE, stroke: 5, opacity: 0.8 },
    ],
    screen: { x: 80, y: 74, w: 132, h: 74, r: 0 },
    lcd: { x: 74, y: 158, w: 150, h: 26, r: 0 },
    keys: [
      { cx: 262, cy: 86, r: 13 },
      { cx: 262, cy: 122, r: 13 },
      { cx: 262, cy: 158, r: 13 },
    ],
    mark: { text: "小さき声", at: { x: 74, y: 36, w: 120, h: 14 }, stack: MONO, weight: 700, track: "0.2em" },
    meter: "scope",
    ink: "#111113",
    tone: ["#1a1a1d", "#09090b", "#efe9e1"],
  },

  oasis: {
    metaphor: "A ball divided: a half cut clean, ribs as red rays",
    body: `M16 128 L34 72 L86 34 L180 18 L274 34 L326 72 L344 128 L324 186 L252 224 L180 234 L108 224 L36 186 Z`,
    parts: [
      { d: "M180 232 L44 96 M180 232 L104 52 M180 232 L180 30 M180 232 L256 52 M180 232 L316 96", paint: RED, stroke: 6, opacity: 1 },
      { d: "M16 128 L344 128", paint: PAPER, stroke: 3, opacity: 0.9 },
      { d: "M60 150 h40 v10 h-40 Z M268 150 h40 v10 h-40 Z", paint: PAPER, opacity: 0.8 },
      { d: "M180 232 m-10 0 a10 10 0 1 0 20 0 a10 10 0 1 0-20 0 Z", paint: RED, opacity: 1 },
    ],
    screen: { x: 112, y: 48, w: 136, h: 74, r: 0 },
    lcd: { x: 90, y: 164, w: 180, h: 30, r: 0 },
    keys: [
      { cx: 54, cy: 128, r: 13 },
      { cx: 306, cy: 128, r: 13 },
      { cx: 180, cy: 36, r: 11 },
    ],
    mark: { text: "KURA · MASHTURA", at: { x: 92, y: 134, w: 176, h: 14 }, stack: MONO, weight: 700, track: "0.18em" },
    meter: "pierced",
    ink: "#111113",
    tone: ["#1a1a1d", "#09090b", "#efe9e1"],
  },

  monsoon: {
    metaphor: "Marred and made again: a vessel broken and re-joined",
    body: `M128 18 L232 18 L244 50 L218 70 L286 104 L310 168 L268 220 L180 238 L92 220 L50 168 L74 104 L142 70 L116 50 Z`,
    parts: [
      { d: "M180 70 L180 238", paint: RED, stroke: 7, opacity: 1 },
      { d: "M74 104 L180 150 L286 104", paint: RED, stroke: 7, opacity: 1 },
      { d: "M180 186 m-34 0 a34 34 0 1 0 68 0 a34 34 0 1 0-68 0 Z", paint: PAPER, opacity: 0.92 },
      { d: "M180 186 m-15 0 a15 15 0 1 0 30 0 a15 15 0 1 0-30 0 Z", paint: RED, opacity: 1 },
      { d: "M132 30 h96 v8 h-96 Z", paint: PAPER, opacity: 0.85 },
    ],
    screen: { x: 112, y: 86, w: 136, h: 62, r: 0 },
    lcd: { x: 62, y: 156, w: 92, h: 28, r: 0 },
    keys: [
      { cx: 72, cy: 196, r: 13 },
      { cx: 288, cy: 196, r: 13 },
      { cx: 288, cy: 160, r: 11 },
    ],
    mark: { text: "PUNAH · PÁTRA", at: { x: 206, y: 158, w: 108, h: 12 }, stack: MONO, weight: 700, track: "0.12em" },
    meter: "bloom",
    ink: "#111113",
    tone: ["#1a1a1d", "#09090b", "#efe9e1"],
  },

  pacific: {
    metaphor: "The isles: a cut lens, lashed, one red mouth",
    body: `M12 126 L58 82 L120 62 L180 54 L240 62 L302 82 L348 126 L302 170 L240 190 L180 198 L120 190 L58 170 Z`,
    parts: [
      { d: "M180 126 m-30 0 a30 30 0 1 0 60 0 a30 30 0 1 0-60 0 Z", paint: RED, opacity: 1 },
      { d: "M96 78 L112 174 M264 78 L248 174", paint: PAPER, stroke: 4, opacity: 0.85 },
      { d: "M60 100 l10 10 l-10 10 l-10 -10 Z M300 100 l10 10 l-10 10 l-10 -10 Z", paint: PAPER, opacity: 0.9 },
      { d: "M12 126 L348 126", paint: SMOKE, stroke: 3, opacity: 0.6 },
    ],
    screen: { x: 118, y: 90, w: 124, h: 72, r: 0 },
    lcd: { x: 66, y: 206, w: 228, h: 26, r: 0 },
    keys: [
      { cx: 44, cy: 126, r: 13 },
      { cx: 316, cy: 126, r: 13 },
      { cx: 180, cy: 218, r: 10 },
    ],
    mark: { text: "NGĀ MOUTERE · 42:10", at: { x: 92, y: 32, w: 176, h: 14 }, stack: MONO, weight: 700, track: "0.16em" },
    meter: "shell",
    ink: "#111113",
    tone: ["#1a1a1d", "#09090b", "#efe9e1"],
  },

  studio: {
    metaphor: "A certain sound: a plate, a registration cross, a serial",
    body: `M18 36 L342 36 L342 150 L330 150 L330 214 L18 214 Z`,
    parts: [
      { d: "M296 56 L296 120 M264 88 L328 88", paint: RED, stroke: 5, opacity: 1 },
      { d: "M296 88 m-22 0 a22 22 0 1 0 44 0 a22 22 0 1 0-44 0 Z", paint: RED, stroke: 3, opacity: 1 },
      { d: "M34 48 h4 v18 h-4 Z M42 48 h2 v18 h-2 Z M48 48 h6 v18 h-6 Z M58 48 h2 v18 h-2 Z M64 48 h4 v18 h-4 Z M72 48 h2 v18 h-2 Z", paint: PAPER, opacity: 0.9 },
      { d: "M18 196 L342 196", paint: SMOKE, stroke: 4, opacity: 0.7 },
    ],
    screen: { x: 96, y: 54, w: 140, h: 78, r: 0 },
    lcd: { x: 40, y: 150, w: 200, h: 34, r: 0 },
    keys: [
      { cx: 58, cy: 108, r: 13 },
      { cx: 266, cy: 160, r: 13 },
      { cx: 302, cy: 160, r: 13 },
    ],
    mark: { text: "1 COR 14:8", at: { x: 252, y: 196, w: 90, h: 12 }, stack: MONO, weight: 600, track: "0.14em" },
    meter: "needle",
    ink: "#111113",
    tone: ["#1a1a1d", "#09090b", "#efe9e1"],
  },
};

/* Every polka case shares the finish; set once rather than repeated nine times. */
for (const k of Object.keys(POLKA) as SkinId[]) POLKA[k].finish = "polka";
