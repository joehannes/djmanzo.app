/**
 * Backstage's statistics as the crew reads them, in a browser: the days
 * chosen and kept in the address, a headline figure that is the server's
 * own, a chart read with the keyboard and as a table, a CSV saved, the
 * sites people came from with "Direct or unknown" named, nothing sitting
 * over the numbers, and a phone with nothing wider than its screen.
 */
import { expect as plainExpect, test, type Browser, type Page } from "@playwright/test";
import { readFile } from "node:fs/promises";

const expect = plainExpect.configure({ timeout: 15_000 });

/**
 * Three visits with no site before them: three ordinary browsers (a headless one is taken for a robot),
 * each its own, since the same browser on the same address is one visit and nothing under three is shown.
 */
async function threeDirectVisits(browser: Browser) {
  for (const version of [140, 141, 142]) {
    const ctx = await browser.newContext({ userAgent: `Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/${version}.0 Safari/537.36` });
    const v = await ctx.newPage();
    await v.goto("/");
    await v.goto("/pricing");
    await v.waitForTimeout(1500);
    await v.close({ runBeforeUnload: true });
    await ctx.close();
  }
}

async function intoStatistics(page: Page, query = "") {
  expect((await page.request.post("/api/auth/owner", { data: { token: "crew-secret" } })).status()).toBe(200);
  await page.goto(`/backstage?panel=insights${query}`);
  await expect(page.locator("[data-insights-stats]")).toBeVisible();
}

test("the crew reads the statistics: the days chosen, a figure, a chart by keyboard and as a table, a CSV", async ({ browser, page }) => {
  const errs: string[] = [];
  page.on("pageerror", (e) => errs.push(e.message));
  await threeDirectVisits(browser);
  await intoStatistics(page);

  // Nothing sits over the numbers: not the player, its key, or the assistant.
  await expect(page.locator("[data-player-overlay]")).toHaveCount(0);
  await expect(page.locator("[data-stage-key]")).toHaveCount(0);
  await expect(page.locator("[data-assistant]")).toHaveCount(0);

  // Seven days, kept in the address so a link opens the same view.
  const answered = page.waitForResponse((r) => r.url().includes("/api/admin/insights?") && /[?&]range=7d\b/.test(r.url()));
  await page.locator("[data-range='7d']").click();
  const api = await (await answered).json();
  await expect(page.locator("[data-range='7d']")).toHaveAttribute("aria-pressed", "true");
  await expect(page).toHaveURL(/[?&]range=7d/);
  await expect(page.locator("[data-insights-context]")).toContainText("against");

  // The visits tile says what the server counted, the three visits above among them.
  const tile = page.locator("[data-kpi=visits]");
  await expect(tile).toContainText("Visits");
  await expect(tile.locator("[data-kpi-value]")).toHaveText(api.report.now.visits.toLocaleString("en-GB"));
  const shown = Number((await tile.locator("[data-kpi-value]").textContent())!.replace(/[^\d]/g, ""));
  expect(shown).toBeGreaterThanOrEqual(3);

  // A chart is one Tab stop: the arrow keys read it a day at a time, Escape lets it go.
  const daily = page.locator("[data-chart=daily]");
  const plot = daily.locator("svg[tabindex='0']");
  await expect(plot).toHaveAttribute("aria-label", /^Visits a day, .+ Use the arrow keys to read each\.$/);
  await plot.focus();
  await page.keyboard.press("End");
  const tip = daily.locator("[role=tooltip]");
  await expect(tip).toBeVisible();
  await expect(tip).toContainText(/\d+ visits?/);
  await expect(tip).toContainText("so far");
  // And a screen reader is told each column as the keys reach it, not only shown a tooltip.
  const said = daily.locator("[data-chart-said]");
  await expect(said).toHaveAttribute("aria-live", "polite");
  await expect(said).toHaveText(/^\w{3} \d{1,2} \w{3}: \d+ visits? so far/);
  await page.keyboard.press("ArrowLeft");
  await expect(tip).not.toContainText("so far");
  await expect(said).toHaveText(/^\w{3} \d{1,2} \w{3}: \d+ visits?(;|$)/);
  await page.keyboard.press("Escape");
  await expect(tip).toHaveCount(0);
  await expect(said).toHaveText("");

  // The same numbers as a table, a row a day.
  await daily.locator("[data-chart-table-toggle]").click();
  const table = daily.locator("[data-chart-table]");
  await expect(table).toBeVisible();
  await expect(table.locator("tbody tr")).toHaveCount(7);
  await expect(table.locator("thead th").first()).toHaveText("Day");

  // And saved as a CSV, named for what it is and the days it covers, a day to a line.
  const [file] = await Promise.all([page.waitForEvent("download"), daily.locator("[data-csv=daily]").click()]);
  expect(file.suggestedFilename()).toMatch(/^djmanzo-insights-daily-\d{4}-\d{2}-\d{2}-\d{4}-\d{2}-\d{2}\.csv$/);
  const lines = (await readFile((await file.path())!, "utf8")).trim().split(/\r\n/);
  expect(lines[0]).toMatch(/^"?Day"?,"?Visits"?/);
  expect(lines).toHaveLength(8);
  expect(lines[7]).toMatch(/^"?\d{4}-\d{2}-\d{2}"?,"?\d+"?/);

  // Where they came from: visits with no site before them are named, not left blank.
  await expect(page.locator("[data-sources]")).toContainText("Direct or unknown");
  // "How this is counted" does not promise that every press under three is hidden: what visits did is a total, and may be 1 or 2.
  await expect(page.locator("#ins-method")).toContainText("what visits did");
  expect(errs).toEqual([]);
});

