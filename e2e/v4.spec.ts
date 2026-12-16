/**
 * The site, its fourth version (at /, previewed at /v4/ until 20 October), in a browser: the look that
 * follows where the visitor is, and stays theirs to change; the deck and its
 * stems; the tour in the visitor's theme; the hardware search; the shop from
 * the finder to a started trial; the marketplace and forum kept on the page;
 * the assistant's scripted answers; a phone; less motion. Nothing here can
 * say whether it sounds right — only that what should play is told to.
 */
import { devices, expect as plainExpect, test, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";

const expect = plainExpect.configure({ timeout: 15_000 });

/** The deck's recorded loops, as the site ships them. */
const LOOP_INDEX = JSON.parse(readFileSync("src/v4/loops/index.json", "utf8")) as Record<string, { bpm: number; camelot: string }>;

function errors(page: Page): string[] {
  const out: string[] = [];
  page.on("pageerror", (e) => out.push(e.message));
  return out;
}

/**
 * Into Backstage with the crew's token, which signs in as the "Owner" account. The page itself offers
 * no way in to anyone not on its list, so the token is given the way a person with it would: to the Worker.
 */
async function intoBackstage(page: Page) {
  expect((await page.request.post("/api/auth/owner", { data: { token: "crew-secret" } })).status()).toBe(200);
  await page.goto("/backstage");
  await expect(page.locator("[data-backstage] .backstage-nav")).toBeVisible();
}

/** What anyone not on Backstage's list sees at its address: a page that is not there, and nothing of Backstage. */
async function notHere(page: Page) {
  await expect(page.locator("[data-not-here] h1")).toHaveText("Not here");
  await expect(page.locator("[data-backstage]")).toHaveCount(0);
  await expect(page.locator("[data-crew-password]")).toHaveCount(0);
}

test.beforeEach(async ({ page }) => {
  // A first visit each test; a reload within one keeps what was chosen.
  await page.addInitScript(() => {
    if (sessionStorage.getItem("fresh")) return;
    sessionStorage.setItem("fresh", "1");
    localStorage.removeItem("djmanzo.v4.skin");
  });
});

const skinOf = (page: Page) => page.locator("html").getAttribute("data-skin");

/** The hero's grooves sit in a picker that opens from the track's name: open it, if it is not open already. */
async function grooves(page: Page): Promise<void> {
  if (!(await page.locator("[data-genre-picker]").isVisible())) await page.locator("[data-genre-trigger]").click();
}

test("the look follows where the visitor is, and the deck plays that place's music", async ({ page }) => {
  const errs = errors(page);
  await page.goto("/?country=DE&lang=en");
  await expect(page.locator("html")).toHaveAttribute("data-skin", "club");
  await expect(page.locator("[data-hero-photo]")).toHaveAttribute("style", /club-hero\.webp/);
  await grooves(page);
  await expect(page.locator("[data-groove=techno]")).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator("[data-look]")).toContainText("Club · Europe · Germany");

  await page.goto("/?country=DO");
  await expect(page.locator("html")).toHaveAttribute("data-skin", "tropical");
  // A Dominican visitor hears merengue first, and sees the app in its Caribbean theme.
  await grooves(page);
  await expect(page.locator("[data-groove=merengue]")).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator("[data-tab=perform]")).toHaveAttribute("aria-selected", "true");
  await expect(page.locator("#tour-panel img[data-shot]")).toHaveAttribute("data-shot", "Caribbean");
  // The page is in the skin's colours.
  expect(await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue("--accent").trim())).toBe("#ff6b3d");
  expect(errs).toEqual([]);
});

test("the visitor can change the look, it stays, and the waveforms follow it", async ({ page }) => {
  const errs = errors(page);
  await page.goto("/?country=DE&lang=en");
  await expect(page.locator("html")).toHaveAttribute("data-skin", "club");
  await page.locator("#stems").scrollIntoViewIfNeeded();
  await expect(page.locator("canvas[data-wave=lanes]")).toHaveAttribute("data-colours", "#38e1c6 #7b61ff #2563ff #e6fbff");
  await page.click("[data-skin-picker]");
  await page.click("[data-skin=neon]");
  await expect(page.locator("html")).toHaveAttribute("data-skin", "neon");
  await expect(page.locator("canvas[data-wave=lanes]")).toHaveAttribute("data-colours", "#ff4fd8 #4fd2ff #7c3aed #f7e8ff");
  await expect(page.locator("canvas[data-wave=bands]")).toHaveAttribute("data-colours", "#4fd2ff #ff4fd8 #f7e8ff");
  // A new look brings its own music: the first of its grooves, not the club's techno.
  await page.locator("#top").scrollIntoViewIfNeeded();
  await grooves(page);
  await expect(page.locator("[data-groove]").first()).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator("[data-groove=techno]")).not.toHaveAttribute("aria-pressed", "true");

  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-skin", "neon");
  await page.click("[data-skin-picker]");
  await page.getByRole("button", { name: "Follow my location again" }).click();
  await expect(page.locator("html")).toHaveAttribute("data-skin", "club");
  expect(errs).toEqual([]);
});

test("the deck plays, changes groove in time, and its stems switch one by one", async ({ page }) => {
  const errs = errors(page);
  await page.goto("/?country=US");
  await expect(page.locator("[data-wave=bands]")).toHaveAttribute("data-renderer", /webgl2|2d/);
  await page.click("[data-play]");
  await expect(page.locator("[data-play]")).toHaveAttribute("aria-label", "Stop the deck");
  await expect(page.locator("[data-bpm]")).toHaveText(LOOP_INDEX.hiphop.bpm.toFixed(1));
  await grooves(page);
  await page.click("[data-groove=house]");
  // The recorded loop's own tempo, as it was made, not the middle of house's range.
  await expect(page.locator("[data-bpm]")).toHaveText(LOOP_INDEX.house.bpm.toFixed(1));
  await expect(page.locator("[data-play]")).toHaveAttribute("aria-label", "Stop the deck");

  await page.locator("#stems").scrollIntoViewIfNeeded();
  await page.click("[data-stem=drums]");
  await expect(page.locator("[data-stem=drums]")).toHaveAttribute("aria-pressed", "false");
  await expect(page.locator("[data-stems]")).toContainText("2 of 3 parts on");
  await page.click("[data-stem=drums]");
  await expect(page.locator("[data-stems]")).toContainText("3 of 3 parts on");
  await page.locator("#top").scrollIntoViewIfNeeded();
  await page.click("[data-play]");
  await expect(page.locator("[data-play]")).toHaveAttribute("aria-label", "Play the deck");
  expect(errs).toEqual([]);
});

test("the tour and the hardware search", async ({ page }) => {
  const errs = errors(page);
  await page.goto("/?country=DE&lang=en");
  await page.locator("#tour").scrollIntoViewIfNeeded();
  await page.click("[data-tab=karaoke]");
  await expect(page.locator("[data-tab=karaoke]")).toHaveAttribute("aria-selected", "true");
  await expect(page.locator("#tour-panel [data-fact=k-rotation]")).toBeVisible();
  await page.keyboard.press("ArrowRight");
  await expect(page.locator("[data-tab=practice]")).toHaveAttribute("aria-selected", "true");

  await page.locator("#hardware").scrollIntoViewIfNeeded();
  await page.fill("[data-hw-search]", "pioneer 400");
  await expect(page.locator("[data-device]")).toHaveCount(1);
  await expect(page.locator("[data-device]")).toContainText("Mapping ships");
  await page.fill("[data-hw-search]", "kontrol");
  await expect(page.locator("[data-device]")).toContainText("Planned");
  await page.fill("[data-hw-search]", "nothing like this");
  await expect(page.locator("#hardware")).toContainText("Not in the list");
  expect(errs).toEqual([]);
});

test("the shop: the finder, the plans, a live quote, and a trial started", async ({ page }) => {
  const errs = errors(page);
  await page.goto("/pricing?country=US");
  await expect(page.locator("[data-edition=pro] [data-price]")).toHaveText("$119");
  await page.click("[data-plan=monthly]");
  await expect(page.locator("[data-edition=pro] [data-price]")).not.toHaveText("$119");
  // For a lifetime: twice the price, said what it adds, and gone again with buying once.
  await page.click("[data-plan=lifetime]");
  await expect(page.locator("[data-edition=pro] [data-price]")).toHaveText("$238");
  await expect(page.locator("[data-lifetime-about]")).toContainText("every version");
  await page.click("[data-plan=perpetual]");
  await expect(page.locator("[data-lifetime-about]")).toHaveCount(0);
  await page.click("[data-finder=karaoke]");
  await expect(page.locator("[data-edition=karaoke]")).toHaveClass(/chosen/);
  await expect(page.locator("[data-total]")).toHaveText("$55");
  await expect(page.locator("[data-edition=hobbyist] [data-price]")).toHaveText("Free");

  // A visitor from a lower-priced country sees their own price.
  await page.selectOption("[data-country]", "DO");
  await expect(page.locator("[data-total]")).not.toHaveText("$55");

  await page.getByPlaceholder("Your DJ name").fill("Test DJ");
  await page.getByRole("button", { name: "Sign in for the demo" }).click();
  await page.click("[data-trial]");
  await expect(page.locator("[data-done]")).toContainText("It's yours.");
  await expect(page.locator("[data-done]")).toContainText("free for seven days");
  expect(errs).toEqual([]);
});

test("the marketplace and forum are the working ones, and their links stay on this page", async ({ page }) => {
  const errs = errors(page);
  await page.goto("/talkback");
  await expect(page.locator("[data-forum]")).toContainText("Mixing and transitions");
  await page.locator("[data-community=mixing]").click();
  await expect(page).toHaveURL(/\/talkback\/c\/mixing$/);
  await expect(page.locator("[data-forum] [data-community=mixing]")).toHaveClass(/on/);

  await page.goto("/outboard");
  await expect(page.locator("[data-market]")).toContainText("Everything");
  await expect(page.locator("[data-market]")).toContainText("/api/outboard/packs.json");
  expect(errs).toEqual([]);
});

