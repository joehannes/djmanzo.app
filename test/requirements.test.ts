import { beforeAll, describe, expect, it } from "vitest";
import { REQUIREMENTS } from "../src/v4/i18n/requirements";
import { LANGS } from "../src/v4/i18n/strings";
import { installAll } from "./packs";

beforeAll(installAll);

/** Every leaf of a value, by its path. */
function leaves(v: unknown, path = ""): [string, string][] {
  if (typeof v === "string") return [[path, v]];
  if (Array.isArray(v)) return v.flatMap((x, i) => leaves(x, `${path}[${i}]`));
  return Object.entries(v as Record<string, unknown>).flatMap(([k, x]) => leaves(x, path ? `${path}.${k}` : k));
}

/**
 * The figures a phrase states: versions and measurements with a point or a
 * comma in them (10.15, 2.35, 0.105.0, 2,1 GHz), a decimal comma read as a
 * point, and every size in GB or MB (Go and Mo in French). Whole numbers a
 * language may write as words ("four cores", "4コア") are left out.
 */
const figures = (s: string): string[] =>
  [
    ...[...s.matchAll(/\d+(?:[.,]\d+)+/g)].map((m) => m[0].replace(/,/g, ".")),
    ...[...s.matchAll(/(\d+(?:[.,]\d+)?)\s*(?:GB|Go)|(?:GB|Go)\s*(\d+(?:[.,]\d+)?)/g)].map((m) => `${(m[1] ?? m[2]).replace(",", ".")} GB`),
    ...[...s.matchAll(/(\d+(?:[.,]\d+)?)\s*(?:MB|Mo)|(?:MB|Mo)\s*(\d+(?:[.,]\d+)?)/g)].map((m) => `${(m[1] ?? m[2]).replace(",", ".")} MB`),
  ].sort();

describe("system requirements, in every language", () => {
  const en = new Map(leaves(REQUIREMENTS.en));

  it("states the floors that were measured and read from the shipped programs", () => {
    expect(REQUIREMENTS.en.rows.memory.slice(1)).toEqual(["8 GB", "16 GB"]);
    expect(REQUIREMENTS.en.os.mac.useful).toContain("10.15");
    expect(REQUIREMENTS.en.os.mac.useful).toContain("macOS 11");
    expect(REQUIREMENTS.en.os.mac.note).toContain("10.13");
    expect(REQUIREMENTS.en.os.linux.useful).toContain("glibc 2.35");
    expect(REQUIREMENTS.en.os.windows.useful).toContain("Windows 10");
    // What has not been tried is said, not hidden.
    expect(REQUIREMENTS.en.os.windows.note).toContain("nobody has run it");
    expect(REQUIREMENTS.en.measured).toContain("no sound card");
  });

  for (const lang of LANGS.filter((l) => l !== "en")) {
    it(`${lang}: the same figures as English, every phrase there`, () => {
      const here = new Map(leaves(REQUIREMENTS[lang]));
      expect([...here.keys()].sort()).toEqual([...en.keys()].sort());
      for (const [path, english] of en) {
        expect(figures(here.get(path)!), `${lang} ${path}`).toEqual(figures(english));
      }
    });
  }
});

describe("llms.txt, the summary AI assistants read", () => {
  it("states the same requirements as the page, and links to every page it names", async () => {
    const { readFileSync } = await import("node:fs");
    const text = readFileSync(new URL("../public/llms.txt", import.meta.url), "utf8");
    const en = REQUIREMENTS.en;
    for (const figure of [en.rows.memory[1], en.rows.memory[2], en.rows.disk[1], "10 GB", en.rows.screen[1], en.rows.screen[2], "10.15", "macOS 11", "10.13", "glibc 2.35", "WebKitGTK 4.1", "AVX2"]) expect(text, figure).toContain(figure);
    expect(text).toContain("https://djmanzo.shop/system-requirements");
  });
});