test("a chart read by keyboard keeps its place when the page moves under a mouse that is standing still", async ({ browser, page }) => {
  await threeDirectVisits(browser);
  await intoStatistics(page, "&range=7d");
  const daily = page.locator("[data-chart=daily]");
  const plot = daily.locator("svg[tabindex='0']");
  await plot.scrollIntoViewIfNeeded();
  await plot.focus();
  await page.keyboard.press("End");
  const said = daily.locator("[data-chart-said]");
  await expect(said).toContainText("so far");
  // The mouse rests just above the middle of the chart; then the page scrolls, and the chart passes under it without the mouse moving.
  const box = (await plot.boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y - 30);
  await page.evaluate(() => scrollBy(0, 60));
  await page.waitForTimeout(300);
  // The keyboard's place is kept, and still said: the mouse did not move, so it did not take over.
  await expect(daily.locator("[role=tooltip]")).toContainText("so far");
  await expect(said).toContainText("so far");
  // A mouse that does move, onto another day, takes over, as it should; a screen reader is then told nothing.
  await page.mouse.move(box.x + box.width * 0.3, box.y - 30, { steps: 4 });
  await expect(daily.locator("[role=tooltip]")).not.toContainText("so far");
  await expect(said).toHaveText("");
});

test("twenty-four days are read a day at a time, and the hours an hour at a time", async ({ browser, page }) => {
  await threeDirectVisits(browser);
  // Twenty-four days ending today: as many columns as a day has hours, and still days.
  const day = (back: number) => new Date(Date.now() - back * 86_400_000).toISOString().slice(0, 10);
  await intoStatistics(page, `&range=custom&from=${day(23)}&to=${day(0)}&compare=1`);
  const daily = page.locator("[data-chart=daily]");
  await daily.locator("[data-chart-table-toggle]").click();
  await expect(daily.locator("[data-chart-table] tbody tr")).toHaveCount(24);
  await expect(daily.locator("[data-chart-table] thead th").first()).toHaveText("Day");
  const [file] = await Promise.all([page.waitForEvent("download"), daily.locator("[data-csv=daily]").click()]);
  expect((await readFile((await file.path())!, "utf8")).split(/\r\n/)[0]).toMatch(/^"Day","Visits"/);
  const hours = page.locator("[data-chart=hours]");
  await hours.locator("[data-chart-table-toggle]").click();
  await expect(hours.locator("[data-chart-table] tbody tr")).toHaveCount(24);
  await expect(hours.locator("[data-chart-table] thead th").first()).toHaveText("Hour");
});