test("the assistant answers its own questions from the facts, in the visitor's language, and only a question in the visitor's words goes to the AI", async ({ page }) => {
  const errs = errors(page);
  const sent: { turns: { text: string }[]; context: { lang?: string } }[] = [];
  await page.route("**/api/guide", async (r) => {
    if (r.request().method() !== "POST") return r.fulfill({ json: { on: true } });
    sent.push(r.request().postDataJSON());
    return r.fulfill({ json: { say: "Antwort der KI.", options: [], actions: [] } });
  });
  await page.goto("/?country=DE&lang=en");
  await page.click("[data-ask]");
  await expect(page.locator("[data-assistant]")).toContainText("djmanzo's assistant");
  await page.getByRole("button", { name: "Is it free?" }).click();
  await expect(page.locator("[data-assistant]")).toContainText("The Hobbyist edition is, for ever");
  await page.locator("[data-assistant] [data-act=start_trial]").click();
  await expect(page).toHaveURL(/\/pricing$/);
  // In German: the offered questions are German, answered at once, and the AI is never asked.
  await page.goto("/?country=DE&lang=de");
  await page.click("[data-ask]");
  await page.locator("[data-ask-canned=controller]").click();
  await expect(page.locator("[data-assistant] [data-canned=controller][data-line=guide]")).toContainText("Ehrlich gesagt: Keins wurde bisher am echten Gerät gespielt.");
  await expect(page.locator("[data-ask-canned=controller]")).toHaveCount(0);
  expect(sent).toHaveLength(0);
  // A question in the visitor's own words goes to the AI, told the language they read the site in.
  await page.getByRole("textbox", { name: "Deine Frage" }).fill("Kann ich damit auf einer Hochzeit auflegen?");
  await page.getByRole("button", { name: "Senden" }).click();
  await expect(page.locator("[data-assistant]")).toContainText("Antwort der KI.");
  expect(sent).toHaveLength(1);
  expect(sent[0].context.lang).toBe("de");
  expect(sent[0].turns.at(-1)?.text).toBe("Kann ich damit auf einer Hochzeit auflegen?");
  expect(errs).toEqual([]);
});

test("the assistant without the AI answers the visitor's own words from the facts, nearest questions first, and points the way in when it has nothing", async ({ page }) => {
  const errs = errors(page);
  let posts = 0;
  let on = false;
  await page.route("**/api/guide", async (r) => {
    if (r.request().method() !== "POST") return r.fulfill({ json: { on } });
    posts++;
    return r.fulfill({ json: { fallback: "limit" } });
  });
  // On the pricing page, the questions about the editions and the price come first.
  await page.goto("/pricing?country=ES&lang=es");
  await page.click("[data-ask]");
  await expect(page.locator("[data-ask-canned]").first()).toHaveAttribute("data-ask-canned", "edition");
  const box = page.locator("[data-assistant] input");
  // The AI off: the closest question's answer, at once, and the server never asked.
  await box.fill("¿funciona con mi controladora Pioneer?");
  await box.press("Enter");
  const answer = page.locator("[data-assistant] [data-line=guide][data-about=controller]");
  await expect(answer).toContainText("Lo más cercano que tengo");
  await expect(answer).toContainText("ninguno se ha tocado aún");
  await expect(answer.locator("[data-act]")).toHaveCount(1);
  expect(posts).toBe(0);
  // Words about none of them: said so, and the seven questions offered.
  await box.fill("xyzzy");
  await box.press("Enter");
  await expect(page.locator("[data-assistant]")).toContainText("Eso no puedo responderlo solo con los hechos");
  await page.locator("[data-assistant] [data-act=go_to]").last().click();
  await expect(page).toHaveURL(/\/journey$/);
  // The AI on, but its day spent: the same answer from the facts, the reason said first.
  on = true;
  await page.goto("/?country=US&lang=en");
  await page.click("[data-ask]");
  await page.locator("[data-assistant] input").fill("Which edition do I need for weddings?");
  await page.locator("[data-assistant] input").press("Enter");
  const spent = page.locator("[data-assistant] [data-line=guide][data-about=edition]");
  await expect(spent).toContainText("Today's free AI is used up.");
  await expect(spent.locator("[data-act]")).toHaveCount(2);
  expect(posts).toBe(1);
  expect(errs).toEqual([]);
});

test("the assistant opens with ?, and on a phone it steps aside after taking the visitor somewhere", async ({ page }) => {
  const errs = errors(page);
  await page.route("**/api/guide", (r) => r.fulfill({ json: { on: false } }));
  await page.goto("/?country=US&lang=en");
  await page.keyboard.press("Shift+?");
  await expect(page.locator("[data-assistant]")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.locator("[data-assistant]")).toHaveCount(0);
  // Typed into a field, "?" is a question mark.
  await page.locator("[data-ask]").click();
  await page.locator("[data-assistant] input").fill("is it free?");
  await expect(page.locator("[data-assistant] input")).toHaveValue("is it free?");
  await page.keyboard.press("Escape");
  // A phone: an answer's button closes the panel, and the place it names is in view.
  await page.setViewportSize({ width: 390, height: 844 });
  await page.locator("[data-ask]").click();
  await page.locator("[data-ask-canned=karaoke]").click();
  await page.locator("[data-assistant] [data-canned=karaoke][data-line=guide] [data-act]").first().click();
  await expect(page.locator("[data-assistant]")).toHaveCount(0);
  await expect(page.locator("#karaoke")).toBeInViewport();
  expect(errs).toEqual([]);
});

test("on a phone the welcome folds, so the Download key is on the first screen, and More unfolds it", async ({ page }) => {
  const errs = errors(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/?country=US&lang=en");
  const lead = page.locator("#hero-lead");
  const more = page.locator("[data-hero-more]");
  await expect(more).toBeVisible();
  await expect(more).toHaveAttribute("aria-expanded", "false");
  await page.waitForTimeout(1600);
  const folded = (await lead.boundingBox())!.height;
  const key = (await page.locator("#get").boundingBox())!;
  expect(key.y + key.height).toBeLessThan(844);
  await more.click();
  await expect(more).toHaveAttribute("aria-expanded", "true");
  expect((await lead.boundingBox())!.height).toBeGreaterThan(folded * 1.5);
  // A wide screen has room for it all: nothing to unfold.
  await page.setViewportSize({ width: 1400, height: 900 });
  await expect(more).toBeHidden();
  expect(errs).toEqual([]);
});

test("every feature: a status filter a thumb can press, and a search that finds nothing offers to clear it or to ask the assistant", async ({ page }) => {
  const errs = errors(page);
  await page.route("**/api/guide", (r) => (r.request().method() === "POST" ? r.fulfill({ json: { fallback: "off" } }) : r.fulfill({ json: { on: false } })));
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/features?country=DE&lang=de");
  for (const s of ["all", "shipped", "part", "planned"]) expect((await page.locator(`[data-status-filter=${s}]`).boundingBox())!.height, s).toBeGreaterThanOrEqual(36);
  await expect(page.locator("[data-status-filter=all]")).toContainText(/\d+/);
  const search = page.locator("[data-feature-search]");
  await search.fill("xyzzy");
  await expect(page.locator("[data-feature-none]")).toBeVisible();
  // Handed to the assistant: it opens with the words asked, and answers.
  await page.locator("[data-feature-ask]").click();
  await expect(page.locator("[data-assistant] [data-line=visitor]").last()).toHaveText("xyzzy");
  await expect(page.locator("[data-assistant] [data-line=guide]").last()).toContainText("Das kann ich aus den Fakten allein nicht beantworten");
  await page.keyboard.press("Escape");
  // Or every feature again.
  await page.locator("[data-feature-clear]").click();
  await expect(search).toHaveValue("");
  expect(await page.locator("section.area").count()).toBeGreaterThan(5);
  expect(errs).toEqual([]);
});

test("on a phone nothing goes sideways, and the menu opens", async ({ page }) => {
  const errs = errors(page);
  await page.setViewportSize({ width: 390, height: 844 });
  for (const at of ["/?country=NG", "/pricing?country=NG", "/outboard", "/talkback"]) {
    await page.goto(at);
    await page.waitForLoadState("networkidle");
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), at).toBeLessThanOrEqual(0);
  }
  await page.goto("/");
  await page.getByRole("button", { name: "Menu" }).click();
  await expect(page.getByRole("navigation", { name: "Site", exact: true }).getByRole("link", { name: "Pricing" })).toBeVisible();
  expect(errs).toEqual([]);
});

test("system requirements: both tiers for the computer and for each system, linked from every download, in the visitor's language, and on a phone", async ({ page }) => {
  const errs = errors(page);
  await page.goto("/?country=DE");
  const req = page.locator("#requirements");
  await expect(req.locator("[data-requirements] tbody tr")).toHaveCount(6);
  await expect(req.locator('[data-row="memory"] td')).toHaveText(["8 GB", "16 GB"]);
  await expect(req.locator("[data-system]")).toHaveCount(3);
  await expect(req.locator('[data-system="linux"]')).toContainText("glibc 2.35");
  // Every system's downloads point here, and the link lands on the section.
  await expect(page.locator("#download [data-requirements-link]")).toHaveCount(3);
  await page.locator('#download [data-os="linux"] [data-requirements-link]').click();
  await expect(page).toHaveURL(/#requirements$/);
  await expect(req.locator("#req-title")).toBeInViewport();
  // In a language carried in the page, and in one that comes as a pack.
  await page.goto("/?country=DE&lang=de");
  await expect(page.locator("#requirements .eyebrow")).toHaveText("Systemanforderungen");
  await page.goto("/?country=DE&lang=he");
  await expect(page.locator("#requirements .eyebrow")).toHaveText("דרישות מערכת");
  // Its own address, the one search engines are given, opens on it; every page's footer links there.
  await page.goto("/system-requirements");
  await expect(req.locator("#req-title")).toBeInViewport();
  await expect(page.locator("footer [data-requirements-page]")).toHaveAttribute("href", "/system-requirements");
  // On a phone the table is one card per line, and nothing goes sideways.
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/?country=DE");
  await req.scrollIntoViewIfNeeded();
  await expect(req.locator("[data-requirements] thead")).toBeHidden();
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  expect(errs).toEqual([]);
});

test("with less motion asked for, nothing is left hidden", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/?country=DE");
  await page.locator("#faq").scrollIntoViewIfNeeded();
  const hidden = await page.evaluate(() => [...document.querySelectorAll("[data-reveal]")].filter((el) => getComputedStyle(el).opacity === "0").length);
  expect(hidden).toBe(0);
  expect(await skinOf(page)).toBe("club");
});

