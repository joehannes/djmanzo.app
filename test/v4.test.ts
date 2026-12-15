import { describe, expect, it } from "vitest";
import { GENRE_BY_ID } from "../src/lib/genres";
import { LANGS } from "../src/v4/i18n/strings";
import { SKINS, SKIN_BY_ID, countryFromLanguage, genresOf, grooveFor, skinForCountry, skinForStyle } from "../src/v4/skins";
import { hasLoop } from "../src/v4/loops";
import { PARTS, bands, hits, render, stems, type Clock } from "../src/v4/wave/model";

describe("the site's skins follow where the visitor is", () => {
  it("dresses each part of the world in its own look", () => {
    expect(skinForCountry("DE")).toBe("club");
    expect(skinForCountry("gb")).toBe("club");
    expect(skinForCountry("DO")).toBe("tropical");
    expect(skinForCountry("MX")).toBe("tropical");
    expect(skinForCountry("US")).toBe("urban");
    expect(skinForCountry("NG")).toBe("afro");
    expect(skinForCountry("JP")).toBe("neon");
    expect(skinForCountry("IN")).toBe("monsoon");
    expect(skinForCountry("MA")).toBe("oasis");
    expect(skinForCountry("EG")).toBe("oasis");
    expect(skinForCountry("AU")).toBe("pacific");
    expect(skinForCountry("NZ")).toBe("pacific");
    expect(skinForCountry("AQ")).toBe("studio");
    expect(skinForCountry(null)).toBe("studio");
    expect(skinForCountry("")).toBe("studio");
  });

  it("plays a country its own music first, within its skin", () => {
    expect(grooveFor(SKIN_BY_ID.tropical, "DO")).toBe("merengue");
    expect(grooveFor(SKIN_BY_ID.tropical, "PR")).toBe("reggaeton");
    expect(grooveFor(SKIN_BY_ID.club, "GB")).toBe("dnb");
    expect(grooveFor(SKIN_BY_ID.club, "DE")).toBe("techno");
    // A Dominican visitor who picked the club look hears the club's music.
    expect(grooveFor(SKIN_BY_ID.club, "DO")).toBe("techno");
    // So does a German who picked the neon look, though it keeps techno among its common grooves.
    expect(SKIN_BY_ID.neon.common).toContain("techno");
    expect(grooveFor(SKIN_BY_ID.neon, "DE")).toBe(genresOf(SKIN_BY_ID.neon, "DE")[0]);
    expect(grooveFor(SKIN_BY_ID.neon, "DE")).not.toBe("techno");
  });

  it("only offers grooves the engine can play", () => {
    for (const s of SKINS) {
      for (const g of [...s.local, ...s.common, ...s.special]) expect(GENRE_BY_ID[g], `${s.id}: ${g}`).toBeTruthy();
      // What the deck shows has its loop recorded, wherever the visitor is.
      expect(genresOf(s).length, s.id).toBeGreaterThan(0);
      for (const country of [null, "DO", "ZA", "JP", "IN", "AU", "EG", "US", "DE"]) {
        for (const g of genresOf(s, country)) expect(hasLoop(g), `${s.id} ${country}: ${g}`).toBe(true);
      }
    }
  });

  it("reads a country from a browser language when the edge says nothing", () => {
    expect(countryFromLanguage("es-DO")).toBe("DO");
    expect(countryFromLanguage("de_AT")).toBe("AT");
    expect(countryFromLanguage("en")).toBeNull();
    expect(countryFromLanguage(undefined)).toBeNull();
  });

  it("maps what the guide hears about the visitor's music to a skin", () => {
    expect(skinForStyle("bachata")).toBe("tropical");
    expect(skinForStyle("techno")).toBe("club");
    expect(skinForStyle("afrobeats")).toBe("afro");
    expect(skinForStyle("nothing")).toBeNull();
  });

  it("keeps text readable on every skin (WCAG AA for body text and the accent's own label)", () => {
    const lum = (hex: string) => {
      const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
      return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    };
    const contrast = (a: string, b: string) => {
      const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m);
      return (x + 0.05) / (y + 0.05);
    };
    for (const s of SKINS) {
      const t = s.tokens;
      expect(contrast(t.text, t.bg), `${s.id} text`).toBeGreaterThanOrEqual(7);
      expect(contrast(t.dim, t.surface), `${s.id} dim`).toBeGreaterThanOrEqual(4.5);
      expect(contrast(t.onAccent, t.accent), `${s.id} on accent`).toBeGreaterThanOrEqual(4.5);
      expect(contrast(t.accent, t.bg), `${s.id} accent`).toBeGreaterThanOrEqual(3);
    }
  });
});