test("on a phone the statistics fit the screen, and sections opened together stay open", async ({ browser }) => {
  const phone = await browser.newContext({ viewport: { width: 375, height: 812 }, isMobile: true, hasTouch: true });
  const page = await phone.newPage();
  // A code under a long campaign name, so the codes table has a row to fit.
  const campaign = `winter-clubs-and-mobile-djs-${Date.now()}`;
  const made = await page.request.post("/api/admin/promos", { headers: { authorization: "Bearer crew-secret" }, data: { kind: "percent", value: 10, maxUses: 50, campaign, count: 1 } });
  expect(made.status()).toBe(200);
  await intoStatistics(page, "&range=30d");
  // Traffic first; the rest wait closed.
  await expect(page.locator("#ins-traffic")).toHaveAttribute("open", "");
  await expect(page.locator("#ins-money")).not.toHaveAttribute("open", "");
  // Opened all at once, as a hand going down the page might: every one stays open.
  await page.evaluate(() => document.querySelectorAll<HTMLDetailsElement>("[data-insights] details.sec").forEach((d) => (d.open = true)));
  for (const id of ["ins-traffic", "ins-sources", "ins-behaviour", "ins-money", "ins-campaigns", "ins-community", "ins-method"]) {
    await expect(page.locator(`#${id}`)).toHaveAttribute("open", "");
  }
  await expect(page.locator("[data-money]")).toBeVisible();
  // Nothing wider than the screen: the page never scrolls sideways.
  const width = await page.evaluate(() => ({ page: document.documentElement.scrollWidth, screen: innerWidth }));
  expect(width.page).toBeLessThanOrEqual(width.screen);
  expect(width.screen).toBe(375);
  // Nor does any table hide a figure behind a sideways scroll of its own: on a phone a row is a list.
  const row = page.locator("[data-money-promos] tr", { hasText: campaign });
  await expect(row).toContainText("0 of 50");
  // The list row names each figure, and one code is "1 code", not "1 codes".
  await expect(row.locator('td[data-label="code"]')).toHaveText("1");
  const scrolled = await page.evaluate(() =>
    [...document.querySelectorAll<HTMLElement>("[data-insights] *")].filter((e) => e.scrollWidth > e.clientWidth + 1 && /auto|scroll/.test(getComputedStyle(e).overflowX)).map((e) => e.className),
  );
  expect(scrolled).toEqual([]);
  await phone.close();
});

test("on a phone, a visitor's long unbroken words wrap: in What stands out, What to try and the lists, never a page wider than the screen", async ({ browser }) => {
  // What visitors type is theirs: one long word searched for and not found, asked, and a link out to a long name, by three visits.
  // Letters only: a run of digits is taken out of what visitors type, as a phone number might be.
  const word = `nospacesatall${String(Date.now()).replace(/\d/g, (d) => "abcdefghij"[Number(d)])}`.padEnd(100, "x");
  for (const version of [150, 151, 152]) {
    const ctx = await browser.newContext({ userAgent: `Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/${version}.0 Safari/537.36` });
    const events = [
      { k: "view", p: "/hardware", s: 0 },
      // Twice a visit, so it is the search that most often found nothing, whatever other tests searched for.
      { k: "search", p: "/hardware", d: word, n: 0, s: 1 },
      { k: "search", p: "/hardware", d: word, n: 0, s: 4 },
      { k: "ask", p: "/hardware", d: `can-it-${word}`.slice(0, 100), s: 2 },
      { k: "click", p: "/hardware", d: `out:${"y".repeat(70)}.example.com`, s: 3 },
    ];
    expect((await ctx.request.post("/api/hit", { data: { events, lang: "en", look: "club" } })).status()).toBe(204);
    await ctx.close();
  }
  const phone = await browser.newContext({ viewport: { width: 375, height: 812 }, isMobile: true, hasTouch: true });
  const page = await phone.newPage();
  await intoStatistics(page, "&range=7d");
  // The search that most often found nothing is named first thing (this one, or a longer-standing one of other tests).
  await expect(page.locator("[data-takeaways]")).toContainText("found nothing: “");
  await page.evaluate(() => document.querySelectorAll<HTMLDetailsElement>("[data-insights] details").forEach((d) => (d.open = true)));
  // (Up to six such searches are named there: this run's, or one of the same shape from a run before on a kept test site.)
  await expect(page.locator("[data-insights-ideas]")).toContainText("“nospacesatall");
  await expect(page.locator("[data-insights-searches]")).toContainText(word);
  // A phone zooms out to fit a page that is too wide, so the screen is checked too: still 375, and nothing wider.
  const width = await page.evaluate(() => ({ page: document.documentElement.scrollWidth, screen: innerWidth }));
  expect(width.screen).toBe(375);
  expect(width.page).toBeLessThanOrEqual(width.screen);
  await phone.close();
});