test("older addresses land: the preview's, its hash pages, the retired sites and the Signal Path's stages", async ({ page }) => {
  const errs = errors(page);
  await page.goto("/v4/?country=DO#/pricing");
  await expect(page).toHaveURL(/^http:\/\/[^/]+\/pricing\?country=DO$/);
  await expect(page.locator("[data-edition=pro]")).toBeVisible();
  await page.goto("/#/market");
  await expect(page).toHaveURL(/\/outboard$/);
  await expect(page.locator("[data-market]")).toBeVisible();
  // The Signal Path is retired: its stages land on the page and section that show the same.
  await page.goto("/#/voice");
  await expect(page).toHaveURL(/\/#karaoke$/);
  await page.goto("/signal/#/amp");
  await expect(page).toHaveURL(/\/pricing$/);
  await page.goto("/shop/");
  await expect(page).toHaveURL(/\/pricing$/);
  expect(errs).toEqual([]);
});

test("the site's own pages read in the visitor's language, a language that comes as a pack included, and keep it", async ({ page }) => {
  const errs = errors(page);
  // Hebrew comes as a pack: the page is built again when it arrives, and keeps the Worker's words.
  await page.goto("/terms?lang=he");
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  await expect(page.locator("[data-read] #static h1")).toHaveText("תנאי שימוש");
  await expect(page.locator("[data-read] #static [data-applies]")).toBeVisible();
  await expect(page.locator("footer.foot a[data-legal]").first()).toHaveAttribute("href", "/imprint?lang=he");
  // A language kept from an earlier visit: the English address brings the page in that language.
  await page.evaluate(() => localStorage.setItem("djmanzo:lang", "fr"));
  await page.goto("/privacy");
  await expect(page).toHaveURL(/\/privacy\?lang=fr$/);
  await expect(page.locator("[data-read] #static h1")).toHaveText("Confidentialité");
  await page.evaluate(() => localStorage.removeItem("djmanzo:lang"));
  expect(errs).toEqual([]);
});

test("words written in Notion: the newest features with their pictures, the news above the versions, the handbook, and nothing where nothing is written", async ({ page }) => {
  const errs = errors(page);
  const asked: string[] = [];
  let written = true;
  // The Worker's reading of the owner's Notion (`/api/content`), as it serves it.
  await page.route("**/api/content?*", (r) => {
    const u = new URL(r.request().url());
    const section = u.searchParams.get("section");
    asked.push(`${section}/${u.searchParams.get("lang")}`);
    const entries = !written
      ? []
      : section === "features"
        ? [
            {
              id: "f1",
              section: "features",
              slug: "focus",
              title: "Fokus",
              summary: "Hält den Ton der anderen Fenster.",
              version: "0.99.0",
              date: "2026-12-15",
              highlight: true,
              picture: { src: "/shots/app/autopilot--club.webp", alt: "" },
              html: "<h2>Warum</h2><p>Der Raum bleibt still.</p>",
            },
          ]
        : section === "news"
          ? [{ id: "n1", section: "news", slug: "macs", title: "Jeder Mac bekommt seinen Build", summary: "Apple Silicon und Intel.", version: null, date: "2026-12-15", highlight: false, picture: null, html: "" }]
          : [];
    return r.fulfill({ json: { at: "2026-12-15T10:00:00Z", configured: true, entries } });
  });

  await page.goto("/features?lang=de");
  const card = page.locator("[data-fresh='features'] [data-fresh-entry='focus']");
  await expect(page.locator("[data-fresh='features'] h2")).toHaveText("Neu in djmanzo");
  await expect(card.locator("h3")).toHaveText("Fokus");
  await expect(card.locator(".tag")).toHaveText("v0.99.0");
  await expect(card.locator("img")).toHaveAttribute("src", "/shots/app/autopilot--club.webp");
  // The rest of the words open in place, their heading under the card's own.
  await expect(card.locator(".words")).toBeHidden();
  await card.getByText("Weiterlesen").click();
  await expect(card.locator(".words h4")).toHaveText("Warum");
  await expect(card.getByText("Weniger anzeigen")).toBeVisible();
  // Asked for in the visitor's language.
  expect(asked).toContain("features/de");
  // Every feature still follows below.
  await expect(page.locator("[data-fact]").first()).toBeVisible();

  await page.goto("/releases?lang=de");
  await expect(page.locator("[data-fresh='news'] h2")).toHaveText("Neuigkeiten");
  await expect(page.locator("[data-fresh='news'] [data-fresh-entry='macs']")).toContainText("Apple Silicon und Intel.");
  // A news item with no more words has nothing to open.
  await expect(page.locator("[data-fresh='news'] details")).toHaveCount(0);

  // The handbook, from the footer, in the site's frame: being written, it says where to read meanwhile.
  await page.locator("footer a[href='/handbook']").click();
  await expect(page).toHaveURL(/\/handbook$/);
  await expect(page.locator("[data-read] #static h1")).toHaveText("The handbook");
  await expect(page.locator("[data-read] #static a[href='/features']")).toBeVisible();

  // Nothing written: no empty band in its place.
  written = false;
  await page.goto("/features?lang=de");
  await expect(page.locator("[data-fact]").first()).toBeVisible();
  await expect(page.locator("[data-fresh]")).toHaveCount(0);
  expect(errs).toEqual([]);
});

test("a page that is only words is shown in the site's frame, and the site's own links stay in place", async ({ page }) => {
  const errs = errors(page);
  await page.goto("/terms");
  await expect(page.locator("[data-read] #static h1")).toBeVisible();
  await expect(page.getByRole("navigation", { name: "Site", exact: true })).toBeVisible();
  // From the words to the shop and back, without loading the page again.
  await page.evaluate(() => ((window as unknown as { stayed: boolean }).stayed = true));
  await page.getByRole("navigation", { name: "Site", exact: true }).getByRole("link", { name: "Pricing" }).click();
  await expect(page).toHaveURL(/\/pricing$/);
  await expect(page.locator("[data-edition=pro]")).toBeVisible();
  await page.goBack();
  await expect(page).toHaveURL(/\/terms$/);
  expect(await page.evaluate(() => (window as unknown as { stayed?: boolean }).stayed)).toBe(true);
  expect(errs).toEqual([]);
});

test("signing in stays on this site, and every page knows who is signed in", async ({ page }) => {
  const errs = errors(page);
  const visited: string[] = [];
  page.on("framenavigated", (f) => {
    if (f === page.mainFrame()) visited.push(new URL(f.url()).pathname);
  });
  await page.goto("/features");
  await page.locator("[data-account-link]").click();
  await expect(page).toHaveURL(/\/account$/);
  await page.getByPlaceholder("Your DJ name").fill("Night Owl");
  await page.getByRole("button", { name: "Sign in for the demo" }).click();
  await expect(page.locator("[data-account-link]")).toHaveAttribute("aria-label", /Night Owl/);

  // Every page, loaded afresh, knows.
  for (const path of ["/", "/pricing", "/outboard", "/talkback", "/wishes"]) {
    await page.goto(path);
    await expect(page.locator("[data-account-link]"), path).toHaveAttribute("data-account-name", "Night Owl");
  }
  // Back from a provider: the page it left from says so, and the address is clean again.
  await page.goto("/pricing?signedin=github");
  await expect(page.getByText(/signed in with GitHub/i)).toBeVisible();
  await expect(page).toHaveURL(/\/pricing$/);
  expect(visited.filter((p) => p.startsWith("/island"))).toEqual([]);
  expect(errs).toEqual([]);
});

test("signed in with a very long name, the bar still fits the screen: the avatar alone, the name in its label", async ({ page }) => {
  const name = "DJ Maximiliano Alessandro de la Cruz Bartholomew-Featherstonehaugh the Third";
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/account");
  await page.getByPlaceholder("Your DJ name").fill(name);
  await page.getByRole("button", { name: "Sign in for the demo" }).click();
  const link = page.locator("[data-account-link]");
  // The server keeps a name to 48 characters; the label carries what it kept.
  await expect(link).toHaveAttribute("aria-label", new RegExp(name.slice(0, 40)));
  await expect(link).not.toContainText("Maximiliano");
  for (const width of [1600, 1366, 1280, 1200, 1100, 1081, 900, 640, 390, 360]) {
    await page.setViewportSize({ width, height: 800 });
    await page.goto("/pricing");
    await expect(link).toBeVisible();
    // Every visible thing in the bar ends inside the screen: a button cut off at the edge counts as not fitting.
    const past = await page.evaluate(() =>
      [...document.querySelectorAll("header.bar .inner > * , header.bar .right > *")]
        .filter((e) => (e as HTMLElement).offsetParent !== null && getComputedStyle(e).position !== "fixed")
        .map((e) => ({ what: (e.textContent ?? "").trim().slice(0, 24) || e.className, right: Math.ceil(e.getBoundingClientRect().right) }))
        .filter((e) => e.right > innerWidth),
    );
    expect(past, `${width}px: the bar fits`).toEqual([]);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), `${width}px: nothing goes sideways`).toBeLessThanOrEqual(0);
  }
});

test("a panel's screenshot opens close up, every spot on it, and the whole window is a press away", async ({ page }) => {
  const errs = errors(page);
  await page.goto("/?country=DE");
  const shot = page.locator("[data-shot-frame=mykeys]").first();
  await shot.scrollIntoViewIfNeeded();
  await expect(shot.locator("[data-focus]")).toHaveAttribute("data-focus", "close");
  await expect(shot.locator("[data-spot]")).toHaveCount(5);
  // Close up, the picture is drawn larger than the frame it is in.
  const frame = await shot.locator("[data-focus]").boundingBox();
  const img = await shot.locator("img").boundingBox();
  expect(img!.width).toBeGreaterThan(frame!.width * 2);
  await shot.locator("[data-whole]").click();
  await expect(shot.locator("[data-focus]")).toHaveAttribute("data-focus", "whole");
  expect(Math.round((await shot.locator("img").boundingBox())!.width)).toBe(Math.round((await shot.locator("[data-focus]").boundingBox())!.width));
  expect(errs).toEqual([]);
});

test("the visitor's own country is welcomed in its words and colours, and a country not listed sees its region alone", async ({ page }) => {
  const errs = errors(page);
  await page.goto("/?country=DO");
  const local = page.locator("[data-local]");
  await expect(local).toHaveAttribute("data-local", "DO");
  await expect(local).toContainText("¡Bienvenido!");
  // In the language read there, which is the page's too.
  await expect(local).toContainText("República Dominicana");
  await expect(local).toContainText("merengue");
  expect(await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue("--flag"))).toContain("linear-gradient");
  await page.goto("/?country=DE");
  await expect(page.locator("[data-local]")).toContainText("Willkommen!");
  await page.goto("/?country=IS");
  await expect(page.locator("[data-local]")).toHaveCount(0);
  expect(errs).toEqual([]);
});

test("the language is the one read where the visitor is, the flag picks another, and the choice stays", async ({ page }) => {
  const errs = errors(page);
  // A visitor from Germany reads German, though the browser asks for English.
  await page.goto("/?country=DE");
  await expect(page.locator("html")).toHaveAttribute("lang", "de");
  await expect(page.locator("[data-lang-picker]")).toHaveAttribute("data-lang-picker", "de");
  await expect(page.locator("#hero-title")).toContainText("Gebaut für lange Blends.");
  await expect(page.locator("[data-welcome]")).toHaveAttribute("data-welcome", "club.de");
  await expect(page.getByRole("navigation", { name: "Website", exact: true }).getByRole("link", { name: "Preise" })).toBeVisible();
  await expect(page.locator("#get .go")).toContainText("Download für");
  // Another look, the same language: the welcome is that scene's.
  await page.locator("[data-skin-picker]").click();
  await page.locator("[data-skin=tropical]").click();
  await expect(page.locator("#hero-title")).toContainText("Salsa, Bachata, Reggaeton.");
  // The picker: the region's languages and English first, then every other the site speaks.
  await page.locator("[data-lang-picker]").click();
  await expect(page.locator(".langmenu > [data-lang]")).toHaveText(["Deutsch", "English"]);
  expect(await page.locator("[data-lang-rest] [data-lang]").count()).toBeGreaterThan(5);
  await page.locator("[data-lang=en]").click();
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
  await expect(page.locator("#hero-title")).toContainText("The colmado, the wedding, the club.");
  // Kept in this browser, over where the visitor is; an address that names a language wins.
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
  await page.goto("/?lang=ja");
  await expect(page.locator("html")).toHaveAttribute("lang", "ja");
  await expect(page.locator("footer")).toContainText("利用規約");
  expect(errs).toEqual([]);
});

