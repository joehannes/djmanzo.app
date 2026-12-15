import { describe, expect, it } from "vitest";
import { TARGETS, shareUrl } from "../src/v4/share";

describe("sharing from a phone", () => {
  const text = "Neighbours: you've been warned & have a great night! 🪩";
  const url = shareUrl("https://example.test");
  const subject = "djmanzo — DJ and karaoke software";

  it("lands on the downloads, WhatsApp first", () => {
    expect(url).toBe("https://example.test/#download");
    expect(TARGETS[0].id).toBe("whatsapp");
    expect(new Set(TARGETS.map((x) => x.id)).size).toBe(TARGETS.length);
  });

  it("puts the link in every address, and the message wherever the network takes one, whole", () => {
    for (const x of TARGETS) {
      const href = x.href(text, url, subject);
      const all = decodeURIComponent(href.replace(/\+/g, " "));
      expect(all, x.id).toContain(url);
      if (!["facebook", "linkedin", "reddit"].includes(x.id)) expect(all, x.id).toContain(text);
      // Nothing unencoded that would cut the query short.
      expect(href.split("?").slice(1).join("?"), x.id).not.toMatch(/[ #]/);
    }
  });
});