test("on a phone, Jump to and the links under What stands out land each section in sight, not under the bars", async ({ browser }) => {
  const phone = await browser.newContext({ viewport: { width: 375, height: 812 }, isMobile: true, hasTouch: true, reducedMotion: "reduce" });
  const page = await phone.newPage();
  await intoStatistics(page, "&range=30d");
  // Is the heading itself what is drawn at its place, or is the site's bar or Backstage's row of sections over it?
  const inSight = (id: string) =>
    page.evaluate((id) => {
      const sum = document.querySelector<HTMLElement>(`#${id} > summary`)!;
      const r = sum.getBoundingClientRect();
      const at = document.elementFromPoint(r.left + 30, r.top + r.height / 2);
      return r.top >= 0 && r.bottom <= innerHeight && !!at && sum.contains(at) && document.activeElement === sum;
    }, id);
  for (const [name, id] of [["Money and licences", "ins-money"], ["Community", "ins-community"], ["Where they come from", "ins-sources"]]) {
    await page.locator("nav.jump button", { hasText: name }).click();
    await expect(page.locator(`#${id}`)).toHaveAttribute("open", "");
    await expect.poll(() => inSight(id)).toBe(true);
  }
  await page.locator("[data-takeaways] button.to").first().scrollIntoViewIfNeeded();
  const link = page.locator("[data-takeaways] button.to").first();
  const target = { Traffic: "ins-traffic", "Where they come from": "ins-sources", "What they do": "ins-behaviour", Money: "ins-money", Campaigns: "ins-campaigns" }[(await link.textContent())!.replace("→", "").trim()]!;
  await link.click();
  await expect.poll(() => inSight(target)).toBe(true);
  await phone.close();
});

test("big numbers, money and a discount campaign read right: one line a figure, axes inside their charts, euros in the CSV", async ({ browser }) => {
  const phone = await browser.newContext({ viewport: { width: 375, height: 812 }, isMobile: true, hasTouch: true });
  const page = await phone.newPage();
  // The server's own answer, with the numbers of a much bigger site in it: the page is what is tested here, not the counting.
  await page.route(/\/api\/admin\/insights\?/, async (route) => {
    const res = await route.fetch();
    const j = await res.json();
    const r = j.report;
    const m = j.money;
    r.now.visits = 9_481_440;
    r.now.download = 1;
    r.daily.forEach((d: { visits: number }, i: number) => (d.visits = 1_200_000 + i * 50_000));
    m.trials.started = 3;
    m.currencies = ["EUR"];
    m.paid = 1;
    m.revenue = { EUR: 1_190_000 };
    m.daily[m.daily.length - 1].revenue = { EUR: 1_190_000 };
    r.campaigns = [{ id: "camp_e2e", name: "DJ schools", created: Date.now() - 86_400_000, percent: 20, contacts: 3, sent: 3, failed: 0, queued: 0, wroteBack: 1, lastSent: Date.now() - 3_600_000 }];
    m.vouchers = [{ campaign: "camp_e2e", name: "DJ schools", given: 3, taken: 1, allowed: 3, passedOn: 0, withdrawn: 0 }];
    r.pages = [{ path: "/", visits: 9_000_000, views: 9_400_000, seconds: 38, before: null, entries: 8_123_456, exits: 3_000_000 }];
    r.community = [{ what: "posts", now: 2_765_420, before: 0 }];
    await route.fulfill({ response: res, json: j });
  });
  await intoStatistics(page, "&range=7d&compare=1");
  await page.evaluate(() => document.querySelectorAll<HTMLDetailsElement>("[data-insights] details.sec").forEach((d) => (d.open = true)));

  // Nine and a half million on one line of a half-width tile, not "9,481,44" over "0".
  const value = page.locator("[data-kpi=visits] [data-kpi-value]");
  await expect(value).toHaveText("9.5M");
  const lines = await value.evaluate((e) => e.getBoundingClientRect().height / parseFloat(getComputedStyle(e).lineHeight));
  expect(lines).toBeLessThan(1.5);

  // The y axis says "1.5M": a number in full ran off the chart's left edge.
  await expect(page.locator("[data-chart=daily] svg text.tick.y").last()).toHaveText(/^\d+(\.\d)?M$/);

  // Trials beside downloads: more trials than downloads is said in counts, never "1 for every 0 downloads".
  await expect(page.locator("[data-journey-trials]")).toHaveText("3 trials for 1 download");

  // Money a day: its axis in the currency, its CSV in euros under a head that says so, never cents read as euros.
  const money = page.locator("[data-chart=money-EUR]");
  await expect(money.locator("text.tick.y").last()).toContainText("€");
  const [file] = await Promise.all([page.waitForEvent("download"), money.locator("[data-csv=money-eur]").click()]);
  const rows = (await readFile((await file.path())!, "utf8")).trim().split(/\r\n/);
  expect(rows[0]).toBe('"Day","Money (EUR)"');
  expect(rows[rows.length - 1]).toMatch(/^"\d{4}-\d{2}-\d{2}","11900"$/);

  // No chart's numbers run off its left edge: the axis is as wide as its longest number ("20.000 €").
  const outside = await page.evaluate(() =>
    [...document.querySelectorAll<SVGSVGElement>("[data-chart] svg")].flatMap((svg) => {
      const left = svg.getBoundingClientRect().left;
      return [...svg.querySelectorAll("text.tick")].filter((t) => t.getBoundingClientRect().left < left - 0.5).map((t) => t.textContent);
    }),
  );
  expect(outside).toEqual([]);

  // Every count with its thousands marked, "came in" as much as the rest: never "8123456".
  await expect(page.locator("[data-insights-pages] [data-came-in]")).toHaveText("8,123,456");
  // A community tile that went from nothing to millions says the change short enough for its half of a phone.
  await expect(page.locator("[data-community]")).toContainText("+2.8M · was 0");

  // A campaign of 20% codes: what it gave out was taken as a discount code, not called a gift, and counted from its own vouchers.
  await expect(page.locator("[data-campaign-taken]")).toHaveText("1 discount code taken");

  // With the comparison switched off, the tiles say nothing of a change rather than "not comparable" five times.
  await page.locator("[data-compare]").uncheck();
  await expect(page).toHaveURL(/[?&]compare=0/);
  await expect(page.locator("[data-kpi] [data-delta]")).toHaveCount(0);
  await expect(page.locator("[data-insights-stats]")).not.toContainText("not comparable");
  await phone.close();
});