test("a language that comes as a pack: fetched for a visitor from where it is read, and Hebrew right to left without widening the page", async ({ page }) => {
  const errs = errors(page);
  const packs: string[] = [];
  page.on("request", (r) => /\/assets\/(zh|he)-[^/]*\.js$/.test(r.url()) && packs.push(r.url()));
  await page.goto("/?country=CN");
  await expect(page.locator("html")).toHaveAttribute("lang", "zh-CN");
  await expect(page.locator("html")).toHaveAttribute("dir", "ltr");
  await expect(page.locator("#hero-title")).toContainText("小场子，大声音。");
  await expect(page.getByRole("navigation", { name: "网站", exact: true }).getByRole("link", { name: "价格" })).toBeVisible();
  expect(packs.some((u) => /\/zh-/.test(u))).toBe(true);
  expect(packs.some((u) => /\/he-/.test(u))).toBe(false);
  // What the pack does not cover yet reads in English, and the picker says so.
  await page.locator("[data-lang-picker]").click();
  await expect(page.locator(".langmenu > [data-lang]")).toHaveText(["简体中文", "English"]);
  await expect(page.locator(".langmenu .about")).toContainText("英文");
  await page.goto("/?country=IL");
  await expect(page.locator("html")).toHaveAttribute("lang", "he");
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  await expect(page.locator("#hero-title")).toContainText("מהזפה ועד הגג.");
  // The bar starts on the right, and nothing hangs off either side.
  const brand = await page.locator("header .brand").boundingBox();
  expect(brand!.x).toBeGreaterThan(page.viewportSize()!.width / 2);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  // On a phone too, with the language menu open.
  await page.setViewportSize({ width: 390, height: 844 });
  await page.locator("[data-lang-picker]").click();
  const menu = await page.locator(".langmenu").boundingBox();
  expect(menu!.x).toBeGreaterThanOrEqual(0);
  expect(menu!.x + menu!.width).toBeLessThanOrEqual(390);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  expect(errs).toEqual([]);
});

test("every feature, the home page's sections and the status line follow the language, and English comes straight back", async ({ page }) => {
  const errs = errors(page);
  await page.goto("/?lang=de");
  await expect(page.locator("#hl-title")).toHaveText("Warum DJs und Karaoke-Gastgeber zweimal hinschauen");
  await expect(page.locator("#stems-title")).not.toContainText("Take any record apart");
  await expect(page.locator("footer")).toContainText("djmanzo ist in der Beta");
  await expect(page.locator("#keys-title")).toHaveText("Tasten, die sich wie Wörter lesen.");
  await expect(page.locator("#karaoke-title")).toContainText("Ein ganzer Karaoke-Abend");
  await expect(page.locator("#hw-title")).toHaveText("Schließ an, was du hast.");
  await expect(page.locator("#faq-title")).toHaveText("Klare Antworten.");
  await expect(page.locator("#faq")).toContainText("Läuft es wirklich unter Linux?");
  await page.goto("/?lang=ja");
  await expect(page.locator("#live-title")).toHaveText("お金のかからないマーケットプレイス。脱線しないフォーラム。");
  await expect(page.locator("#keys [data-whichkey]")).toHaveAttribute("aria-label", "キーを試す：Space を押してから文字を");
  await page.goto("/features?lang=ja");
  await expect(page.locator("#h-mixing")).toHaveText("ミックス");
  await expect(page.locator("[data-fact=decks] h3")).toHaveText("2 台のデッキとミキサー");
  await expect(page.locator("[data-fact=gig] .waits")).toHaveText("観客のいる一夜と、そこで見つかったことの記録。");
  await expect(page.locator("[data-fact=dvs] .caveat")).toHaveText("プレスしたレコードではまだ試していません。");
  await page.locator("[data-lang-picker]").click();
  await page.locator("[data-lang=en]").click();
  await expect(page.locator("[data-fact=decks] h3")).toHaveText("Two decks and the mixer");
  await expect(page.locator("#h-mixing")).toHaveText("Mixing");
  expect(errs).toEqual([]);
});

test("release notes: every version in the visitor's language, a feature's built for every system, a patch carried by the next build", async ({ page }) => {
  const errs = errors(page);
  const lines = (s: string) => Object.fromEntries(["en", "es", "pt", "de", "fr", "it", "ja"].map((l) => [l, [`${s} (${l})`]]));
  const titles = (s: string) => Object.fromEntries(["en", "es", "pt", "de", "fr", "it", "ja"].map((l) => [l, `${s} (${l})`]));
  // djmanzo's notes, as /api/release-notes serves them from GitHub.
  await page.route("**/api/release-notes", (r) =>
    r.fulfill({
      json: [
        { version: "0.50.1", date: "2026-10-25", built: false, title: titles("A fix"), notes: lines("Fixed") },
        { version: "0.50.0", date: "2026-10-24", built: true, title: titles("A feature"), notes: { en: ["New"], de: ["Neu"] } },
      ],
    }),
  );
  await page.goto("/releases?lang=de#v0.50.0");
  await expect(page.locator("h1")).toHaveText("Was sich geändert hat, Version für Version");
  await expect(page.locator("[data-version]")).toHaveCount(2);
  await expect(page.locator("[data-version='0.50.1']")).toContainText("Patch · im nächsten Build");
  await expect(page.locator("[data-version='0.50.1']")).toContainText("Fixed (de)");
  await expect(page.locator("[data-version='0.50.0']")).toContainText("Gebaut für jedes System · Download");
  await expect(page.locator("[data-version='0.50.0'] li")).toHaveText(["Neu"]);
  // A language the notes lack falls back to English.
  await page.goto("/releases?lang=ja");
  await expect(page.locator("[data-version='0.50.0'] li")).toHaveText(["New"]);
  // And the footer leads there.
  await expect(page.locator("footer a[href='/releases']")).toHaveText("リリースノート");
  expect(errs).toEqual([]);
});

test("a gift bought at the shop: the voucher line and its link, kept in the account; the demo's is a rehearsal", async ({ page }) => {
  const errs = errors(page);
  await page.goto("/pricing?lang=de");
  // The demo sign-in speaks German now, as the rest of the page does.
  await page.getByPlaceholder("Dein DJ-Name").fill("Gift DJ");
  await page.getByRole("button", { name: "Für die Demo anmelden" }).click();
  await page.locator("[data-plan=perpetual]").click();
  // Only bought once: a subscription cannot be a gift.
  await page.locator("[data-plan=monthly]").click();
  await expect(page.locator("[data-gift-toggle]")).toBeDisabled();
  await page.locator("[data-plan=perpetual]").click();
  await page.locator("[data-gift-toggle]").check();
  await page.locator("[data-gift-for]").fill("lena@example.test");
  await page.locator("[data-gift-note]").fill("Alles Gute");
  await page.getByRole("button", { name: /Zahlung von .* proben/ }).click();
  await expect(page.locator("[data-gift-done]")).toContainText("Dein Geschenk ist fertig.");
  await expect(page.locator("[data-gift-rehearsal]")).toBeVisible();
  await expect(page.locator("[data-gift-line]")).toHaveValue(/^djmanzo-voucher-1\./);
  await expect(page.locator("[data-gift-link]")).toHaveValue(/\/redeem\?voucher=djmanzo-voucher-1/);
  await page.goto("/account?lang=de");
  await expect(page.locator("[data-gifts]")).toContainText("Gekaufte Geschenke");
  await expect(page.locator("[data-gifts]")).toContainText("für lena@example.test");
  expect(errs).toEqual([]);
});

test("Backstage: not there for anyone off its list; the token opens it, the list and the password are kept there, and a licence is granted", async ({ page }) => {
  const errs = errors(page);
  // A DJ with an account, to grant to.
  await page.goto("/account");
  await page.getByPlaceholder("Your DJ name").fill("Granted DJ");
  await page.getByRole("button", { name: "Sign in for the demo" }).click();
  await expect(page.locator("[data-account-link]")).toHaveAttribute("data-account-name", "Granted DJ");
  const uid = await page.evaluate(async () => ((await (await fetch("/api/me")).json()) as { user: { id: string } }).user.id);
  // Signed in, but not on the list: no way to Backstage on the account page, and its address is a page that is not there.
  await expect(page.locator("a[href='/backstage']")).toHaveCount(0);
  await page.goto("/backstage");
  await notHere(page);
  await page.context().clearCookies();
  // Nobody signed in: the same, and the old addresses lead nowhere either.
  await page.goto("/backstage");
  await notHere(page);
  await page.goto("/island/#/backstage");
  await expect(page).toHaveURL(/\/backstage$/);
  await notHere(page);
  await page.goto("/admin");
  await expect(page).toHaveURL(/\/admin$/);
  await expect(page.locator("[data-backstage]")).toHaveCount(0);
  // In with the token. Who the overview's people are: the token signed in as the "Owner" account.
  await intoBackstage(page);
  await page.locator("[data-panel=people]").click();
  await expect(page.locator("[data-people] [data-person]").first()).toBeVisible();
  await expect(page.locator("[data-people]")).toContainText("Owner: the crew's token");
  // Who may open it: the owner always, in words that do not give the address away; an address added and taken off.
  await page.locator("[data-panel=access]").click();
  const access = page.locator("[data-access]");
  await expect(access.locator("[data-access-floor]")).toContainText("The owner's GitHub account and address, always");
  const address = `e2e-${Date.now().toString(36)}@example.test`;
  await access.locator("[data-access-add]").fill(address.toUpperCase());
  await access.getByRole("button", { name: "Add" }).click();
  await expect(access.locator("[data-access-msg]")).toContainText(`Added: ${address}.`);
  await expect(access.locator(`[data-access-email="${address}"]`)).toBeVisible();
  await access.locator(`[data-access-remove="${address}"]`).click();
  await expect(access.locator("[data-access-msg]")).toContainText(`Taken off: ${address}.`);
  await expect(access.locator(`[data-access-email="${address}"]`)).toHaveCount(0);
  await page.locator("[data-panel=password]").click();
  // The local store outlives a run, so a password may be set already; the unit tests hold a fresh site to having none.
  await expect(page.locator("[data-password]")).toContainText("There is no default password.");
  await expect(page.locator("[data-password]")).toContainText(/None is set yet|One is set/);
  await page.locator("[data-pw-new]").fill("a long crew password");
  await page.locator("[data-pw-again]").fill("a long crew password");
  await page.getByRole("button", { name: /(Set|Change) the password/ }).click();
  await expect(page.locator("[data-pw-msg]")).toContainText("Saved.");
  // Out. The password alone opens nothing, and is answered as a path that is not there; the token opens it again.
  await page.context().clearCookies();
  await page.goto("/");
  const alone = await page.request.post("/api/auth/owner", { data: { token: "a long crew password" } });
  expect(alone.status()).toBe(404);
  expect(await alone.json()).toEqual({ error: "No such thing." });
  await page.goto("/backstage");
  await notHere(page);
  await intoBackstage(page);
  await page.locator("[data-panel=grant]").click();
  await page.locator("[data-grant-who]").fill(uid);
  await page.locator("[data-grant-edition]").selectOption("karaoke");
  await page.getByRole("button", { name: "Grant it" }).click();
  await expect(page.locator("[data-granted]")).toContainText("Granted: karaoke, perpetual, for good, to Granted DJ");
  expect(errs).toEqual([]);
});

