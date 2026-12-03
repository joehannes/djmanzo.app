/**
 * The player's case, one per skin, drawn as a shaped object rather than a
 * styled box.
 *
 * The shaped Winamp skins cut the window itself (`region.txt`), which is why
 * so many of them were pebbles, shields and creatures instead of rectangles.
 * Those were painted bitmaps, so the only way to get their moulded surface is
 * to draw it: every case here is SVG, sculpted with its own gradients -- a
 * body that curves, a specular highlight where the light falls, a rolled
 * bevel at the edge and a shadow cast under it.
 *
 * The metaphor is the region's own instrument or machine, because that is
 * what the music is actually made on there. The culture is carried in the
 * shape, the ornament, the lettering and the colour the readouts are lit in;
 * the material language stays one restrained family of moulded hardware, so
 * nine cases read as nine instruments rather than nine paint jobs.
 *
 * Everything is laid out in one 360 x 250 box. The artwork is SVG underneath;
 * the controls, the readouts and the video window are ordinary HTML in slots
 * placed from the same coordinates, because an iframe cannot live inside SVG.
 */

import type { SkinId } from "../skins";

/** What each key does, in the order a case lists them. */
export const ROLES = ["cue", "play", "next", "prev", "stop"] as const;
export type Role = (typeof ROLES)[number];

/** How a case shows the level beside its readouts. */
export type Meter = "leds" | "tall" | "scope" | "needle" | "dial" | "woven" | "pierced" | "bloom" | "shell";

/** The box every case is drawn and measured in. */
export const BOX = { w: 360, h: 250 } as const;

/** A slot the HTML controls are placed into, in box coordinates. */
export interface Slot {
  x: number;
  y: number;
  w: number;
  h: number;
  r?: number;
}

/** A sculpted part drawn over the body: a neck, a ring, a port, a binding. */
export interface Part {
  d: string;
  /** `body`, `shade`, `light`, `ink` or a literal colour. */
  paint: "body" | "shade" | "light" | "ink" | string;
  opacity?: number;
  /** Drawn as a stroke of this width instead of a fill. */
  stroke?: number;
}

export interface Case {
  /** What the object is, in a few words, for the look picker and the tests. */
  metaphor: string;
  /** The outline of the whole object. */
  body: string;
  /** Sculpted detail over it. */
  parts: Part[];
  /** The video window: a rounded rectangle, where the soundhole would be. */
  screen: Slot;
  /** The readout strip. */
  lcd: Slot;
  /**
   * The transport keys. Roles are handed out in the order below, so a case
   * with three keys has a cue, a play and a next, and one with five also has
   * a previous and a stop. Every key a case draws does something; none of
   * them is there to fill a hole in the artwork.
   */
  keys: { cx: number; cy: number; r: number }[];
  /** How this case shows the level. */
  meter: Meter;
  /** The lettering, and where it sits. */
  mark: { text: string; at: Slot; stack: string; weight: number; track: string };
  /** The colour the readouts are lit in. */
  ink: string;
  /** The body's two tones, light then dark, and the bevel's lip. */
  tone: [string, string, string];
  /**
   * How the case is rendered. "sculpted" is moulded hardware: gradients, a
   * specular, a rolled bevel. "polka" is trash polka -- black, white and one
   * red, flat and hard-edged, collaged rather than modelled, with brush
   * strokes, slashes and stamped type instead of a bevel. The second is not
   * the first with different colours: it switches the drawing off.
   */
  finish?: "sculpted" | "polka";
}