test("days that could not be read leave no figures of other days under them", async ({ page }) => {
  await intoStatistics(page, "&range=30d&compare=1");
  await expect(page.locator("[data-kpi]")).toHaveCount(5);
  // Seven days are asked for and the server fails: the thirty days' figures must not stay under "7 days".
  await page.route(/\/api\/admin\/insights\?.*range=7d/, (route) => route.fulfill({ status: 500, json: { error: "The database did not answer." } }));
  await page.locator("[data-range='7d']").click();
  await expect(page.locator("[data-insights-error]")).toContainText("The database did not answer.");
  await expect(page.locator("[data-range='7d']")).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator("[data-kpi]")).toHaveCount(0);
  await expect(page.locator("[data-insights-stats]")).toHaveCount(0);
  // Asked again once the server answers, the seven days are shown.
  await page.unroute(/\/api\/admin\/insights\?.*range=7d/);
  await page.locator("[data-insights-error] button").click();
  await expect(page.locator("[data-kpi]")).toHaveCount(5);
  await expect(page.locator("[data-insights-context]")).toContainText("against");
});

test("an AI reading asked for other days is not shown beside these", async ({ page }) => {
  await threeDirectVisits(page.context().browser()!);
  await intoStatistics(page, "&range=7d&compare=1");
  // The AI takes its time over the seven days; the crew picks thirty meanwhile.
  let answer!: () => void;
  const held = new Promise<void>((go) => (answer = go));
  await page.route(/\/api\/admin\/insights\/advice$/, async (route) => {
    await held;
    await route.fulfill({ json: { ideas: [{ saw: "Seven days, read late", change: "Something", why: "Because" }], by: "a test" } });
  });
  const advice = page.locator("[data-insights-advice]");
  await advice.click();
  await expect(advice).toHaveText("Reading…");
  const thirty = page.waitForResponse((r) => r.url().includes("/api/admin/insights?") && /[?&]range=30d\b/.test(r.url()));
  await page.locator("[data-range='30d']").click();
  await thirty;
  // The thirty days are in, so the button is free again; the reading of seven days then arrives and is put away.
  await expect(advice).toHaveText("Ask the AI for a second opinion");
  const late = page.waitForResponse((r) => r.url().includes("/api/admin/insights/advice"));
  answer();
  await late;
  await page.waitForTimeout(500);
  await expect(page.locator("[data-advice]")).toHaveCount(0);
  await expect(page.locator("[data-insights]")).not.toContainText("Seven days, read late");
  // Asked again for these days, it is shown.
  await advice.click();
  await expect(page.locator("[data-advice]")).toContainText("Seven days, read late");
});