test("Backstage: one gift code for a list, explained beside it before and after it is made, and typed at /redeem", async ({ page }) => {
  const errs = errors(page);
  await intoBackstage(page);
  await page.locator("[data-panel=vouchers]").click();
  const box = page.locator("[data-vouchers]");
  await box.getByRole("button", { name: "A list, one common code" }).click();
  await box.locator("[data-voucher-list]").fill("lena@example.test, 3\n*@school.test\nnot an address");
  await box.getByLabel(/Takes per entry/).fill("20");
  await box.getByText(/Can be passed on/).click();
  await expect(box.locator("[data-voucher-read]")).toContainText("1 addresses, 1 domain patterns, 23 takes in all");
  await expect(box.locator("[data-voucher-preview]")).toContainText("charged to the gifter's entry");
  const name = `E2E-${Date.now().toString(36).toUpperCase()}`;
  await box.getByLabel(/Code name/).fill(name);
  await box.getByRole("button", { name: "Make the code" }).click();
  await expect(box.locator("[data-voucher-made]")).toContainText(`How ${name} works`);
  await expect(box.locator("[data-voucher-made]")).toContainText("Passing it on is allowed");
  await box.getByPlaceholder("Find a code, a note, a campaign").fill(name);
  await box.getByRole("button", { name: "How it works" }).first().click();
  await expect(box.locator("[data-voucher-detail]")).toContainText("of 23 takes used");
  await expect(box.locator("[data-voucher-detail]")).toContainText("*@school.test");
  await page.screenshot({ path: "test-results/backstage-gift-list.png", fullPage: false });
  // Typed at the shop, in any case: the code's page, asking whoever comes to sign in.
  await page.context().clearCookies();
  await page.goto(`/redeem?code=${name.toLowerCase()}`);
  await expect(page.locator("h1")).toContainText("A gift: djmanzo Full");
  await expect(page.locator("main")).toContainText("This code is for a list of people and addresses");
  await page.screenshot({ path: "test-results/redeem-gift-list.png", fullPage: false });
  expect(errs).toEqual([]);
});

test("Outreach: free models need a free key, each person's gift is said in words, and a campaign is watched once made", async ({ page }) => {
  const errs = errors(page);
  await intoBackstage(page);
  await page.locator("[data-panel=outreach]").click();
  const box = page.locator("[data-outreach]");
  // Every writer in worker/writers.ts is offered; one without its key is shown but cannot be picked, except OpenRouter, to say where its free key is made.
  const pick = box.locator("[data-outreach-writer-pick]");
  await expect(pick.locator("option")).toHaveCount(11);
  const offered = await pick.locator("option").evaluateAll((os) => os.map((o) => [(o as HTMLOptionElement).value, (o as HTMLOptionElement).disabled] as [string, boolean]));
  expect(offered.map(([v]) => v)).toEqual(["openrouter", "claude", "gemini", "groq", "cerebras", "mistral", "openai", "deepseek", "xai", "together", "workers-ai"]);
  // No key is set in the tests: Claude and the others wait for theirs; OpenRouter and Workers AI (bound) can be picked.
  expect(Object.fromEntries(offered)).toMatchObject({ openrouter: false, claude: true, groq: true, "workers-ai": false });
  await expect(pick.locator("option[value=claude]")).toContainText("needs a key");
  await pick.selectOption("openrouter");
  await expect(box.locator("[data-outreach-key] a")).toHaveAttribute("href", "https://openrouter.ai/keys");
  await box.locator("[data-outreach-subject]").fill("A gift for the beta crew");
  await box.locator("[data-outreach-body]").fill("Hi {name},\n\nThank you for testing.\n\n{vouchers}\n\nThe crew");
  await box.getByRole("button", { name: "A code per domain" }).click();
  await box.locator("[data-outreach-most]").fill("25");
  await expect(box.locator("[data-outreach-gift-said]")).toContainText("Everyone written to at the same domain shares one code, 25 takes");
  await expect(box.locator("[data-outreach-gift-said]")).toContainText("free-mail domains get their own code");
  await box.getByRole("button", { name: "A code each" }).click();
  await box.locator("[data-outreach-most]").fill("2");
  await box.getByText("Can be passed on: a friend names").click();
  await expect(box.locator("[data-outreach-gift-said]")).toContainText("they can take 2 times, and pass on");
  await box.locator("[data-outreach-contacts]").fill("Kim Lee <kim@school.test>\njo@school.test");
  await box.locator("[data-outreach-preview] summary").click();
  await expect(box.locator("[data-outreach-preview]")).toContainText("Hi Kim Lee,");
  await expect(box.locator("[data-outreach-preview]")).toContainText("Your gift code: MANZO-GIFT-");
  const name = `E2E campaign ${Date.now().toString(36)}`;
  await box.getByPlaceholder("Beta thank-you").fill(name);
  await box.getByRole("button", { name: "Make the campaign" }).click();
  await expect(box.locator("[data-outreach-said]")).toContainText("2 in the list, none written to yet.");
  const camp = box.locator("[data-outreach-campaigns] li.camp", { hasText: name });
  await expect(camp).toContainText("a code each, 2 takes, passes on");
  await expect(camp).toContainText("0/2");
  await camp.getByRole("button", { name: "Who was written to" }).click();
  await expect(camp.locator("[data-outreach-people]")).toContainText("kim@school.test");
  await camp.screenshot({ path: "test-results/backstage-outreach.png" });
  // How it did, newest first and open: two on the list, none sent, no reply yet; and the writers side by side.
  const how = box.locator("[data-outreach-insight] [data-insight-campaign]").first();
  await expect(how).toHaveAttribute("open", "");
  await expect(how.locator("summary")).toContainText(name);
  await expect(how.locator("[data-insight-funnel] li").first()).toContainText("On the list");
  await expect(how.locator("[data-insight-funnel] li").first()).toContainText("2 · 2 waiting");
  await expect(how.locator("[data-insight-rates]")).toContainText("of those sent wrote back");
  await expect(box.locator("[data-insight-writers]")).toBeVisible();
  await expect(box.locator("[data-insight-inbound]")).toBeVisible();
  expect(errs).toEqual([]);
});

test("Outreach: every AI writer with its key and model, a key judged in words, and drafts compared side by side", async ({ page }) => {
  const errs = errors(page);
  /*
    No provider has a key here, and none should be reached from a test. So
    Groq and Gemini are made to look ready to the page only: Groq's draft is
    still asked of the server, which refuses it in words (no key), and
    Gemini's is answered from the page's side, standing in for a draft that
    worked, so "Use this" can be seen to fill the letter.
  */
  await page.route("**/api/admin/outreach", async (r) => {
    const j = await (await r.fetch()).json();
    j.writers.list = j.writers.list.map((w: { id: string }) => (w.id === "groq" || w.id === "gemini" ? { ...w, ready: true } : w));
    await r.fulfill({ json: j });
  });
  let sentToServer: { writer: string }[] = [];
  await page.route("**/api/admin/outreach/compare", async (r) => {
    const asked = r.request().postDataJSON();
    sentToServer = asked.writers.filter((w: { writer: string }) => w.writer !== "gemini");
    const got = await (await r.fetch({ postData: JSON.stringify({ ...asked, writers: sentToServer }) })).json();
    got.drafts.unshift({ id: "drf_e2e", kind: "letter", writer: "gemini", model: "gemini-2.5-flash", subject: "A year of Pro, for testing", body: "Hi {name},\n\nThank you.\n\n{vouchers}\n\nThe crew", ms: 2400, error: null });
    await r.fulfill({ json: got });
  });
  await intoBackstage(page);
  await page.locator("[data-panel=outreach]").click();
  const box = page.locator("[data-outreach]");

  // One row per writer: whether its key is set, the free tier where there is one.
  const area = box.locator("[data-ai-writers]");
  await area.evaluate((d) => ((d as HTMLDetailsElement).open = true));
  await expect(area.locator("[data-ai-writer]")).toHaveCount(11);
  await expect(area.locator("[data-ai-writer=claude] [data-ai-key-state]")).toContainText("no key");
  await expect(area.locator("[data-ai-writer=gemini]")).toContainText("Free tier on an AI Studio key");
  await expect(area.locator("[data-ai-writer=openai] .free")).toHaveCount(0);
  await expect(area.locator("[data-ai-writer=workers-ai] [data-ai-key-state]")).toContainText("bound to this Worker");
  // Another provider's key, pasted in the wrong row, is refused before it is kept.
  await area.locator("[data-ai-key=groq]").fill("sk-or-v1-0123456789abcdef0123");
  await area.locator("[data-ai-writer=groq]").getByRole("button", { name: "Save the key" }).click();
  await expect(area.locator("[data-ai-checked=groq]")).toContainText("does not look like a groq api key");
  // Checking a provider with no key says so, and where one is made.
  await area.locator("[data-ai-check=mistral]").click();
  await expect(area.locator("[data-ai-checked=mistral]")).toContainText("No key is set: one is made at https://console.mistral.ai/api-keys");
  await expect(area.locator("[data-ai-writer-model=mistral] option").last()).toHaveText("Another model id…");
  await area.evaluate((d) => ((d as HTMLDetailsElement).open = false));

  // Two writers asked for the same letter at once.
  await box.getByPlaceholder("Telling the DJs who tried the beta").fill("Thank the beta testers with a year of Pro");
  const cmp = box.locator("[data-outreach-compare]");
  await cmp.locator("[data-compare-pick=gemini]").click();
  await cmp.locator("[data-compare-pick=groq]").click();
  await expect(cmp.locator("[data-compare-pick=groq]")).toHaveAttribute("aria-pressed", "true");
  await cmp.locator("[data-outreach-compare-go]").click();
  await expect(cmp.locator("[data-draft]")).toHaveCount(2);
  expect(sentToServer).toEqual([{ writer: "groq" }]);
  // The refusal is on the table in words, beside the draft that worked.
  await expect(cmp.locator("[data-draft=groq]")).toContainText("Groq has no key: set GROQ_API_KEY under AI writers");
  await expect(cmp.locator("[data-draft=groq] [data-use-draft]")).toHaveCount(0);
  await expect(cmp.locator("[data-draft=gemini]")).toContainText("gemini-2.5-flash");
  await expect(cmp.locator("[data-draft=gemini]")).toContainText("2.4 s");
  await cmp.screenshot({ path: "test-results/backstage-outreach-compare.png" });
  await cmp.locator("[data-use-draft=gemini]").click();
  await expect(box.locator("[data-outreach-subject]")).toHaveValue("A year of Pro, for testing");
  await expect(box.locator("[data-outreach-body]")).toHaveValue(/Thank you\./);
  await expect(box.locator("[data-outreach-by]")).toContainText("gemini:gemini-2.5-flash");
  expect(errs).toEqual([]);
});

