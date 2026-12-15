<!--
  The shop: seven editions of one download, priced for where the visitor is,
  three ways to pay, a free week of any of them, and a free edition that
  needs no purchase at all. What every edition carries is a matrix, not a
  promise; what the others charge is a table with its sources. The checkout
  is the shop's own (`src/shop/Checkout.svelte`), so every way to pay the
  site already has works here.
-->
<script lang="ts">
  import Contact from "../../shop/Contact.svelte";
  import Status from "../../shop/Status.svelte";
  import { onMount } from "svelte";
  import { EDITIONS, MODULES, MODULE_TITLE, NAMED, money, paidOnce, type Edition, type Module, type Plan } from "../../../shared/catalog";
  import { BAND_NAME, band as bandOf, currencyFor, regional, type Band } from "../../../shared/regions";
  import { catalog } from "../../lib/catalog.svelte";
  import { session } from "../../lib/session.svelte";
  import { post } from "../../lib/api";
  import { countries, flag } from "../../lib/countries";
  import SignIn from "../SignIn.svelte";
  import Checkout from "../../shop/Checkout.svelte";
  import EditionMatrix from "../sections/EditionMatrix.svelte";
  import { animate, gsap, reduced } from "../motion";
  import { region, shared } from "../region.svelte";
  import { RELEASES } from "../download";
  import { i18n, t } from "../i18n.svelte";
  import { PRICING } from "../i18n/pricing";
  import { RIVAL_NOTES, dataWord } from "../i18n/datawords";

  const w = $derived(PRICING[i18n.lang]);
  const fill = (s: string, vars: Record<string, string | number>) => s.replace(/\{(\w+)\}/g, (m, k: string) => (k in vars ? String(vars[k]) : m));

  type Bought = Exclude<Plan, "trial">;
  const ORDER: Edition[] = ["hobbyist", "autopilot", "karaoke", "apprentice", "pro", "full", "custom"];
  const FINDER = ["hobbyist", "pro", "karaoke", "apprentice", "autopilot", "full"] as const;
  const GROUPS: { name: string; modules: Module[] }[] = [
    { name: "Mixing", modules: ["four_decks", "stems", "dvs", "controllers", "plugins"] },
    { name: "Assistance and learning", modules: ["assistant", "autopilot", "teacher"] },
    { name: "The show", modules: ["video", "streaming", "crowd", "events", "replay", "sources"] },
    { name: "Karaoke", modules: ["karaoke"] },
  ];

  let root: HTMLElement;
  let plan = $state<Bought>("perpetual");
  /** Bought for someone else: a gift voucher instead of a licence. Buy once only. */
  let asGift = $state(false);
  let giftFor = $state("");
  let giftNote = $state("");
  const gift = $derived(asGift && paidOnce(plan) ? { for: giftFor.trim() || null, note: giftNote.trim() || null } : null);
  let copied = $state<string | null>(null);
  let returnError = $state<string | null>(null);
  async function copy(what: string, text: string) {
    try {
      await navigator.clipboard.writeText(text);
      copied = what;
      setTimeout(() => copied === what && (copied = null), 1500);
    } catch {
      // The line is on the page to copy by hand.
    }
  }
  let edition = $state<Edition>("pro");
  let modules = $state<Module[]>(["stems"]);
  let country = $state("US");
  let promo = $state("");
  let quote = $state<any>(null);
  let quoteError = $state<string | null>(null);
  let done = $state<any>(null);
  /** The buyer's address is settled (`Contact.svelte`): the checkout may show. */
  let reachable = $state(false);
  let trialMsg = $state<string | null>(null);
  let voucher = $state("");
  let voucherMsg = $state<string | null>(null);
  const list = countries();

  const c = $derived(catalog.data);
  const currency = $derived(currencyFor(country));
  const b = $derived(bandOf(country) as Band);
  const chosenModules = $derived(edition === "custom" ? modules : []);
  const PER = $derived(w.per);

  function price(e: Edition, p: Bought = plan): string {
    if (e === "hobbyist") return w.free;
    if (e === "custom") return money(regional(e, p, b, modules.length ? modules : ["four_decks"]), currency);
    return money(regional(e, p, b), currency);
  }

  /** What paying yearly saves against paying monthly for a year, for Pro DJ (all editions keep the same proportion). */
  const saving = $derived.by(() => {
    const m = regional("pro", "monthly", b) * 12;
    const y = regional("pro", "yearly", b);
    return m > 0 ? Math.round((1 - y / m) * 100) : 0;
  });

  function pick(e: Edition, go = true) {
    edition = e;
    if (go) document.getElementById("checkout")?.scrollIntoView({ behavior: reduced() ? "auto" : "smooth" });
    if (!reduced()) gsap.fromTo(`[data-edition="${e}"]`, { scale: 0.98 }, { scale: 1, duration: 0.5, ease: "back.out(3)" });
  }

  const toggle = (m: Module) => (modules = modules.includes(m) ? modules.filter((x) => x !== m) : MODULES.filter((x) => x === m || modules.includes(x)));

  let timer: ReturnType<typeof setTimeout>;
  $effect(() => {
    const body = { edition, plan, country, promo: promo.trim() || null, modules: chosenModules, gift };
    clearTimeout(timer);
    if (edition === "hobbyist") return;
    timer = setTimeout(async () => {
      try {
        quote = await post("/api/quote", body);
        quoteError = null;
      } catch (e) {
        quoteError = (e as Error).message;
      }
    }, 250);
  });

  async function trial() {
    trialMsg = null;
    try {
      done = await post("/api/trial", { edition: edition === "hobbyist" || edition === "custom" ? "full" : edition });
    } catch (e) {
      trialMsg = (e as Error).message;
    }
  }

  async function redeem() {
    voucherMsg = null;
    try {
      done = await post("/api/redeem", { code: voucher });
    } catch (e) {
      voucherMsg = (e as Error).message;
    }
  }

  const has = (e: Edition, m: Module) => !!c?.editions[e]?.modules.includes(m);
  const usd = (n?: number) => (n === undefined ? "—" : `$${n % 1 ? n.toFixed(2) : n}`);

  onMount(() => {
    void catalog.load().then(() => {
      const where = region.country ?? catalog.data?.visitor.country;
      if (where) country = where;
    });
    const q = new URLSearchParams(location.search);
    const want = q.get("edition") as Edition | null;
    if (want && EDITIONS.includes(want)) edition = want;
    // A discount voucher from `/redeem`: its line goes in the promo box, where the quote and every checkout read it.
    const v = q.get("voucher");
    if (v) promo = v;
    // Back from a way to pay that leaves the page (PayPal through Stripe, EPS): finish the order here.
    const back = q.get("order");
    const status = q.get("redirect_status");
    if (back && q.get("via") === "dodo") {
      // Back from Dodo Payments' page: the Worker asks Dodo what was paid, whatever the address says.
      history.replaceState(null, "", `${location.pathname}#checkout`);
      if (q.get("status") === "cancelled") returnError = w.returnError;
      else
        void post("/api/checkout/dodo/finish", { order: back, payment: q.get("payment_id") }).then(
          (r) => (done = r),
          (e) => (returnError = (e as Error).message),
        );
    } else if (back && status) {
      history.replaceState(null, "", `${location.pathname}#checkout`);
      if (status === "succeeded" || status === "pending")
        void post("/api/checkout/stripe/finalize", { order: back }).then(
          (r) => (done = r),
          (e) => (returnError = (e as Error).message),
        );
      else returnError = w.returnError;
    }
    return animate(root);
  });
