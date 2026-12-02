/**
 * The player's case, one design per skin.
 *
 * A classic Winamp skin did not re-colour a window: it replaced the whole
 * bitmap set — `main.bmp` was the entire chassis, `cbuttons.bmp` the transport
 * art, and `numbers.bmp` and `text.bmp` were the digits themselves, drawn by
 * hand. That is why the skins of that era ranged from Expensive Hi-Fi, where
 * each window was a separate stereo module, to a turntable, to zlomp's worn
 * salvaged metal, to the Mario skin whose equaliser was a row of pipes with
 * Piranha Plants in them. Individuality there meant a different *object*, not
 * a different corner radius.
 *
 * So each skin here is a different piece of gear, chosen from what music is
 * actually played on in that part of the world:
 *
 * | skin     | the object                                        |
 * |----------|---------------------------------------------------|
 * | club     | a flight-case rack unit, punched steel and latches |
 * | tropical | a painted wooden colmado radio with a chrome bezel |
 * | urban    | a boombox, twin grilles and a carry handle         |
 * | afro     | a brass portable radio wrapped in kente            |
 * | neon     | a karaoke machine behind lit glass tube            |
 * | oasis    | a brass set pierced with zellige starwork          |
 * | monsoon  | a truck-art cassette deck under a marigold toran   |
 * | pacific  | a carved case wrapped in tapa, with shell keys     |
 * | studio   | the grey rack unit: brushed metal and a VU needle  |
 *
 * Everything is drawn here as CSS and small SVGs in the skin's own two
 * accents, so nothing is a picture of anyone's work and nothing is fetched.
 * The language sets the type on the readouts, never the shape (`player.ts`).
 */

import { svgUri } from "./looks";
import type { SkinId } from "./skins";

const A = "%A%";
const B = "%B%";

/** A layer of furniture over the case: a grille, a latch, a valance, a handle. */
export interface Furniture {
  svg: string;
  box: string;
  /** Where it sits, as CSS inset. */
  where: string;
  /** How big it is drawn, in px: its own size, not the layer's. */
  size: number;
  opacity?: number;
}

export interface Chassis {
  /** What the case is made of. */
  material: string;
  radius: string;
  border: string;
  shadow: string;
  /** The display window cut into it, and the colour its readouts are lit in. */
  window: { background: string; shadow: string; radius: string; ink: string };
  /** The transport keys' own art. */
  key: { radius: string; background: string; shadow: string; ink: string; turn?: string };
  /** How the level is shown. */
  meter: "leds" | "tall" | "scope" | "needle" | "dial" | "woven" | "pierced" | "bloom" | "shell";
  /**
   * The outline the case is cut to, as a path in a 0..1 box
   * (`clipPathUnits="objectBoundingBox"`), so it stretches with the player.
   * The shaped skins did this with `region.txt`, which is why so many of them
   * are pebbles, shields and creatures rather than windows.
   */
  silhouette: string;
  /** The lettering on the title bar, where a skin put its own name instead of WINAMP. */
  wordmark: { text: string; stack: string; weight: number; track: string; transform?: string };
  /** The strip along the head of the case, 200 x 12. */
  band: string;
  /** Anything screwed, hung or bolted on. */
  furniture?: Furniture[];
}