test("Insights: visitors' pages and search reach Backstage, with no cookie and nothing kept in their browser", async ({ browser, page }) => {
  // Three visitors, since nothing fewer than three visits did is shown. Ordinary browsers, each its own:
  // a headless one is taken for a robot and not counted, and the same browser on the same address is one visit.
  const words = `insight ${Date.now().toString(36)}`;
  for (const version of [130, 131, 132]) {
    const visitor = await browser.newContext({ userAgent: `Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/${version}.0 Safari/537.36` });
    const v = await visitor.newPage();
    await v.goto("/");
    await v.goto("/features");
    await v.locator("[data-feature-search]").fill(words);
    await v.waitForTimeout(2000);
    const stored = await v.evaluate(() => ({ cookie: document.cookie, local: Object.keys(localStorage).filter((k) => /insight|visit/i.test(k)), session: sessionStorage.length }));
    expect(stored).toEqual({ cookie: "", local: [], session: 0 });
    // Leaving the page sends what is left.
    await v.close({ runBeforeUnload: true });
    await visitor.close();
  }

  await intoBackstage(page);
  await page.locator("[data-panel=insights]").click();
  await page.locator("[data-range='7d']").click();
  await expect(page.locator("[data-insights-searches]")).toContainText(words);
  await expect(page.locator("[data-insights-pages]")).toContainText("/features");
  await expect(page.locator("[data-kpi=visits]")).toContainText("Visits");

  // Beside the figures: the week before, to the same time of day; the shop's figures, kept for good, in full.
  await expect(page.locator("[data-insights-context]")).toContainText("against");
  await expect(page.locator("[data-kpi=trials] [data-was]")).toContainText("was");
  await expect(page.locator("[data-chart=daily]")).toBeVisible();
  await expect(page.locator("[data-chart=hours]")).toBeVisible();
  const money = page.locator("[data-money]");
  await expect(money).toContainText("never added across currencies");
  await expect(money.locator("[data-money-conversion]").first()).toBeVisible();
  // Ninety days have no ninety before them: visits are kept that long.
  await page.locator("[data-range='90d']").click();
  await expect(page.locator("[data-insights-before]")).toContainText("nothing whole to set beside this");
  await expect(page.locator("[data-insights-stats] [data-was]")).toHaveCount(0);
  // On a phone nothing is wider than the screen; the wide tables scroll inside themselves.
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.locator("[data-money]")).toBeVisible();
  const wide = await page.evaluate(() =>
    [...document.querySelectorAll("[data-insights] *")].filter((e) => e.getBoundingClientRect().right > innerWidth + 1 && !e.closest(".scroll")).map((e) => `${e.tagName}.${e.getAttribute("class")}`),
  );
  expect(wide).toEqual([]);
});

test("buying: the address the receipt goes to is confirmed first, and the order's state is said plainly after", async ({ page }) => {
  const errs = errors(page);
  // The shop with a bank transfer and e-mail, and a real (not demo) account: answered here, so nothing is stored.
  let contact: { email: string; confirmed: number | null } | null = null;
  await page.route("**/api/catalog", async (r) => {
    const j = await (await r.fetch()).json();
    await r.fulfill({ json: { ...j, pay: { demo: false, stripe: null, paypal: null, transfer: true } } });
  });
  await page.route("**/api/me", async (r) => {
    const j = await (await r.fetch()).json();
    await r.fulfill({ json: { ...j, mail: true, user: { id: "u_buyer", name: "Kai", email: "kai@example.test", avatar: null, demo: false, owner: false, providers: ["github"], contact } } });
  });
  let asked = "";
  await page.route("**/api/me/contact", async (r) => {
    asked = r.request().postDataJSON().email;
    await r.fulfill({ json: { sent: true, mail: true, contact: null, pending: asked } });
  });
  await page.route("**/api/me/contact/confirm", async (r) => {
    contact = { email: asked, confirmed: Date.now() };
    await r.fulfill({ json: { contact } });
  });
  await page.route("**/api/checkout/transfer", (r) =>
    r.fulfill({ json: { order: { id: "o_e2eTransfer1", total: 5500, currency: "EUR", edition: "karaoke", plan: "perpetual", status: "pending", email: asked }, instructions: "IBAN AT00 1234 5678 9012 3456", reference: "o_e2eTransfer1", display: "€55.00", mailedTo: asked } }),
  );
  await page.goto("/pricing?edition=karaoke#checkout");
  // No way to pay shows before the address is settled.
  await expect(page.locator("[data-contact-email]")).toHaveValue("kai@example.test");
  await expect(page.getByRole("button", { name: /bank details/i })).toHaveCount(0);
  await page.locator("[data-contact-email]").fill("kai.bookings@example.org");
  await page.locator("[data-contact-ask]").click();
  await page.locator("[data-contact-code]").fill("123456");
  await page.locator("[data-contact-confirm]").click();
  await expect(page.locator("[data-contact-ready]")).toContainText("kai.bookings@example.org");
  await page.getByRole("button", { name: /bank details/i }).click();
  const status = page.locator("[data-status=waiting]");
  await expect(status).toContainText("djmanzo Karaoke is reserved for you.");
  await expect(status).toContainText("Nothing has been paid yet.");
  await expect(status.locator("[data-status-bank]")).toHaveText("IBAN AT00 1234 5678 9012 3456");
  await expect(status.locator("[data-status-mail]")).toContainText("kai.bookings@example.org");
  await expect(status.getByRole("link", { name: "Download djmanzo" })).toBeVisible();
  await expect(status.locator("[data-status-trial]")).toBeVisible();
  expect(errs).toEqual([]);
});

test("buying through Dodo Payments: offered for euro prices, off to Dodo's page, and finished on the way back from what the Worker asks Dodo", async ({ page }) => {
  const errs = errors(page);
  // A euro buyer with a confirmed address, and a shop whose only way to pay is Dodo: answered here, so nothing is stored.
  await page.route("**/api/catalog", async (r) => {
    const j = await (await r.fetch()).json();
    await r.fulfill({ json: { ...j, visitor: { country: "IE", band: 1, currency: "EUR" }, pay: { demo: false, stripe: null, paypal: null, dodo: { currencies: ["EUR"], test: true }, transfer: false } } });
  });
  await page.route("**/api/me", async (r) => {
    const j = await (await r.fetch()).json();
    await r.fulfill({ json: { ...j, mail: true, user: { id: "u_buyer", name: "Lou", email: "lou@example.test", avatar: null, demo: false, owner: false, providers: ["github"], contact: { email: "lou@example.test", confirmed: Date.now() } } } });
  });
  let started: Record<string, unknown> | null = null;
  await page.route("**/api/checkout/dodo", async (r) => {
    started = r.request().postDataJSON();
    // Dodo's page would come back to this address, with the payment's id and status added.
    await r.fulfill({ json: { order: "o_e2eDodo1", url: "/pricing?order=o_e2eDodo1&via=dodo&payment_id=pay_e2e1&status=succeeded" } });
  });
  let finished: Record<string, unknown> | null = null;
  await page.route("**/api/checkout/dodo/finish", async (r) => {
    finished = r.request().postDataJSON();
    await r.fulfill({
      json: {
        order: { id: "o_e2eDodo1", total: 5500, currency: "EUR", edition: "karaoke", plan: "perpetual", status: "paid", email: "lou@example.test", method: "Visa …4242 (Dodo Payments)", mailed: { receipt: Date.now() } },
        licence: { id: "l_e2eDodo1", edition: "karaoke", plan: "perpetual", status: "active" },
      },
    });
  });
  await page.goto("/pricing?edition=karaoke#checkout");
  await page.getByRole("radio", { name: "🌍 Dodo Payments" }).click();
  await expect(page.getByText("You pay on Dodo Payments' own page and come back here.")).toBeVisible();
  const go = page.locator("[data-pay-dodo]");
  await expect(go).toHaveText(/^Continue to Dodo Payments: \d+(\.\d\d)?\s€$/);
  await go.scrollIntoViewIfNeeded();
  await page.screenshot({ path: "test-results/checkout-dodo.png" });
  await go.click();
  await expect(page.locator("[data-status=paid]")).toContainText(/You paid 55(\.00)?\s€ with Visa …4242 \(Dodo Payments\)\./);
  expect(started).toMatchObject({ edition: "karaoke", plan: "perpetual", country: "IE" });
  // The return address's payment id goes to the Worker, which asks Dodo itself; the address bar is cleaned.
  expect(finished).toEqual({ order: "o_e2eDodo1", payment: "pay_e2e1" });
  expect(page.url()).not.toContain("payment_id");
  expect(errs).toEqual([]);
});

test("coming back from Dodo's page without paying says so, and nothing is asked of the Worker", async ({ page }) => {
  const errs = errors(page);
  let asked = false;
  await page.route("**/api/checkout/dodo/finish", (r) => ((asked = true), r.fulfill({ json: {} })));
  await page.goto("/pricing?order=o_e2eDodo2&via=dodo&status=cancelled");
  await expect(page.getByText("The payment was not completed. Nothing was taken; you can try again.")).toBeVisible();
  expect(asked).toBe(false);
  expect(errs).toEqual([]);
});

test("Backstage: payments are set without a deploy, shown back only by their ends, and the shop follows", async ({ page, request }) => {
  const errs = errors(page);
  const clear = { values: { STRIPE_PUBLISHABLE_KEY: "", STRIPE_SECRET_KEY: "" } };
  try {
    await intoBackstage(page);
    await page.locator("[data-panel=payments]").click();
    await expect(page.locator("[data-pay-mode]")).toContainText("Card form: off");
    await page.locator("[data-pay-field=STRIPE_PUBLISHABLE_KEY]").fill("pk_test_51E2eTestKeyPublishable");
    await page.locator("[data-pay-field=STRIPE_SECRET_KEY]").fill("sk_test_51E2eTestKeySecretWXYZ");
    await page.locator("[data-payments]").getByRole("button", { name: "Save" }).click();
    await expect(page.locator("[data-pay-msg]")).toContainText("Saved.");
    await expect(page.locator("[data-pay-mode]")).toContainText("Card form: test");
    await expect(page.locator("[data-payments]")).toContainText("…WXYZ (backstage)");
    await expect(page.locator("[data-payments]")).not.toContainText("sk_test_51E2eTestKeySecretWXYZ");
    // The shop offers the card form now, and the demo checkout steps aside.
    const pay = (await (await request.get("/api/catalog")).json()).pay;
    expect(pay.stripe.key).toBe("pk_test_51E2eTestKeyPublishable");
    expect(pay.demo).toBe(false);
  } finally {
    // The local store outlives a run: put the demo shop back for every other test.
    await request.put("/api/admin/payments", { data: clear, headers: { authorization: "Bearer crew-secret" } });
  }
  expect(errs).toEqual([]);
});

