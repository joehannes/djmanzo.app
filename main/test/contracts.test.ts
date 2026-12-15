import { readFileSync, readdirSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { handle } from "../worker/index";
import { testEnv } from "./kv";

// What djmanzo and this site agree on lives in djmanzo's contracts/ (here
// app/contracts/, djmanzo checked out as a submodule), written there by
// djmanzo's own tests. The site keeps copies it builds from, so it builds
// without app/; these tests fail when a copy falls behind. To catch up: move
// app/ forward, then copy each file named in the failure over its copy.
const app = (p: string) => new URL(`../app/contracts/${p}`, import.meta.url);
const here = (p: string) => new URL(`../${p}`, import.meta.url);
const bytes = (u: URL) => readFileSync(u);

describe("the site's copies are djmanzo's contracts", () => {
  it("sells the editions dj_core::edition defines", () => {
    expect(bytes(here("shared/editions.json")).equals(bytes(app("editions.json")))).toBe(true);
  });

  it("checks packs by djmanzo's rules", () => {
    expect(bytes(here("shared/packrules.json")).equals(bytes(app("packrules.json")))).toBe(true);
  });

  it("signs licences with the key djmanzo's releases check, as the service they name", () => {
    expect(bytes(here("shared/licence.json")).equals(bytes(app("licence.json")))).toBe(true);
    // What the Worker's settings say a release is built with: the same.
    const contract = JSON.parse(bytes(app("licence.json")).toString("utf8"));
    const wrangler = bytes(here("wrangler.jsonc")).toString("utf8");
    const setting = (name: string) => wrangler.match(new RegExp(`"${name}":\\s*"([^"]*)"`))?.[1];
    expect(setting("DJMANZO_LICENCE_KEY")).toBe(contract.key);
    expect(setting("DJMANZO_LICENCE_SERVICE")).toBe(contract.service);
  });

  it("holds its pack checker to djmanzo's packs and verdicts", () => {
    const theirs = readdirSync(app("packs/")).sort();
    expect(readdirSync(here("test/fixtures/packs/")).sort()).toEqual(theirs);
    for (const name of theirs) {
      expect(bytes(here(`test/fixtures/packs/${name}`)).equals(bytes(app(`packs/${name}`))), name).toBe(true);
    }
  });
});

describe("the public key says whether djmanzo believes it", () => {
  const exec = { waitUntil: () => {}, passThroughOnException: () => {} } as unknown as ExecutionContext;
  it("is false for the development key, which no release believes", async () => {
    const res = await handle(new Request("https://djmanzo.test/api/licence/public-key"), testEnv(), exec);
    const answer = (await res.json()) as { standard: string; development: boolean; djmanzo: boolean };
    expect(answer.development).toBe(true);
    expect(answer.standard).not.toBe(JSON.parse(bytes(here("shared/licence.json")).toString("utf8")).key);
    expect(answer.djmanzo).toBe(false);
  });
});
