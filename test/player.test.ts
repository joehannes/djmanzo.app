import { beforeAll, describe, expect, it } from "vitest";
import { CHASSIS, SILHOUETTES, chassisVars, wordmarkOf } from "../src/v4/chassis";
import { PLAYER_TYPE, playerVars, stamp } from "../src/v4/player";
import { PLAYER } from "../src/v4/i18n/player";
import { LANGS, LANG_INFO, type Lang } from "../src/v4/i18n/strings";
import { SKINS } from "../src/v4/skins";
import { installAll } from "./packs";

beforeAll(installAll);

describe("the player's case, cut by the skin", () => {
  it("every skin has one", () => {
    for (const s of SKINS) expect(CHASSIS[s.id], s.id).toBeTruthy();
  });

  /**
   * The test that matters. A per-skin player shipped once whose nine skins
   * all rendered the same box, because the difference lived only in a commit
   * message. A chassis that does not differ from every other chassis is not a
   * chassis, so this compares the custom properties each skin actually emits.
   */
  it("no two skins emit the same case", () => {
    // Held at one pair of colours on purpose. Asking each skin for its own
    // accents would compare palettes, which always differ, and the test would
    // pass with all nine cases cut identically — the very thing it is for.
    const seen = new Map<string, string>();
    for (const s of SKINS) {
      const vars = chassisVars(s.id, "#000000", "#ffffff");
      const print = JSON.stringify(vars);
      const twin = seen.get(print);
      expect(twin, `${s.id} is cut exactly like ${twin}`).toBeUndefined();
      seen.set(print, s.id);
    }
    expect(seen.size).toBe(SKINS.length);
  });

  /**
   * A skin is a different object, not the same object rounded differently:
   * the material it is made of, the window cut into it, the ink that window
   * is lit in, the keys' art and the meter all have to be its own. These are
   * the facets a visitor actually sees, so each is counted separately — a
   * case could differ on one and still look like every other.
   */
  it("is a different object per skin, not one object re-rounded", () => {
    const facet = <T>(f: (c: (typeof CHASSIS)[keyof typeof CHASSIS]) => T) => new Set(SKINS.map((s) => JSON.stringify(f(CHASSIS[s.id]))));
    expect(facet((c) => c.material).size, "every case is made of the same thing").toBe(SKINS.length);
    expect(facet((c) => c.window.ink).size, "every window is lit the same").toBe(SKINS.length);
    expect(facet((c) => c.key.background).size, "every key is the same key").toBe(SKINS.length);
    expect(facet((c) => c.meter).size, "every case meters the same").toBe(SKINS.length);
    expect(facet((c) => c.radius).size, "every case is rounded the same").toBeGreaterThan(5);
  });

  /**
   * Custom properties set on the document are never taken off it again, so a
   * case that writes fewer of them than the one before leaves the previous
   * case's hardware bolted on. Switching from the studio's screws to the
   * painted radio put two screws on the radio until this was fixed.
   */
  it("writes the same properties whatever the skin, so no hardware is left behind", () => {
    const keys = SKINS.map((s) => Object.keys(chassisVars(s.id, "#000000", "#ffffff")).sort().join(","));
    expect(new Set(keys).size, "the skins do not all write the same properties").toBe(1);
  });

  /**
   * The shaped skins cut the window itself with `region.txt`, which is why so
   * many of them were pebbles, shields and creatures. A case that is only a
   * rounded rectangle is not one of those, so every skin has to bring its own
   * outline and no two may share one.
   */
  it("is cut to its own outline, and no two share one", () => {
    expect(SILHOUETTES).toHaveLength(SKINS.length);
    const cuts = new Set(SILHOUETTES.map((c) => c.path));
    expect(cuts.size, "two skins are cut to the same outline").toBe(SKINS.length);
    for (const c of SILHOUETTES) {
      // A path in the element's own 0..1 box, so it stretches with the player.
      expect(c.path, `${c.id} does not start at a point`).toMatch(/^M[\s.\d]/);
      expect(c.path.trimEnd(), `${c.id} is not closed`).toMatch(/Z$/);
      const nums = c.path.match(/\d*\.?\d+/g) ?? [];
      for (const n of nums) {
        expect(Number(n), `${c.id} leaves its own box at ${n}`).toBeLessThanOrEqual(1);
      }
    }
  });

  it("letters its own name on the title bar, as a skin did instead of WINAMP", () => {
    const marks = SKINS.map((s) => wordmarkOf(s.id));
    expect(new Set(marks).size, "two skins carry the same lettering").toBe(SKINS.length);
    for (const m of marks) expect(m.length, "an empty wordmark").toBeGreaterThan(2);
    const faces = new Set(SKINS.map((s) => CHASSIS[s.id].wordmark.stack));
    expect(faces.size, "the lettering is all set in the same face").toBeGreaterThan(4);
  });

  it("lights its window in its own ink rather than the one shade of blue", () => {
    for (const s of SKINS) {
      const ink = CHASSIS[s.id].window.ink;
      expect(ink, `${s.id} has no ink`).toMatch(/^#[0-9a-f]{6}$/i);
    }
  });

  it("puts the skin's own accents in its head band, and leaves no placeholder behind", () => {
    for (const s of SKINS) {
      const band = chassisVars(s.id, s.tokens.accent, s.tokens.accent2)["--case-band"];
      expect(band, s.id).toContain("data:image/svg+xml,");
      expect(band, `${s.id} left a placeholder unfilled`).not.toContain("%25A%25");
      expect(band, `${s.id} left a placeholder unfilled`).not.toContain("%25B%25");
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