test("Backstage: a sign-in provider is switched on with its keys, and the sign-in page offers it", async ({ page, request }) => {
  const errs = errors(page);
  const clear = { values: { GOOGLE_CLIENT_ID: "", GOOGLE_CLIENT_SECRET: "" } };
  try {
    await intoBackstage(page);
    await page.locator("[data-panel=signin]").click();
    const google = page.locator("[data-signin-provider=google]");
    await expect(google).toContainText("— off");
    await expect(google.locator("[data-signin-register]")).toHaveText(/\/callback\/google$/);
    await expect(page.locator("[data-signin-provider=instagram]")).toContainText("Only Instagram professional accounts");
    await page.locator("[data-signin-field=GOOGLE_CLIENT_ID]").fill("1234-e2e.apps.googleusercontent.com");
    await page.locator("[data-signin-field=GOOGLE_CLIENT_SECRET]").fill("GOCSPX-e2e-secret-WXYZ");
    await page.locator("[data-signin-save]").click();
    await expect(page.locator("[data-signin-msg]")).toContainText("Saved.");
    await expect(google).toContainText("✓ offered");
    await expect(google).toContainText("…WXYZ (backstage)");
    await expect(page.locator("[data-signin-keys]")).not.toContainText("GOCSPX-e2e-secret-WXYZ");
    // The sign-in page offers it now, to someone not signed in.
    expect((await (await request.get("/api/me")).json()).providers.map((p: { id: string }) => p.id)).toContain("google");
    await page.context().clearCookies();
    await page.goto("/account");
    await expect(page.locator("[data-provider=google]")).toContainText("Continue with Google");
  } finally {
    await request.put("/api/admin/signin", { data: clear, headers: { authorization: "Bearer crew-secret" } });
  }
  expect(errs).toEqual([]);
});

test("the Download key stays solid as the page scrolls, its menu over the deck; a download says have fun, and how the trial goes", async ({ page }) => {
  const errs = errors(page);
  await page.route("**/api/download", (r) =>
    r.fulfill({
      json: {
        version: "0.51.0",
        page: null,
        files: [
          { name: "djmanzo-setup.exe", size: 17e6, os: "windows", key: "windows-exe", label: "Windows installer", href: "/download/latest/windows-exe" },
          { name: "djmanzo.msi", size: 23e6, os: "windows", key: "windows-msi", label: "Windows .msi", href: "/download/latest/windows-msi" },
        ],
      },
    }),
  );
  // The file itself: a stand-in that the browser keeps rather than shows.
  await page.route("**/download/latest/**", (r) => r.fulfill({ body: "x", headers: { "content-type": "application/octet-stream", "content-disposition": "attachment; filename=djmanzo-setup.exe" } }));
  await page.goto("/?country=ES&lang=es");
  await expect(page.locator("#get [data-download-more]")).toBeVisible();
  await page.waitForTimeout(1600);
  await page.evaluate(() => scrollTo(0, 300));
  // The words fade as the page scrolls; the Download row, and the menu it opens, do not.
  const opacity = (sel: string) => page.locator(sel).first().evaluate((e) => { let o = 1; for (let n: Element | null = e; n; n = n.parentElement) o *= +getComputedStyle(n).opacity; return o; });
  await expect.poll(() => opacity("[data-hero-fade]")).toBeLessThan(0.95);
  expect(await opacity("#get")).toBe(1);
  await page.locator("#get [data-download-more]").click();
  await page.locator("#get [data-system=windows]").click();
  expect(await opacity("#get [role=menu]")).toBe(1);
  // A download: the card, in the visitor's language, with the trial's terms.
  await page.locator("#get [data-download-kind=windows-exe]").click();
  const card = page.locator("[data-enjoy]");
  await expect(card).toBeVisible();
  await expect(card).toContainText("¡Diviértete y disfruta!");
  await expect(card).toContainText("7 días");
  await expect(card).toContainText("Hobbyist");
  await expect(card.locator("[data-enjoy-editions]")).toHaveAttribute("href", "/pricing");
  await page.keyboard.press("Escape");
  await expect(card).toBeHidden();
  expect(errs).toEqual([]);
});

test("the deck plays the genre's recorded loop: three parts that switch off and on, its own tempo and key, and the music's making credited", async ({ page }) => {
  const errs = errors(page);
  const index = JSON.parse(readFileSync("src/v4/loops/index.json", "utf8")) as Record<string, { bpm: number; camelot: string }>;
  const fetched: string[] = [];
  page.on("response", (r) => {
    if (r.url().includes("/v4/loops/")) fetched.push(`${r.status()} ${new URL(r.url()).pathname}`);
  });
  await page.goto("/?country=DE&lang=en");
  await grooves(page);
  await page.locator("[data-groove=house]").click();
  await expect(page.locator("[data-bpm]")).toHaveText(index.house.bpm.toFixed(1));
  await expect(page.locator("[data-deck]")).toContainText(index.house.camelot);
  await page.locator("[data-play]").click();
  await expect(page.locator("[data-deck]")).toHaveAttribute("data-deck-source", "loop", { timeout: 20_000 });
  await expect(page.locator("[data-play]")).toHaveAttribute("aria-busy", "false");
  // AAC where the browser plays it; this test's Chromium has no AAC, so Opus.
  for (const stem of ["drums", "bass", "rest"]) expect(fetched.some((f) => new RegExp(`^200 /v4/loops/house/${stem}\\.(m4a|webm)$`).test(f)), stem).toBe(true);
  // Another genre: its own loop.
  await grooves(page);
  await page.locator("[data-groove=techno]").click();
  await expect(page.locator("[data-bpm]")).toHaveText(index.techno.bpm.toFixed(1));
  await expect.poll(() => fetched.filter((f) => f.startsWith("200 /v4/loops/techno/")).length, { timeout: 20_000 }).toBeGreaterThanOrEqual(3);
  await expect(page.locator("[data-deck]")).toHaveAttribute("data-deck-source", "loop", { timeout: 20_000 });
  // The stems: three, each switchable, and the music's making said beside them.
  await page.locator("#stems").scrollIntoViewIfNeeded();
  await expect(page.locator("[data-stem]")).toHaveCount(3);
  await page.locator("[data-stem=drums]").click();
  await expect(page.locator("[data-stem=drums]")).toHaveAttribute("aria-pressed", "false");
  await expect(page.locator("#stems")).toContainText("2 of 3 parts on");
  await expect(page.locator("[data-credit]")).toContainText("ACE-Step");
  await page.locator("[data-stem=drums]").click();
  await page.locator("[data-play]").click();
  await expect(page.locator("[data-deck]")).not.toHaveAttribute("data-deck-source", /./);
  expect(errs).toEqual([]);
});

test("the comparison, the kinds of nights and the people's page are pages of this site, in the visitor's language", async ({ page }) => {
  const errs = errors(page);
  await page.goto("/compare?lang=es");
  await expect(page.locator("[data-compare] h1")).toContainText("djmanzo junto");
  await expect(page.locator("[data-compare]")).toContainText("djmanzo frente a VirtualDJ");
  await expect(page.locator("[data-compare] table")).toContainText("Funciona en Windows");
  await page.goto("/nights?lang=en");
  await page.locator("[data-night=karaoke]").click();
  await expect(page.locator("[data-night-open=karaoke]")).toContainText("Between singers");
  await expect(page.locator("[data-night-open=karaoke]")).toContainText("The edition: Karaoke");
  await page.goto("/people");
  await expect(page.locator("[data-people]")).toContainText("What people say");
  await expect(page.locator("[data-say]")).toBeVisible();
  // The island's addresses for them land here.
  await page.goto("/island/#/arena");
  await expect(page).toHaveURL(/\/compare$/);
  // Each is a link in the footer.
  for (const path of ["/compare", "/nights", "/people"]) await expect(page.locator(`footer a[href="${path}"]`)).toHaveCount(1);
  expect(errs).toEqual([]);
});