describe("the waveforms are drawn from what the deck plays", () => {
  const house = GENRE_BY_ID.house.pattern;
  const clock: Clock = { time: 10, step: 0, stepDur: 0.125 };

  it("finds the four-on-the-floor kicks where they fall, ahead of the playhead too", () => {
    const kicks = hits(house, clock, 10, 12).filter((h) => h.part === "kick" && h.time >= 10);
    // House kicks on every beat: four sixteenths apart, 0.5 s at this tempo, starting at the anchor.
    expect(kicks.map((k) => k.time)).toEqual([10, 10.5, 11, 11.5, 12]);
  });

  it("peaks the low band on a kick and lets it ring away", () => {
    const columns = 400;
    const parts = render(house, clock, 10, 12, columns);
    const low = bands(parts, columns).subarray(0, columns);
    const at = (t: number) => low[Math.floor(((t - 10) / 2) * columns)];
    expect(at(10.51)).toBeGreaterThan(0.6);
    expect(at(10.51)).toBeGreaterThan(at(10.75));
    expect(at(10.45)).toBeLessThan(at(10.51));
  });

  it("silences a stem that is switched off, and only that one", () => {
    const columns = 200;
    const off = stems(render(house, clock, 10, 12, columns, { drums: false, bass: true, rest: true }), columns);
    const on = stems(render(house, clock, 10, 12, columns), columns);
    expect(Math.max(...off.subarray(0, columns))).toBe(0);
    expect(Math.max(...on.subarray(0, columns))).toBeGreaterThan(0.5);
    expect(off.subarray(columns, 3 * columns)).toEqual(on.subarray(columns, 3 * columns));
  });

  it("keeps every level a shape, never above one", () => {
    const columns = 300;
    const parts = render(GENRE_BY_ID.merengue.pattern, { time: 0, step: 7, stepDur: 0.09 }, 0, 3, columns);
    expect(parts.length).toBe(PARTS.length * columns);
    for (const v of [...bands(parts, columns), ...stems(parts, columns)]) {
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThan(1);
    }
  });
});

import { READ, fromHash, href, isOwn, parse, signalStage, stageOf, STAGE_TO } from "../src/v4/router";
import { readFileSync as readIndex } from "node:fs";
import { STAGES } from "../src/stages/script";

describe("the site's addresses", () => {
  it("reads its pages from real paths, and anything else is home", () => {
    expect(parse("/")).toEqual({ page: "home", rest: [] });
    expect(parse("/pricing?edition=pro")).toEqual({ page: "pricing", rest: [] });
    expect(parse("/outboard/abc%20d")).toEqual({ page: "market", rest: ["abc d"] });
    expect(parse("/talkback/c/mixing")).toEqual({ page: "community", rest: ["c", "mixing"] });
    expect(parse("/imprint")).toEqual({ page: "read", rest: ["imprint"] });
    expect(parse("/blog/a-post")).toEqual({ page: "read", rest: ["blog", "a-post"] });
    expect(parse("/nowhere")).toEqual({ page: "home", rest: [] });
    expect(href("market", ["a b"])).toBe("/outboard/a%20b");
    expect(href("community", ["c", "mixing"])).toBe("/talkback/c/mixing");
    expect(href("pricing")).toBe("/pricing");
    expect(href("home")).toBe("/");
  });

  it("keeps the Worker's words in view on exactly the pages that are only words", () => {
    // index.html hides them everywhere else before the site has loaded; a word page missing from its list reads blank.
    const list = readIndex("index.html", "utf8").match(/\^\\\/\(([a-z|]+)\)\(\\\/\|\$\)/)?.[1].split("|");
    expect(list?.sort()).toEqual([...READ].sort());
    expect(parse("/handbook/loading-a-record")).toEqual({ page: "read", rest: ["handbook", "loading-a-record"] });
  });

  it("follows its own pages in place, and lets everything else load as a page", () => {
    for (const p of ["/", "/pricing", "/outboard", "/outboard/x", "/talkback/c/mixing"]) expect(isOwn(p), p).toBe(true);
    for (const p of ["/blog", "/imprint", "/api/outboard/items/1/v/1.djpack", "/island/", "/signal/", "/v4/art/club-hero.webp"]) expect(isOwn(p), p).toBe(false);
  });

  it("turns older hash addresses into paths, and sends the Signal Path's stages home to /signal/", () => {
    expect(fromHash("#/pricing")).toBe("/pricing");
    expect(fromHash("#/market/xyz")).toBe("/outboard/xyz");
    expect(fromHash("#/community/c/mixing")).toBe("/talkback/c/mixing");
    expect(fromHash("#/talkback/c/mixing")).toBe("/talkback/c/mixing");
    expect(fromHash("#/")).toBeNull();
    expect(fromHash("#main")).toBeNull();
    // The Signal Path is gone: its stages' old links land on the page and section that show the same.
    expect(signalStage("#/amp")).toBe("/pricing");
    expect(signalStage("#/voice")).toBe("/#karaoke");
    expect(signalStage("#/silence")).toBe("/");
    expect(signalStage("#/pricing")).toBeNull();
    // The island's Backstage address leads to this site's.
    expect(fromHash("#/backstage")).toBe("/backstage");
  });

  it("knows every stage the guide can name", () => {
    for (const s of STAGES) expect(STAGE_TO[s.id], s.id).toBeTruthy();
    expect(stageOf({ page: "pricing", rest: [] }, null)).toBe("amp");
    expect(stageOf({ page: "home", rest: [] }, "stems")).toBe("needle");
  });
});