</script>

<div class="pricing" data-poster="pop" bind:this={root}>
  <header class="head">
    <div class="bg" aria-hidden="true" style:background-image={`url(${shared("download")})`}></div>
    <div class="wrap">
      <p class="eyebrow">{w.eyebrow}</p>
      <h1 class="h1">{@html w.title}</h1>
      <p class="lead">{fill(w.lead, { days: c?.trialDays ?? 7 })}</p>
      <div class="plans" role="radiogroup" aria-label={w.plansAria}>
        {#each ["perpetual", "lifetime", "monthly", "yearly"] as const as p (p)}
          <button role="radio" aria-checked={plan === p} onclick={() => (plan = p)} data-plan={p}>
            {w.plan[p]}{#if p === "yearly" && saving > 0}<span class="save mono">−{saving} %</span>{/if}
          </button>
        {/each}
      </div>
      {#if plan === "lifetime"}<p class="lifetime" data-lifetime-about>{w.lifetimeAbout}</p>{/if}
      <p class="where mono" data-region-price>
        {flag(country)} {fill(w.pricesFor, { country: list.find((x) => x.code === country)?.name ?? country })}{b > 1 ? fill(w.band, { band: BAND_NAME[b] }) : ""} · {currency}
      </p>
    </div>
  </header>

  <section class="wrap finder" aria-labelledby="finder-title">
    <h2 class="h3" id="finder-title">{w.finderTitle}</h2>
    <div class="chips" role="group" aria-label={w.finderAria}>
      {#each FINDER as f (f)}
        <button class="chip" aria-pressed={edition === f} onclick={() => pick(f, false)} data-finder={f}>{w.finder[f]}</button>
      {/each}
    </div>
  </section>

  <section class="wrap cards" aria-label={w.cardsAria}>
    {#each ORDER as e (e)}
      {@const info = c?.editions[e]}
      <article class="ed card" class:chosen={edition === e} class:free={e === "hobbyist"} style:--c={info?.colour ?? "var(--accent)"} data-edition={e} data-reveal>
        <div class="top">
          <span class="dot"></span>
          <h3 class="h3">{info?.name ?? e}</h3>
          {#if edition === e}<span class="badge mono">{w.yourPick}</span>{/if}
        </div>
        <p class="tag">{w.editions[e].tagline}</p>
        <p class="price"><b class="mono" data-price>{price(e)}</b>{#if e !== "hobbyist"}<span>{e === "custom" ? fill(w.from, { per: PER[plan] }) : PER[plan]}</span>{:else}<span>{w.forever}</span>{/if}</p>
        <p class="for">{w.editions[e].forWho}</p>
        {#if e === "hobbyist"}
          <a class="btn ghost" href={RELEASES}>{w.downloadFree}</a>
        {:else}
          <button class="btn {edition === e ? 'primary' : 'ghost'}" onclick={() => pick(e)} data-choose={e}>{edition === e ? w.chosen : fill(w.choose, { name: info?.name ?? e })}</button>
        {/if}
      </article>
    {/each}
  </section>

  <section class="wrap matrix-wrap" aria-labelledby="matrix-title">
    <h2 class="h2" id="matrix-title" data-split>{w.matrixTitle}</h2>
    <p class="lead" data-reveal>{w.matrixLead}</p>
    <div data-reveal><EditionMatrix chosen={edition} onpick={(e) => pick(e)} /></div>
  </section>

  <section class="wrap checkout" id="checkout" aria-labelledby="co-title">
    {#if returnError}<p class="notice" role="alert" data-return-error>{returnError}</p>{/if}
    {#if done?.gift}
      <div class="done card" data-done data-gift-done>
        <p class="eyebrow">🎁</p>
        <h2 class="h2">{t("gift.done")}</h2>
        <p class="lead">{t("gift.doneLead", { edition: c?.editions[done.gift.edition as Edition]?.name ?? done.gift.edition })}</p>
        {#if done.gift.rehearsal}<p class="notice" data-gift-rehearsal>{t("gift.rehearsal")}</p>{/if}
        <label class="field"><span class="mono">{t("gift.link")}</span>
          <span class="copyrow"><input type="text" readonly value={`${location.origin}/redeem?voucher=${encodeURIComponent(done.gift.line)}`} data-gift-link /><button class="btn ghost small" onclick={() => copy("link", `${location.origin}/redeem?voucher=${encodeURIComponent(done.gift.line)}`)}>{copied === "link" ? t("gift.copied") : t("gift.copy")}</button></span>
        </label>
        <label class="field"><span class="mono">{t("gift.line")}</span>
          <span class="copyrow"><textarea readonly rows="3" data-gift-line>{done.gift.line}</textarea><button class="btn ghost small" onclick={() => copy("line", done.gift.line)}>{copied === "line" ? t("gift.copied") : t("gift.copy")}</button></span>
        </label>
        <button class="btn ghost" onclick={() => (done = null)}>{w.back}</button>
      </div>
    {:else if done?.order && (done.instructions || done.processing || (done.licence && done.licence.plan !== "trial" && !done.licence.demo))}
      <Status {done} edition={c?.editions[done.order.edition as Edition]?.name ?? done.order.edition} plan={(w.plan[done.order.plan as "perpetual"] ?? done.order.plan).toLowerCase()} days={c?.trialDays ?? 7} releases={RELEASES} ontrial={trial} onback={() => (done = null)} />
    {:else if done}
      <div class="done card" data-done>
        <p class="eyebrow">{w.doneEyebrow}</p>
        <h2 class="h2">{w.doneTitle}</h2>
        <p class="lead">djmanzo {c?.editions[done.licence.edition as Edition]?.name ?? done.licence.edition}{done.licence.plan === "trial" ? w.doneTrial : ""}{done.licence.demo ? w.doneDemo : ""}.</p>
        <ol class="steps">
          <li>{@html fill(w.step1, { releases: RELEASES })}</li>
          <li>{@html w.step2}</li>
          <li>{@html w.step3}</li>
        </ol>
        <button class="btn ghost" onclick={() => (done = null)}>{w.back}</button>
      </div>
    {:else}
      <div class="co-grid">
        <div class="summary card">
          <p class="eyebrow">{w.yourEdition}</p>
          <h2 class="h2" id="co-title">djmanzo {c?.editions[edition]?.name ?? edition}</h2>
          <p class="dim">{w.editions[edition].tagline}</p>

          {#if edition === "custom" && c}
            <h3 class="mono small-h">{w.modulesTitle}</h3>
            <div class="mods">
              {#each c.modules as m (m.id)}
                <label class="mod"><input type="checkbox" checked={modules.includes(m.id)} onchange={() => toggle(m.id)} /> {w.modules[m.id as Module] ?? m.title} <span class="mono dim">+{money(regional("custom", plan, b, [m.id]), currency)}</span></label>
              {/each}
            </div>
            {#if quote?.better}
              <p class="hint">{fill(w.better, { name: c.editions[quote.better as Edition].name })}<button class="linkish" onclick={() => (edition = quote.better)}>{w.chooseInstead}</button>.</p>
            {/if}
          {/if}

          {#if edition === "hobbyist"}
            <p>{@html fill(w.hobbyistFree, { releases: RELEASES })}</p>
          {:else}
            <div class="row">
              <label class="field"><span class="mono">{w.country}</span>
                <select bind:value={country} data-country>
                  {#each list as x (x.code)}<option value={x.code}>{flag(x.code)} {x.name}</option>{/each}
                </select>
              </label>
              <label class="field"><span class="mono">{w.promo}</span><input type="text" bind:value={promo} placeholder={w.optional} autocomplete="off" spellcheck="false" /></label>
            </div>
            {#if quote?.promo}<p class="hint" role="status">{quote.promo.ok ? "✓ " : ""}{quote.promo.reason}</p>{/if}
            <div class="gift" data-gift>
              <label class="mod"><input type="checkbox" bind:checked={asGift} disabled={!paidOnce(plan)} data-gift-toggle /> 🎁 {t("gift.toggle")}</label>
              {#if !paidOnce(plan)}
                <p class="fine">{t("gift.onlyOnce")}</p>
              {:else if asGift}
                <p class="fine">{t("gift.about")}</p>
                <div class="row">
                  <label class="field"><span class="mono">{t("gift.for")}</span><input type="email" bind:value={giftFor} placeholder="name@example.com" autocomplete="off" data-gift-for /></label>
                  <label class="field"><span class="mono">{t("gift.note")}</span><input type="text" bind:value={giftNote} maxlength="200" data-gift-note /></label>
                </div>
                <p class="fine">{t("gift.forHint")}</p>
              {/if}
            </div>
            <p class="fine">{w.fine}</p>

            <div class="ticket mono" aria-live="polite" data-ticket>
              {#if quote}
                <div><span>{c?.editions[edition]?.name}, {w.plan[plan].toLowerCase()}</span><span>{#if quote.regional !== quote.base}<s>{money(quote.base, quote.currency)}</s> {/if}{money(quote.regional, quote.currency)}</span></div>
                {#if quote.upgrade}<div><span>{w.upgrade}</span><span>− {money(quote.upgrade.credit, quote.currency)}</span></div>{/if}
                {#if quote.discount}<div><span>{fill(w.promoLine, { code: quote.promo.code })}</span><span>− {money(quote.discount, quote.currency)}</span></div>{/if}
                <div class="total"><span>{w.total}</span><span data-total>{money(quote.total, quote.currency)}</span></div>
              {:else if quoteError}
                <p>{quoteError}</p>
              {:else}
                <p>{w.working}</p>
              {/if}
            </div>
          {/if}
        </div>

        <div class="pay card content">
          {#if edition !== "hobbyist"}
            <h3 class="h3">{w.pay}</h3>
            {#if !session.user}
              <SignIn compact back={`/pricing${location.search}#checkout`} why={w.signInWhy} />
            {:else}
              <p class="dim">{@html fill(w.signedAs, { name: session.user.name.replace(/[<>&]/g, "") })}</p>
              <!-- Where the receipt and licence go, settled before a payment (a rehearsal or nothing to pay needs none). -->
              {#if quote && quote.total > 0 && !catalog.data?.pay?.demo}<Contact bind:ready={reachable} />{/if}
              {#if quote && (reachable || quote.total === 0 || catalog.data?.pay?.demo)}
                <Checkout {edition} modules={chosenModules} {plan} {country} {promo} {gift} total={quote.total} display={money(quote.total, quote.currency)} ondone={(r) => (done = r)} />
              {/if}
            {/if}
          {/if}
          <div class="try">
            <h3 class="h3">{w.tryTitle}</h3>
            <p class="dim">{fill(w.tryText, { days: c?.trialDays ?? 7, what: edition === "hobbyist" || edition === "custom" ? w.theFull : fill(w.theEdition, { name: c?.editions[edition]?.name ?? edition }) })}</p>
            {#if session.user}
              <button class="btn ghost" onclick={trial} data-trial>{w.startTrial}</button>
              {#if trialMsg}<p class="notice">{trialMsg}</p>{/if}
            {:else}
              <p class="dim small">{w.signFirst}</p>
            {/if}
          </div>
          <details class="voucher">
            <summary>{w.haveVoucher}</summary>
            {#if session.user}
              <div class="row"><input type="text" bind:value={voucher} placeholder={w.voucherCode} aria-label={w.voucherCode} /><button class="btn ghost" onclick={redeem}>{w.redeem}</button></div>
              {#if voucherMsg}<p class="notice">{voucherMsg}</p>{/if}
            {:else}
              <p class="dim small">{w.signToRedeem}</p>
            {/if}
          </details>
        </div>
      </div>
    {/if}
  </section>

  <section class="wrap market" aria-labelledby="mk-title">
    <h2 class="h2" id="mk-title" data-split>{w.marketTitle}</h2>
    <p class="lead" data-reveal>{w.marketLead}</p>
    <div class="card table" data-reveal>
      <table>
        <thead><tr>{#each w.marketCols as col (col)}<th scope="col">{col}</th>{/each}</tr></thead>
        <tbody>
          {#each c?.market ?? [] as r (r.product)}
            <tr><th scope="row"><a href={r.source} rel="noopener noreferrer" target="_blank">{r.product}</a></th><td class="mono">{usd(r.perpetual)}</td><td class="mono">{usd(r.monthly)}</td><td class="mono">{usd(r.yearly)}</td><td class="dim">{dataWord(RIVAL_NOTES, r.note, i18n.lang)}</td></tr>
          {/each}
        </tbody>
      </table>
    </div>
  </section>
</div>

<style>
  /* What a lifetime licence adds, under the plans while it is chosen. */
  .lifetime {
    margin: 12px 0 0;
    max-width: 62ch;
    font-size: 14px;
    color: var(--dim);
  }
  .pricing {
    padding-bottom: 80px;
  }
  .head {
    position: relative;
    padding: calc(var(--bar) + 72px) 0 48px;
    overflow: hidden;
    isolation: isolate;
  }
  .head .bg {
    position: absolute;
    inset: 0;
    z-index: -1;
    background-size: cover;
    background-position: center 60%;
    opacity: 0.35;
    mask-image: linear-gradient(180deg, black, transparent 90%);
  }
  .plans {
    display: inline-flex;
    flex-wrap: wrap;
    max-width: 100%;
    gap: 4px;
    padding: 4px;
    margin-top: 32px;
    border: 1px solid var(--line);
    border-radius: 12px;
    background: color-mix(in srgb, var(--surface) 80%, transparent);
  }
  .plans button {
    font: 600 14px/1 var(--body);
    padding: 11px 18px;
    border: 0;
    border-radius: 9px;
    background: none;
    color: var(--dim);
    cursor: pointer;
    display: inline-flex;
    gap: 8px;
    align-items: center;
  }
  .plans button[aria-checked="true"] {
    background: var(--accent);
    color: var(--on-accent);
  }
  .save {
    font-size: 11px;
    padding: 3px 6px;
    border-radius: 5px;
    background: color-mix(in srgb, var(--accent-2) 25%, transparent);
    color: var(--text);
  }
  .plans button[aria-checked="true"] .save {
    background: color-mix(in srgb, var(--on-accent) 18%, transparent);
    color: var(--on-accent);
  }
  .where {
    font-size: 12px;
    color: var(--dim);
    margin: 14px 0 0;
  }
  .finder {
    margin-top: 8px;
  }
  .chips {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    margin-top: 12px;
  }
  .cards {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(250px, 1fr));
    gap: 14px;
    margin-top: 28px;
  }
  .ed {
    display: flex;
    flex-direction: column;
    gap: 10px;
    padding: 22px;
    position: relative;
    transition:
      border-color 0.25s,
      box-shadow 0.25s,
      transform 0.25s;
  }
  .ed:hover {
    transform: translateY(-3px);
  }
  .ed.chosen {
    border-color: var(--accent);
    box-shadow: 0 0 0 1px var(--accent), 0 24px 60px -24px color-mix(in srgb, var(--accent) 55%, transparent);
  }
  .ed.free {
    background: linear-gradient(160deg, color-mix(in srgb, var(--accent-2) 10%, var(--surface)), var(--surface));
  }
  .top {
    display: flex;
    align-items: center;
    gap: 10px;
    flex-wrap: wrap;
  }
  .dot {
    width: 10px;
    height: 10px;
    border-radius: 50%;
    background: var(--c);
    box-shadow: 0 0 12px var(--c);
  }
  .badge {
    font-size: 10px;
    letter-spacing: 0.06em;
    text-transform: uppercase;
    color: var(--accent);
    margin-inline-start: auto;
  }
  .tag,
  .for {
    margin: 0;
    color: var(--dim);
    font-size: 14px;
  }
  .for {
    flex: 1;
  }
  .price {
    margin: 4px 0 0;
    display: flex;
    align-items: baseline;
    gap: 8px;
  }
  .price b {
    font-size: 30px;
    font-weight: 500;
    letter-spacing: -0.02em;
  }
  .price span {
    color: var(--dim);
    font-size: 13px;
  }
  .matrix-wrap,
  .checkout,
  .market {
    margin-top: clamp(72px, 9vw, 120px);
  }
  .table {
    margin-top: 28px;
    overflow-x: auto;
  }
  table {
    width: 100%;
    border-collapse: collapse;
    font-size: 14px;
  }
  thead th {
    position: sticky;
    top: 0;
    background: var(--surface);
    z-index: 1;
  }
  th,
  td {
    padding: 12px 14px;
    text-align: start;
    border-bottom: 1px solid var(--line);
    white-space: nowrap;
  }
  tbody th {
    font-weight: 500;
  }
  .table a {
    color: var(--text);
  }
  .co-grid {
    display: grid;
    grid-template-columns: 1.1fr 1fr;
    gap: 16px;
    align-items: start;
  }
  @media (max-width: 960px) {
    .co-grid {
      grid-template-columns: 1fr;
    }
  }
  .summary,
  .pay,
  .gift {
    margin: 14px 0 4px;
    padding: 12px 14px;
    border: 1px dashed color-mix(in srgb, var(--accent) 45%, var(--line));
    border-radius: 12px;
  }
  .copyrow {
    display: flex;
    gap: 8px;
    align-items: start;
  }
  .copyrow input,
  .copyrow textarea {
    flex: 1;
    min-width: 0;
    font: 12px/1.4 var(--mono);
    word-break: break-all;
  }
  .done {
    padding: 26px;
  }
  .small-h {
    font-size: 11px;
    letter-spacing: 0.14em;
    text-transform: uppercase;
    color: var(--dim);
    font-weight: 500;
    margin: 22px 0 8px;
  }
  .mods {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(220px, 1fr));
    gap: 6px;
  }
  .mod {
    display: flex;
    gap: 8px;
    align-items: center;
    font-size: 14px;
  }
  .mod span {
    margin-inline-start: auto;
    font-size: 12px;
  }
  .row {
    display: flex;
    flex-wrap: wrap;
    gap: 12px;
    margin-top: 20px;
  }
  .field {
    display: grid;
    gap: 6px;
    flex: 1 1 200px;
  }
  .field span {
    font-size: 11px;
    letter-spacing: 0.12em;
    text-transform: uppercase;
    color: var(--dim);
  }
  select,
  input[type="text"] {
    font: inherit;
    padding: 11px 12px;
    border-radius: 9px;
    border: 1px solid var(--line);
    background: var(--bg);
    color: var(--text);
    min-width: 0;
  }
  .hint {
    color: var(--accent);
    font-size: 14px;
  }
  .linkish {
    font: inherit;
    color: inherit;
    background: none;
    border: 0;
    text-decoration: underline;
    cursor: pointer;
    padding: 0;
  }
  .fine {
    font-size: 12px;
    color: var(--dim);
    margin: 14px 0 0;
  }
  .ticket {
    margin-top: 20px;
    border-top: 1px dashed var(--line);
    padding-top: 14px;
    font-size: 14px;
    display: grid;
    gap: 8px;
  }
  .ticket div {
    display: flex;
    justify-content: space-between;
    gap: 12px;
  }
  .ticket s {
    color: var(--dim);
  }
  .ticket .total {
    font-size: 20px;
    color: var(--text);
    border-top: 1px solid var(--line);
    padding-top: 10px;
  }
  .try {
    margin-top: 28px;
    padding-top: 22px;
    border-top: 1px solid var(--line);
  }
  .voucher {
    margin-top: 20px;
  }
  .voucher summary {
    cursor: pointer;
    color: var(--dim);
  }
  .small {
    font-size: 13px;
  }
  .steps {
    padding-inline-start: 20px;
    color: var(--dim);
  }
  .steps :global(a) {
    color: var(--accent);
  }
</style>