test("the journey: seven questions, each skippable, then the edition, the steps and the visitor's sound, kept in the link", async ({ page }) => {
  const errs: string[] = [];
  page.on("pageerror", (e) => errs.push(e.message));
  await page.goto("/?lang=en");
  await page.locator("[data-journey-link]").click();
  await expect(page).toHaveURL(/\/journey/);
  await page.locator("[data-journey-begin]").click();
  // One answer moves on by itself.
  await page.locator("[data-question=you] [data-option=host]").click();
  await expect(page.locator("[data-question=events]")).toBeVisible();
  await page.locator("[data-option=wedding]").click();
  await page.locator("[data-option=karaoke]").click();
  await page.locator("[data-journey-next]").click();
  await page.locator("[data-question=styles] [data-option]").first().click();
  // The rest skipped.
  for (let i = 0; i < 4; i++) await page.locator("[data-journey-skip]").click();
  await page.locator("[data-journey-finish]").click();
  await expect(page.locator("[data-journey-heading]")).toHaveText("The karaoke host: your way in");
  await expect(page.locator("[data-journey-edition=karaoke]")).toBeVisible();
  await expect(page.locator("[data-journey-step]").first()).toHaveAttribute("data-journey-step", "karaoke");
  await expect(page.locator("[data-journey-step]").last()).toHaveAttribute("data-journey-step", "try");
  await expect(page).toHaveURL(/y=host&e=wedding,karaoke&s=/);
  // The style plays on the deck, and stops.
  const hear = page.locator("[data-hear]").first();
  await hear.click();
  await expect(hear).toHaveAttribute("aria-pressed", "true");
  await hear.click();
  await expect(hear).toHaveAttribute("aria-pressed", "false");
  // The link alone brings the same journey back, in another language.
  const link = new URL(page.url());
  await page.goto(`/journey${link.search}&lang=de`);
  await expect(page.locator("[data-journey-heading]")).toHaveText("Am Karaoke-Mikro: dein Weg hinein");
  await expect(page.locator("[data-journey-edition=karaoke]")).toBeVisible();
  // A step leads where it says.
  await page.locator("[data-journey-step=karaoke] a").click();
  await expect(page).toHaveURL(/\/#karaoke$/);
  expect(errs).toEqual([]);
});

test("the trail: where the visitor is on a long page, what comes next, a jump to it, and the page's map with what DJs ask", async ({ page }) => {
  await page.goto("/?lang=en");
  const trail = page.locator("[data-trail]");
  await expect(trail).toHaveAttribute("aria-hidden", "true");
  await page.locator("#stems").scrollIntoViewIfNeeded();
  await expect(trail).toHaveAttribute("aria-hidden", "false");
  await expect(page.locator("[data-trail-here]")).toContainText("Stems");
  // Next is the part after this one; a press goes there.
  const next = page.locator("[data-trail-next]");
  const nextKey = await next.getAttribute("data-trail-next");
  expect(nextKey).toBeTruthy();
  await next.click();
  await expect(page.locator("[data-trail-here]")).not.toContainText("Stems");
  // The map lists the page's parts, and what DJs ask first leads somewhere.
  await page.locator("[data-trail-map]").click();
  await expect(page.locator("[data-trail-panel]")).toBeVisible();
  await expect(page.locator("[data-trail-part=hardware]")).toHaveText(/Hardware/);
  await page.locator("[data-trail-part=hardware]").click();
  await expect(page.locator("[data-trail-panel]")).toHaveCount(0);
  await expect(page.locator("[data-trail-here]")).toContainText("Hardware");
  await page.locator("[data-trail-map]").click();
  await page.locator("[data-trail-ask=journey]").click();
  await expect(page).toHaveURL(/\/journey$/);
});

test("the bar is a wing and an island: every place on the wing before its swept end, every option on the island, and the two never meet", async ({ page }) => {
  const errs = errors(page);
  const check = async (where: string) => {
    const hull = page.locator("[data-hull]");
    await expect(hull).toHaveCount(1);
    // The fonts and the shapes settle; then the shapes are read where they were drawn.
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(150);
    const r = await page.evaluate(() => {
      const [tail, tip, i0, i1] = document.querySelector<HTMLElement>("[data-hull]")!.dataset.hull!.split(" ").map(Number);
      const rtl = document.documentElement.dir === "rtl";
      const box = (e: Element) => e.getBoundingClientRect();
      // In reading order: how far from the start each thing begins and ends.
      const from = (x: number) => (rtl ? innerWidth - x : x);
      const span = (e: Element) => (rtl ? [from(box(e).right), from(box(e).left)] : [box(e).left, box(e).right]);
      const shown = (e: Element) => (e as HTMLElement).offsetParent !== null && getComputedStyle(e).position !== "fixed";
      return {
        tail: from(tail),
        tip: from(tip),
        island: [from(i0), from(i1)].sort((a, b) => a - b),
        places: [document.querySelector(".brand")!, ...document.querySelectorAll(".links .nav")].filter(shown).map(span),
        options: [...document.querySelectorAll(".right > *")].filter(shown).map(span),
      };
    });
    expect(r.places.length, `${where}: something on the wing`).toBeGreaterThan(0);
    for (const [, end] of r.places) expect(end, `${where}: a place ends before the wing sweeps up`).toBeLessThanOrEqual(r.tail + 0.5);
    expect(r.tip, `${where}: the wing's point is past its places`).toBeGreaterThan(r.tail);
    expect(r.island[0], `${where}: the island starts after the wing's point`).toBeGreaterThanOrEqual(r.tip);
    for (const [start, end] of r.options) {
      expect(start, `${where}: an option starts inside the island`).toBeGreaterThanOrEqual(r.island[0]);
      expect(end, `${where}: an option ends inside the island`).toBeLessThanOrEqual(r.island[1] + 0.5);
    }
  };
  for (const width of [1920, 1700, 1440, 1280, 1100, 900, 390]) {
    await page.setViewportSize({ width, height: 800 });
    await page.goto("/pricing?country=DE&lang=fr");
    await check(`${width}px`);
  }
  // Read right to left, the same shapes, mirrored.
  await page.setViewportSize({ width: 1440, height: 800 });
  await page.goto("/?country=IL");
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  await check("Hebrew");
  expect(errs).toEqual([]);
});

test("on a phone the Download key shares djmanzo, and the floating keys do not cover it", async ({ browser }) => {
  const ctx = await browser.newContext({ ...devices["iPhone 13"] });
  const page = await ctx.newPage();
  await page.goto("/?country=US&lang=en");
  // Not a file for a Mac the phone cannot run: a share key.
  await expect(page.locator("#get [data-download-phone]")).toHaveText("Share djmanzo");
  await expect(page.locator("header [data-bar-share]")).toBeVisible();
  await expect(page.locator("[data-download-default]")).toHaveCount(0);
  // On the iPhone's first screen the Download row sits at the foot, where the booth's key floats: the key stands aside.
  await expect(page.locator("[data-stage-key]")).toBeHidden();
  await page.mouse.wheel(0, 2500);
  await expect(page.locator("[data-stage-key]")).toBeVisible();
  await ctx.close();
});

test("on a phone the share sheet gets the message in the visitor's language; without one, the networks, WhatsApp first", async ({ browser }) => {
  const ctx = await browser.newContext({ ...devices["iPhone 13"] });
  const page = await ctx.newPage();
  // A share sheet that records what it was given.
  await page.addInitScript(() => {
    const w = window as unknown as { shared: unknown[] };
    w.shared = [];
    Object.defineProperty(navigator, "share", { configurable: true, value: async (d: unknown) => void w.shared.push(d) });
    Object.defineProperty(navigator, "canShare", { configurable: true, value: () => true });
  });
  await page.goto("/?country=DE&lang=de");
  await page.locator("#get [data-download-phone]").click();
  const shared = (await page.evaluate(() => (window as unknown as { shared: { title: string; text: string; url: string }[] }).shared)) ?? [];
  expect(shared).toHaveLength(1);
  expect(shared[0].url).toMatch(/\/#download$/);
  expect(shared[0].text).toContain("7 Tage");
  await ctx.close();

  // No share sheet: the button opens the list of networks instead.
  const bare = await browser.newContext({ ...devices["iPhone 13"] });
  const p2 = await bare.newPage();
  await p2.addInitScript(() => {
    Object.defineProperty(navigator, "share", { configurable: true, value: undefined });
  });
  await p2.goto("/?country=DE&lang=de");
  await p2.locator("#get [data-download-phone]").click();
  const targets = p2.locator("#get [data-share-target]");
  await expect(targets.first()).toHaveAttribute("data-share-target", "whatsapp");
  const wa = decodeURIComponent((await targets.first().getAttribute("href")) ?? "");
  expect(wa).toMatch(/^https:\/\/wa\.me\/\?text=/);
  expect(wa).toContain("7 Tage");
  expect(wa).toMatch(/\/#download$/);
  await expect(p2.locator("#get [data-share-target]")).toHaveCount(9);
  await bare.close();
});

test("djmanzo beside VirtualDJ: its own page, two columns with the price row, reached from the hero", async ({ page }) => {
  await page.goto("/?country=US&lang=en");
  await page.locator("[data-from-rival=virtualdj]").click();
  await expect(page).toHaveURL(/\/compare\/virtualdj$/);
  await expect(page.locator("h1")).toHaveText("djmanzo vs VirtualDJ");
  await expect(page.locator("[data-compare] thead th")).toHaveText(["", "djmanzo", "VirtualDJ"]);
  await expect(page.locator("[data-row=price] td")).toHaveText(["$149 once · $298 for life", "$299 for life · $19 a month"]);
  await page.locator("[data-compare-all]").click();
  await expect(page).toHaveURL(/\/compare$/);
  await expect(page.locator("[data-compare] thead th")).toHaveCount(8);
});

test("Backstage outreach: a letter, a pasted list, and a voucher minted for each person as it is sent", async ({ page }) => {
  const errs = errors(page);
  await intoBackstage(page);
  await page.locator("[data-panel=outreach]").click();
  const panel = page.locator("[data-outreach]");
  await expect(panel).toBeVisible();

  /*
    Neither Claude nor Resend is connected in a test run, and the panel has
    to say so rather than offer a button that quietly does nothing.
  */
  await expect(panel.locator("[data-outreach-missing]")).toBeVisible();

  // The letter, and a list pasted the three ways people paste one.
  await panel.locator("[data-outreach-subject]").fill("Three months of Pro, on us");
  await panel.locator("[data-outreach-body]").fill("Hi {name},\n\nThank you for trying the beta.\n\n{vouchers}\n\n— the djmanzo crew");
  await panel.locator("[data-outreach-days]").fill("30");
  await panel.locator("[data-outreach-contacts]").fill("ana@example.com\nBen Okoro <ben@example.com>\nCarla Diaz, carla@example.com\nana@example.com");
  await panel.getByRole("button", { name: "Make the campaign" }).click();

  // Three people, not four: the same address twice is one person.
  await expect(panel.locator("[data-outreach-said]")).toContainText("3 in the list");
  const row = panel.locator("[data-outreach-campaigns] li").first();
  await expect(row).toContainText("3 waiting");
  await expect(row).toContainText("30 days");
  // Nothing can be sent while there is no mail set up, and the key says so.
  await expect(row.locator("button", { hasText: "Send to 3" })).toBeDisabled();

  /*
    The list is read before it is written to. A domain that cannot receive
    mail is bad; a near-miss of a common domain is only doubtful, and the
    correction is offered rather than made.
  */
  await panel.locator("[data-outreach-contacts]").fill("ana@gmial.com\nsales@gmail.com\nben@mailinator.com");
  await panel.locator("[data-outreach-check]").click();
  const checked = panel.locator("[data-outreach-checked]");
  await expect(checked).toBeVisible();
  await expect(checked).toContainText("did you mean ana@gmail.com?");
  await expect(checked).toContainText("a desk, not a person");
  await expect(checked).toContainText("a throwaway mailbox");
  // The suggestion is taken in one press, and rewrites the pasted list.
  await panel.locator("[data-outreach-fix]").click();
  await expect(panel.locator("[data-outreach-contacts]")).toHaveValue(/ana@gmail\.com/);

  /*
    Where the answers go is a setting, not something written into the code:
    it is a person's own mailbox, and a repository is a poor place to keep
    one. Set here, it is what the letters carry and what the panel reports.
  */
  const replyTo = panel.locator("[data-outreach-replyto] input");
  await replyTo.fill("crew+campaigns@example.com");
  await replyTo.blur();
  await expect(replyTo).toHaveValue("crew+campaigns@example.com");

  // Which AI writes the draft is chosen here, from what OpenRouter gives away today.
  // Opened directly: the summary sits under the page's sticky bar at this scroll.
  await panel.locator("[data-outreach-ai]").evaluate((d) => ((d as HTMLDetailsElement).open = true));
  await expect(panel.locator("[data-ai-provider]")).toBeVisible();
  await expect(panel.locator("[data-ai-model]")).toBeVisible();

  expect(errs, errs.join("\n")).toEqual([]);
});