import { DEVICES, search } from "../src/v4/hardware";
import { FACT_BY_ID } from "../shared/facts";

describe("the hardware list never promises more than the facts", () => {
  it("names only controllers the facts name, mapped or planned as they say", () => {
    for (const d of DEVICES) {
      const fact = d.status === "mapped" ? FACT_BY_ID.mapped : FACT_BY_ID.hardware;
      expect(fact.about, `${d.maker} ${d.model}`).toContain(d.model);
    }
    expect(FACT_BY_ID.hardware.status).toBe("planned");
  });

  it("finds a controller by maker and model, in any order", () => {
    expect(search("pioneer 400").map((d) => d.model)).toEqual(["DDJ-400"]);
    expect(search("launchpad").length).toBe(1);
    expect(search("").length).toBe(DEVICES.length);
    expect(search("nothing like it")).toEqual([]);
  });
});

import { pick } from "../src/v4/shots";

describe("screenshots in the visitor's look", () => {
  it("shows a screen in the skin's own djmanzo theme when it was pictured in one", () => {
    expect(pick("perform", SKIN_BY_ID.tropical.themes)?.theme).toBe("Caribbean");
    expect(pick("dig", SKIN_BY_ID.tropical.themes)?.theme).toBe("Caribbean");
    expect(pick("prepare", SKIN_BY_ID.club.themes)?.theme).toBe("Industrial Techno");
    expect(pick("karaoke", SKIN_BY_ID.neon.themes)?.theme).toBe("Karaoke Neon");
  });

  it("falls back to djmanzo's own look, and to nothing for a screen never pictured", () => {
    expect(pick("settings", SKIN_BY_ID.club.themes)?.theme).toBe("Organic Base");
    expect(pick("no-such-screen", SKIN_BY_ID.club.themes)).toBeNull();
  });
});

describe("a screenshot's close-up", () => {
  it("is inside its picture, and loses none of its numbered spots", async () => {
    const { FOCUS, SPOTS } = await import("../src/v4/hotspots");
    for (const [screen, r] of Object.entries(FOCUS)) {
      expect(r.x >= 0 && r.y >= 0 && r.x + r.w <= 100 && r.y + r.h <= 100, screen).toBe(true);
      expect(SPOTS[screen]?.length, screen).toBeGreaterThan(0);
      for (const s of SPOTS[screen]) {
        expect(s.x > r.x && s.x < r.x + r.w && s.y > r.y && s.y < r.y + r.h, `${screen}: ${s.title}`).toBe(true);
      }
    }
  });
});

describe("the highlights", () => {
  it("name only features the facts have, so none is quietly left out of a list", async () => {
    const { readFileSync } = await import("node:fs");
    const { FACT_BY_ID, AREAS } = await import("../shared/facts");
    const source = readFileSync(new URL("../src/v4/sections/Highlights.svelte", import.meta.url), "utf8");
    const lists = [...source.matchAll(/area: "([a-z]+)" as Area, facts: \[([^\]]*)\]/g)];
    expect(lists.length).toBe(10);
    for (const [, area, ids] of lists) {
      expect(AREAS.some((a) => a.id === area), area).toBe(true);
      for (const id of ids.match(/"([^"]+)"/g)!.map((x) => x.slice(1, -1))) expect(FACT_BY_ID[id], id).toBeTruthy();
    }
  });
});

describe("the visitor's own country, inside their region's look", () => {
  it("has a welcome, its floors' music and two or three national colours for every country it names", async () => {
    const { FLAVOURS, flavourOf } = await import("../shared/flavours");
    expect(Object.keys(FLAVOURS).length).toBeGreaterThanOrEqual(40);
    for (const [code, f] of Object.entries(FLAVOURS)) {
      expect(code).toMatch(/^[A-Z]{2}$/);
      expect(new Intl.DisplayNames(["en"], { type: "region" }).of(code), code).not.toBe(code);
      expect(f.hello.trim().length, code).toBeGreaterThan(1);
      expect(f.scene, code).toMatch(/\w/);
      expect(f.colours.length, code).toBeGreaterThanOrEqual(2);
      expect(f.colours.length, code).toBeLessThanOrEqual(3);
      for (const c of f.colours) expect(c, code).toMatch(/^#[0-9A-F]{6}$/);
      // A welcome in the country's own script is for a language the site speaks.
      if (f.native) {
        expect(LANGS, code).toContain(f.native.lang);
        expect(f.native.hello.trim() && f.native.scene.trim(), code).toBeTruthy();
      }
    }
    expect(flavourOf("EG")?.native?.hello).toBe("أهلًا وسهلًا!");
    expect(flavourOf("do")?.scene).toMatch(/merengue/);
    expect(flavourOf("XX")).toBeNull();
    expect(flavourOf(null)).toBeNull();
  });
});
