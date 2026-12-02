import { beforeAll, describe, expect, it } from "vitest";
import { BOX, CASES, ROLES, keysOf, metaphorOf, place, placeKey } from "../src/v4/player/cases";
import { PLAYER_TYPE, playerVars, stamp } from "../src/v4/player";
import { PLAYER } from "../src/v4/i18n/player";
import { LANGS, LANG_INFO, type Lang } from "../src/v4/i18n/strings";
import { SKINS } from "../src/v4/skins";
import { installAll } from "./packs";

beforeAll(installAll);

/** Every number in a path, for checking it stays inside the box it is drawn in. */
const numbers = (d: string) => (d.match(/-?\d*\.?\d+/g) ?? []).map(Number);

describe("the player's case, drawn per skin", () => {
  it("every skin has one, and says what it is", () => {
    for (const s of SKINS) {
      expect(CASES[s.id], s.id).toBeTruthy();
      expect(metaphorOf(s.id).length, `${s.id} does not say what it is`).toBeGreaterThan(8);
    }
  });

  /**
   * The guard that matters. A per-skin player shipped twice whose cases all
   * read the same -- once as one box with nine corner radii, once as one
   * surface under nine outlines. A case has to be its own object, so each
   * facet a visitor actually sees is counted on its own: a case could differ
   * on one and still look like every other.
   */
  it("is a different object per skin, not one object restyled", () => {
    const facet = <T>(f: (c: (typeof CASES)[keyof typeof CASES]) => T) => new Set(SKINS.map((s) => JSON.stringify(f(CASES[s.id]))));
    expect(facet((c) => c.body).size, "two cases are cut to the same outline").toBe(SKINS.length);
    expect(facet((c) => c.ink).size, "every window is lit the same").toBe(SKINS.length);
    expect(facet((c) => c.tone).size, "every case is made of the same thing").toBe(SKINS.length);
    expect(facet((c) => c.meter).size, "every case meters the same").toBe(SKINS.length);
    expect(facet((c) => c.mark.text).size, "two cases carry the same lettering").toBe(SKINS.length);
    expect(facet((c) => c.keys).size, "every case puts its keys in the same place").toBe(SKINS.length);
  });

  it("is drawn inside its own box, and closed", () => {
    for (const s of SKINS) {
      const c = CASES[s.id];
      expect(c.body, `${s.id} does not start at a point`).toMatch(/^M[\s-.\d]/);
      expect(c.body.trimEnd(), `${s.id} is not closed`).toMatch(/Z$/);
      for (const n of numbers(c.body)) {
        expect(n, `${s.id} leaves its box at ${n}`).toBeGreaterThanOrEqual(-2);
        expect(n, `${s.id} leaves its box at ${n}`).toBeLessThanOrEqual(Math.max(BOX.w, BOX.h) + 2);
      }
    }
  });

  it("puts every slot inside the box, so nothing is laid off the case", () => {
    for (const s of SKINS) {
      const c = CASES[s.id];
      for (const [name, slot] of [["screen", c.screen], ["lcd", c.lcd], ["mark", c.mark.at]] as const) {
        expect(slot.x, `${s.id} ${name}`).toBeGreaterThanOrEqual(0);
        expect(slot.y, `${s.id} ${name}`).toBeGreaterThanOrEqual(0);
        expect(slot.x + slot.w, `${s.id} ${name} runs off the case`).toBeLessThanOrEqual(BOX.w);
        expect(slot.y + slot.h, `${s.id} ${name} runs off the case`).toBeLessThanOrEqual(BOX.h);
      }
      for (const k of c.keys) {
        expect(k.cx - k.r, `${s.id} key runs off the case`).toBeGreaterThanOrEqual(0);
        expect(k.cx + k.r, `${s.id} key runs off the case`).toBeLessThanOrEqual(BOX.w);
      }
    }
  });

  /** A key a case draws but does nothing with is decoration, and there is none. */
  it("gives every key it draws a job", () => {
    for (const s of SKINS) {
      const keys = keysOf(s.id);
      expect(keys.length, `${s.id} has no keys`).toBeGreaterThanOrEqual(3);
      expect(keys.length, `${s.id} draws more keys than there are jobs`).toBeLessThanOrEqual(ROLES.length);
      expect(keys.map((k) => k.role)).toEqual(ROLES.slice(0, keys.length));
      // Cue and play are the two every case must have.
      expect(keys[0].role).toBe("cue");
      expect(keys[1].role).toBe("play");
    }
  });

  it("places its slots as percentages, so the case scales as one object", () => {
    const c = CASES.club;
    expect(place(c.screen)).toMatch(/^left:[\d.]+%;top:[\d.]+%;width:[\d.]+%;height:[\d.]+%$/);
    expect(placeKey(c.keys[0])).toMatch(/^left:[\d.]+%;top:[\d.]+%;width:[\d.]+%;height:[\d.]+%$/);
  });

  it("cuts a window for the video, big enough to watch", () => {
    for (const s of SKINS) {
      const w = CASES[s.id].screen;
      expect(w.w, `${s.id}'s window is too small to watch`).toBeGreaterThanOrEqual(100);
      expect(w.h, `${s.id}'s window is too small to watch`).toBeGreaterThanOrEqual(60);
    }
  });
});

describe("the type on the readouts, set by the language", () => {
  it("every language the site speaks has a face", () => {
    for (const l of LANGS) expect(PLAYER_TYPE[l], l).toBeTruthy();
  });

  it("every language the site speaks has the player's words", () => {
    for (const l of LANGS) {
      expect(PLAYER[l], l).toBeTruthy();
      for (const k of ["name", "shade", "unshade", "title", "meter", "elapsed", "remaining", "chassis"] as const) {
        expect(PLAYER[l][k], `${l}.${k}`).toBeTruthy();
      }
    }
  });

  /**
   * Arabic joins its letters; Devanagari and Thai stack their marks. Spacing
   * them apart breaks the word into pieces, so those scripts are never
   * tracked — the rule `player.ts` is written around.
   */
  it("never letter-spaces a script whose letters join or stack", () => {
    for (const l of ["ar", "hi", "th"] as Lang[]) {
      expect(PLAYER_TYPE[l].track, `${l} is letter-spaced`).toBe("normal");
      expect(playerVars(l)["--lcd-track"], l).toBe("normal");
    }
  });

  it("capitalises only a script that has capitals", () => {
    // Latin is cased, and Turkish's capital I is its own.
    expect(stamp("now playing", "en")).toBe("NOW PLAYING");
    expect(stamp("işte", "tr")).toBe("İŞTE");
    // These have no case at all: a label is set as it is written.
    for (const l of ["ar", "he", "hi", "th", "ja", "zh", "ko"] as Lang[]) {
      expect(PLAYER_TYPE[l].caps, `${l} claims capitals`).toBe(false);
      expect(stamp(PLAYER[l].title, l), l).toBe(PLAYER[l].title);
    }
  });

  it("gives a script a face that can spell it", () => {
    expect(PLAYER_TYPE.hi.stack).toContain("Devanagari");
    expect(PLAYER_TYPE.th.stack).toContain("Thai");
    expect(PLAYER_TYPE.ar.stack).toContain("Arabic");
    expect(PLAYER_TYPE.he.stack).toContain("Hebrew");
  });

  it("names the two languages the case is read right to left in, and no others", () => {
    const right = LANGS.filter((l) => LANG_INFO[l].rtl);
    expect([...right].sort()).toEqual(["ar", "he"]);
  });
});
