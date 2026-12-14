import { describe, expect, it } from "vitest";
import { countryName, languageName, pageName, pressLabel, sourceName, whoName } from "./labels";

describe("names a person reads for the statistics' machine names", () => {
  it("says what each button press was", () => {
    expect(pressLabel("download:windows")).toBe("Download for Windows");
    expect(pressLabel("download:mac")).toBe("Download for macOS");
    expect(pressLabel("download:linux")).toBe("Download for Linux");
    expect(pressLabel("download:menu")).toBe("Download menu");
    expect(pressLabel("checkout:card")).toBe("Checkout by card");
    expect(pressLabel("checkout:paypal")).toBe("Checkout with PayPal");
    expect(pressLabel("signin:github")).toBe("Sign in with GitHub");
    expect(pressLabel("edition:pro")).toBe("Chose the Pro edition");
    expect(pressLabel("plan:perpetual")).toBe("Chose lifetime");
    expect(pressLabel("plan:yearly")).toBe("Chose yearly");
    expect(pressLabel("trial")).toBe("Pressed “Try free”");
    expect(pressLabel("look:neon")).toBe("Switched the look to Neon");
    expect(pressLabel("language:de")).toBe("Switched the language to German");
    expect(pressLabel("deck:play")).toBe("Played the deck");
    expect(pressLabel("deck part:x")).toBe("Deck part x");
    expect(pressLabel("pad:x")).toBe("Booth pad x");
    expect(pressLabel("night:x")).toBe("Night x");
    expect(pressLabel("assistant:open")).toBe("Opened the assistant");
    expect(pressLabel("out:youtube.com")).toBe("Followed a link to youtube.com");
    expect(pressLabel(null)).toBe("Other presses");
    // Anything else is said as it was kept.
    expect(pressLabel("mystery:thing")).toBe("mystery:thing");
    expect(pressLabel("plain")).toBe("plain");
  });

  it("names sites, pages, countries, languages and the folded rest", () => {
    expect(sourceName("")).toBe("Direct or unknown");
    expect(sourceName(null)).toBe("Other sites (under 3 visits each)");
    expect(sourceName("youtube.com")).toBe("youtube.com");
    expect(pageName(null)).toBe("Other pages (under 3 visits each)");
    expect(pageName("/pricing")).toBe("/pricing");
    expect(pageName("/")).toBe("/ (home page)");
    expect(countryName("AT")).toBe("Austria");
    expect(languageName("de")).toBe("German");
    expect(whoName("country", "")).toBe("Not said");
    expect(whoName("device", "phone")).toBe("Phone");
    expect(whoName("look", null)).toBe("Other (under 3 visits each)");
  });
});