export const CHASSIS: Record<SkinId, Chassis> = {
  // A flight case out of the back of a van: punched steel, gunmetal, butterfly latches.
  club: {
    material: `repeating-linear-gradient(135deg, #23262b 0 2px, #1b1e22 2px 4px), linear-gradient(180deg, #2b2f35, #15171a)`,
    radius: "3px",
    border: `2px solid #0c0d0f`,
    shadow: `inset 0 1px 0 #ffffff1f, inset 0 -3px 0 #000000b3, 0 26px 60px -18px #000c`,
    window: { background: `linear-gradient(180deg, #050b06, #020503)`, shadow: `inset 0 0 0 2px #000, inset 0 3px 12px #000`, radius: "2px", ink: "#5dff8a" },
    key: { radius: "3px", background: `linear-gradient(180deg, #34383f, #16181c)`, shadow: `inset 0 1px 0 #ffffff24, 0 2px 0 #000`, ink: "#d6dae2" },
    meter: "leds",
    silhouette: "M0 .14 L.03 .03 L.40 .03 L.43 0 L.57 0 L.60 .03 L.97 .03 L1 .14 L1 .86 L.97 1 L.03 1 L0 .86 Z",
    wordmark: { text: "DJMANZO RACK", stack: 'ui-monospace, "DejaVu Sans Mono", monospace', weight: 700, track: "0.34em", transform: "uppercase" },
    band: `<rect width="200" height="12" fill="#1a1d21"/><g fill="#0a0b0d">${Array.from({ length: 33 }, (_, i) => `<circle cx="${3 + i * 6}" cy="6" r="1.9"/>`).join("")}</g><path d="M0 11.5H200" stroke="${A}" stroke-width="1" opacity=".8"/>`,
    furniture: [
      { svg: `<g fill="#3a3f46" stroke="#0b0c0e"><rect x="1" y="4" width="22" height="14" rx="2"/><rect x="6" y="8" width="12" height="6" rx="1" fill="#15171a"/></g>`, box: "0 0 24 22", where: "calc(50% - 11px) auto auto 2px", size: 22, opacity: 0.95 },
      { svg: `<g fill="#3a3f46" stroke="#0b0c0e"><rect x="1" y="4" width="22" height="14" rx="2"/><rect x="6" y="8" width="12" height="6" rx="1" fill="#15171a"/></g>`, box: "0 0 24 22", where: "calc(50% - 11px) 2px auto auto", size: 22, opacity: 0.95 },
    ],
  },

  // The radio on the colmado counter: turquoise enamel over wood, a chrome bezel, papel picado over the street.
  tropical: {
    material: `linear-gradient(180deg, #1b6f6a, #0e4642 60%, #0a3330), repeating-linear-gradient(90deg, #00000014 0 6px, transparent 6px 12px)`,
    radius: "18px",
    border: `3px solid #e9d9b0`,
    shadow: `inset 0 2px 0 #ffffff3d, inset 0 -4px 0 #00000059, 0 26px 60px -18px #000b`,
    window: { background: `linear-gradient(180deg, #f3e6c8, #e2cfa6)`, shadow: `inset 0 0 0 3px #b9a37a, inset 0 2px 8px #0005`, radius: "10px", ink: "#7a2b1e" },
    key: { radius: "999px", background: `radial-gradient(circle at 50% 30%, #f6f1e4, #b9ad95)`, shadow: `inset 0 1px 0 #fff, 0 2px 0 #00000073`, ink: "#4a3b2a" },
    meter: "dial",
    silhouette: "M0 .22 C0 .08 .06 .02 .15 .05 C.30 0 .70 0 .85 .05 C.94 .02 1 .08 1 .22 L1 .78 C1 .94 .90 1 .74 1 L.26 1 C.10 1 0 .94 0 .78 Z",
    wordmark: { text: "Radio Manzo", stack: '"Bricolage Grotesque", Georgia, serif', weight: 700, track: "0.02em" },
    band: `<path d="M0 0h200v3a6 6 0 0 1-12 0a6 6 0 0 1-12 0a6 6 0 0 1-12 0a6 6 0 0 1-12 0a6 6 0 0 1-12 0a6 6 0 0 1-12 0a6 6 0 0 1-12 0a6 6 0 0 1-12 0a6 6 0 0 1-12 0a6 6 0 0 1-12 0a6 6 0 0 1-12 0a6 6 0 0 1-12 0a6 6 0 0 1-12 0a6 6 0 0 1-12 0a6 6 0 0 1-12 0a6 6 0 0 1-12 0z" fill="${A}"/>${Array.from({ length: 8 }, (_, i) => `<path d="M${13 + i * 25} 1.5l3 3-3 3-3-3z" fill="${B}"/>`).join("")}`,
  },

  // A boombox on the shoulder: matte plastic, twin grilles, slab keys, a sticker gone through the photocopier.
  urban: {
    material: `linear-gradient(180deg, #2a2a2d, #141416), repeating-linear-gradient(0deg, #ffffff08 0 1px, transparent 1px 3px)`,
    radius: "6px",
    border: `4px solid #0a0a0b`,
    shadow: `inset 0 2px 0 #ffffff1a, inset 0 -4px 0 #000000cc, 0 26px 60px -18px #000c`,
    window: { background: `linear-gradient(180deg, #1a1205, #0b0802)`, shadow: `inset 0 0 0 2px #000, inset 0 3px 10px #000`, radius: "3px", ink: "#ffb53d" },
    key: { radius: "2px", background: `linear-gradient(180deg, #3c3c41, #1a1a1d)`, shadow: `inset 0 1px 0 #ffffff2e, inset 0 0 0 2px #0000, 0 3px 0 #000`, ink: "#e8e8ee" },
    meter: "tall",
    silhouette: "M0 .10 L.36 .10 C.40 .01 .60 .01 .64 .10 L1 .10 L1 .93 L.95 1 L.05 1 L0 .93 Z",
    wordmark: { text: "MANZO BLASTER", stack: '"Anton", Impact, sans-serif', weight: 400, track: "0.06em", transform: "uppercase" },
    band: `${Array.from({ length: 40 }, (_, i) => `<circle cx="${2.5 + i * 5}" cy="${i % 2 ? 4 : 8}" r="${2.4 - (i % 5) * 0.35}" fill="${A}" opacity=".85"/>`).join("")}<path d="M0 11H200" stroke="${B}" stroke-width="2"/>`,
    furniture: [
      { svg: `<g fill="#0d0d0f">${Array.from({ length: 6 }, (_, r) => Array.from({ length: 6 }, (_, c) => `<circle cx="${4 + c * 7}" cy="${4 + r * 7}" r="2.3"/>`).join("")).join("")}</g>`, box: "0 0 44 44", where: "auto auto 6px 6px", size: 44, opacity: 0.8 },
      { svg: `<g fill="#0d0d0f">${Array.from({ length: 6 }, (_, r) => Array.from({ length: 6 }, (_, c) => `<circle cx="${4 + c * 7}" cy="${4 + r * 7}" r="2.3"/>`).join("")).join("")}</g>`, box: "0 0 44 44", where: "auto 6px 6px auto", size: 44, opacity: 0.8 },
    ],
  },

  // A brass portable radio wrapped in kente, its ends carved: bògòlanfini marks pressed into the cloth.
  afro: {
    material: `linear-gradient(180deg, #7a5320, #4a2f10 55%, #33200a), repeating-linear-gradient(135deg, #00000012 0 3px, transparent 3px 6px)`,
    radius: "12px",
    border: `3px solid #c98f3c`,
    shadow: `inset 0 2px 0 #ffd79a66, inset 0 -4px 0 #00000066, 0 26px 60px -18px #000b`,
    window: { background: `linear-gradient(180deg, #120c04, #070400)`, shadow: `inset 0 0 0 2px #c98f3c66, inset 0 3px 10px #000`, radius: "8px", ink: "#ffcf7a" },
    key: { radius: "999px", background: `radial-gradient(circle at 50% 30%, #f0c479, #8a5c20)`, shadow: `inset 0 1px 0 #ffe9c0, 0 2px 0 #00000080`, ink: "#2c1c06" },
    meter: "woven",
    silhouette: "M.01 .24 C.01 .09 .09 .02 .22 .06 C.38 0 .62 0 .78 .06 C.91 .02 .99 .09 .99 .24 L.99 .72 C.99 .92 .86 1 .70 .96 C.57 1 .43 1 .30 .96 C.14 1 .01 .92 .01 .72 Z",
    wordmark: { text: "Manzo Kente", stack: '"Syne", system-ui, sans-serif', weight: 800, track: "0.08em" },
    band: `${Array.from({ length: 10 }, (_, i) => `<rect x="${i * 20}" y="0" width="20" height="12" fill="${i % 2 ? A : B}" opacity="${i % 2 ? 0.85 : 0.6}"/>`).join("")}<g stroke="#2a1a06" stroke-width="1" opacity=".7">${Array.from({ length: 20 }, (_, i) => `<path d="M${i * 10} 12l5-7 5 7"/>`).join("")}</g>`,
  },

  // A karaoke machine down an alley: black acrylic behind a lit glass tube, seigaiha etched into the panel.
  neon: {
    material: `linear-gradient(180deg, #121018, #08070c)`,
    radius: "44px",
    border: `2px solid transparent`,
    shadow: `inset 0 0 0 2px ${A}, inset 0 0 18px ${A}59, 0 0 26px ${A}40, 0 26px 60px -18px #000d`,
    window: { background: `linear-gradient(180deg, #070a12, #04060a)`, shadow: `inset 0 0 0 1px ${A}73, inset 0 0 14px ${A}33`, radius: "999px", ink: "#7ef0ff" },
    key: { radius: "999px", background: `linear-gradient(180deg, #1b1826, #0d0b12)`, shadow: `inset 0 0 0 1px ${A}8c, 0 0 12px ${A}59`, ink: "#cfe9ff" },
    meter: "scope",
    silhouette: "M.04 .5 C.04 .10 .10 .02 .22 .02 L.78 .02 C.90 .02 .96 .10 .96 .5 C.96 .90 .90 .98 .78 .98 L.22 .98 C.10 .98 .04 .90 .04 .5 Z",
    wordmark: { text: "マンゾ MANZO", stack: '"Unbounded", system-ui, sans-serif', weight: 600, track: "0.2em" },
    band: `<g fill="none" stroke="${A}" stroke-width="1.4" opacity=".9">${Array.from({ length: 14 }, (_, i) => `<path d="M${i * 15} 12a7.5 7.5 0 0 1 15 0"/>`).join("")}</g>${Array.from({ length: 14 }, (_, i) => `<circle cx="${7.5 + i * 15}" cy="9" r="1.4" fill="${B}"/>`).join("")}`,
  },

  // A brass set pierced with starwork, inlaid into dark wood: the courtyard's lamp seen through zellige.
  oasis: {
    material: `linear-gradient(180deg, #2a1d12, #150e07), repeating-linear-gradient(45deg, #00000010 0 4px, transparent 4px 8px)`,
    radius: "8px",
    border: `3px double #c9a227`,
    shadow: `inset 0 1px 0 #ffe9a866, inset 0 -3px 0 #0000008c, 0 26px 60px -18px #000c`,
    window: { background: `linear-gradient(180deg, #0b1410, #050a08)`, shadow: `inset 0 0 0 2px #c9a22759, inset 0 3px 10px #000`, radius: "4px", ink: "#9fe8c0" },
    key: { radius: "3px", background: `linear-gradient(180deg, #d8b23a, #8a6c16)`, shadow: `inset 0 1px 0 #fff2c0, 0 2px 0 #00000080`, ink: "#2a1d05", turn: "45deg" },
    meter: "pierced",
    silhouette: "M0 .16 C.12 .04 .30 0 .5 0 C.70 0 .88 .04 1 .16 L1 .88 L.80 1 L.20 1 L0 .88 Z",
    wordmark: { text: "MANZO \u2726 ZELLIGE", stack: '"Reem Kufi", system-ui, sans-serif', weight: 700, track: "0.16em" },
    band: `<g fill="none" stroke="${A}" stroke-width="1.2" opacity=".95">${Array.from({ length: 10 }, (_, i) => `<g transform="translate(${10 + i * 20} 6)"><rect x="-4.4" y="-4.4" width="8.8" height="8.8"/><rect x="-4.4" y="-4.4" width="8.8" height="8.8" transform="rotate(45)"/></g>`).join("")}</g>${Array.from({ length: 10 }, (_, i) => `<circle cx="${20 + i * 20}" cy="6" r="1.2" fill="${B}"/>`).join("")}`,
    furniture: [
      { svg: `<g fill="none" stroke="${A}" stroke-width="1.1" opacity=".55">${Array.from({ length: 3 }, (_, r) => Array.from({ length: 3 }, (_, c) => `<g transform="translate(${8 + c * 14} ${8 + r * 14})"><rect x="-5" y="-5" width="10" height="10"/><rect x="-5" y="-5" width="10" height="10" transform="rotate(45)"/></g>`).join("")).join("")}</g>`, box: "0 0 44 44", where: "auto 8px 8px auto", size: 44 },
    ],
  },

  // A cassette deck in a painted cab, a marigold toran hung over it: chrome trim and a hand-lettered plate.
  monsoon: {
    material: `linear-gradient(180deg, #7d1f4e, #4a1030 58%, #2d0a1e), repeating-linear-gradient(90deg, #ffffff0a 0 5px, transparent 5px 10px)`,
    radius: "14px",
    border: `3px solid #e8c352`,
    shadow: `inset 0 2px 0 #ffe9a85c, inset 0 -4px 0 #00000066, 0 26px 60px -18px #000b`,
    window: { background: `linear-gradient(180deg, #1a0a12, #0c0509)`, shadow: `inset 0 0 0 2px #e8c35259, inset 0 3px 10px #000`, radius: "9px", ink: "#ffd978" },
    key: { radius: "999px", background: `radial-gradient(circle at 50% 30%, #ffe08a, #a9731a)`, shadow: `inset 0 1px 0 #fff4cc, 0 2px 0 #00000080`, ink: "#3a2206" },
    meter: "bloom",
    silhouette: "M0 .18 C.05 .06 .12 .06 .17 .14 C.24 .02 .32 .02 .38 .12 C.45 0 .55 0 .62 .12 C.68 .02 .76 .02 .83 .14 C.88 .06 .95 .06 1 .18 L1 .80 C1 .95 .86 1 .68 1 L.32 1 C.14 1 0 .95 0 .80 Z",
    wordmark: { text: "Manzo Deck", stack: '"Rozha One", Georgia, serif', weight: 400, track: "0.03em" },
    band: `${Array.from({ length: 13 }, (_, i) => `<g transform="translate(${7.5 + i * 15} 4)"><g fill="${A}" opacity=".9">${Array.from({ length: 6 }, (_, k) => `<ellipse cx="0" cy="-3" rx="1.6" ry="3" transform="rotate(${k * 60})"/>`).join("")}</g><circle cx="0" cy="0" r="1.3" fill="${B}"/></g>`).join("")}<g stroke="${B}" stroke-width="1" opacity=".75">${Array.from({ length: 13 }, (_, i) => `<path d="M${15 + i * 15} 4v5"/>`).join("")}</g>`,
  },

  // A carved case wrapped in beaten bark cloth, its keys cut from shell, a frond inlaid along the edge.
  pacific: {
    material: `linear-gradient(180deg, #c9b79b, #8d7a5f 60%, #6b5a42), repeating-linear-gradient(135deg, #00000014 0 3px, transparent 3px 7px)`,
    radius: "26px",
    border: `3px solid #3f3425`,
    shadow: `inset 0 2px 0 #fff6e066, inset 0 -4px 0 #00000052, 0 26px 60px -18px #000a`,
    window: { background: `linear-gradient(180deg, #16241f, #0a120f)`, shadow: `inset 0 0 0 2px #3f342599, inset 0 3px 10px #000`, radius: "14px", ink: "#9fe2c8" },
    key: { radius: "999px", background: `radial-gradient(circle at 40% 28%, #fffdf6, #cfc4ab)`, shadow: `inset 0 1px 0 #fff, 0 2px 0 #0000006b`, ink: "#3f3425" },
    meter: "shell",
    silhouette: "M0 .5 C.03 .14 .10 .03 .26 .03 L.74 .03 C.90 .03 .97 .14 1 .5 C.97 .86 .90 .97 .74 .97 L.26 .97 C.10 .97 .03 .86 0 .5 Z",
    wordmark: { text: "MANZO TAPA", stack: '"Sora", system-ui, sans-serif', weight: 700, track: "0.26em", transform: "uppercase" },
    band: `<g stroke="${A}" stroke-width="1.5" fill="none" opacity=".9">${Array.from({ length: 2 }, (_, r) => `<path d="M0 ${4 + r * 5}${Array.from({ length: 20 }, (_, i) => `l5 ${i % 2 ? 3 : -3}`).join("")}"/>`).join("")}</g>${Array.from({ length: 10 }, (_, i) => `<path d="M${10 + i * 20} 1l2.6 2.6-2.6 2.6-2.6-2.6z" fill="${B}"/>`).join("")}`,
  },

  // The grey rack unit everything else is measured against: brushed aluminium, bevelled chrome, a VU needle.
  studio: {
    material: `repeating-linear-gradient(90deg, #4a4d52 0 1px, #43464b 1px 2px), linear-gradient(180deg, #55585e, #3a3c41)`,
    radius: "4px",
    border: `2px solid #2a2c30`,
    shadow: `inset 0 2px 0 #ffffff4d, inset 0 -3px 0 #00000080, 0 26px 60px -18px #000a`,
    window: { background: `linear-gradient(180deg, #f1ead2, #d9d0b2)`, shadow: `inset 0 0 0 2px #2a2c3080, inset 0 2px 8px #0006`, radius: "2px", ink: "#2d2a1e" },
    key: { radius: "2px", background: `linear-gradient(180deg, #6b6e75, #44474c)`, shadow: `inset 0 1px 0 #ffffff59, inset 0 -1px 0 #0009, 0 2px 0 #1b1d20`, ink: "#f0f0f3" },
    meter: "needle",
    silhouette: "M0 .02 L1 .02 L1 .98 L0 .98 Z",
    wordmark: { text: "DJMANZO \u2014 MODEL 9", stack: 'ui-monospace, "DejaVu Sans Mono", monospace', weight: 600, track: "0.22em", transform: "uppercase" },
    band: `<g stroke="#2a2c30" stroke-width="2" opacity=".5">${Array.from({ length: 25 }, (_, i) => `<path d="M${4 + i * 8} 0V12"/>`).join("")}</g><g stroke="${A}" stroke-width="1">${Array.from({ length: 9 }, (_, i) => `<path d="M${10 + i * 22} 12V${i === 4 ? 3 : 8}"/>`).join("")}</g>`,
    furniture: [
      { svg: `<g fill="#2a2c30"><circle cx="6" cy="6" r="3.4"/><path d="M3.4 6h5.2M6 3.4v5.2" stroke="#7b7e85" stroke-width="1.1"/></g>`, box: "0 0 12 12", where: "auto auto 7px 7px", size: 12, opacity: 0.9 },
      { svg: `<g fill="#2a2c30"><circle cx="6" cy="6" r="3.4"/><path d="M3.4 6h5.2M6 3.4v5.2" stroke="#7b7e85" stroke-width="1.1"/></g>`, box: "0 0 12 12", where: "auto 7px 7px auto", size: 12, opacity: 0.9 },
    ],
  },
};