export const CASES: Record<SkinId, Case> = {
  /* A PA cabinet seen face on: chamfered shoulders, a ported foot, handles cut into the flanks. */
  club: {
    metaphor: "a PA cabinet, chamfered and ported",
    body: "M96 6 L264 6 C286 6 300 14 308 30 L348 118 C356 134 356 150 348 166 L326 224 C318 240 304 246 284 246 L76 246 C56 246 42 240 34 224 L12 166 C4 150 4 134 12 118 L52 30 C60 14 74 6 96 6 Z",
    parts: [
      { d: "M34 92 h36 a8 8 0 0 1 0 16 h-36 a8 8 0 0 1 0-16 Z", paint: "shade", opacity: 0.55 },
      { d: "M290 92 h36 a8 8 0 0 1 0 16 h-36 a8 8 0 0 1 0-16 Z", paint: "shade", opacity: 0.55 },
      { d: "M180 232 m-26 0 a26 10 0 1 0 52 0 a26 10 0 1 0-52 0 Z", paint: "shade", opacity: 0.7 },
    ],
    screen: { x: 106, y: 58, w: 148, h: 84, r: 10 },
    lcd: { x: 70, y: 158, w: 220, h: 42, r: 6 },
    keys: [
      { cx: 52, cy: 140, r: 15 },
      { cx: 52, cy: 178, r: 15 },
      { cx: 308, cy: 140, r: 15 },
      { cx: 308, cy: 178, r: 15 },
    ],
    mark: { text: "DJMANZO RACK", at: { x: 96, y: 20, w: 168, h: 18 }, stack: 'ui-monospace, "DejaVu Sans Mono", monospace', weight: 700, track: "0.22em" },
    meter: "leds",
    ink: "#6dff96",
    tone: ["#52565d", "#191b1e", "#9aa0a8"],
  },

  /* A conga laid on its side: a wide skin head, a tapering shell, a bound waist. */
  tropical: {
    metaphor: "a conga on its side, bound at the waist",
    body: "M118 8 C64 8 22 52 22 125 C22 198 64 242 118 242 C150 242 172 228 186 206 L300 192 C330 188 344 170 344 140 L344 110 C344 80 330 62 300 58 L186 44 C172 22 150 8 118 8 Z",
    parts: [
      { d: "M186 44 C196 72 200 98 200 125 C200 152 196 178 186 206", paint: "shade", stroke: 5, opacity: 0.65 },
      { d: "M258 54 C266 84 266 166 258 196", paint: "light", stroke: 4, opacity: 0.5 },
      { d: "M306 62 C314 90 314 160 306 188", paint: "light", stroke: 4, opacity: 0.45 },
    ],
    screen: { x: 46, y: 76, w: 128, h: 72, r: 34 },
    lcd: { x: 190, y: 100, w: 146, h: 48, r: 8 },
    keys: [
      { cx: 70, cy: 186, r: 14 },
      { cx: 112, cy: 200, r: 14 },
      { cx: 154, cy: 186, r: 14 },
    ],
    mark: { text: "Radio Manzo", at: { x: 196, y: 64, w: 132, h: 18 }, stack: '"Bricolage Grotesque", Georgia, serif', weight: 700, track: "0.02em" },
    meter: "dial",
    ink: "#ffd9a0",
    tone: ["#b4794a", "#3d2413", "#e8c79a"],
  },

  /* A boombox: two cones flanking the deck, a handle arched over the middle. */
  urban: {
    metaphor: "a boombox, two cones and a handle",
    body: "M84 46 C84 20 118 8 180 8 C242 8 276 20 276 46 L300 46 C330 46 348 66 348 100 L348 170 C348 212 324 238 284 242 L76 242 C36 238 12 212 12 170 L12 100 C12 66 30 46 60 46 Z",
    parts: [
      { d: "M180 46 m-78 0 a78 22 0 1 0 156 0", paint: "shade", stroke: 6, opacity: 0.6 },
      { d: "M62 150 m-34 0 a34 34 0 1 0 68 0 a34 34 0 1 0-68 0 Z", paint: "shade", opacity: 0.75 },
      { d: "M298 150 m-34 0 a34 34 0 1 0 68 0 a34 34 0 1 0-68 0 Z", paint: "shade", opacity: 0.75 },
    ],
    screen: { x: 118, y: 74, w: 124, h: 70, r: 8 },
    lcd: { x: 96, y: 156, w: 168, h: 44, r: 4 },
    keys: [
      { cx: 62, cy: 150, r: 13 },
      { cx: 298, cy: 150, r: 13 },
      { cx: 148, cy: 216, r: 12 },
      { cx: 180, cy: 216, r: 12 },
      { cx: 212, cy: 216, r: 12 },
    ],
    mark: { text: "MANZO BLASTER", at: { x: 100, y: 22, w: 160, h: 18 }, stack: '"Anton", Impact, sans-serif', weight: 400, track: "0.06em" },
    meter: "tall",
    ink: "#ffbe4a",
    tone: ["#3a3b40", "#0e0f11", "#8d9099"],
  },

  /* A kora's calabash: a great round gourd with its neck running off to the right. */
  afro: {
    metaphor: "a kora's calabash, with its neck",
    body: "M130 10 C62 10 18 58 18 126 C18 194 62 242 130 242 C176 242 212 220 232 184 L326 168 C342 165 350 154 350 136 L350 116 C350 98 342 87 326 84 L232 68 C212 32 176 10 130 10 Z",
    parts: [
      { d: "M232 68 C244 86 250 106 250 126 C250 146 244 166 232 184", paint: "shade", stroke: 5, opacity: 0.6 },
      { d: "M286 78 L286 174", paint: "light", stroke: 3, opacity: 0.55 },
      { d: "M130 126 m-96 0 a96 96 0 0 1 12-46", paint: "light", stroke: 5, opacity: 0.5 },
    ],
    screen: { x: 64, y: 82, w: 132, h: 76, r: 38 },
    lcd: { x: 40, y: 166, w: 180, h: 40, r: 8 },
    keys: [
      { cx: 256, cy: 126, r: 13 },
      { cx: 288, cy: 126, r: 13 },
      { cx: 320, cy: 126, r: 13 },
    ],
    mark: { text: "Manzo Kente", at: { x: 44, y: 60, w: 150, h: 16 }, stack: '"Syne", system-ui, sans-serif', weight: 800, track: "0.04em" },
    meter: "woven",
    ink: "#ffd27a",
    tone: ["#9a6a2c", "#33200c", "#e3bd7e"],
  },

  /* A paper lantern: flat caps above and below, the barrel swelling between them. */
  neon: {
    metaphor: "a paper lantern between its caps",
    body: "M104 8 L256 8 C268 8 274 14 274 24 L274 32 C318 54 342 86 342 125 C342 164 318 196 274 218 L274 226 C274 236 268 242 256 242 L104 242 C92 242 86 236 86 226 L86 218 C42 196 18 164 18 125 C18 86 42 54 86 32 L86 24 C86 14 92 8 104 8 Z",
    parts: [
      { d: "M86 32 L274 32", paint: "shade", stroke: 3, opacity: 0.6 },
      { d: "M86 218 L274 218", paint: "shade", stroke: 3, opacity: 0.6 },
      { d: "M46 70 C34 92 34 158 46 180", paint: "light", stroke: 3, opacity: 0.45 },
      { d: "M314 70 C326 92 326 158 314 180", paint: "light", stroke: 3, opacity: 0.45 },
    ],
    screen: { x: 108, y: 68, w: 144, h: 82, r: 26 },
    lcd: { x: 96, y: 162, w: 168, h: 40, r: 20 },
    keys: [
      { cx: 54, cy: 125, r: 14 },
      { cx: 306, cy: 125, r: 14 },
      { cx: 144, cy: 222, r: 11 },
      { cx: 180, cy: 222, r: 11 },
      { cx: 216, cy: 222, r: 11 },
    ],
    mark: { text: "マンゾ MANZO", at: { x: 104, y: 12, w: 152, h: 18 }, stack: '"Unbounded", system-ui, sans-serif', weight: 600, track: "0.12em" },
    meter: "scope",
    ink: "#86f2ff",
    tone: ["#2a2740", "#0b0a14", "#8f7ad8"],
  },

  /* An oud: the pear-shaped bowl, its rosette, and the neck bent away at the top. */
  oasis: {
    metaphor: "an oud's bowl, rosette and bent neck",
    body: "M118 24 C60 24 20 70 20 130 C20 192 60 240 118 240 C166 240 202 214 216 174 L312 128 C328 120 334 104 326 90 C318 76 302 72 288 80 L214 120 C200 66 166 24 118 24 Z",
    parts: [
      { d: "M119 132 m-52 0 a52 52 0 1 0 104 0 a52 52 0 1 0-104 0 Z", paint: "shade", opacity: 0.5 },
      { d: "M216 174 C226 156 230 142 228 126", paint: "shade", stroke: 4, opacity: 0.5 },
      { d: "M118 130 m-90 0 a90 90 0 0 1 16-46", paint: "light", stroke: 5, opacity: 0.5 },
    ],
    screen: { x: 58, y: 96, w: 122, h: 72, r: 34 },
    lcd: { x: 44, y: 176, w: 162, h: 44, r: 8 },
    keys: [
      { cx: 240, cy: 132, r: 12 },
      { cx: 272, cy: 116, r: 12 },
      { cx: 304, cy: 102, r: 12 },
    ],
    mark: { text: "MANZO ✦ ZELLIGE", at: { x: 46, y: 60, w: 148, h: 16 }, stack: '"Reem Kufi", system-ui, sans-serif', weight: 700, track: "0.1em" },
    meter: "pierced",
    ink: "#a6f0c8",
    tone: ["#7d5a24", "#2a1c08", "#d9b97a"],
  },

  /* A tabla: the domed head, the waist drawn in, the base flaring out again. */
  monsoon: {
    metaphor: "a tabla: domed head, drawn waist, flared base",
    body: "M180 8 C118 8 72 44 72 94 C72 118 82 134 96 146 C74 158 60 176 60 198 C60 226 94 244 180 244 C266 244 300 226 300 198 C300 176 286 158 264 146 C278 134 288 118 288 94 C288 44 242 8 180 8 Z",
    parts: [
      { d: "M96 146 C126 156 234 156 264 146", paint: "shade", stroke: 5, opacity: 0.6 },
      { d: "M180 94 m-78 0 a78 36 0 1 0 156 0 a78 36 0 1 0-156 0 Z", paint: "shade", opacity: 0.4 },
      { d: "M110 40 C130 24 160 16 180 16", paint: "light", stroke: 5, opacity: 0.55 },
    ],
    screen: { x: 112, y: 46, w: 136, h: 78, r: 30 },
    lcd: { x: 92, y: 182, w: 176, h: 40, r: 8 },
    keys: [
      { cx: 96, cy: 160, r: 13 },
      { cx: 264, cy: 160, r: 13 },
      { cx: 180, cy: 164, r: 13 },
    ],
    mark: { text: "Manzo Deck", at: { x: 112, y: 128, w: 136, h: 18 }, stack: '"Rozha One", Georgia, serif', weight: 400, track: "0.02em" },
    meter: "bloom",
    ink: "#ffd98a",
    tone: ["#8e2a52", "#2e0c1c", "#e9bf62"],
  },

  /* A ukulele's double bout: two curves meeting at the waist, the neck to the right. */
  pacific: {
    metaphor: "a canoe hull, lashed and gunwaled",
    body: "M12 128 C38 66 110 40 182 40 C254 40 326 66 352 128 C326 190 254 216 182 216 C110 216 38 190 12 128 Z",
    parts: [
      { d: "M24 128 C48 80 112 58 182 58 C252 58 316 80 340 128", paint: "light", stroke: 3, opacity: 0.55 },
      { d: "M120 176 L120 206 M244 176 L244 206", paint: "shade", stroke: 4, opacity: 0.45 },
      { d: "M28 128 C52 170 116 196 182 196 C248 196 312 170 336 128", paint: "shade", stroke: 2.5, opacity: 0.35 },
    ],
    screen: { x: 112, y: 84, w: 136, h: 78, r: 30 },
    lcd: { x: 90, y: 168, w: 180, h: 36, r: 16 },
    keys: [
      { cx: 62, cy: 128, r: 14 },
      { cx: 298, cy: 128, r: 14 },
      { cx: 150, cy: 60, r: 10 },
      { cx: 210, cy: 60, r: 10 },
    ],
    mark: { text: "MANZO TAPA", at: { x: 108, y: 60, w: 144, h: 14 }, stack: '"Sora", system-ui, sans-serif', weight: 700, track: "0.18em" },
    meter: "shell",
    ink: "#9fe6cc",
    tone: ["#a8906c", "#33291c", "#e4d2b4"],
  },

  /* A studio monitor: the one that stays a machine, its driver and its port. */
  studio: {
    metaphor: "a studio monitor, driver and port",
    body: "M48 10 L312 10 C334 10 348 24 348 46 L348 204 C348 226 334 240 312 240 L48 240 C26 240 12 226 12 204 L12 46 C12 24 26 10 48 10 Z",
    parts: [
      { d: "M180 196 m-30 0 a30 12 0 1 0 60 0 a30 12 0 1 0-60 0 Z", paint: "shade", opacity: 0.7 },
      { d: "M28 26 L332 26", paint: "light", stroke: 2, opacity: 0.4 },
      { d: "M22 46 L22 204", paint: "light", stroke: 2, opacity: 0.3 },
    ],
    screen: { x: 112, y: 52, w: 136, h: 78, r: 8 },
    lcd: { x: 60, y: 146, w: 240, h: 38, r: 3 },
    keys: [
      { cx: 62, cy: 91, r: 14 },
      { cx: 62, cy: 125, r: 14 },
      { cx: 298, cy: 91, r: 14 },
      { cx: 298, cy: 125, r: 14 },
    ],
    mark: { text: "DJMANZO — MODEL 9", at: { x: 48, y: 28, w: 264, h: 16 }, stack: 'ui-monospace, "DejaVu Sans Mono", monospace', weight: 600, track: "0.18em" },
    meter: "needle",
    ink: "#d8f0a0",
    tone: ["#5b5e64", "#232528", "#a7acb4"],
  },
};

/** What each case is, for the look picker and the tests. */
export const metaphorOf = (id: SkinId): string => CASES[id].metaphor;

/** How a case shows the level. */
export const meterOf = (id: SkinId): Meter => CASES[id].meter;

/** A case's keys with the job each one does. */
export const keysOf = (id: SkinId) => CASES[id].keys.map((k, i) => ({ ...k, role: ROLES[i] ?? "stop" }));

/** A key's own box, as percentages, so the button lands on the drawn key. */
export function placeKey(k: { cx: number; cy: number; r: number }): string {
  return place({ x: k.cx - k.r, y: k.cy - k.r, w: k.r * 2, h: k.r * 2 });
}

/** A slot as a style string, for placing HTML over the artwork. */
export function place(s: Slot): string {
  const pc = (n: number, of: number) => `${((n / of) * 100).toFixed(3)}%`;
  return `left:${pc(s.x, BOX.w)};top:${pc(s.y, BOX.h)};width:${pc(s.w, BOX.w)};height:${pc(s.h, BOX.h)}`;
}