/** How many pieces of furniture a case can carry; the player draws one layer each. */
export const FITTINGS = 2;

/** The custom properties a skin's case sets on the page. */
export function chassisVars(id: SkinId, a: string, b: string): Record<string, string> {
  const c = CHASSIS[id];
  const fill = (s: string) => s.replaceAll(A, a).replaceAll(B, b);
  const vars: Record<string, string> = {
    "--case-bg": fill(c.material),
    "--case-radius": c.radius,
    "--case-border": fill(c.border),
    "--case-shadow": fill(c.shadow),
    "--win-bg": fill(c.window.background),
    "--win-shadow": fill(c.window.shadow),
    "--win-radius": c.window.radius,
    "--win-ink": c.window.ink,
    "--key-bg": fill(c.key.background),
    "--key-shadow": fill(c.key.shadow),
    "--key-radius": c.key.radius,
    "--key-ink": c.key.ink,
    "--key-turn": c.key.turn ?? "0deg",
    // A key turned on its point is as wide as its diagonal, which is half as
    // wide again: brought back in so its corners stay inside the case.
    "--key-scale": c.key.turn ? "0.72" : "1",
    "--case-band": svgUri(c.band, "0 0 200 12", a, b),
    "--mark-face": c.wordmark.stack,
    "--mark-weight": String(c.wordmark.weight),
    "--mark-track": c.wordmark.track,
    "--mark-transform": c.wordmark.transform ?? "none",
  };
  /*
    Every slot is always written, empty ones included. Custom properties set
    on the document are never taken off it, so a case with one latch followed
    by a case with none would otherwise keep the first one's latch bolted to
    it. An empty slot paints nothing.
  */
  const fittings = c.furniture ?? [];
  for (let i = 0; i < FITTINGS; i += 1) {
    const f = fittings[i];
    vars[`--fitting-${i}`] = f ? svgUri(f.svg, f.box, a, b) : "none";
    vars[`--fitting-${i}-at`] = f ? f.where : "auto";
    vars[`--fitting-${i}-size`] = f ? `${f.size}px` : "0";
    vars[`--fitting-${i}-opacity`] = f ? String(f.opacity ?? 1) : "0";
  }
  return vars;
}

/** Every case's outline, for the player to declare once as clip paths. */
export const SILHOUETTES = (Object.keys(CHASSIS) as SkinId[]).map((id) => ({ id, path: CHASSIS[id].silhouette }));

/** The lettering this case carries on its title bar. */
export const wordmarkOf = (id: SkinId): string => CHASSIS[id].wordmark.text;

/** How a skin's case shows the level, for the player to draw. */
export const meterOf = (id: SkinId): Chassis["meter"] => CHASSIS[id].meter;
