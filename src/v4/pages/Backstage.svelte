<!--
  Backstage, for the crew: how the shop is doing, codes to mint, signed
  vouchers to give away, wishes to
  stamp, words to read before they go public, orders waiting on a transfer,
  the blog desk where drafts are written in many languages, and the videos
  the plaza shows, and who may open it. Each is a flight case: open the one
  you need. Loaded only for a session on the list (App.svelte); the Worker
  refuses every one of its calls to anyone else as a call that is not there.
-->
<script lang="ts">
  import { onMount } from "svelte";
  import { api, post } from "../../lib/api";
  import { session } from "../../lib/session.svelte";
  import { EDITIONS, EDITION_INFO, MODULES, PLANS, money, paidOnce, type Edition, type Plan } from "../../../shared/catalog";
  import { explain, readList } from "../../../shared/giftlist";
  import { GENRES } from "../../lib/genres";
  import { href } from "../router";
  import { VIDEO_PLACES } from "../videos";
  import Heat from "../backstage/Heat.svelte";
  import Lines from "../backstage/Lines.svelte";
  import MoneyView from "../backstage/Money.svelte";
  import Reach from "../backstage/Reach.svelte";
  import { amounts, change } from "../backstage/stats";
  import type { Insight, Money, Report } from "../backstage/types";


  let token = $state("");
  let error = $state<string | null>(null);
  let overview = $state<any>(null);

  async function ownerLogin(e: SubmitEvent) {
    e.preventDefault();
    error = null;
    try {
      await post("/api/auth/owner", { token });
      await session.refresh();
      await refresh();
    } catch (e2) {
      error = (e2 as Error).message;
    }
  }

  async function refresh() {
    if (!session.admin) return;
    try {
      overview = await api("/api/admin/overview");
    } catch (e) {
      error = (e as Error).message;
    }
  }
  onMount(refresh);
  // The Worker answers /backstage as a page that is not there, for everyone; the tab says where the crew is.
  onMount(() => {
    const before = document.title;
    document.title = "Backstage — djmanzo";
    return () => (document.title = before);
  });

  // --- Codes --------------------------------------------------------------------
  let kind = $state<"percent" | "fixed" | "voucher">("percent");
  let value = $state(20);
  let edits = $state<Edition[]>([]);
  let plans = $state<Plan[]>([]);
  let grantEdition = $state<Edition>("pro");
  let grantPlan = $state<Plan>("monthly");
  let months = $state(3);
  let mode = $state<"general" | "individual">("general");
  let count = $state(10);
  let prefix = $state("MANZO");
  let exact = $state("");
  let emails = $state("");
  let maxUses = $state<number | null>(null);
  let expires = $state("");
  let campaign = $state("");
  let minted = $state<{ code: string; boundTo: string | null }[]>([]);
  let promos = $state<any[]>([]);

  async function mint(e: SubmitEvent) {
    e.preventDefault();
    error = null;
    try {
      const r = await post("/api/admin/promos", {
        kind,
        value: kind === "fixed" ? Math.round(value * 100) : value,
        grants: kind === "voucher" ? { edition: grantEdition, plan: grantPlan, months: paidOnce(grantPlan) ? undefined : months } : null,
        editions: edits,
        plans,
        maxUses: mode === "general" ? maxUses : 1,
        expires: expires ? new Date(expires).getTime() : null,
        campaign: campaign || null,
        ...(mode === "individual" ? { boundTo: emails } : exact ? { code: exact } : { count, prefix }),
      });
      minted = r.codes;
      await loadPromos();
    } catch (e2) {
      error = (e2 as Error).message;
    }
  }
  async function loadPromos() {
    promos = (await api("/api/admin/promos")).sort((a: any, b: any) => (a.code < b.code ? -1 : 1));
  }
  async function togglePromo(code: string, active: boolean) {
    await api(`/api/admin/promos/${code}`, { method: "PATCH", json: { active } });
    await loadPromos();
  }
  function csv(): string {
    return "code,bound_to\n" + minted.map((m) => `${m.code},${m.boundTo ?? ""}`).join("\n");
  }

  // --- Sign-in with an account people already have (worker/signin.ts) ------------------
  let signView = $state<any>(null);
  let signDraft = $state<Record<string, string>>({});
  let signMsg = $state<string | null>(null);
  async function loadSignin() {
    signView = await api("/api/admin/signin").catch((e) => ((signMsg = (e as Error).message), null));
  }
  async function saveSignin(e: SubmitEvent) {
    e.preventDefault();
    signMsg = null;
    const values = Object.fromEntries(Object.entries(signDraft).filter(([, v]) => v !== undefined && v !== ""));
    try {
      signView = await api("/api/admin/signin", { method: "PUT", json: { values } });
      signDraft = {};
      signMsg = "Saved. The sign-in buttons follow within half a minute, here and in djmanzo.";
    } catch (err) {
      signMsg = (err as Error).message;
    }
  }
  async function clearSignin(key: string) {
    signMsg = null;
    try {
      signView = await api("/api/admin/signin", { method: "PUT", json: { values: { [key]: "" } } });
      signMsg = `${key} cleared here; the Worker secret of that name, if any, is used again.`;
    } catch (err) {
      signMsg = (err as Error).message;
    }
  }

  // --- How the shop takes money (worker/payments.ts) ------------------------------------
  const PAY_FIELDS: { key: string; label: string; secret: boolean; hint: string; area?: boolean }[] = [
    { key: "STRIPE_PUBLISHABLE_KEY", label: "Stripe publishable key", secret: false, hint: "pk_live_… (Stripe → Developers → API keys)" },
    { key: "STRIPE_SECRET_KEY", label: "Stripe secret key", secret: true, hint: "sk_live_… or a restricted rk_live_…" },
    { key: "STRIPE_WEBHOOK_SECRET", label: "Stripe webhook signing secret", secret: true, hint: "whsec_… of the endpoint /api/webhooks/stripe" },
    { key: "PAYPAL_CLIENT_ID", label: "PayPal client id", secret: false, hint: "PayPal developer → Apps & Credentials" },
    { key: "PAYPAL_CLIENT_SECRET", label: "PayPal secret", secret: true, hint: "" },
    { key: "PAYPAL_ENV", label: "PayPal mode", secret: false, hint: "live or sandbox" },
    { key: "DODO_API_KEY", label: "Dodo Payments API key", secret: true, hint: "Dodo dashboard → Developer → API keys (optional, beside Stripe)" },
    { key: "DODO_PRODUCT_EUR", label: "Dodo product, euro prices", secret: false, hint: "pdt_… of a one-time, pay-what-you-want product priced in EUR" },
    { key: "DODO_PRODUCT_USD", label: "Dodo product, dollar prices", secret: false, hint: "pdt_… of the same kind priced in USD; without it Dodo is offered for euro prices only" },
    { key: "DODO_WEBHOOK_SECRET", label: "Dodo webhook signing secret", secret: true, hint: "whsec_… of the endpoint /api/webhooks/dodo" },
    { key: "DODO_ENV", label: "Dodo mode", secret: false, hint: "live or test; unset, the key's prefix says (dodo_live_…)" },
    { key: "BANK_TRANSFER_DETAILS", label: "Bank transfer details", secret: false, hint: "Shown to a buyer who pays by transfer: account holder, IBAN, BIC", area: true },
    { key: "DEMO_MODE", label: "Demo checkout", secret: false, hint: "auto (on until a real way to pay is set), on, or off" },
    { key: "RESEND_API_KEY", label: "E-mail: Resend API key", secret: true, hint: "re_… (resend.com → API Keys): codes, receipts and licences go out through it" },
    { key: "MAIL_FROM", label: "E-mail: from", secret: false, hint: "djmanzo <hello@your-domain> — a domain verified at Resend" },
    { key: "RECEIPT_NOTE", label: "Receipt note", secret: false, hint: "One line on every receipt, e.g. how VAT is handled" },
  ];
  let payView = $state<any>(null);
  let payDraft = $state<Record<string, string>>({});
  let payMsg = $state<string | null>(null);
  let payCheck = $state<any>(null);
  async function loadPayments() {
    payView = await api("/api/admin/payments").catch((e) => ((payMsg = (e as Error).message), null));
  }
  async function savePayments(e: SubmitEvent) {
    e.preventDefault();
    payMsg = null;
    const values = Object.fromEntries(Object.entries(payDraft).filter(([, v]) => v !== undefined && v !== ""));
    try {
      payView = await api("/api/admin/payments", { method: "PUT", json: { values, wallets: payView?.wallets } });
      payDraft = {};
      payMsg = "Saved. The shop uses it within half a minute.";
    } catch (err) {
      payMsg = (err as Error).message;
    }
  }
  async function clearPayment(key: string) {
    payMsg = null;
    try {
      payView = await api("/api/admin/payments", { method: "PUT", json: { values: { [key]: "" } } });
      payMsg = `${key} cleared here; the Worker secret of that name, if any, is used again.`;
    } catch (err) {
      payMsg = (err as Error).message;
    }
  }
  async function checkPayments() {
    payCheck = null;
    try {
      payCheck = await post("/api/admin/payments/check");
    } catch (err) {
      payMsg = (err as Error).message;
    }
  }
  async function registerApplePay() {
    payMsg = null;
    try {
      const r = await post("/api/admin/payments/apple-pay");
      payMsg = `Registered ${r.domain} with Stripe: Apple Pay ${r.applePay ?? "?"}, Google Pay ${r.googlePay ?? "?"}.`;
    } catch (err) {
      payMsg = (err as Error).message;
    }
  }

  // --- A licence, granted straight into an account (checkout.grant) --------------------
  let gWho = $state("");
  let gEdition = $state<Edition>("pro");
  let gModules = $state<string[]>([]);
  let gPlan = $state<"perpetual" | "lifetime" | "yearly" | "monthly" | "trial">("perpetual");
  let gMonths = $state(12);
  let gWhy = $state("");
  let granted = $state<{ licence: { id: string; edition: string; plan: string; expires: number | null }; order: { name?: string; email?: string } } | null>(null);
  let grantError = $state<string | null>(null);

  async function grantLicence(e: SubmitEvent) {
    e.preventDefault();
    grantError = null;
    granted = null;
    try {
      granted = await post("/api/admin/licences", { who: gWho, edition: gEdition, modules: gModules, plan: gPlan, months: gMonths, why: gWhy || null });
    } catch (err) {
      grantError = (err as Error).message;
    }
  }

  // --- The crew's password (auth.setAdminPassword) -------------------------------------
  let pwState = $state<{ set: boolean; at: number | null } | null>(null);
  let pw1 = $state("");
  let pw2 = $state("");
  let pwMsg = $state<string | null>(null);
  async function loadPassword() {
    pwState = await api("/api/admin/password").catch(() => null);
  }
  async function setPassword(e: SubmitEvent) {
    e.preventDefault();
    pwMsg = null;
    if (pw1 !== pw2) return void (pwMsg = "The two do not match.");
    try {
      await api("/api/admin/password", { method: "PUT", json: { password: pw1 } });
      pw1 = pw2 = "";
      pwMsg = "Saved. Everyone on the list gives it once in each browser from now on; the crew token still works.";
      await loadPassword();
    } catch (err) {
      pwMsg = (err as Error).message;
    }
  }

  // --- Who may open Backstage (auth.isCrew; GET/PUT /api/admin/backstage) -----------------
  interface Access {
    /** The owner, in words: the address is not sent. */
    floor: string;
    /** ADMIN_EMAILS, as set on the Worker. */
    worker: string[];
    /** The list kept here. */
    emails: string[];
    at: number | null;
    by: string | null;
    most: number;
    /** The address of the account looking, which it cannot take off. */
    you: string | null;
  }
  let access = $state<Access | null>(null);
  let accessAdd = $state("");
  let accessMsg = $state<string | null>(null);
  async function loadAccess() {
    try {
      access = await api("/api/admin/backstage");
    } catch (e) {
      accessMsg = (e as Error).message;
    }
  }
  async function saveAccess(emails: string[], said: string): Promise<boolean> {
    accessMsg = null;
    try {
      access = await api("/api/admin/backstage", { method: "PUT", json: { emails } });
      accessMsg = said;
      return true;
    } catch (e) {
      accessMsg = (e as Error).message;
      return false;
    }
  }
  async function addAccess(e: SubmitEvent) {
    e.preventDefault();
    const more = accessAdd.split(/[\s,;]+/).filter(Boolean);
    if (!access || !more.length) return;
    if (await saveAccess([...access.emails, ...more], `Added: ${more.join(", ").toLowerCase()}.`)) accessAdd = "";
  }

  // --- Signed vouchers (worker/voucher.ts) and gift codes for a list (shared/giftlist.ts) ---
  let vEdition = $state<Edition>("full");
  let vModules = $state<string[]>([]);
  let vPercent = $state(100);
  let vUntil = $state("");
  let vFor = $state("");
  let vNote = $state("");
  let vCount = $state(1);
  /** Who can take it: anybody holding it, named accounts and addresses, or a list behind one common code. */
  let vWho = $state<"anybody" | "named" | "list">("anybody");
  let vList = $state("");
  let vMost = $state(1);
  let vPassOn = $state(false);
  let vCode = $state("");
  let made = $state<{ id: string; line: string; link: string }[]>([]);
  let madeView = $state<any>(null);
  let madeRefused = $state<string[]>([]);
  let vouchers = $state<any[]>([]);
  let copied = $state<string | null>(null);
  let vFind = $state("");
  let vKind = $state<"all" | "list" | "campaign" | "gift" | "discount" | "open">("all");
  let opened = $state<string | null>(null);
  let openView = $state<any>(null);

  /** The list as the shop will read it, and what the code will do, before it is made. */
  const vRead = $derived(vWho === "list" ? readList(vList, vMost) : { entries: [], refused: [] });
  const vPreview = $derived(
    explain({
      gives: vPercent >= 100 ? "gift" : "discount",
      what: `djmanzo ${EDITION_INFO[vEdition].name}`,
      percent: vPercent,
      until: vUntil ? Math.floor(new Date(`${vUntil}T23:59:59Z`).getTime() / 1000) : null,
      list: vWho === "list" && vRead.entries.length ? { entries: vRead.entries, most: vMost, passOn: vPassOn } : null,
      held: vWho === "named" ? vFor.split("\n").filter((s) => s.trim()).length : 0,
    }),
  );
  const shownVouchers = $derived(
    vouchers.filter((v) => {
      const q = vFind.trim().toLowerCase();
      if (q && ![v.id, v.note, v.campaign].some((x) => String(x ?? "").toLowerCase().includes(q))) return false;
      if (vKind === "list") return !!v.list;
      if (vKind === "campaign") return !!v.campaign;
      if (vKind === "gift") return v.percent >= 100;
      if (vKind === "discount") return v.percent < 100;
      if (vKind === "open") return !v.revoked && !v.taken;
      return true;
    }),
  );

  async function loadCsv(e: Event) {
    const f = (e.currentTarget as HTMLInputElement).files?.[0];
    if (f) vList = await f.text();
  }

  async function makeVouchers(e: SubmitEvent) {
    e.preventDefault();
    error = null;
    try {
      const one = vWho === "list" || !!vCode.trim();
      const r = await post("/api/admin/vouchers", {
        edition: vEdition,
        ...(vEdition === "custom" ? { modules: vModules } : {}),
        percent: vPercent,
        // The last day, to its last second, UTC.
        until: vUntil ? Math.floor(new Date(`${vUntil}T23:59:59Z`).getTime() / 1000) : null,
        for: vWho === "named" ? vFor.split("\n").map((s) => s.trim()).filter(Boolean) : [],
        ...(vWho === "list" ? { list: vList, listMost: vMost, passOn: vPassOn } : {}),
        ...(vCode.trim() ? { code: vCode.trim() } : {}),
        note: vNote,
        count: one ? 1 : vCount,
      });
      made = r.vouchers;
      madeView = r.view;
      madeRefused = r.refused ?? [];
      await loadVouchers();
    } catch (e2) {
      error = (e2 as Error).message;
    }
  }
  /*
    Outreach: one letter, many people, a gift each.

    A writer drafts the letter -- OpenRouter's free models on the owner's
    free key, Claude on theirs, or Workers AI -- and the crew edits it. The
    gifts are not made here: each person's is made at the moment their
    letter is sent (their own code, their domain's code, or signed lines),
    so a clock does not start while a campaign sits unsent. Replies arrive
    by mail and are answered from here.
  */
  type GiftMode = "code" | "domain" | "lines" | "none";
  interface Campaign {
    id: string; name: string; subject: string; body: string; edition: string; percent: number; per_contact: number; valid_days: number; created: number;
    gift_mode: GiftMode; gift_most: number; gift_pass_on: number; writer: string;
    queued: number; sent: number; failed: number; lastSent: number | null;
    gift: { given: number; taken: number; allowed: number; used: number; unused: number; passedOn: number; withdrawn: number };
    replies: { all: number; unseen: number; answered: number };
  }
  interface Reply { id: string; campaign: string | null; email: string; subject: string; body: string; own: string; at: number; seen: number; answered: number | null; answer: string | null; answered_by: string | null; answer_writer?: string | null }
  /** One writer as the picker knows it (`worker/writers.ts`). */
  interface WriterPick { id: string; label: string; ready: boolean }
  /** One writer as "AI writers" shows it: its key (masked) and model settings, the model in use, its kept list. */
  interface WriterRow extends WriterPick {
    kind: string;
    key: { field: string; set: boolean; from: string | null; shown: string } | null;
    model: { field: string; set: boolean; from: string | null; shown: string };
    inUse: string | null;
    models: { id: string; name: string }[] | null;
    free: string | null;
    keysPage: string;
  }
  /** One writer's draft, as kept (`outreach_draft`). */
  interface DraftCard { id: string; kind: "letter" | "answer"; writer: string; model: string; subject: string; body: string; ms: number; error: string | null }
  let outreach = $state<{
    campaigns: Campaign[];
    replies: Reply[];
    unread: number;
    mailReady: boolean;
    claudeReady: boolean;
    writers: { claude: boolean; openrouter: boolean; workersAi: boolean; preferred: string | null; list: WriterPick[] };
    keysPage: string;
    replyTo: string;
    aiProvider: string;
  } | null>(null);
  let writerInfo = $state<{ models: { id: string; name: string; context: number }[]; key: { set: boolean; ok?: boolean; remaining?: number | null; limit?: number | null; said?: string }; chosen: string | null; keysPage: string; list: WriterRow[]; unreadable?: boolean } | null>(null);
  let oWriter = $state("");
  let oModel = $state("");
  let oKey = $state("");
  let oAbout = $state("");
  let oTone = $state("warm, short, no hype");
  let oSubject = $state("");
  let oBody = $state("");
  let oBy = $state("");
  /** The kept draft the letter in the form came from: a campaign made from it takes its writer from the server's record. */
  let oDraft = $state("");
  let oContacts = $state("");
  let oName = $state("");
  let oEdition = $state("pro");
  let oPercent = $state(100);
  let oPer = $state(1);
  let oDays = $state(90);
  let oGift = $state<GiftMode>("code");
  let oMost = $state(1);
  let oPassOn = $state(false);
  let oBusy = $state("");
  let oSaid = $state("");
  let campOpen = $state<string | null>(null);
  let oPeople = $state<any[]>([]);
  let rUnread = $state(false);
  let rCampaign = $state("");
  let rFind = $state("");
  let rOpen = $state<string | null>(null);
  let rWhole = $state<string | null>(null);
  let rSubject = $state("");
  let rText = $state("");
  let rHint = $state("");
  let rDraft = $state("");

  /*
    Writers side by side: the ones ticked are asked for the same letter, or
    the same answer, at once (four at most), and their drafts are laid out
    to choose from. Failures stay on the table in words, because a writer
    that refused is something the crew needs to see.
  */
  const COMPARE_MOST = 4;
  let cmpPick = $state<string[]>([]);
  let cmpBusy = $state("");
  let cmp = $state<{ for: string; drafts: DraftCard[] } | null>(null);
  let wKey = $state<Record<string, string>>({});
  let wTyped = $state<Record<string, string | null>>({});
  let wChecked = $state<Record<string, { ok: boolean | null; said: string }>>({});
  let wBusy = $state("");
  const writerLabel = (id: string) => outreach?.writers.list?.find((w) => w.id === id)?.label ?? id;
  /** The row of the writer picked for this letter, for its models. */
  const pickedRow = $derived(writerInfo?.list?.find((w) => w.id === oWriter) ?? null);
  const readyCount = $derived((writerInfo?.list ?? []).filter((w) => w.ready).length);

  const GIFT_MODES: [GiftMode, string][] = [
    ["code", "A code each"],
    ["domain", "A code per domain"],
    ["lines", "Signed lines each"],
    ["none", "No gift"],
  ];
  /** What each person will be given, in words, before the campaign is made. */
  const giftSaid = $derived(
    oGift === "none"
      ? "A letter and nothing else."
      : oGift === "lines"
        ? `Each person gets ${oPer === 1 ? "a signed line" : `${oPer} signed lines`} held to their address, pasted into djmanzo or taken at /redeem, good for ${oDays} days from the day it is sent.`
        : oGift === "code"
          ? `Each person gets their own code, which they can take ${oMost === 1 ? "once" : `${oMost} times`}${oPassOn ? ", and pass on: a friend who takes it names them, and it counts against their takes" : ""}; good for ${oDays} days from the day it is sent.`
          : `Everyone written to at the same domain shares one code, ${oMost} ${oMost === 1 ? "take" : "takes"} for the whole domain${oPassOn ? "; a friend can take it by naming the domain or a listed address" : ""}. People at gmail.com, outlook.com and other free-mail domains get their own code instead. Good for ${oDays} days from the day it is sent.`,
  );
  /** The letter as the first person on the list will read it. */
  const oPreview = $derived.by(() => {
    const first = oContacts.split(/\n/).map((l) => l.match(/[^\s<>,;"']+@[^\s<>,;"']+/)?.[0]).find(Boolean) ?? "ana@example.org";
    const name = oContacts.split(/\n/).find((l) => l.includes(first))?.replace(/<[^>]*>|[^\s<>,;"']+@[^\s<>,;"']+|[,;"']/g, "").trim() || first.split("@")[0];
    const code = "MANZO-GIFT-7K3QXW";
    const link = `${location.origin}/redeem?id=${code}`;
    const lines = oGift === "none" ? [] : oGift === "lines" ? ["djmanzo-voucher-1.eyJ2Ijox…"] : [`Your gift code: ${code}`, `Take it here: ${link}`];
    let out = oBody.replaceAll("{name}", name).replaceAll("{email}", first);
    const placed = oGift !== "none" && oGift !== "lines" && (out.includes("{code}") || out.includes("{link}"));
    out = out.replaceAll("{code}", oGift === "code" || oGift === "domain" ? code : "").replaceAll("{link}", oGift === "code" || oGift === "domain" ? link : "");
    if (out.includes("{vouchers}")) out = out.replaceAll("{vouchers}", lines.join("\n"));
    else if (lines.length && !placed) out = `${out.trimEnd()}\n\n${lines.join("\n")}`;
    return { to: first, text: out };
  });
  const shownReplies = $derived(
    (outreach?.replies ?? []).filter(
      (r) =>
        (!rUnread || !r.seen) &&
        (!rCampaign || r.campaign === rCampaign) &&
        (!rFind.trim() || [r.email, r.subject, r.body].some((x) => x.toLowerCase().includes(rFind.trim().toLowerCase()))),
    ),
  );
  const campaignName = (id: string | null) => outreach?.campaigns.find((c) => c.id === id)?.name ?? null;
  const totals = $derived.by(() => {
    const cs = outreach?.campaigns ?? [];
    const sum = (f: (c: Campaign) => number) => cs.reduce((n, c) => n + f(c), 0);
    return { sent: sum((c) => c.sent), queued: sum((c) => c.queued), failed: sum((c) => c.failed), taken: sum((c) => c.gift.taken), allowed: sum((c) => c.gift.allowed), passedOn: sum((c) => c.gift.passedOn) };
  });

  /*
    The AI the site speaks through, and on which model.

    The free list is fetched from OpenRouter rather than written down here:
    what is free there changes week to week, so a list in this file would be
    wrong by the time anyone read it.
  */
  let ai = $state<{ models: { id: string; name: string; context: number }[]; chosen: string; provider: string } | null>(null);
  /** Set one Worker setting from a menu, the way the payments form sets one. */
  async function saveField(key: string, value: string) {
    await api("/api/admin/payments", { method: "PUT", json: { values: { [key]: value } } });
    await Promise.all([loadAi(), loadOutreach(), loadWriters()]);
  }

  async function loadAi() {
    ai = await api("/api/admin/ai/free-models");
  }

  /** What the pasted list looks like before a word of it is sent. */
  let oChecked = $state<{ email: string; verdict: string; why: string; meant?: string }[] | null>(null);
  async function checkContacts() {
    oBusy = "check";
    oChecked = null;
    try {
      const r = await post<{ checked: { email: string; verdict: string; why: string; meant?: string }[] }>("/api/admin/outreach/check", { contacts: oContacts });
      oChecked = r.checked;
    } catch (e) {
      oSaid = (e as Error).message;
    } finally {
      oBusy = "";
    }
  }
  /** Take the suggestions the check made, so a typo is fixed in one press. */
  function applyMeant() {
    let text = oContacts;
    for (const c of oChecked ?? []) if (c.meant) text = text.split(c.email).join(c.meant);
    oContacts = text;
    oChecked = null;
  }

  /** How each campaign and writer did (`worker/campaigns.ts`): read beside the dashboard, and not in its way if it fails. */
  let reach = $state<Insight | null>(null);
  async function loadOutreach() {
    const [board, how] = await Promise.all([api("/api/admin/outreach"), api<Insight>("/api/admin/outreach/insight").catch(() => null)]);
    outreach = board;
    reach = how;
    if (!oWriter && outreach?.writers.preferred) oWriter = outreach.writers.preferred;
    if (!writerInfo) await loadWriters();
  }
  async function loadWriters(fresh = false) {
    writerInfo = await api(`/api/admin/outreach/writers${fresh ? "?fresh=1" : ""}`).catch(() => null);
  }
  async function saveKey() {
    oBusy = "key";
    oSaid = "";
    try {
      await api("/api/admin/payments", { method: "PUT", json: { values: { OPENROUTER_API_KEY: oKey.trim() } } });
      oKey = "";
      oWriter = "openrouter";
      await loadWriters(true);
      outreach = await api("/api/admin/outreach");
      oSaid = "The OpenRouter key is saved, sealed.";
    } catch (e) {
      oSaid = (e as Error).message;
    } finally {
      oBusy = "";
    }
  }
  async function askWriter() {
    oBusy = "draft";
    oSaid = "";
    try {
      const r = await post<{ subject: string; body: string; by: string; draft: string }>("/api/admin/outreach/draft", {
        about: oAbout, tone: oTone, subject: oSubject || undefined, body: oBody || undefined,
        writer: oWriter || undefined, model: oModel.trim() || undefined, gift: oGift,
      });
      oSubject = r.subject || oSubject;
      oBody = r.body || oBody;
      oBy = r.by;
      oDraft = r.draft;
    } catch (e) {
      oSaid = (e as Error).message;
    } finally {
      oBusy = "";
    }
  }
  async function loadContactsFile(e: Event) {
    const f = (e.currentTarget as HTMLInputElement).files?.[0];
    if (f) oContacts = await f.text();
  }
  async function startCampaign(e: Event) {
    e.preventDefault();
    oBusy = "create";
    oSaid = "";
    try {
      const r = await post<{ contacts: number }>("/api/admin/outreach/campaigns", {
        name: oName || oSubject, subject: oSubject, body: oBody, contacts: oContacts,
        edition: oEdition, percent: oPercent, per_contact: oPer, valid_days: oDays,
        gift_mode: oGift, gift_most: oMost, gift_pass_on: oPassOn, draft: oDraft || undefined,
      });
      oSaid = `${r.contacts} in the list, none written to yet.`;
      oContacts = "";
      oDraft = "";
      oBy = "";
      await loadOutreach();
    } catch (err) {
      oSaid = (err as Error).message;
    } finally {
      oBusy = "";
    }
  }
  async function sendCampaign(c: Campaign) {
    const what = c.gift_mode === "none" ? "" : c.gift_mode === "domain" ? " Each domain's code is made as its first letter goes." : " Each is given their own gift as it goes.";
    if (!confirm(`Write to ${c.queued} ${c.queued === 1 ? "person" : "people"}?${what}`)) return;
    oBusy = c.id;
    oSaid = "";
    try {
      const r = await post<{ sent: number; failed: number; left: number }>(`/api/admin/outreach/campaigns/${encodeURIComponent(c.id)}/send`, { limit: 50 });
      oSaid = `${r.sent} sent, ${r.failed} failed, ${r.left} still waiting${r.left ? " — send again for the next fifty" : ""}.`;
      await loadOutreach();
      if (campOpen === c.id) await openCampaign(c.id, true);
    } catch (e) {
      oSaid = (e as Error).message;
    } finally {
      oBusy = "";
    }
  }
  async function retryCampaign(id: string) {
    await post(`/api/admin/outreach/campaigns/${encodeURIComponent(id)}/requeue`);
    await loadOutreach();
  }
  async function openCampaign(id: string, keep = false) {
    if (campOpen === id && !keep) {
      campOpen = null;
      return;
    }
    campOpen = id;
    oPeople = [];
    oPeople = (await api(`/api/admin/outreach/campaigns/${encodeURIComponent(id)}`)).contacts;
  }
  async function readReply(id: string, seen = true) {
    await post(`/api/admin/outreach/replies/${encodeURIComponent(id)}/seen`, { seen });
    await loadOutreach();
  }
  function startAnswer(r: Reply) {
    rOpen = r.id;
    rSubject = /^re:/i.test(r.subject) ? r.subject : `Re: ${r.subject || "your message"}`;
    rText = "";
    rHint = "";
    rDraft = "";
  }
  async function draftAnswer(r: Reply) {
    oBusy = `draft:${r.id}`;
    oSaid = "";
    try {
      const d = await post<{ body: string; by: string; draft: string }>(`/api/admin/outreach/replies/${encodeURIComponent(r.id)}/draft`, { writer: oWriter || undefined, model: oModel.trim() || undefined, hint: rHint || undefined });
      rText = d.body;
      rDraft = d.draft;
    } catch (e) {
      oSaid = (e as Error).message;
    } finally {
      oBusy = "";
    }
  }
  async function sendAnswer(r: Reply) {
    if (!rText.trim()) return;
    oBusy = `answer:${r.id}`;
    oSaid = "";
    try {
      await post(`/api/admin/outreach/replies/${encodeURIComponent(r.id)}/answer`, { subject: rSubject, body: rText, draft: rDraft || undefined });
      oSaid = `Answered ${r.email}.`;
      rOpen = null;
      await loadOutreach();
    } catch (e) {
      oSaid = (e as Error).message;
    } finally {
      oBusy = "";
    }
  }
  function togglePick(id: string) {
    cmpPick = cmpPick.includes(id) ? cmpPick.filter((x) => x !== id) : cmpPick.length < COMPARE_MOST ? [...cmpPick, id] : cmpPick;
  }
  /** The ticked writers asked at once: for the letter in the form, or for an answer to `r`. */
  async function compareDrafts(r?: Reply) {
    const kind = r ? "answer" : "letter";
    cmpBusy = r?.id ?? "letter";
    oSaid = "";
    try {
      const got = await post<{ drafts: DraftCard[] }>("/api/admin/outreach/compare", {
        kind, writers: cmpPick.map((writer) => ({ writer })),
        ...(r ? { reply: r.id, hint: rHint || undefined } : { about: oAbout, tone: oTone, subject: oSubject || undefined, body: oBody || undefined, gift: oGift }),
      });
      cmp = { for: r?.id ?? "letter", drafts: got.drafts };
    } catch (e) {
      oSaid = (e as Error).message;
    } finally {
      cmpBusy = "";
    }
  }
  /** Take one compared draft into the form or the answer, with its id, so what is made from it names it. */
  function useDraft(d: DraftCard) {
    if (d.kind === "answer") {
      rText = d.body;
      rDraft = d.id;
    } else {
      oSubject = d.subject;
      oBody = d.body;
      oBy = `${d.writer}:${d.model}`;
      oDraft = d.id;
    }
  }

  // --- AI writers: keys, models and a check, one provider at a time ---------------------
  async function saveWriterKey(w: WriterRow) {
    if (!w.key) return;
    wBusy = w.id;
    try {
      await api("/api/admin/payments", { method: "PUT", json: { values: { [w.key.field]: (wKey[w.id] ?? "").trim() } } });
      wKey[w.id] = "";
      await loadWriters();
      outreach = await api("/api/admin/outreach");
      wBusy = "";
      // Saved: read its models with it straight away, which also says whether the provider takes it.
      await checkWriter(w);
    } catch (e) {
      wChecked[w.id] = { ok: false, said: (e as Error).message };
    } finally {
      wBusy = "";
    }
  }
  async function clearWriterKey(w: WriterRow) {
    if (!w.key) return;
    await saveField(w.key.field, "");
    wChecked[w.id] = { ok: null, said: `${w.key.field} cleared here; the Worker secret of that name, if any, is used again.` };
  }
  async function checkWriter(w: WriterRow) {
    wBusy = w.id;
    try {
      const r = await post<{ ok: boolean | null; said: string }>(`/api/admin/outreach/writers/${encodeURIComponent(w.id)}/check`);
      wChecked[w.id] = { ok: r.ok, said: r.said };
      await loadWriters();
    } catch (e) {
      wChecked[w.id] = { ok: false, said: (e as Error).message };
    } finally {
      wBusy = "";
    }
  }
  /** The model setting from its select: one listed, the site's choice (""), or "typed" to write an id. */
  async function pickWriterModel(w: WriterRow, value: string) {
    if (value === "__typed") {
      wTyped[w.id] = w.model.set ? w.model.shown : "";
      return;
    }
    wTyped[w.id] = null;
    try {
      await saveField(w.model.field, value);
    } catch (e) {
      wChecked[w.id] = { ok: false, said: (e as Error).message };
    }
  }
  async function saveTypedModel(w: WriterRow) {
    try {
      await saveField(w.model.field, (wTyped[w.id] ?? "").trim());
      wTyped[w.id] = null;
    } catch (e) {
      wChecked[w.id] = { ok: false, said: (e as Error).message };
    }
  }

  const pct = (a: number, b: number) => (b ? Math.min(100, Math.round((100 * a) / b)) : 0);
  const when = (t: number) => new Date(t * 1000).toLocaleString();

  async function loadVouchers() {
    vouchers = await api("/api/admin/vouchers");
  }
  async function revoke(id: string) {
    if (!confirm(`Withdraw ${id}? Nobody can take it at the shop after this.`)) return;
    await post(`/api/admin/vouchers/${encodeURIComponent(id)}/revoke`);
    await loadVouchers();
    if (opened === id) await openVoucher(id, true);
  }
  async function copy(text: string, key: string) {
    await navigator.clipboard.writeText(text);
    copied = key;
  }
  async function copyKept(id: string) {
    const r = await api(`/api/admin/vouchers/${encodeURIComponent(id)}`);
    await copy(r.line, id);
  }
  const redeemLink = (id: string) => `${location.origin}/redeem?id=${encodeURIComponent(id)}`;
  /** One code's details beside it: what it does in words, each entry's use, who took it under whose name. */
  async function openVoucher(id: string, keep = false) {
    if (opened === id && !keep) {
      opened = null;
      return;
    }
    opened = id;
    openView = null;
    openView = await api(`/api/admin/vouchers/${encodeURIComponent(id)}`);
  }

  // --- Wishes ---------------------------------------------------------------------
  let wishes = $state<any[]>([]);
  const STATUSES = ["idea", "considering", "planned", "building", "shipped", "not-planned"];
  // --- Insights: what visitors look at and look for (worker/insights.ts) ----------------
  interface Insights {
    report: Report;
    ideas: { area: string; saw: string; idea: string }[];
    money: Money;
  }
  let insights = $state<Insights | null>(null);
  let iDays = $state(30);
  let advice = $state<{ saw: string; change: string; why: string }[] | null>(null);
  let advisedBy = $state("");
  let advising = $state(false);
  async function loadInsights() {
    try {
      insights = await api(`/api/admin/insights?days=${iDays}`);
      advice = null;
    } catch (e) {
      error = (e as Error).message;
    }
  }
  async function askAdvice() {
    advising = true;
    try {
      const got = await post<{ ideas: { saw: string; change: string; why: string }[]; by?: string }>("/api/admin/insights/advice", { days: iDays });
      advice = got.ideas;
      advisedBy = got.by ?? "";
    } catch (e) {
      error = (e as Error).message;
    } finally {
      advising = false;
    }
  }
  const share = (n: number, of: number) => (of ? `${Math.round((n / of) * 100)}%` : "—");
  const BY_NAME = { lang: "Language", look: "Look", country: "Country", device: "Device", referrer: "Came from" } as const;

  // --- People: who the overview's count is -----------------------------------------
  interface Person {
    id: string;
    name: string;
    email: string | null;
    providers: string[];
    createdAt: number;
    owner: boolean;
    demo: boolean;
    crew: boolean;
    licences: number;
  }
  let people = $state<Person[] | null>(null);
  async function loadPeople() {
    try {
      people = await api("/api/admin/people");
    } catch (e) {
      error = (e as Error).message;
    }
  }

  async function loadWishes() {
    wishes = await api("/api/wishes");
  }
  async function stampWish(id: string, status: string, note: string) {
    await api(`/api/admin/wishes/${id}`, { method: "PATCH", json: { status, note } });
    await loadWishes();
  }
  async function dropWish(id: string) {
    await api(`/api/admin/wishes/${id}`, { method: "DELETE" });
    await loadWishes();
  }

  // --- Moderation -----------------------------------------------------------------
  let pending = $state<any[]>([]);
  async function loadPending() {
    pending = await api("/api/admin/comments");
  }
  async function moderate(key: string, approve: boolean) {
    await post("/api/admin/comments/moderate", { key, approve });
    await loadPending();
  }

  // --- Outboard and Talkback (§139) ------------------------------------------------
  let packQueue = $state<any[]>([]);
  let crewWork = $state<{ reports: any[]; held: any[]; appeals: any[] }>({ reports: [], held: [], appeals: [] });
  let why = $state<Record<string, string>>({});
  let crewNote = $state<string | null>(null);
  async function loadOutboard() {
    packQueue = await api("/api/admin/outboard/queue");
  }
  async function reviewPack(id: string, version: string, approve: boolean) {
    try {
      await post("/api/admin/outboard/review", { id, version, approve, reason: why[`${id}@${version}`] ?? "" });
      crewNote = null;
      await loadOutboard();
    } catch (e) {
      crewNote = (e as Error).message;
    }
  }
  async function loadCrew() {
    crewWork = await api("/api/admin/crew");
  }
  async function decide(kind: string, target: string, keep: boolean) {
    try {
      await post("/api/admin/crew/decide", { kind, target, keep, reason: why[`${kind}:${target}`] ?? "" });
      crewNote = null;
      await loadCrew();
    } catch (e) {
      crewNote = (e as Error).message;
    }
  }

  // --- Orders ---------------------------------------------------------------------
  // --- Orders: who placed each, what it came to, how it stands ------------------------
  interface OrderRow {
    id: string;
    uid: string;
    edition: Edition;
    modules?: string[];
    plan: string;
    currency: string;
    base: number;
    regional: number;
    discount: number;
    total: number;
    provider: string;
    providerRef?: string | null;
    status: string;
    renews: boolean;
    licence?: string | null;
    createdAt: number;
    paidAt?: number;
    promo?: string | null;
    voucher?: string | null;
    student?: boolean;
    band: string;
    claimedBand: string;
    proof: { instrument?: string | null; billing?: string | null; reason: string };
    upgrade?: { from: string; credit: number } | null;
    gift?: { for: string[]; note: string | null; voucher?: string | null } | null;
    granted?: { by: string; why: string | null } | null;
    who: { name: string; email: string | null; providers: string[]; owner: boolean; demo: boolean } | null;
  }
  let orders = $state<OrderRow[]>([]);
  let stripeMode = $state<string | null>(null);
  let bankCountry = $state<Record<string, string>>({});
  let oState = $state("all");
  let oWay = $state("all");
  let oFind = $state("");
  let oAll = $state(false);
  let oOpen = $state<string | null>(null);
  const ORDER_STATES = ["all", "pending", "paid", "failed", "cancelled", "refunded"];
  const WAY: Record<string, string> = { stripe: "card (Stripe)", paypal: "PayPal", dodo: "Dodo Payments", transfer: "bank transfer", demo: "rehearsal", free: "free", voucher: "voucher", trial: "trial", grant: "granted" };
  const shown = $derived(
    orders.filter(
      (o) =>
        (oAll || !["demo", "trial", "grant", "free"].includes(o.provider)) &&
        (oState === "all" || o.status === oState) &&
        (oWay === "all" || o.provider === oWay) &&
        (!oFind.trim() || [o.id, o.who?.name, o.who?.email, o.edition, o.licence, o.promo].some((x) => x?.toLowerCase().includes(oFind.trim().toLowerCase()))),
    ),
  );
  const sums = $derived.by(() => {
    const paid: Record<string, number> = {};
    const waiting: Record<string, number> = {};
    for (const o of shown) {
      const into = o.status === "paid" ? paid : o.status === "pending" ? waiting : null;
      if (into) into[o.currency] = (into[o.currency] ?? 0) + o.total;
    }
    const say = (m: Record<string, number>) => Object.entries(m).map(([c, v]) => money(v, c as "USD")).join(" + ") || "—";
    return { paid: say(paid), waiting: say(waiting) };
  });
  async function loadOrders() {
    try {
      const r = await api<{ orders: OrderRow[]; stripeMode: string | null }>("/api/admin/orders");
      orders = r.orders;
      stripeMode = r.stripeMode;
    } catch (e) {
      error = (e as Error).message;
    }
  }
  async function markPaid(id: string) {
    try {
      const r = await post(`/api/admin/orders/${id}/paid`, { bankCountry: bankCountry[id] || null });
      alert(`Licence ${r.licence.id} issued. ${r.proof.reason}`);
      await loadOrders();
    } catch (e) {
      error = (e as Error).message;
    }
  }
  async function cancelOrder(o: OrderRow) {
    if (!confirm(`Call off ${o.who?.name ?? "this"}'s ${o.edition} order (${money(o.total, o.currency as "USD")})? Nothing has been paid for it.`)) return;
    try {
      await post(`/api/admin/orders/${o.id}/cancel`, {});
      await loadOrders();
    } catch (e) {
      error = (e as Error).message;
    }
  }
  /** Where Stripe shows a payment or a subscription. */
  function stripeLink(ref: string): string {
    const base = `https://dashboard.stripe.com/${stripeMode === "test" ? "test/" : ""}`;
    return ref.startsWith("sub_") ? `${base}subscriptions/${ref}` : `${base}payments/${ref}`;
  }
  function ordersCsv() {
    const head = ["id", "placed", "name", "email", "edition", "modules", "plan", "currency", "list", "regional", "discount", "total", "way", "state", "paid", "licence", "promo", "country claimed", "country proved", "proof"];
    const cell = (v: unknown) => `"${String(v ?? "").replaceAll('"', '""')}"`;
    const lines = shown.map((o) =>
      [o.id, new Date(o.createdAt).toISOString(), o.who?.name, o.who?.email, o.edition, o.modules?.join(" "), o.plan, o.currency, o.base / 100, o.regional / 100, o.discount / 100, o.total / 100, o.provider, o.status, o.paidAt ? new Date(o.paidAt).toISOString() : "", o.licence, o.promo, o.claimedBand, o.band, o.proof?.reason]
        .map(cell)
        .join(","),
    );
    const a = Object.assign(document.createElement("a"), { href: URL.createObjectURL(new Blob([[head.join(","), ...lines].join("\n")], { type: "text/csv" })), download: `djmanzo-orders-${new Date().toISOString().slice(0, 10)}.csv` });
    a.click();
    URL.revokeObjectURL(a.href);
  }

  // --- Blog desk ------------------------------------------------------------------
  let langs = $state<Record<string, string>>({});
  let topic = $state("");
  let angle = $state("");
  let genre = $state("");
  let featured = $state<Edition | "">("");
  let audience = $state("");
  let chosenLangs = $state<string[]>(["en", "es"]);
  let generating = $state(false);
  let genResult = $state<any[] | null>(null);
  let drafts = $state<any[]>([]);
  let editing = $state<any>(null);

  async function loadBlog() {
    langs = await api("/api/blog-languages");
    drafts = await api("/api/admin/blog");
  }
  async function generate(e: SubmitEvent) {
    e.preventDefault();
    generating = true;
    genResult = null;
    try {
      genResult = await post("/api/admin/blog/generate", { topic, angle, genre: genre || undefined, edition: featured || undefined, audience, languages: chosenLangs });
      await loadBlog();
    } catch (e2) {
      error = (e2 as Error).message;
    } finally {
      generating = false;
    }
  }
  async function openDraft(slug: string, lang: string) {
    editing = await api(`/api/admin/blog/${slug}/${lang}`);
  }
  async function saveDraft(publish?: boolean) {
    const p = editing;
    editing = await api(`/api/admin/blog/${p.slug}/${p.lang}`, {
      method: "PATCH",
      json: { title: p.title, excerpt: p.excerpt, body: p.body, tags: p.tags, ...(publish !== undefined ? { published: publish } : {}) },
    });
    await loadBlog();
  }
  async function dropDraft(slug: string, lang: string) {
    if (!confirm(`Delete ${slug} (${lang})?`)) return;
    await api(`/api/admin/blog/${slug}/${lang}`, { method: "DELETE" });
    editing = null;
    await loadBlog();
  }

  // --- Videos ---------------------------------------------------------------------
  type Video = { id: string; title: string; stage?: string | null; genre?: string | null };
  let videos = $state<Video[]>([]);
  let vUrl = $state("");
  let vTitle = $state("");
  let vStage = $state("");
  async function loadVideos() {
    videos = await api("/api/videos");
  }
  async function saveVideos(next: Video[]) {
    videos = await api("/api/admin/videos", { method: "PUT", json: next });
  }
  function ytId(s: string): string {
    try {
      const u = new URL(s);
      return u.hostname === "youtu.be" ? u.pathname.slice(1) : (u.searchParams.get("v") ?? s);
    } catch {
      return s.trim();
    }
  }

  function toggle<T>(list: T[], v: T): T[] {
    return list.includes(v) ? list.filter((x) => x !== v) : [...list, v];
  }

  const BACKSTAGE_PANELS = [
    { id: "insights", icon: "📈", label: "Insights", description: "Traffic and audience" },
    { id: "people", icon: "👥", label: "People", description: "Accounts and crew" },
    { id: "promos", icon: "🎟️", label: "Promo codes", description: "Codes and vouchers" },
    { id: "vouchers", icon: "🎁", label: "Vouchers", description: "Signed gifts" },
    { id: "outreach", icon: "✉️", label: "Outreach", description: "Write to people, with a gift" },
    { id: "signin", icon: "🙋", label: "Sign-in", description: "Identity providers" },
    { id: "payments", icon: "💳", label: "Payments", description: "Checkout connections" },
    { id: "grant", icon: "🔑", label: "Grant licence", description: "Give access directly" },
    { id: "access", icon: "🚪", label: "Who may open it", description: "Backstage's list" },
    { id: "password", icon: "🔒", label: "Crew password", description: "Second key" },
    { id: "wishes", icon: "🧱", label: "Wishes", description: "Product requests" },
    { id: "pending", icon: "👀", label: "Moderation", description: "Read before publishing" },
    { id: "outboard", icon: "📦", label: "Outboard", description: "Packs waiting" },
    { id: "crew", icon: "🚩", label: "Talkback", description: "Reports and appeals" },
    { id: "orders", icon: "🧾", label: "Orders", description: "Sales and transfers" },
    { id: "blog", icon: "📻", label: "Blog desk", description: "Drafts and posts" },
    { id: "videos", icon: "🎬", label: "Videos", description: "Plaza programming" },
  ] as const;
  type BackstagePanel = (typeof BACKSTAGE_PANELS)[number]["id"];
  let backstagePanel = $state<BackstagePanel>("insights");

  $effect(() => {
    if (!session.admin) return;
    const load: Partial<Record<BackstagePanel, () => Promise<unknown>>> = {
      insights: loadInsights, people: loadPeople, promos: loadPromos, vouchers: loadVouchers,
      signin: loadSignin, access: loadAccess, password: loadPassword, wishes: loadWishes,
      pending: loadPending, outboard: loadOutboard, crew: loadCrew, orders: loadOrders,
      blog: loadBlog, videos: loadVideos,
      outreach: async () => { await Promise.all([loadOutreach(), loadAi()]); },
      payments: async () => { await Promise.all([loadPayments(), loadAi()]); },
    };
    void load[backstagePanel]?.();
  });
</script>

<div class="wrap content backstage" data-backstage>
<header class="head">
  <p class="eyebrow">For the crew</p>
  <h1 class="h1">Backstage</h1>
</header>
{#if !session.admin}
  <!-- Only an account on the list reaches this (App.svelte): the password is its second key. -->
  <p data-crew-locked>Signed in as {session.user?.name ?? "the crew"}. The crew's password is set, so Backstage asks for it too: once in this browser, for 12 hours.</p>
  <form class="inline" onsubmit={ownerLogin}>
    <input type="password" bind:value={token} placeholder="Crew password" aria-label="Crew password" autocomplete="current-password" data-crew-password />
    <button class="btn primary">Come in</button>
  </form>
  {#if error}<p class="notice">{error}</p>{/if}
{:else}
  {#if error}<p class="notice" role="alert">{error} <button class="link" onclick={() => (error = null)}>dismiss</button></p>{/if}

  <nav class="backstage-nav" aria-label="Backstage sections">
    {#each BACKSTAGE_PANELS as item (item.id)}
      <button class:active={backstagePanel === item.id} aria-current={backstagePanel === item.id ? "page" : undefined} aria-label={`${item.label}: ${item.description}`} onclick={() => (backstagePanel = item.id)} data-panel={item.id}>
        <span aria-hidden="true">{item.icon}</span><span class="nav-tip"><b>{item.label}</b><small>{item.description}</small></span>
      </button>
    {/each}
    <a class="backstage-exit" href={href("home")} aria-label="Leave Backstage: return to the main page">
      <span aria-hidden="true">↩</span><span class="nav-tip"><b>Leave Backstage</b><small>Return to the main page</small></span>
    </a>
  </nav>

  {#if overview}
    <div class="stats">
      <div><b>{overview.users}</b><span>people</span></div>
      <div><b>{overview.paid}</b><span>paid orders</span></div>
      <div><b>{Object.entries(overview.revenue).map(([c, v]) => money(v as number, c as "USD")).join(" + ") || "—"}</b><span>taken</span></div>
      <div><b>{overview.licences}</b><span>licences</span></div>
      <div><b>{overview.pendingTransfers}</b><span>transfers waiting</span></div>
      <div><b>{overview.pending}</b><span>to read</span></div>
      <div><b>{overview.wishes}</b><span>wishes</span></div>
      <div><b>{overview.promos}</b><span>codes</span></div>
    </div>
    <p class="small muted">
      Sign-in: {overview.providers.join(", ") || "none connected (demo sign-in on)"} · Payments: {Object.entries(overview.payments).filter(([, v]) => v).map(([k]) => k).join(", ")} ·
      Licences signed with: {overview.signing} · Blog drafts by: {overview.ai} ·
      <span data-overview-mail>E-mail to buyers: {overview.mail ? "on (Resend)" : "off — receipts and licence keys are not e-mailed until a Resend key and sender are set under 💳 Payments"}</span>
    </p>
  {/if}

  <details open class="case" class:active={backstagePanel === "insights"} data-insights>
    <summary>📈 Insights</summary>
    <p class="small muted">What visitors look at and look for, so you can give them more of it. Kept without knowing who anyone is: no cookie, nothing stored in their browser, no address kept; a visit is one browser's day, under a key that changes every day. Browsers that ask not to be followed, and robots, are not counted. Kept 90 days.</p>
    <div class="inline" role="group" aria-label="Period">
      {#each [7, 30, 90] as d (d)}<button class="chip" aria-pressed={iDays === d} onclick={() => ((iDays = d), loadInsights())} data-insights-days={d}>{d} days</button>{/each}
    </div>
    {#if insights}
      {@const r = insights.report}
      {@const most = Math.max(1, ...r.daily.map((d) => d.visits))}
      {@const b = r.before}
      <div class="stats" data-insights-stats>
        <div><b>{r.visits}</b><span>visits</span>{#if b}<small data-before>{change(r.visits, b.visits)} · was {b.visits}</small>{/if}</div>
        <div><b>{r.views}</b><span>pages seen</span>{#if b}<small data-before>{change(r.views, b.views)} · was {b.views}</small>{/if}</div>
        <div><b>{r.pagesPerVisit?.toFixed(1) ?? "—"}</b><span>pages a visit</span>{#if b}<small data-before>{change(r.pagesPerVisit, b.pagesPerVisit)} · was {b.pagesPerVisit?.toFixed(1) ?? "—"}</small>{/if}</div>
        <div><b>{r.bounce == null ? "—" : `${Math.round(r.bounce * 100)}%`}</b><span>saw one page</span>{#if b}<small data-before>{change(r.bounce, b.bounce, "share")} · was {b.bounce == null ? "—" : `${Math.round(b.bounce * 100)}%`}</small>{/if}</div>
        <div><b>{r.paid}</b><span>paid orders</span>{#if b}<small data-before>{change(r.paid, b.paid)} · was {b.paid}</small>{/if}</div>
        <div><b class="amount">{amounts(r.revenue)}</b><span>paid</span>{#if b}<small data-before>was {amounts(b.revenue)}</small>{/if}</div>
      </div>
      <p class="small muted" data-insights-before>
        {#if b}Under each figure, the {r.days} days before, from {b.since}. Orders count on the day they were paid; test payments are left out.{:else}The {r.days} days before cannot be set beside these: visits are kept 90 days, so only a period of up to 45 days has a whole one before it.{/if}
        {#if r.capped.views}Routes and time on a page are read from the first 40000 pages seen.{/if}
        {#if r.capped.orders}Orders are read from the first 10000; the paid figures are lower bounds.{/if}
      </p>
      {#if r.daily.length}
        <figure class="days">
          <figcaption class="small muted">Visits a day, since {r.since}</figcaption>
          <svg viewBox="0 0 {r.daily.length * 12} 64" preserveAspectRatio="none" role="img" aria-label="Visits a day">
            {#each r.daily as d, i (d.day)}
              {@const h = d.visits ? Math.max(3, (d.visits / most) * 60) : 1}
              <rect x={i * 12 + 1} y={64 - h} width="10" height={h} rx={d.visits ? 2 : 0} class:none={!d.visits}><title>{d.day}: {d.visits} visits, {d.views} pages</title></rect>
            {/each}
          </svg>
        </figure>
      {/if}

      <div class="over">
        <Heat heat={r.heat} />
        <div>
          <Lines id="referrer" title="Visits a day from the sites people came from" days={r.daily.map((d) => d.day)} series={r.over.referrer.map((x) => ({ name: x.value, values: x.daily }))} />
          <Lines id="country" title="Visits a day from the countries people were in" days={r.daily.map((d) => d.day)} series={r.over.country.map((x) => ({ name: x.value, values: x.daily }))} />
        </div>
      </div>

      <h3 class="h3">Where to look first</h3>
      <ul class="ideas" data-insights-ideas>
        {#each insights.ideas as idea, i (i)}
          <li><span class="tag">{idea.area}</span> <b>{idea.saw}</b><br />{idea.idea}</li>
        {/each}
      </ul>
      <p class="small muted">Rules of thumb read from the numbers: where to look, not what is true.</p>
      <button class="btn ghost" onclick={askAdvice} disabled={advising || !r.visits} data-insights-advice>{advising ? "Reading…" : "Ask the site's AI for its reading"}</button>
      {#if advice}
        {#if advisedBy}<p class="small muted" data-insights-advised>Read by {advisedBy}, from these numbers and the shop's.</p>{/if}
        <ol class="ideas">
          {#each advice as a, i (i)}<li><b>{a.saw}</b><br />{a.change} <span class="muted">— {a.why}</span></li>{/each}
        </ol>
      {/if}

      <h3 class="h3">Pages</h3>
      <div class="scroll">
        <table data-insights-pages>
          <thead><tr><th>Page</th><th>Seen</th><th>Visits</th><th>Time on it</th><th>Came in here</th><th>Left from here</th></tr></thead>
          <tbody>
            {#each r.pages as p (p.path)}
              <tr><td class="mono">{p.path}</td><td>{p.views}</td><td>{p.visits}</td><td>{p.seconds == null ? "—" : `${p.seconds} s`}</td><td>{p.entries}</td><td>{p.exits} ({share(p.exits, p.visits)})</td></tr>
            {/each}
          </tbody>
        </table>
      </div>

      <h3 class="h3">The ways through</h3>
      {#if r.paths.length}<ol class="plain">{#each r.paths as p (p.path)}<li><span class="mono">{p.path}</span> <span class="muted">· {p.visits}</span></li>{/each}</ol>{:else}<p class="muted">No visits yet.</p>{/if}

      <h3 class="h3">Looked for</h3>
      {#if r.searches.length}
        <div class="scroll">
          <table data-insights-searches>
            <thead><tr><th>Words</th><th>Where</th><th>Times</th><th>Found</th></tr></thead>
            <tbody>{#each r.searches as q (q.where + q.words)}<tr class:missed={q.found === 0}><td>“{q.words}”</td><td class="mono">{q.where}</td><td>{q.times}</td><td>{q.found ?? "—"}</td></tr>{/each}</tbody>
          </table>
        </div>
      {:else}<p class="muted">Nothing searched yet.</p>{/if}
      {#if r.finding.length}
        <h3 class="h3">How well each search box finds</h3>
        <div class="scroll">
          <table data-insights-finding>
            <thead><tr><th>Where</th><th>Searches</th><th>By visits</th><th>Found nothing</th></tr></thead>
            <tbody>{#each r.finding as f (f.where)}<tr class:missed={f.counted > 0 && f.none / f.counted >= 0.25}><td class="mono">{f.where}</td><td>{f.searches}</td><td>{f.visits}</td><td>{f.counted ? `${share(f.none, f.counted)} (${f.none} of ${f.counted})` : "—"}</td></tr>{/each}</tbody>
          </table>
        </div>
        <p class="small muted">"Found nothing" is taken of the searches whose box said how many it found; a box that does not say is left out of it.</p>
      {/if}

      <h3 class="h3">Asked the assistant</h3>
      {#if r.asks.length}<ul class="plain">{#each r.asks as a (a.words)}<li>“{a.words}” <span class="muted">· {a.times}</span></li>{/each}</ul>{:else}<p class="muted">Nothing asked in their own words yet.</p>{/if}

      <h3 class="h3">Pressed</h3>
      {#if r.clicks.length}<ul class="plain cols">{#each r.clicks as c (c.what)}<li><span class="mono">{c.what}</span> <span class="muted">· {c.times} by {c.visits}</span></li>{/each}</ul>{:else}<p class="muted">Nothing pressed yet.</p>{/if}

      <h3 class="h3">How far down the home page</h3>
      {#if r.sections.some((x) => x.path === "/")}
        <ul class="reach">
          {#each r.sections.filter((x) => x.path === "/") as x (x.section)}
            <li><span class="mono">{x.section}</span><span class="bar"><span style:width={`${Math.round(x.share * 100)}%`}></span></span><span>{Math.round(x.share * 100)}%</span></li>
          {/each}
        </ul>
      {:else}<p class="muted">No home page visits yet.</p>{/if}

      <h3 class="h3">From a visit to a purchase</h3>
      <p class="small muted">Each step counts a visit once, however often it came back to the step. Paid orders are the shop's, for the same days: no visit is tied to an order, by design, so the last step is set beside the others, not counted through them.</p>
      <ul class="reach" data-insights-funnel>
        {#each r.funnel as f (f.step)}
          <li><span>{f.step}</span><span class="bar"><span style:width={share(f.visits, r.funnel[0]?.visits ?? 0)}></span></span><span>{f.visits}</span></li>
        {/each}
        <li><span>paid</span><span class="bar"><span style:width={share(r.paid, r.funnel[0]?.visits ?? 0)}></span></span><span>{r.paid}</span></li>
      </ul>

      <h3 class="h3">Who, broadly</h3>
      <div class="by">
        {#each Object.entries(BY_NAME) as [k, name] (k)}
          <div><b>{name}</b>{#each r.by[k as keyof typeof BY_NAME] as c (c.value)}<span>{c.value} <span class="muted">{share(c.visits, r.visits)}</span></span>{:else}<span class="muted">—</span>{/each}</div>
        {/each}
      </div>

      <MoneyView m={insights.money} />
    {/if}
  </details>

  <details open class="case" class:active={backstagePanel === "people"} data-people>
    <summary>👥 People ({overview?.users ?? "…"})</summary>
    <p class="small muted">Every account on this site, newest first. One person signed in with GitHub and Google under the same confirmed address is one account. "Owner" is the account the ADMIN_TOKEN signs in as.</p>
    {#if people && !people.length}<p class="muted">No one yet.</p>{/if}
    {#each people ?? [] as p (p.id)}
      <div class="wish" data-person={p.id}>
        <b>{p.name}</b>
        {#if p.crew}<span class="tag">crew</span>{/if}
        {#if p.owner}<span class="tag">Owner: the crew's token</span>{/if}
        {#if p.demo}<span class="tag">demo</span>{/if}
        <span class="muted small">
          · {p.providers.length ? p.providers.join(", ") : "no sign-in provider"}{p.email ? ` · ${p.email}` : ""} · since {new Date(p.createdAt).toISOString().slice(0, 10)}{p.licences ? ` · ${p.licences} licence${p.licences === 1 ? "" : "s"}` : ""}
        </span>
      </div>
    {/each}
  </details>

  <details open class="case" class:active={backstagePanel === "promos"}>
    <summary>🎟️ Promo codes & vouchers</summary>
    <form onsubmit={mint} class="grid">
      <div class="chips" role="radiogroup" aria-label="Kind">
        {#each [["percent", "% off"], ["fixed", "Amount off"], ["voucher", "Voucher (free product)"]] as [k, l] (k)}
          <button type="button" class="chip" role="radio" aria-checked={kind === k} onclick={() => (kind = k as typeof kind)}>{l}</button>
        {/each}
      </div>
      {#if kind === "percent"}<label class="field"><span>Percent off</span><input type="number" min="1" max="100" bind:value={value} /></label>{/if}
      {#if kind === "fixed"}<label class="field"><span>Amount off (in dollars/euros)</span><input type="number" min="1" step="0.01" bind:value={value} /></label>{/if}
      {#if kind === "voucher"}
        <div class="two">
          <label class="field"><span>Grants</span><select bind:value={grantEdition}>{#each EDITIONS as e (e)}<option value={e}>{e}</option>{/each}</select></label>
          <label class="field"><span>Plan</span><select bind:value={grantPlan}>{#each PLANS as p (p)}<option value={p}>{p}</option>{/each}</select></label>
        </div>
        {#if !paidOnce(grantPlan)}<label class="field"><span>Months</span><input type="number" min="1" max="36" bind:value={months} /></label>{/if}
      {:else}
        <fieldset><legend>Only for editions (none = all)</legend><div class="chips">{#each EDITIONS as e (e)}<button type="button" class="chip" aria-pressed={edits.includes(e)} onclick={() => (edits = toggle(edits, e))}>{e}</button>{/each}</div></fieldset>
        <fieldset><legend>Only for plans (none = all)</legend><div class="chips">{#each PLANS as p (p)}<button type="button" class="chip" aria-pressed={plans.includes(p)} onclick={() => (plans = toggle(plans, p))}>{p}</button>{/each}</div></fieldset>
      {/if}
      <div class="chips" role="radiogroup" aria-label="General or individual">
        <button type="button" class="chip" role="radio" aria-checked={mode === "general"} onclick={() => (mode = "general")}>General — anyone may use</button>
        <button type="button" class="chip" role="radio" aria-checked={mode === "individual"} onclick={() => (mode = "individual")}>Individual — one per person</button>
      </div>
      {#if mode === "general"}
        <div class="two">
          <label class="field"><span>Exact code (optional)</span><input type="text" bind:value={exact} placeholder="BACHATA25" /></label>
          <label class="field"><span>…or how many random codes</span><input type="number" min="1" max="500" bind:value={count} disabled={!!exact} /></label>
        </div>
        <div class="two">
          <label class="field"><span>Prefix</span><input type="text" bind:value={prefix} disabled={!!exact} /></label>
          <label class="field"><span>Uses per code (empty = unlimited)</span><input type="number" min="1" bind:value={maxUses} /></label>
        </div>
      {:else}
        <label class="field"><span>E-mail addresses, one per line — each gets its own single-use code</span><textarea bind:value={emails} placeholder="ana@example.com&#10;rafa@example.com"></textarea></label>
      {/if}
      <div class="two">
        <label class="field"><span>Expires (optional)</span><input type="date" bind:value={expires} /></label>
        <label class="field"><span>Campaign (optional)</span><input type="text" bind:value={campaign} placeholder="Summer 2027" /></label>
      </div>
      <button class="btn primary">Mint</button>
    </form>
    {#if minted.length}
      <p><b>{minted.length} minted.</b> <a class="btn quiet" href={"data:text/csv;charset=utf-8," + encodeURIComponent(csv())} download="codes.csv">Download CSV</a></p>
      <ul class="codes">{#each minted as m (m.code)}<li><code>{m.code}</code>{m.boundTo ? ` → ${m.boundTo}` : ""}</li>{/each}</ul>
    {/if}
    {#if promos.length}
      <h3>All codes</h3>
      <div class="scroll">
        <table>
          <thead><tr><th>Code</th><th>Kind</th><th>Used</th><th>For</th><th>Campaign</th><th></th></tr></thead>
          <tbody>
            {#each promos as p (p.code)}
              <tr class:off={!p.a}>
                <td><code>{p.code}</code></td>
                <td>{p.k === "percent" ? `${p.v}%` : p.k === "fixed" ? money(p.v, "USD") : "voucher"}</td>
                <td>{p.u}{p.m != null ? ` / ${p.m}` : ""}</td>
                <td>{p.b ?? "anyone"}</td>
                <td>{p.c ?? ""}</td>
                <td><button class="btn quiet" onclick={() => togglePromo(p.code, !p.a)}>{p.a ? "Switch off" : "Switch on"}</button></td>
              </tr>
            {/each}
          </tbody>
        </table>
      </div>
    {/if}
  </details>

  <!--
    Outreach: one letter, many people, a gift each. The draft is Claude's and
    the edit is the crew's; the vouchers are minted per person at the moment
    the letter goes, so each is held to that address and dated from then.
  -->
  <!-- The writers to compare: the ready ones, four at most, shared by the letter and the answers. -->
  {#snippet picks()}
    <div class="chips" role="group" aria-label="Writers to compare">
      {#each (outreach?.writers.list ?? []).filter((w) => w.ready) as w (w.id)}
        <button type="button" class="chip" aria-pressed={cmpPick.includes(w.id)} disabled={!cmpPick.includes(w.id) && cmpPick.length >= COMPARE_MOST} onclick={() => togglePick(w.id)} data-compare-pick={w.id}>{w.label}</button>
      {:else}
        <span class="small muted">No writer is ready yet: set a key under AI writers.</span>
      {/each}
    </div>
  {/snippet}
  <!-- Drafts side by side: who wrote it, on what, how long it took; a refusal in its own words. -->
  {#snippet cards(drafts: DraftCard[])}
    <div class="drafts" data-outreach-drafts>
      {#each drafts as d (d.id)}
        <article class="draft" class:failed={!!d.error} data-draft={d.writer}>
          <header>
            <b>{writerLabel(d.writer)}</b>
            <!-- A writer refused before it was asked (no key, no model) has no model, and no time worth showing. -->
            {#if d.model}<span class="mono small">{d.model}</span>{/if}
            {#if !d.error || d.ms >= 100}<span class="small muted">{(d.ms / 1000).toFixed(1)} s</span>{/if}
          </header>
          {#if d.error}
            <p class="small" role="status">{d.error}</p>
          {:else}
            {#if d.kind === "letter"}<p class="subject"><b>{d.subject}</b></p>{/if}
            <p class="said">{d.body}</p>
            <p><button type="button" class="btn quiet" onclick={() => useDraft(d)} data-use-draft={d.writer}>Use this</button></p>
          {/if}
        </article>
      {/each}
    </div>
  {/snippet}

  <details open class="case" class:active={backstagePanel === "outreach"} data-outreach>
    <summary>✉️ Outreach{#if outreach?.unread} <span class="tag" data-outreach-unread>{outreach.unread} unread</span>{/if}</summary>
    <p class="small muted">
      One letter to a pasted list, each person addressed by name, each given a gift made for them as their letter is sent. Replies come back here, to read and answer.
    </p>

    {#if outreach && !outreach.mailReady}
      <p class="notice" data-outreach-missing>Nothing can be sent yet: set <code>RESEND_API_KEY</code> and <code>MAIL_FROM</code> under Payments &amp; mail.</p>
    {/if}

    <!--
      Where the answers go. A campaign is written to be answered, so this is
      usually a mailbox a person reads rather than the address receipts come
      from, and it is what makes replies reach the dashboard below: whatever
      is routed to the Worker, or a mailbox forwarding to it.
    -->
    <label class="field" data-outreach-replyto>
      <span>Replies go to</span>
      <input
        value={outreach?.replyTo ?? ""}
        placeholder="you@example.com"
        onchange={(e) => saveField("OUTREACH_REPLY_TO", (e.currentTarget as HTMLInputElement).value.trim())}
      />
    </label>
    <p class="small muted">Left empty, replies go to the imprint address.</p>

    {#if outreach?.campaigns?.length}
      <h3>Watch</h3>
      <div class="stats" data-outreach-totals>
        <div><b>{totals.sent}</b><span>letters sent</span></div>
        <div><b>{totals.queued}</b><span>waiting</span></div>
        <div><b>{totals.failed}</b><span>failed</span></div>
        <div><b>{totals.taken}<small>/{totals.allowed}</small></b><span>gifts taken</span></div>
        <div><b>{totals.passedOn}</b><span>passed on</span></div>
        <div><b>{outreach.unread}</b><span>replies unread</span></div>
      </div>
      <ul class="camps" data-outreach-campaigns>
        {#each outreach.campaigns as c (c.id)}
          <li class="camp">
            <div class="camp-head">
              <b>{c.name}</b>
              {#if c.subject !== c.name}<span class="muted">“{c.subject}”</span>{/if}
              <span class="small muted">{when(c.created)}{c.lastSent ? ` · last sent ${when(c.lastSent)}` : ""}{c.writer ? ` · drafted by ${c.writer}` : ""}</span>
            </div>
            <p class="small muted">
              {c.edition} · {c.percent >= 100 ? "gift" : `${c.percent}% off`} ·
              {c.gift_mode === "code" ? `a code each, ${c.gift_most} ${c.gift_most === 1 ? "take" : "takes"}` : c.gift_mode === "domain" ? `a code per domain, ${c.gift_most} takes` : c.gift_mode === "lines" ? `${c.per_contact} signed ${c.per_contact === 1 ? "line" : "lines"} each` : "no gift"}{c.gift_pass_on ? ", passes on" : ""} · good {c.valid_days} days
            </p>
            <ul class="reach">
              <li><span>Sent</span><span class="bar"><span style="width: {pct(c.sent, c.sent + c.queued + c.failed)}%"></span></span><span>{c.sent}/{c.sent + c.queued + c.failed}{c.queued ? ` · ${c.queued} waiting` : ""}{c.failed ? ` · ${c.failed} failed` : ""}</span></li>
              {#if c.gift_mode !== "none"}<li><span>Gifts taken</span>{#if c.gift.allowed}<span class="bar"><span style="width: {pct(c.gift.taken, c.gift.allowed)}%"></span></span><span>{c.gift.taken}/{c.gift.allowed}{c.gift.passedOn ? ` · ${c.gift.passedOn} passed on` : ""}</span>{:else}<span class="small muted">made as each letter goes</span><span></span>{/if}</li>{/if}
              <li><span>Replies</span><span class="bar"><span style="width: {pct(c.replies.all, c.sent)}%"></span></span><span>{c.replies.all}{c.replies.unseen ? ` (${c.replies.unseen} new)` : ""}</span></li>
            </ul>
            <div class="keys">
              {#if c.queued}
                <button class="btn primary" onclick={() => sendCampaign(c)} disabled={oBusy === c.id || !outreach?.mailReady} data-outreach-send={c.id}>{oBusy === c.id ? "Sending…" : `Send to ${Math.min(50, c.queued)}${c.queued > 50 ? ` of ${c.queued}` : ""}`}</button>
              {/if}
              {#if c.failed}<button class="btn quiet" onclick={() => retryCampaign(c.id)}>Queue the {c.failed} failed again</button>{/if}
              <button class="btn quiet" onclick={() => openCampaign(c.id)} aria-expanded={campOpen === c.id}>{campOpen === c.id ? "Hide the list" : "Who was written to"}</button>
              {#if c.replies.all}<button class="btn quiet" onclick={() => (rCampaign = rCampaign === c.id ? "" : c.id)}>{rCampaign === c.id ? "All replies" : "Its replies"}</button>{/if}
            </div>
            {#if campOpen === c.id}
              <div class="scroll" data-outreach-people>
                <table>
                  <thead><tr><th>Address</th><th>Name</th><th>State</th><th>Gift</th><th>Taken</th><th>Sent</th></tr></thead>
                  <tbody>
                    {#each oPeople as p (p.id)}
                      <tr class:off={p.status === "failed"}>
                        <td>{p.email}</td><td>{p.name}</td>
                        <td>{p.status}{p.error ? ` — ${p.error}` : ""}</td>
                        <td>{#if p.code}<button class="link" onclick={() => copy(redeemLink(p.code), `link:${p.code}`)} title="Copy its link"><code>{p.code}</code></button>{:else if p.vouchers}{p.vouchers.split(",").length} {p.vouchers.split(",").length === 1 ? "line" : "lines"}{/if}</td>
                        <td>{p.vouchers ? `${p.taken}/${p.allowed}` : ""}</td>
                        <td>{p.sent ? when(p.sent) : ""}</td>
                      </tr>
                    {/each}
                  </tbody>
                </table>
              </div>
            {/if}
          </li>
        {/each}
      </ul>
    {/if}
    {#if reach}<Reach data={reach} />{/if}

    <h3>Replies{#if rCampaign} to {campaignName(rCampaign)}{/if}</h3>
    {#if outreach?.replies?.length}
      <div class="filters">
        <input type="search" bind:value={rFind} placeholder="Find an address or words" aria-label="Find a reply" />
        <select bind:value={rCampaign} aria-label="Which campaign">
          <option value="">Every campaign</option>
          {#each outreach.campaigns as c (c.id)}<option value={c.id}>{c.name}</option>{/each}
        </select>
        <label><input type="checkbox" bind:checked={rUnread} /> Unread only</label>
      </div>
      <ul class="inbox" data-outreach-replies>
        {#each shownReplies as r (r.id)}
          <li class:unseen={!r.seen} data-reply={r.id}>
            <div class="camp-head">
              <b>{r.email}</b>
              <span class="muted">{r.subject || "(no subject)"}</span>
              <span class="small muted">{when(r.at)}{campaignName(r.campaign) ? ` · ${campaignName(r.campaign)}` : ""}</span>
              {#if r.answered}<span class="tag">answered</span>{:else if !r.seen}<span class="tag">new</span>{/if}
            </div>
            <p class="said">{rWhole === r.id ? r.body : r.own.slice(0, 900)}</p>
            {#if r.own !== r.body.trim()}<button class="link small" onclick={() => (rWhole = rWhole === r.id ? null : r.id)}>{rWhole === r.id ? "Their words only" : "The whole message"}</button>{/if}
            {#if r.answered}<details class="small"><summary>Answered by {r.answered_by} on {when(r.answered)}{r.answer_writer ? `, drafted by ${r.answer_writer}` : ""}</summary><p class="said">{r.answer}</p></details>{/if}
            <div class="keys">
              <button class="btn quiet" onclick={() => startAnswer(r)} disabled={!outreach.mailReady}>{r.answered ? "Answer again" : "Answer"}</button>
              <button class="btn quiet" onclick={() => readReply(r.id, !r.seen)}>{r.seen ? "Mark unread" : "Mark read"}</button>
            </div>
            {#if rOpen === r.id}
              <div class="grid answer" data-answer>
                <label class="field"><span>Subject</span><input bind:value={rSubject} /></label>
                <div class="two">
                  <label class="field"><span>What to say, for the writer (optional)</span><input bind:value={rHint} placeholder="Yes, Linux is supported; the AppImage is on the download page" /></label>
                  <p><button class="btn quiet" onclick={() => draftAnswer(r)} disabled={oBusy === `draft:${r.id}`}>{oBusy === `draft:${r.id}` ? "Writing…" : `Draft it with ${writerLabel(oWriter) || "the writer"}`}</button></p>
                </div>
                <div class="compare">
                  {@render picks()}
                  <p><button class="btn quiet" onclick={() => compareDrafts(r)} disabled={cmpBusy === r.id || !cmpPick.length} data-answer-compare>{cmpBusy === r.id ? "Asking…" : cmpPick.length ? `Compare ${cmpPick.length} ${cmpPick.length === 1 ? "answer" : "answers"}` : "Tick writers to compare answers"}</button></p>
                  {#if cmp?.for === r.id}{@render cards(cmp.drafts)}{/if}
                </div>
                <label class="field"><span>Your answer, to {r.email}</span><textarea rows="6" bind:value={rText} data-answer-body></textarea></label>
                <div class="keys">
                  <button class="btn primary" onclick={() => sendAnswer(r)} disabled={!rText.trim() || oBusy === `answer:${r.id}`}>{oBusy === `answer:${r.id}` ? "Sending…" : "Send the answer"}</button>
                  <button class="btn quiet" onclick={() => (rOpen = null)}>Not now</button>
                </div>
              </div>
            {/if}
          </li>
        {:else}
          <li class="muted">No reply matches.</li>
        {/each}
      </ul>
    {:else}
      <p class="small muted">
        Nothing yet. Replies arrive here when an address is routed to this Worker — point Cloudflare Email Routing at it, and have the mailbox you write from forward to that address, or set it as the campaign's Reply-To.
      </p>
    {/if}

    <h3>Write a campaign</h3>
    <div class="grid writer" data-outreach-writer>
      <div class="two">
        <!-- Every writer in worker/writers.ts; one without its key is shown, not offered (OpenRouter is, to say where its free key is made). -->
        <label class="field"><span>Who drafts</span>
          <select bind:value={oWriter} onchange={() => (oModel = "")} data-outreach-writer-pick>
            {#each outreach?.writers.list ?? [] as w (w.id)}
              <option value={w.id} disabled={!w.ready && w.id !== "openrouter"}>{w.label}{w.ready ? "" : w.id === "openrouter" ? " (needs a free key)" : w.id === "workers-ai" ? " (not bound)" : " (needs a key)"}</option>
            {/each}
          </select>
        </label>
        {#if oWriter === "openrouter"}
          <label class="field"><span>Model</span>
            <select bind:value={oModel} data-outreach-model>
              <option value="">{writerInfo?.chosen ? `The site's model (${writerInfo.chosen})` : `The most suitable free model${writerInfo?.models[0] ? ` (now ${writerInfo.models[0].name})` : ""}`}</option>
              {#each writerInfo?.models ?? [] as m (m.id)}<option value={m.id}>{m.name} · {Math.round(m.context / 1000)}k</option>{/each}
            </select>
          </label>
        {:else if oWriter}
          <!-- Pick from what the provider listed when its key was last checked, or type an id it has: both are sent as they are. -->
          <label class="field"><span>Model, for this letter</span>
            <input list="outreach-models" bind:value={oModel} placeholder={pickedRow?.inUse ? `The site's choice (${pickedRow.inUse})` : "The site's choice"} autocomplete="off" spellcheck="false" data-outreach-model-typed />
            <datalist id="outreach-models">{#each pickedRow?.models ?? [] as m (m.id)}<option value={m.id}>{m.name}</option>{/each}</datalist>
          </label>
        {/if}
      </div>
      {#if oWriter === "openrouter"}
        {#if writerInfo?.key.set}
          <p class="small" data-outreach-key>
            OpenRouter key set{writerInfo.key.ok === false ? ` — but OpenRouter said: ${writerInfo.key.said}` : ""}{writerInfo.key.remaining != null ? ` · ${writerInfo.key.remaining} of ${writerInfo.key.limit} free requests left today` : ""}.
            Free models are rate-limited; when one is busy the next is tried. <button class="link" onclick={() => loadWriters(true)}>Read the models again</button>
          </p>
        {:else}
          <p class="small" data-outreach-key>Free models need a free key: <a class="link" href={writerInfo?.keysPage ?? outreach?.keysPage ?? "https://openrouter.ai/keys"} target="_blank" rel="noopener">create one at openrouter.ai/keys</a>, then paste it here. It is kept encrypted, like the payment keys.</p>
        {/if}
        <div class="inline">
          <input type="password" bind:value={oKey} placeholder={writerInfo?.key.set ? "Replace the key: sk-or-…" : "sk-or-…"} autocomplete="off" spellcheck="false" aria-label="OpenRouter key" data-outreach-key-input />
          <button class="btn quiet" onclick={saveKey} disabled={!oKey.trim() || oBusy === "key"}>Save the key</button>
        </div>
      {/if}
      <!--
        Every writer, one row each: whether its key is set and where (here,
        sealed, or a Worker secret; only its last four characters shown), the
        model it writes with, a check that asks the provider for its models
        with the key, and the free tier where there is one. The model list is
        the provider's own, read with the key and kept six hours, because a
        model id written here would be retired by the time anyone read it.
      -->
      <details class="sub" data-ai-writers>
        <summary>AI writers · {readyCount} of {writerInfo?.list?.length ?? "…"} ready</summary>
        <p class="small muted">
          A key is kept encrypted, like the payment keys. Checking a key reads the provider's model list with it: if a list comes back, the key works.
          Leave the model to the site and it takes the first of a few known good ones the list has, else the first it lists.
        </p>
        {#if writerInfo?.unreadable}<p class="notice small">The kept keys were encrypted under a secret that has since changed; set them again.</p>{/if}
        <ul class="writers">
          {#each writerInfo?.list ?? [] as w (w.id)}
            <li data-ai-writer={w.id} class:ready={w.ready}>
              <div class="camp-head">
                <b>{w.label}</b>
                {#if w.ready}<span class="tag">ready</span>{/if}
                <span class="small muted" data-ai-key-state>
                  {#if w.key}{w.key.set ? `key ${w.key.shown} (${w.key.from})` : "no key"}{:else}{w.ready ? "bound to this Worker" : "not bound to this Worker"}{/if}
                  · {w.inUse ? `writes with ${w.inUse}` : w.ready ? "model: check the key to read its list" : "model: once it has a key"}
                </span>
              </div>
              {#if w.free}<p class="small muted free">{w.free}</p>{/if}
              <div class="controls">
                <div class="inline">
                  {#if w.key}
                    <input type="password" bind:value={wKey[w.id]} placeholder={w.key.set ? "Replace the key" : "Paste the key"} aria-label={`${w.label} key`} autocomplete="off" spellcheck="false" data-ai-key={w.id} />
                    <button class="btn quiet" onclick={() => saveWriterKey(w)} disabled={!wKey[w.id]?.trim() || wBusy === w.id}>Save the key</button>
                    {#if w.key.from === "backstage"}<button class="btn quiet" onclick={() => clearWriterKey(w)}>Clear</button>{/if}
                  {/if}
                  <button class="btn quiet" onclick={() => checkWriter(w)} disabled={wBusy === w.id} data-ai-check={w.id}>{wBusy === w.id ? "Checking…" : w.key ? "Check the key" : "Check"}</button>
                  <a class="link small" href={w.keysPage} target="_blank" rel="noopener">{w.key ? "Make a key" : "Its models"}</a>
                </div>
                <label class="model-pick"><span class="small muted">Model</span>
                  <select value={wTyped[w.id] != null ? "__typed" : w.model.set ? w.model.shown : ""} onchange={(e) => pickWriterModel(w, (e.currentTarget as HTMLSelectElement).value)} data-ai-writer-model={w.id}>
                    <option value="">The site's choice{w.inUse && !w.model.set ? ` (now ${w.inUse})` : ""}</option>
                    {#each w.models ?? [] as m (m.id)}<option value={m.id}>{m.name === m.id ? m.id : `${m.name} · ${m.id}`}</option>{/each}
                    {#if w.model.set && !(w.models ?? []).some((m) => m.id === w.model.shown)}<option value={w.model.shown}>{w.model.shown}</option>{/if}
                    <option value="__typed">Another model id…</option>
                  </select>
                </label>
              </div>
              {#if wTyped[w.id] != null}
                <div class="inline">
                  <input bind:value={wTyped[w.id]} placeholder="The model's id, as the provider writes it" aria-label={`${w.label} model id`} autocomplete="off" spellcheck="false" data-ai-typed={w.id} />
                  <button class="btn quiet" onclick={() => saveTypedModel(w)} disabled={!wTyped[w.id]?.trim()}>Use this model</button>
                </div>
              {/if}
              {#if wChecked[w.id]}<p class="small" class:notice={wChecked[w.id].ok === false} role="status" data-ai-checked={w.id}>{wChecked[w.id].said}</p>{/if}
            </li>
          {/each}
        </ul>
      </details>
      <!--
        The site's own AI, and on which model: what the rest of the site speaks
        through (the guide, new posts' first read, blog drafts, the reading of
        Insights), and the writer a letter starts with when it can answer.
      -->
      <details class="sub" data-outreach-ai>
        <summary>The site's AI · <b class="mono">{ai?.provider ?? "…"}</b></summary>
        <p class="small muted">
          One choice for the whole site, not only for letters: a letter starts with it, and can still be given another writer above.
          A provider is used once its key is set; until then the site stays on Workers AI, Cloudflare's own free allowance. Claude and the paid providers cost per token on your key.
        </p>
        <div class="two">
          <label class="field"><span>Provider</span>
            <select value={ai?.provider ?? "off"} onchange={(e) => saveField("AI_PROVIDER", (e.currentTarget as HTMLSelectElement).value)} data-ai-provider>
              {#each writerInfo?.list ?? [] as w (w.id)}<option value={w.id}>{w.id} — {w.label}{w.ready ? "" : " (needs its key)"}</option>{/each}
              {#if !writerInfo?.list?.length}<option value={ai?.provider ?? "off"}>{ai?.provider ?? "off"}</option>{/if}
              <option value="off">off</option>
            </select>
          </label>
          {#if ai?.provider && ai.provider !== "openrouter" && writerInfo?.list?.some((w) => w.id === ai?.provider)}
            {@const site = writerInfo.list.find((w) => w.id === ai?.provider)!}
            <label class="field"><span>Its model</span>
              <select value={site.model.set ? site.model.shown : ""} onchange={(e) => pickWriterModel(site, (e.currentTarget as HTMLSelectElement).value)} data-ai-model>
                <option value="">The site's choice{site.inUse && !site.model.set ? ` (now ${site.inUse})` : ""}</option>
                {#each site.models ?? [] as m (m.id)}<option value={m.id}>{m.id}</option>{/each}
                {#if site.model.set && !(site.models ?? []).some((m) => m.id === site.model.shown)}<option value={site.model.shown}>{site.model.shown}</option>{/if}
              </select>
            </label>
          {:else}
            <label class="field"><span>Free model (OpenRouter)</span>
              <select value={ai?.chosen ?? ""} onchange={(e) => saveField("OPENROUTER_MODEL", (e.currentTarget as HTMLSelectElement).value)} data-ai-model>
                {#each ai?.models ?? [] as m (m.id)}
                  <option value={m.id}>{m.name} · {Math.round(m.context / 1000)}k</option>
                {/each}
                {#if !(ai?.models ?? []).length}<option value={ai?.chosen ?? ""}>{ai?.chosen || "the list could not be read"}</option>{/if}
              </select>
            </label>
          {/if}
        </div>
        {#if ai?.provider === "openrouter" && !(ai?.models ?? []).length}
          <p class="small muted">OpenRouter's list could not be read just now; the model above is the one in use.</p>
        {/if}
      </details>
    </div>

    <form onsubmit={startCampaign} class="grid">
      <label class="field"><span>What this letter is about</span>
        <textarea rows="2" bind:value={oAbout} placeholder="Telling the DJs who tried the beta that Pro is theirs to keep"></textarea>
      </label>
      <div class="two">
        <label class="field"><span>Tone</span><input bind:value={oTone} /></label>
        <label class="field"><span>Campaign name</span><input bind:value={oName} placeholder="Beta thank-you" /></label>
      </div>
      <p>
        <button type="button" class="btn quiet" onclick={askWriter} disabled={oBusy === "draft" || !oAbout.trim()} data-outreach-draft>
          {oBusy === "draft" ? "Writing…" : oBody ? "Ask the writer to work on it" : "Ask the writer for a draft"}
        </button>
        {#if oBy}<span class="small muted" data-outreach-by> Drafted by {oBy}.</span>{/if}
      </p>
      <div class="compare" data-outreach-compare>
        <p class="small muted">Or ask up to {COMPARE_MOST} at once and choose:</p>
        {@render picks()}
        <p>
          <button type="button" class="btn quiet" onclick={() => compareDrafts()} disabled={cmpBusy === "letter" || !cmpPick.length || !oAbout.trim()} data-outreach-compare-go>
            {cmpBusy === "letter" ? "Asking…" : cmpPick.length ? `Compare ${cmpPick.length} ${cmpPick.length === 1 ? "draft" : "drafts"}` : "Tick writers to compare drafts"}
          </button>
        </p>
        {#if cmp?.for === "letter"}{@render cards(cmp.drafts)}{/if}
      </div>

      <label class="field"><span>Subject</span><input bind:value={oSubject} data-outreach-subject /></label>
      <label class="field"><span>The letter — <code>{"{name}"}</code>, <code>{"{email}"}</code>; the gift where <code>{"{vouchers}"}</code> stands (or <code>{"{code}"}</code> and <code>{"{link}"}</code> placed yourself); a letter with none of these still carries the gift at the end</span>
        <textarea rows="10" bind:value={oBody} data-outreach-body placeholder={"Hi {name},\n\n…\n\n{vouchers}"}></textarea>
      </label>

      <fieldset data-outreach-gift>
        <legend>What each person is given</legend>
        <div class="chips">
          {#each GIFT_MODES as [k, l] (k)}<button type="button" class="chip" aria-pressed={oGift === k} onclick={() => (oGift = k)}>{l}</button>{/each}
        </div>
        {#if oGift !== "none"}
          <div class="two">
            <label class="field"><span>Edition</span><select bind:value={oEdition}>{#each EDITIONS.filter((e) => e !== "hobbyist") as e (e)}<option value={e}>{e}</option>{/each}</select></label>
            <label class="field"><span>Percent off (100 = gift)</span><input type="number" min="1" max="100" bind:value={oPercent} /></label>
          </div>
          <div class="two">
            {#if oGift === "lines"}
              <label class="field"><span>Lines per person</span><input type="number" min="1" max="10" bind:value={oPer} /></label>
            {:else}
              <label class="field"><span>{oGift === "domain" ? "Takes per domain" : "Takes per code"}</span><input type="number" min="1" max="1000" bind:value={oMost} data-outreach-most /></label>
            {/if}
            <label class="field"><span>Good for (days, from sending)</span><input type="number" min="1" max="730" bind:value={oDays} data-outreach-days /></label>
          </div>
          {#if oGift === "code" || oGift === "domain"}
            <label class="inline"><input type="checkbox" bind:checked={oPassOn} /> Can be passed on: a friend names whoever gave it to them</label>
          {/if}
        {/if}
        <p class="small explain" data-outreach-gift-said>{giftSaid}</p>
      </fieldset>

      <label class="field"><span>Contacts — one a line, <code>Name &lt;address&gt;</code>, or a CSV of name and address</span>
        <textarea rows="5" bind:value={oContacts} data-outreach-contacts placeholder={"ana@example.com\nBen Okoro <ben@example.com>\nCarla Diaz, carla@example.com"}></textarea>
      </label>
      <label class="field"><span>Or load a CSV or text file</span><input type="file" accept=".csv,.txt,text/csv,text/plain" onchange={loadContactsFile} /></label>
      {#if oBody.trim()}
        <details class="small" data-outreach-preview><summary>How {oPreview.to} will read it</summary><p class="said"><b>{oSubject}</b>{"\n\n"}{oPreview.text}</p></details>
      {/if}
      <p class="keys">
        <button type="button" class="btn quiet" onclick={checkContacts} disabled={oBusy === "check" || !oContacts.trim()} data-outreach-check>
          {oBusy === "check" ? "Reading the list…" : "Check the addresses"}
        </button>
        <button type="submit" class="btn primary" disabled={oBusy === "create"}>{oBusy === "create" ? "Putting the list together…" : "Make the campaign"}</button>
      </p>

      {#if oChecked}
        <!--
          What the list looks like before a word of it is sent. Bad is only
          for what cannot receive mail at all; unknown means the lookup
          failed, which is not the same as a bad address and must not be
          treated as one.
        -->
        <div class="checked" data-outreach-checked>
          <p class="small mono">
            {oChecked.filter((c) => c.verdict === "ok").length} fine ·
            {oChecked.filter((c) => c.verdict === "risky").length} doubtful ·
            {oChecked.filter((c) => c.verdict === "bad").length} will bounce ·
            {oChecked.filter((c) => c.verdict === "unknown").length} could not be looked up
          </p>
          <ul class="rows">
            {#each oChecked.filter((c) => c.verdict !== "ok") as c (c.email)}
              <li>
                <div class="row-main">
                  <b class="mono">{c.email}</b>
                  <span class="small muted">{c.verdict} — {c.why}{c.meant ? ` · did you mean ${c.meant}?` : ""}</span>
                </div>
              </li>
            {/each}
          </ul>
          {#if oChecked.some((c) => c.meant)}
            <p><button type="button" class="btn quiet" onclick={applyMeant} data-outreach-fix>Take the {oChecked.filter((c) => c.meant).length} suggestions</button></p>
          {/if}
        </div>
      {/if}
    </form>

    {#if oSaid}<p class="small" data-outreach-said role="status">{oSaid}</p>{/if}
  </details>

  <details open class="case" class:active={backstagePanel === "vouchers"} data-vouchers>
    <summary>🎁 Vouchers and gift codes</summary>
    <p class="small muted">A signed line to give away: djmanzo reads it by itself and knows it is real, and its code (<code>MANZO-GIFT-7K3QXW</code>, or a name you choose) can be typed at <code>/redeem</code> or into the box office's code field. 100 % is a gift — the edition outright; less is a discount at the box office.</p>
    <form onsubmit={makeVouchers} class="grid">
      <div class="two">
        <label class="field"><span>Edition</span><select bind:value={vEdition}>{#each EDITIONS.filter((e) => e !== "hobbyist") as e (e)}<option value={e}>{e}</option>{/each}</select></label>
        <label class="field"><span>Percent off (100 = gift)</span><input type="number" min="1" max="100" bind:value={vPercent} /></label>
      </div>
      {#if vEdition === "custom"}
        <fieldset><legend>Modules</legend><div class="chips">{#each MODULES as m (m)}<button type="button" class="chip" aria-pressed={vModules.includes(m)} onclick={() => (vModules = toggle(vModules, m))}>{m}</button>{/each}</div></fieldset>
      {/if}
      <fieldset data-voucher-who>
        <legend>Who can take it</legend>
        <div class="chips">
          {#each [["anybody", "Anybody holding it"], ["named", "Named people, a code each"], ["list", "A list, one common code"]] as [k, l] (k)}
            <button type="button" class="chip" aria-pressed={vWho === k} onclick={() => (vWho = k as typeof vWho)}>{l}</button>
          {/each}
        </div>
      </fieldset>
      {#if vWho === "named"}
        <label class="field"><span>One account (github:1234567) or e-mail address per line; every voucher made is held to all of them</span><textarea bind:value={vFor} placeholder="dj@example.org&#10;github:1234567"></textarea></label>
      {:else if vWho === "list"}
        <label class="field"><span>Addresses and domains — paste them, or a CSV export. <code>*@school.edu</code> is everyone there, <code>*.uni.ac.at</code> its subdomains too; a number on a line is that entry's own takes (<code>sam@band.org, 3</code>)</span><textarea rows="6" bind:value={vList} data-voucher-list placeholder={"lena@example.org\n*@school.edu, 40\n*.uni.ac.at\nSam <sam@band.org>, 3"}></textarea></label>
        <div class="two">
          <label class="field"><span>Or load a CSV or text file</span><input type="file" accept=".csv,.txt,text/csv,text/plain" onchange={loadCsv} /></label>
          <label class="field"><span>Takes per entry (where the line gives none)</span><input type="number" min="1" max="10000" bind:value={vMost} /></label>
        </div>
        <label class="inline"><input type="checkbox" bind:checked={vPassOn} /> Can be passed on: someone not on the list names whoever gave it to them, and it counts against that person's takes</label>
        <p class="small" data-voucher-read>
          {#if vRead.entries.length}
            Read: <b>{vRead.entries.filter((e) => !e.who.includes("*")).length}</b> addresses, <b>{vRead.entries.filter((e) => e.who.includes("*")).length}</b> domain patterns, <b>{vRead.entries.reduce((n, e) => n + e.most, 0)}</b> takes in all.
          {:else}
            Nothing read yet.
          {/if}
          {#if vRead.refused.length}<span class="muted"> Not read: {vRead.refused.slice(0, 8).join(", ")}{vRead.refused.length > 8 ? ", …" : ""}</span>{/if}
        </p>
      {/if}
      <div class="two">
        <label class="field"><span>Last day it can be taken (optional)</span><input type="date" bind:value={vUntil} /></label>
        {#if vWho === "list" || vCode.trim()}
          <label class="field"><span>How many</span><input type="number" value="1" disabled /></label>
        {:else}
          <label class="field"><span>How many</span><input type="number" min="1" max="50" bind:value={vCount} /></label>
        {/if}
      </div>
      <div class="two">
        <label class="field"><span>Code name (optional, one code) — what people type</span><input type="text" maxlength="40" bind:value={vCode} placeholder="SCHOOL-2027" style="text-transform: uppercase" /></label>
        <label class="field"><span>Note (optional, shown with it)</span><input type="text" maxlength="280" bind:value={vNote} placeholder="Happy birthday" /></label>
      </div>
      <div class="explain" data-voucher-preview>
        <b>What it will do</b>
        <ul>{#each vPreview as line, i (i)}<li>{line}</li>{/each}</ul>
      </div>
      <button class="btn primary" disabled={vWho === "list" && !vRead.entries.length}>Make {vWho === "list" || vCode.trim() || vCount === 1 ? "the code" : `${vCount} vouchers`}</button>
    </form>
    {#if made.length}
      <div class="made" data-voucher-made>
        <p><b>{made.length === 1 ? "Made." : `${made.length} made.`}</b> {made.length === 1 ? "Give the code, the link or the line — each is the same voucher." : "Each line is the voucher: send it as it is."}</p>
        <ul class="lines">
          {#each made as m (m.id)}
            <li>
              <b>{m.id}</b>
              <button class="btn quiet" onclick={() => copy(m.id, `code:${m.id}`)}>{copied === `code:${m.id}` ? "Copied" : "Copy code"}</button>
              <button class="btn quiet" onclick={() => copy(m.link, `link:${m.id}`)}>{copied === `link:${m.id}` ? "Copied" : "Copy link"}</button>
              <button class="btn quiet" onclick={() => copy(m.line, m.id)}>{copied === m.id ? "Copied" : "Copy line"}</button>
              <code>{m.line}</code>
            </li>
          {/each}
        </ul>
        {#if madeView}
          <div class="explain"><b>How {madeView.id} works</b><ul>{#each madeView.explain as line, i (i)}<li>{line}</li>{/each}</ul></div>
        {/if}
        {#if madeRefused.length}<p class="notice">Not on the list, because they are not addresses or domains: {madeRefused.join(", ")}</p>{/if}
      </div>
    {/if}
    {#if vouchers.length}
      <h3>All vouchers and codes</h3>
      <div class="filters">
        <input type="search" bind:value={vFind} placeholder="Find a code, a note, a campaign" aria-label="Find a voucher" />
        <select bind:value={vKind} aria-label="Which vouchers">
          <option value="all">All ({vouchers.length})</option>
          <option value="list">Codes for a list</option>
          <option value="campaign">From campaigns</option>
          <option value="gift">Gifts</option>
          <option value="discount">Discounts</option>
          <option value="open">Not taken yet</option>
        </select>
      </div>
      <div class="scroll">
        <table>
          <thead><tr><th>Code</th><th>Edition</th><th>Gives</th><th>Who</th><th>Until</th><th>Taken</th><th></th></tr></thead>
          <tbody>
            {#each shownVouchers.slice(0, 300) as v (v.id)}
              <tr class:off={v.revoked}>
                <td><button class="link" onclick={() => openVoucher(v.id)} aria-expanded={opened === v.id}><code>{v.id}</code></button>{#if v.campaign}<span class="tag">campaign</span>{/if}</td>
                <td>{v.edition}</td>
                <td>{v.percent >= 100 ? "gift" : `${v.percent}%`}</td>
                <td>{v.list ? `list: ${v.list.entries} ${v.list.entries === 1 ? "entry" : "entries"}${v.list.passOn ? ", passes on" : ""}` : v.for ? `${v.for} named` : "anybody"}</td>
                <td>{v.until ? new Date(v.until * 1000).toISOString().slice(0, 10) : ""}</td>
                <td>{v.list ? `${v.taken} of ${v.list.allowed}` : v.taken}</td>
                <td>
                  <button class="btn quiet" onclick={() => openVoucher(v.id)}>{opened === v.id ? "Close" : "How it works"}</button>
                  <button class="btn quiet" onclick={() => copyKept(v.id)}>{copied === v.id ? "Copied" : "Copy line"}</button>
                  <button class="btn quiet" onclick={() => copy(redeemLink(v.id), `link:${v.id}`)}>{copied === `link:${v.id}` ? "Copied" : "Copy link"}</button>
                  {#if v.revoked}withdrawn{:else}<button class="btn quiet" onclick={() => revoke(v.id)}>Withdraw</button>{/if}
                </td>
              </tr>
              {#if opened === v.id}
                <tr class="detail" data-voucher-detail>
                  <td colspan="7">
                    {#if !openView}
                      Reading…
                    {:else}
                      <div class="explain"><ul>{#each openView.explain as line, i (i)}<li>{line}</li>{/each}</ul></div>
                      {#if openView.note}<p class="small">Note: {openView.note}</p>{/if}
                      {#if openView.list}
                        <div class="stats">
                          <div><b>{openView.list.used}</b><span>of {openView.list.allowed} takes used</span></div>
                          <div><b>{openView.list.addresses}</b><span>addresses</span></div>
                          <div><b>{openView.list.patterns}</b><span>domain patterns</span></div>
                          <div><b>{openView.taken.filter((t: any) => t.named).length}</b><span>passed on</span></div>
                        </div>
                        <ul class="reach">
                          {#each openView.list.entries.slice(0, 200) as e (e.who)}
                            <li><code>{e.who}</code><span class="bar"><span style="width: {Math.min(100, (100 * e.used) / e.most)}%"></span></span><span>{e.used}/{e.most}</span></li>
                          {/each}
                        </ul>
                        {#if openView.list.entries.length > 200 || openView.list.more}<p class="small muted">The first 200 entries are shown.</p>{/if}
                      {/if}
                      {#if openView.taken.length}
                        <h4>Taken</h4>
                        <table>
                          <thead><tr><th>When</th><th>Account</th><th>Charged to</th><th>Named as gifter</th><th>Order</th></tr></thead>
                          <tbody>
                            {#each openView.taken as t (t.uid + t.at)}
                              <tr><td>{new Date(t.at).toLocaleString()}</td><td>{t.account ?? t.uid}</td><td>{t.via ?? ""}</td><td>{t.named ?? ""}</td><td><code>{t.order}</code></td></tr>
                            {/each}
                          </tbody>
                        </table>
                      {/if}
                      {#if openView.claims?.length}<p class="small muted">{openView.claims.length} named a gifter and have not paid yet.</p>{/if}
                    {/if}
                  </td>
                </tr>
              {/if}
            {/each}
          </tbody>
        </table>
      </div>
      {#if shownVouchers.length > 300}<p class="small muted">The newest 300 of {shownVouchers.length} are shown; find one by its code.</p>{/if}
      <p class="small muted">Withdrawing stops a voucher at the shop; a gift for anybody that djmanzo already wears offline stays worn.</p>
    {/if}
  </details>

  <details open class="case" class:active={backstagePanel === "signin"} data-signin-keys>
    <summary>🙋 Sign-in</summary>
    <p class="small muted">Which accounts people can sign in with, here and in djmanzo. Each provider needs an app registered in <b>your</b> account there — the link and the steps are under each one — and wants the one address on this site it may send people back to: copy it exactly. Keys set here are kept encrypted and win over the Worker secrets of the same name; empty a field to fall back to the secret.</p>
    {#if signView}
      {#if signView.unreadable}<p class="notice">The kept keys were encrypted under a secret that has since changed; set them again.</p>{/if}
      <p data-signin-offered>Offered now: <b>{signView.providers.filter((p: any) => p.offered).map((p: any) => p.name).join(", ") || "none — the demo sign-in stands in"}</b></p>
      <form onsubmit={saveSignin} class="grid">
        {#each signView.providers as p (p.id)}
          <fieldset data-signin-provider={p.id}>
            <legend>{p.name} {#if p.offered}<span class="ok">✓ offered</span>{:else}<span class="muted">— off</span>{/if}</legend>
            {#if p.who}<p class="small notice">Only {p.who}.</p>{/if}
            <p class="small muted"><a href={p.console} target="_blank" rel="noopener">{p.name}'s developer console ↗</a> · {p.steps}</p>
            <p class="small">Address to register: <code data-signin-register>{p.register}</code></p>
            {#each p.keys as k (k.field)}
              <label class="field">
                <span>{k.label} {#if k.set}<span class="muted">— {k.shown} ({k.from}){#if k.from === "backstage"} <button type="button" class="btn quiet" onclick={() => clearSignin(k.field)}>clear</button>{/if}</span>{/if}</span>
                {#if k.multiline}
                  <textarea bind:value={signDraft[k.field]} placeholder={k.set ? "leave empty to keep it" : "-----BEGIN PRIVATE KEY-----"} rows="4" spellcheck="false"></textarea>
                {:else}
                  <input type={k.field.endsWith("SECRET") ? "password" : "text"} bind:value={signDraft[k.field]} placeholder={k.set ? "leave empty to keep it" : k.label} autocomplete="off" spellcheck="false" data-signin-field={k.field} />
                {/if}
              </label>
            {/each}
          </fieldset>
        {/each}
        <button class="btn primary" data-signin-save>Save</button>
      </form>
    {/if}
    {#if signMsg}<p class="notice" data-signin-msg>{signMsg}</p>{/if}
  </details>

  <details open class="case" class:active={backstagePanel === "payments"} data-payments>
    <summary>💳 Payments</summary>
    <p class="small muted">How the shop takes money. The recommended setup: one <b>Stripe</b> account (Austria, sole trader) paying out to your Wise EUR IBAN, whose card form takes cards, Apple Pay and Google Pay — and PayPal and EPS once you turn them on in Stripe → Settings → Payment methods. PayPal on its own is an alternative; so is <b>Dodo Payments</b>, a merchant of record that sells on its own page and files the tax (a pay-what-you-want product per currency, its key and webhook secret). Keys set here are kept encrypted and win over the Worker secrets of the same name; empty a field to fall back to the secret. SETUP.md, "Payments", walks through it.</p>
    {#if payView}
      <p data-pay-mode>
        Card form: <b>{payView.mode.stripe ?? "off"}</b>{#if payView.mode.stripe && !payView.mode.stripeWebhook} <span class="notice">— add the webhook secret, or a payment the browser never reports is lost</span>{/if} ·
        PayPal: <b>{payView.mode.paypal ?? "off"}</b> ·
        Dodo Payments: <b>{payView.mode.dodo ?? "off"}</b>{#if payView.mode.dodo && !payView.mode.dodoWebhook} <span class="notice">— add its webhook secret, or a buyer who never comes back from Dodo's page is only finished by hand</span>{/if} ·
        Bank transfer: <b>{payView.mode.transfer ? "on" : "off"}</b>
      </p>
      {#if payView.unreadable}<p class="notice">The kept settings were encrypted under a secret that has since changed; set the keys again.</p>{/if}
      <form onsubmit={savePayments} class="grid">
        {#each PAY_FIELDS as f (f.key)}
          <label class="field">
            <span>{f.label} {#if payView.fields[f.key]?.set}<span class="muted">— {payView.fields[f.key].shown} ({payView.fields[f.key].from}){#if payView.fields[f.key].from === "backstage"} <button type="button" class="btn quiet" onclick={() => clearPayment(f.key)}>clear</button>{/if}</span>{/if}</span>
            {#if f.area}
              <textarea bind:value={payDraft[f.key]} placeholder={f.hint} rows="3"></textarea>
            {:else}
              <input type={f.secret ? "password" : "text"} bind:value={payDraft[f.key]} placeholder={payView.fields[f.key]?.set ? "leave empty to keep it" : f.hint} autocomplete="off" spellcheck="false" data-pay-field={f.key} />
            {/if}
          </label>
        {/each}
        <fieldset><legend>In the card form</legend>
          <label class="mod"><input type="checkbox" bind:checked={payView.wallets.applePay} /> Apple Pay</label>
          <label class="mod"><input type="checkbox" bind:checked={payView.wallets.googlePay} /> Google Pay</label>
        </fieldset>
        <button class="btn primary">Save</button>
      </form>
      <div class="row">
        <button class="btn" onclick={checkPayments} data-pay-check>Check the connections</button>
        <button class="btn" onclick={registerApplePay}>Register this domain for Apple Pay and Google Pay</button>
      </div>
      {#if payCheck}
        <ul class="small" data-pay-checked>
          {#if payCheck.stripe}<li>Stripe: {payCheck.stripe.ok ? `connected (${payCheck.stripe.country ?? "?"}, ${payCheck.stripe.currency ?? "?"}); charges ${payCheck.stripe.charges ? "on" : "not yet on"}, payouts ${payCheck.stripe.payouts ? `on, to ${payCheck.stripe.payoutTo ?? "your bank"}` : "not yet on"}; this domain ${payCheck.stripe.applePayDomain ? `registered (Apple Pay ${payCheck.stripe.applePayDomain.applePay})` : "not registered for Apple Pay"}` : payCheck.stripe.said}</li>{/if}
          {#if payCheck.stripe?.methods}<li data-pay-methods>Stripe's ways to pay: on in your Stripe account — {payCheck.stripe.methods.enabled.join(", ") || "none"}; offered here for one payment — {payCheck.stripe.methods.once.join(", ")}; for what renews — {payCheck.stripe.methods.renewing.join(", ")}.{#if payCheck.stripe.methods.enabled.some((m: string) => !payCheck.stripe.methods.once.includes(m) && !["apple_pay", "google_pay"].includes(m))} On in Stripe but not offered here, because this checkout does not finish them yet: {payCheck.stripe.methods.enabled.filter((m: string) => !payCheck.stripe.methods.once.includes(m) && !["apple_pay", "google_pay"].includes(m)).join(", ")}.{/if} Change them in Stripe → Settings → Payment methods; the shop follows within ten minutes.</li>{/if}
          {#if payCheck.paypal}<li>PayPal: {payCheck.paypal.ok ? `connected (${payCheck.paypal.mode})` : payCheck.paypal.said}</li>{/if}
          {#if payCheck.dodo}<li data-pay-dodo>Dodo Payments: {#if payCheck.dodo.ok}connected ({payCheck.dodo.mode}); webhook secret {payCheck.dodo.webhook ? "set" : "not set — a buyer who never comes back from Dodo's page is then only finished by hand"}.{#each payCheck.dodo.products as p (p.currency)} {p.currency} product {p.id}: {p.found ? `found${p.priced ? `, priced in ${p.priced}${p.priced !== p.currency ? ` — not ${p.currency}: prices would be charged in the wrong currency` : ""}` : ""}${p.payWhatYouWant === false ? "; pay-what-you-want is off, so Dodo would charge the product's own price, not the order's" : ""}` : p.said}.{/each}{#if !payCheck.dodo.products.length} No product is set: Dodo is not offered until one is.{/if}{:else}{payCheck.dodo.said}{/if}</li>{/if}
          {#if !payCheck.stripe && !payCheck.paypal && !payCheck.dodo}<li>Nothing to check: no keys are set.</li>{/if}
        </ul>
      {/if}
    {/if}
    {#if payMsg}<p class="notice" data-pay-msg>{payMsg}</p>{/if}
  </details>

  <details open class="case" class:active={backstagePanel === "grant"} data-grant>
    <summary>🔑 Grant a licence</summary>
    <p class="small muted">Straight into an account, with nothing to pay or redeem: for a friend, a tester, a refund made good. Name the account by its e-mail address, its id, or a sign-in (github:1234567); they need to have signed in on the site once. djmanzo picks it up at the next sign-in.</p>
    <form onsubmit={grantLicence} class="grid">
      <label class="field"><span>Account</span><input type="text" bind:value={gWho} placeholder="dj@example.org" required data-grant-who /></label>
      <div class="two">
        <label class="field"><span>Edition</span><select bind:value={gEdition} data-grant-edition>{#each EDITIONS.filter((e) => e !== "hobbyist") as e (e)}<option value={e}>{e}</option>{/each}</select></label>
        <label class="field"><span>How</span><select bind:value={gPlan} data-grant-plan><option value="perpetual">bought once, to keep (this major version)</option><option value="lifetime">for a lifetime (every version)</option><option value="yearly">for a number of months (yearly)</option><option value="monthly">for a number of months (monthly)</option><option value="trial">as a 7-day trial</option></select></label>
      </div>
      {#if gEdition === "custom"}
        <fieldset><legend>Modules</legend><div class="chips">{#each MODULES as m (m)}<button type="button" class="chip" aria-pressed={gModules.includes(m)} onclick={() => (gModules = toggle(gModules, m))}>{m}</button>{/each}</div></fieldset>
      {/if}
      {#if gPlan === "yearly" || gPlan === "monthly"}
        <label class="field"><span>Months</span><input type="number" min="1" max="120" bind:value={gMonths} /></label>
      {/if}
      <label class="field"><span>Why (kept with the order)</span><input type="text" maxlength="280" bind:value={gWhy} placeholder="Beta tester" /></label>
      <button class="btn primary">Grant it</button>
    </form>
    {#if granted}<p class="notice" data-granted>Granted: {granted.licence.edition}, {granted.licence.plan}{granted.licence.expires ? ` until ${new Date(granted.licence.expires).toISOString().slice(0, 10)}` : ", for good"}, to {granted.order.name ?? granted.order.email ?? gWho}.</p>{/if}
    {#if grantError}<p class="notice">{grantError}</p>{/if}
  </details>

  <details open class="case" class:active={backstagePanel === "access"} data-access>
    <summary>🚪 Who may open Backstage</summary>
    <p class="small muted">Only the accounts below. Anyone else, signed in or not, is shown what a page that does not exist shows, and each of Backstage's calls answers them as a call that does not exist. An address counts only when the sign-in provider confirmed it. Once the crew's password is set, everyone here gives it too, once in each browser. Someone taken off the list loses Backstage with their next request, and with it answering and promoting on Talkback and seeing unlisted Outboard items.</p>
    {#if access}
      <ul class="access">
        <li data-access-floor><b>{access.floor}</b> <span class="tag">fixed</span> <span class="small muted">Set on the Worker and written in the code: nothing here can take it off.</span></li>
        {#each access.worker as e (e)}<li data-access-worker>{e} <span class="tag">set on the Worker (ADMIN_EMAILS)</span></li>{/each}
        {#each access.emails as e (e)}
          <li data-access-email={e}>
            {e}
            {#if e === access.you}<span class="tag">you</span>{:else}<button class="link" onclick={() => saveAccess(access!.emails.filter((x) => x !== e), `Taken off: ${e}.`)} data-access-remove={e}>take off</button>{/if}
          </li>
        {/each}
      </ul>
      <form class="inline" onsubmit={addAccess}>
        <input type="text" bind:value={accessAdd} placeholder="name@example.com" aria-label="Address to add" autocomplete="off" spellcheck="false" data-access-add />
        <button class="btn primary">Add</button>
      </form>
      <p class="small muted" data-access-count>{access.emails.length} of {access.most} on this list{access.at ? `; last changed ${new Date(access.at).toISOString().slice(0, 16).replace("T", " ")} by ${access.by ?? "the crew"}` : ""}.</p>
    {/if}
    {#if accessMsg}<p class="notice" data-access-msg>{accessMsg}</p>{/if}
  </details>

  <details open class="case" class:active={backstagePanel === "password"} data-password>
    <summary>🔒 The crew's password</summary>
    <p class="small muted">There is no default password. {pwState?.set ? `One is set (since ${new Date(pwState.at ?? 0).toISOString().slice(0, 10)}); setting another replaces it.` : "None is set yet: until one is, signing in with an account on the list (🚪 Who may open Backstage) opens Backstage on its own."} Once one is set, everyone on the list gives it too, once in each browser, for 12 hours. It is only that second key: on its own, or from an account not on the list, it opens nothing. It is kept only as a salted hash. The ADMIN_TOKEN secret always opens Backstage too, should the password be forgotten.</p>
    <form onsubmit={setPassword} class="grid">
      <div class="two">
        <label class="field"><span>New password (at least 10 characters)</span><input type="password" minlength="10" bind:value={pw1} autocomplete="new-password" required data-pw-new /></label>
        <label class="field"><span>Again</span><input type="password" minlength="10" bind:value={pw2} autocomplete="new-password" required data-pw-again /></label>
      </div>
      <button class="btn primary">{pwState?.set ? "Change the password" : "Set the password"}</button>
    </form>
    {#if pwMsg}<p class="notice" data-pw-msg>{pwMsg}</p>{/if}
  </details>

  <details open class="case" class:active={backstagePanel === "wishes"}>
    <summary>🧱 Wishes</summary>
    {#each wishes as w (w.id)}
      {@const note = { v: w.note ?? "" }}
      <div class="wish">
        <b>{w.title}</b> <span class="muted small">📌 {w.votes} · {w.author}</span>
        <div class="inline">
          <select value={w.status} onchange={(e) => stampWish(w.id, (e.currentTarget as HTMLSelectElement).value, note.v)}>
            {#each STATUSES as s (s)}<option value={s}>{s}</option>{/each}
          </select>
          <input type="text" value={note.v} oninput={(e) => (note.v = (e.currentTarget as HTMLInputElement).value)} placeholder="A note visitors see" />
          <button class="btn quiet" onclick={() => stampWish(w.id, w.status, note.v)}>Save note</button>
          <button class="btn quiet" onclick={() => dropWish(w.id)}>Remove</button>
        </div>
      </div>
    {/each}
  </details>

  <details open class="case" class:active={backstagePanel === "pending"}>
    <summary>👀 To read before it goes public ({overview?.pending ?? "…"})</summary>
    {#if !pending.length}<p class="muted">Nothing waiting.</p>{/if}
    {#each pending as c (c.key)}
      <div class="wish">
        <span class="muted small">{c.kind} · {c.author}{c.rating ? ` · ${c.rating}★` : ""}</span>
        <p>{c.body}</p>
        {#if c.link}<p><a href={c.link} target="_blank" rel="noopener nofollow">{c.link}</a></p>{/if}
        <button class="btn primary" onclick={() => moderate(c.key, true)}>Publish</button>
        <button class="btn quiet" onclick={() => moderate(c.key, false)}>Delete</button>
      </div>
    {/each}
  </details>

  <details open class="case" class:active={backstagePanel === "outboard"} data-outboard-queue>
    <summary>📦 Outboard: packs waiting ({packQueue.length})</summary>
    {#if crewNote}<p class="notice" role="alert">{crewNote}</p>{/if}
    {#each packQueue as p (`${p.id}@${p.version}`)}
      <div class="wish" data-queued={p.id}>
        <b>{p.name}</b> {p.version} · {p.kind} · by {p.author} · key <code>{p.fingerprint}</code>
        <p class="small">{p.manifest.description} · licence: {p.manifest.licence} · {Math.round(p.size / 1024)} KB{p.changelog ? ` · new: ${p.changelog}` : ""}</p>
        {#if p.kind === "theme"}<p class="small">Worn on {p.preview.base}. Every colour pair passed its contrast when it was checked.</p>{/if}
        <a class="link small" href={`/outboard/${p.id}`} target="_blank" rel="noopener">See it as its maker does</a>
        <input type="text" bind:value={why[`${p.id}@${p.version}`]} placeholder="If not: why, in a sentence the maker is told" aria-label="Why not" />
        <button class="btn primary" onclick={() => reviewPack(p.id, p.version, true)}>List it</button>
        <button class="btn" onclick={() => reviewPack(p.id, p.version, false)}>Do not list</button>
      </div>
    {:else}
      <p class="muted">Nothing waiting.</p>
    {/each}
  </details>

  <details open class="case" class:active={backstagePanel === "crew"} data-crew-queue>
    <summary>🚩 Talkback: reports, held posts, appeals ({crewWork.reports.length + crewWork.held.length + crewWork.appeals.length})</summary>
    {#if crewNote}<p class="notice" role="alert">{crewNote}</p>{/if}
    <h4>Held, waiting to be read</h4>
    {#each crewWork.held as h (h.target)}
      <div class="wish" data-held={h.target}>
        <b>{h.title ?? "A comment"}</b> · {h.author}
        <p class="small">{h.body}</p>
        <input type="text" bind:value={why[`${h.kind}:${h.target}`]} placeholder="If removed: why, in a sentence the author is told" aria-label="Why removed" />
        <button class="btn primary" onclick={() => decide(h.kind, h.target, true)}>Let it through</button>
        <button class="btn" onclick={() => decide(h.kind, h.target, false)}>Remove</button>
      </div>
    {:else}
      <p class="muted">Nothing held.</p>
    {/each}
    <h4>Reported</h4>
    {#each crewWork.reports as r (`${r.kind}:${r.target}`)}
      <div class="wish">
        <b>{r.kind}</b> {r.target} · {r.reports} report{r.reports === 1 ? "" : "s"}: {r.reasons}
        {#if r.kind === "post" || r.kind === "comment"}
          <input type="text" bind:value={why[`${r.kind}:${r.target}`]} placeholder="If removed: why" aria-label="Why removed" />
          <button class="btn" onclick={() => decide(r.kind, r.target, true)}>Keep it</button>
          <button class="btn" onclick={() => decide(r.kind, r.target, false)}>Remove</button>
        {:else}
          <span class="small muted">Items are removed from their own page's queue above, with a reason.</span>
        {/if}
      </div>
    {:else}
      <p class="muted">No open reports.</p>
    {/each}
    <h4>Appeals</h4>
    {#each crewWork.appeals as a (a.id)}
      <div class="wish"><b>{a.action}</b> — {a.reason}<p class="small">Their reply: {a.appeal}</p></div>
    {:else}
      <p class="muted">No appeals.</p>
    {/each}
  </details>

  <details open class="case" class:active={backstagePanel === "orders"} data-orders>
    <summary>🧾 Orders</summary>
    <p class="small muted">Every order placed on this site, newest first. An order is made when someone starts paying: a bank transfer waits here, unpaid, until the money arrives and you mark it paid, or you call it off. Free trials, your own grants and rehearsals (the demo checkout, before real payments were set up) are orders too, at nothing; they are hidden unless you ask for them.</p>
    <div class="inline filters">
      <select bind:value={oState} aria-label="State" data-orders-state>{#each ORDER_STATES as st (st)}<option value={st}>{st === "all" ? "every state" : st}</option>{/each}</select>
      <select bind:value={oWay} aria-label="Way to pay"><option value="all">every way</option>{#each Object.entries(WAY) as [k, v] (k)}<option value={k}>{v}</option>{/each}</select>
      <input type="search" bind:value={oFind} placeholder="Name, address, edition, licence…" aria-label="Find an order" />
      <label class="small"><input type="checkbox" bind:checked={oAll} data-orders-all /> trials, grants and rehearsals too</label>
      <button class="btn quiet" onclick={ordersCsv} disabled={!shown.length}>CSV</button>
    </div>
    <p class="small" data-orders-sum>{shown.length} order{shown.length === 1 ? "" : "s"} · paid {sums.paid} · waiting {sums.waiting}</p>
    <div class="scroll">
      <table>
        <thead><tr><th>Placed</th><th>Who</th><th>What</th><th>Total</th><th>How</th><th>State</th><th></th></tr></thead>
        <tbody>
          {#each shown as o (o.id)}
            <tr class="order" class:open={oOpen === o.id} onclick={() => (oOpen = oOpen === o.id ? null : o.id)} data-order={o.id}>
              <td>{new Date(o.createdAt).toLocaleString()}</td>
              <td>{o.who?.name ?? "an account since removed"}{#if o.who?.owner}<span class="tag">Owner</span>{/if}<br /><span class="muted small">{o.who?.email ?? o.who?.providers.join(", ") ?? ""}</span></td>
              <td>{EDITION_INFO[o.edition]?.name ?? o.edition}{o.modules?.length ? ` (${o.modules.join(", ")})` : ""} · {o.plan}{#if o.gift}<span class="tag">gift</span>{/if}{#if o.upgrade}<span class="tag">upgrade</span>{/if}</td>
              <td>{money(o.total, o.currency as "USD")}</td>
              <td>{WAY[o.provider] ?? o.provider}</td>
              <td><span class="state {o.status}">{o.status}</span></td>
              <td onclick={(e) => e.stopPropagation()}>
                {#if o.status === "pending" && o.provider === "transfer"}
                  <input class="cc" type="text" maxlength="2" placeholder="bank country" bind:value={bankCountry[o.id]} />
                  <button class="btn quiet" onclick={() => markPaid(o.id)}>Mark paid</button>
                {/if}
                {#if o.status === "pending"}<button class="btn quiet" onclick={() => cancelOrder(o)} data-order-cancel>Call off</button>{/if}
              </td>
            </tr>
            {#if oOpen === o.id}
              <tr class="detail"><td colspan="7">
                <dl>
                  <dt>Order</dt><dd class="mono">{o.id}</dd>
                  <dt>Price</dt><dd>list {money(o.base, o.currency as "USD")} → regional {money(o.regional, o.currency as "USD")}{o.discount ? ` − ${money(o.discount, o.currency as "USD")}${o.promo ? ` (${o.promo})` : ""}` : ""}{o.student ? " · student" : ""}{o.upgrade ? ` · credit ${money(o.upgrade.credit, o.currency as "USD")} from ${o.upgrade.from}` : ""} = {money(o.total, o.currency as "USD")}{o.renews ? ", renewing" : ""}</dd>
                  <dt>Country</dt><dd>claimed {o.claimedBand}, priced {o.band}{o.proof?.instrument ? ` · paid from ${o.proof.instrument}` : ""}{o.proof?.billing ? ` · billed in ${o.proof.billing}` : ""} — {o.proof?.reason}</dd>
                  {#if o.paidAt}<dt>Paid</dt><dd>{new Date(o.paidAt).toLocaleString()}</dd>{/if}
                  {#if o.licence}<dt>Licence</dt><dd class="mono">{o.licence}</dd>{/if}
                  {#if o.providerRef && o.provider === "stripe"}<dt>Stripe</dt><dd><a href={stripeLink(o.providerRef)} target="_blank" rel="noopener">{o.providerRef}</a></dd>{:else if o.providerRef}<dt>Reference</dt><dd class="mono">{o.providerRef}</dd>{/if}
                  {#if o.gift}<dt>Gift</dt><dd>{o.gift.for.length ? `for ${o.gift.for.join(", ")}` : "for whoever gets the line"}{o.gift.note ? ` — “${o.gift.note}”` : ""}</dd>{/if}
                  {#if o.granted}<dt>Granted</dt><dd>by {o.granted.by}{o.granted.why ? ` — ${o.granted.why}` : ""}</dd>{/if}
                  <dt>Account</dt><dd>{o.who ? `${o.who.name} · signs in with ${o.who.providers.join(", ") || "nothing"}` : o.uid}</dd>
                </dl>
              </td></tr>
            {/if}
          {/each}
        </tbody>
      </table>
      {#if orders.length && !shown.length}<p class="muted">No order matches.</p>{/if}
      {#if !orders.length}<p class="muted">No orders yet.</p>{/if}
    </div>
  </details>

  <details open class="case" class:active={backstagePanel === "blog"}>
    <summary>📻 The blog desk</summary>
    <form onsubmit={generate}>
      <label class="field"><span>Topic</span><input type="text" bind:value={topic} required placeholder="Running a karaoke night at a beach bar" /></label>
      <label class="field"><span>Angle (optional)</span><textarea bind:value={angle} placeholder="Practical: the first hour, getting shy guests to sing, the voice knob"></textarea></label>
      <div class="two">
        <label class="field"><span>Genre (optional)</span><select bind:value={genre}><option value="">—</option>{#each GENRES as g (g.id)}<option value={g.name}>{g.name}</option>{/each}</select></label>
        <label class="field"><span>Edition to feature</span><select bind:value={featured}><option value="">—</option>{#each EDITIONS as e (e)}<option value={e}>{e}</option>{/each}</select></label>
      </div>
      <label class="field"><span>Reader (optional)</span><input type="text" bind:value={audience} placeholder="Bar owners who have never run karaoke" /></label>
      <fieldset><legend>Languages — each is written natively, not translated</legend>
        <div class="chips">{#each Object.entries(langs) as [code, name] (code)}<button type="button" class="chip" aria-pressed={chosenLangs.includes(code)} onclick={() => (chosenLangs = toggle(chosenLangs, code))}>{name.split(" (")[0]}</button>{/each}</div>
      </fieldset>
      <button class="btn primary" disabled={generating}>{generating ? "Writing… (a minute)" : `Draft in ${chosenLangs.length} language${chosenLangs.length === 1 ? "" : "s"}`}</button>
      <p class="small muted">Drafts are saved unpublished. Read each one, fix what is wrong, then publish. The model is told only what djmanzo really does.</p>
    </form>
    {#if genResult}
      <ul>{#each genResult as r (r.lang)}<li>{r.lang}: {r.ok ? `✓ ${r.title}` : `✗ ${r.error}`}</li>{/each}</ul>
    {/if}
    <h3>Posts and drafts</h3>
    <ul class="drafts">
      {#each drafts as d (d.slug + d.lang)}
        <li>
          <button class="link" onclick={() => openDraft(d.slug, d.lang)}>{d.title}</button>
          <span class="muted small">{d.lang} · {d.published ? "published" : "draft"} · {d.source}</span>
        </li>
      {/each}
    </ul>
    {#if editing}
      <div class="editor">
        <label class="field"><span>Title</span><input type="text" bind:value={editing.title} /></label>
        <label class="field"><span>Excerpt</span><input type="text" bind:value={editing.excerpt} /></label>
        <label class="field"><span>Body (markdown)</span><textarea class="body" bind:value={editing.body}></textarea></label>
        <div class="inline">
          <button class="btn" onclick={() => saveDraft()}>Save</button>
          <button class="btn primary" onclick={() => saveDraft(!editing.published)}>{editing.published ? "Unpublish" : "Publish"}</button>
          <button class="btn quiet" onclick={() => dropDraft(editing.slug, editing.lang)}>Delete</button>
          <button class="btn quiet" onclick={() => (editing = null)}>Close</button>
        </div>
      </div>
    {/if}
  </details>

  <details open class="case" class:active={backstagePanel === "videos"}>
    <summary>🎬 Videos in the plaza and on the Signal Path</summary>
    <p class="small muted">Videos show on the home page under “See it played”, in the order of the part of the page each shows; YouTube is reached only when a visitor presses play.</p>
    <ul>{#each videos as v, i (v.id)}<li>{v.title} <code>{v.id}</code>{#if v.stage} · {VIDEO_PLACES.find((st) => st.id === v.stage)?.name ?? v.stage}{/if} <button class="link" onclick={() => saveVideos(videos.filter((_, j) => j !== i))}>remove</button></li>{/each}</ul>
    <form class="inline" onsubmit={(e) => { e.preventDefault(); void saveVideos([...videos, { id: ytId(vUrl), title: vTitle, stage: vStage || null }]); vUrl = ""; vTitle = ""; vStage = ""; }}>
      <input type="text" bind:value={vUrl} placeholder="YouTube link or id" required />
      <input type="text" bind:value={vTitle} placeholder="Title" required />
      <select bind:value={vStage} aria-label="The part of the home page it shows">
        <option value="">Anywhere (shown first)</option>
        {#each VIDEO_PLACES as st (st.id)}<option value={st.id}>{st.name}</option>{/each}
      </select>
      <button class="btn">Add</button>
    </form>
  </details>
{/if}
</div>

<style>
  /* The island's shared classes, in this site's colours: Backstage was built in the island and keeps its parts. */
  .backstage {
    --primary: var(--accent);
    --on-primary: var(--on-accent);
    --secondary: var(--accent-2);
    --on-secondary: var(--on-accent);
    --ink-soft: var(--dim);
    --surface-2: var(--raised);
    padding-top: calc(var(--bar) + 48px);
    padding-bottom: 80px;
  }
  .head {
    margin-bottom: 24px;
  }
  .backstage-nav {
    position: sticky;
    top: calc(var(--bar) + 10px);
    z-index: 4;
    display: flex;
    flex-wrap: wrap;
    gap: 7px;
    width: fit-content;
    max-width: 100%;
    margin: 0 0 18px;
    padding: 8px;
    border: 1px solid var(--line);
    border-radius: 16px;
    background: color-mix(in srgb, var(--surface) 82%, transparent);
    box-shadow: 0 12px 25px -20px #000;
    backdrop-filter: blur(14px);
  }
  .backstage-nav :is(button, a) {
    position: relative;
    width: 35px;
    height: 35px;
    display: grid;
    place-items: center;
    padding: 0;
    border: 1px solid transparent;
    border-radius: 10px;
    background: transparent;
    color: var(--text);
    font-size: 17px;
    cursor: pointer;
    text-decoration: none;
    transition: transform 0.15s, background 0.15s, border-color 0.15s;
  }
  .backstage-nav :is(button, a):hover,
  .backstage-nav button.active {
    border-color: color-mix(in srgb, var(--accent) 55%, var(--line));
    background: color-mix(in srgb, var(--accent) 15%, transparent);
  }
  .backstage-nav :is(button, a):hover { transform: translateY(-2px); }
  .backstage-nav :is(button, a):focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
  .backstage-exit { margin-inline-start: 2px; border-color: color-mix(in srgb, var(--accent-2) 35%, var(--line)) !important; }
  .nav-tip {
    position: absolute;
    z-index: 5;
    left: 50%;
    bottom: calc(100% + 9px);
    display: grid;
    gap: 2px;
    width: max-content;
    max-width: 210px;
    padding: 7px 9px;
    border: 1px solid var(--line);
    border-radius: 8px;
    background: var(--surface);
    box-shadow: 0 10px 24px -14px #000;
    color: var(--text);
    font: 12px/1.25 var(--font, sans-serif);
    opacity: 0;
    pointer-events: none;
    transform: translate(-50%, 4px);
    transition: opacity 0.15s, transform 0.15s;
  }
  .nav-tip small { color: var(--dim); }
  .backstage-nav :is(button, a):hover .nav-tip,
  .backstage-nav :is(button, a):focus-visible .nav-tip { opacity: 1; transform: translate(-50%, 0); }
  .backstage :global(.field) {
    display: grid;
    gap: 6px;
    margin-bottom: 12px;
  }
  .backstage :global(.field > span) {
    font-weight: 600;
    font-size: 0.92rem;
  }
  .backstage :global(:is(input[type="text"], input[type="email"], input[type="search"], input[type="number"], input[type="password"], input[type="url"], input[type="date"], select, textarea)) {
    width: 100%;
    min-height: 40px;
    padding: 8px 12px;
    border-radius: 10px;
    border: 1px solid var(--line);
    background: var(--bg);
    color: var(--text);
    font: inherit;
  }
  .backstage :global(textarea) {
    min-height: 110px;
    resize: vertical;
  }
  .backstage :global(:is(input, select, textarea):focus) {
    border-color: var(--accent);
    outline: none;
  }
  .backstage :global(.muted) {
    color: var(--dim);
  }
  .backstage :global(.small) {
    font-size: 0.88rem;
  }
  .backstage :global(.notice) {
    padding: 12px 14px;
    border-radius: 12px;
    border-left: 4px solid var(--accent-2);
    background: color-mix(in srgb, var(--accent-2) 12%, var(--surface));
  }
  .backstage :global(.chips) {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
  }
  .backstage :global(.btn.quiet) {
    background: transparent;
    border: 1px solid var(--line);
    color: var(--text);
  }

  .inline {
    display: flex;
    gap: 8px;
    flex-wrap: wrap;
    align-items: center;
  }
  .inline input {
    flex: 1;
    min-width: 140px;
  }
  .stats {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(110px, 1fr));
    gap: 8px;
    margin-bottom: 8px;
  }
  .stats div {
    display: grid;
    padding: 10px;
    border-radius: 10px;
    background: var(--surface-2);
  }
  .stats b {
    font-size: 1.3rem;
  }
  .stats span {
    font-size: 12px;
    color: var(--ink-soft);
  }
  .stats small {
    font-size: 11px;
    color: var(--ink-soft);
    font-variant-numeric: tabular-nums;
  }
  .stats .amount {
    font-size: 1rem;
    overflow-wrap: anywhere;
  }
  /* The hours of the week beside the sources over time on a wide screen, one under the other on a phone. */
  .over {
    display: grid;
    grid-template-columns: minmax(0, 380px) minmax(0, 1fr);
    gap: 0 32px;
    align-items: start;
  }
  @media (max-width: 760px) {
    .over {
      grid-template-columns: minmax(0, 1fr);
    }
  }
  .case {
    display: none;
    margin: 10px 0;
    padding: 16px;
    border-radius: 12px;
    border: 2px solid var(--line);
    background: repeating-linear-gradient(45deg, transparent 0 10px, rgba(255, 255, 255, 0.015) 10px 20px);
  }
  .case.active { display: block; }
  .case > summary {
    display: none;
  }
  .grid {
    display: grid;
    gap: 10px;
    margin-top: 10px;
  }
  .two {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 10px;
  }
  fieldset {
    border: 1px solid var(--line);
    border-radius: 10px;
  }
  .codes {
    columns: 2;
    font-size: 14px;
  }
  .scroll {
    overflow-x: auto;
  }
  .case table {
    border-collapse: collapse;
    font-size: 14px;
    line-height: 1.5;
  }
  .case th {
    text-align: left;
    font-weight: 600;
    white-space: nowrap;
  }
  .case th,
  .case td {
    padding: 6px 12px 6px 0;
    border-bottom: 1px solid color-mix(in srgb, var(--text) 10%, transparent);
  }
  .lines {
    list-style: none;
    padding: 0;
    display: grid;
    gap: 8px;
  }
  .lines code {
    display: block;
    margin-top: 4px;
    font-size: 12px;
    word-break: break-all;
  }
  tr.off {
    opacity: 0.5;
  }
  .tag {
    font: 600 11px/1.6 var(--mono);
    padding: 1px 8px;
    margin-left: 6px;
    border-radius: 999px;
    background: color-mix(in srgb, var(--accent) 22%, transparent);
    color: var(--text);
  }
  .access {
    list-style: none;
    padding: 0;
    margin: 12px 0;
    display: grid;
    gap: 6px;
  }
  .access li {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    gap: 6px;
    overflow-wrap: anywhere;
  }
  .days {
    margin: 12px 0;
  }
  .days svg {
    display: block;
    width: 100%;
    height: 64px;
  }
  .days rect {
    fill: var(--accent);
  }
  .days rect.none {
    fill: var(--line);
  }
  .days rect:hover {
    fill: var(--text);
  }
  .ideas {
    display: grid;
    gap: 10px;
    padding-left: 18px;
    max-width: 80ch;
  }
  .ideas .tag {
    margin-left: 0;
  }
  .plain {
    padding-left: 18px;
    display: grid;
    gap: 4px;
  }
  .cols {
    columns: 2 260px;
    display: block;
  }
  tr.missed td {
    color: var(--accent);
  }
  .camps,
  .inbox {
    list-style: none;
    padding: 0;
    display: grid;
    gap: 10px;
  }
  .camp,
  .inbox > li {
    padding: 12px;
    border-radius: 10px;
    background: var(--surface-2);
    display: grid;
    gap: 6px;
  }
  .inbox > li.unseen {
    box-shadow: inset 3px 0 0 var(--accent);
  }
  .camp-head {
    display: flex;
    flex-wrap: wrap;
    gap: 4px 10px;
    align-items: baseline;
  }
  .camp p {
    margin: 0;
  }
  .keys {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
  }
  .said {
    white-space: pre-wrap;
    overflow-wrap: anywhere;
    margin: 0;
    font-size: 15px;
    line-height: 1.5;
  }
  .writers {
    list-style: none;
    padding: 0;
    display: grid;
    gap: 8px;
  }
  .writers > li {
    padding: 10px 12px;
    border-radius: 10px;
    background: var(--surface-2);
    display: grid;
    gap: 6px;
  }
  .writers > li.ready {
    box-shadow: inset 3px 0 0 var(--accent);
  }
  .writers p {
    margin: 0;
  }
  /* The key and the model side by side where there is room: eleven rows stay a list, not a page. */
  .writers .controls {
    display: grid;
    grid-template-columns: minmax(0, 3fr) minmax(0, 2fr);
    gap: 8px;
    align-items: center;
  }
  .model-pick {
    display: flex;
    gap: 8px;
    align-items: center;
    min-width: 0;
  }
  .model-pick select {
    flex: 1;
    min-width: 0;
  }
  @media (max-width: 760px) {
    .writers .controls {
      grid-template-columns: 1fr;
    }
  }
  .compare {
    display: grid;
    gap: 6px;
  }
  .compare p {
    margin: 0;
  }
  .drafts {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(min(100%, 240px), 1fr));
    gap: 10px;
    align-items: start;
  }
  .draft {
    padding: 10px 12px;
    border-radius: 10px;
    background: var(--surface-2);
    display: grid;
    gap: 6px;
    min-width: 0;
  }
  .draft header {
    display: flex;
    flex-wrap: wrap;
    gap: 2px 8px;
    align-items: baseline;
  }
  .draft p {
    margin: 0;
  }
  .draft .said {
    max-height: 22em;
    overflow: auto;
    font-size: 14px;
  }
  .draft.failed {
    box-shadow: inset 4px 0 0 var(--accent-2);
    background: color-mix(in srgb, var(--accent-2) 12%, var(--surface));
  }
  .answer {
    padding-top: 8px;
    border-top: 1px solid color-mix(in srgb, var(--text) 12%, transparent);
  }
  .stats b small {
    font-size: 0.6em;
    opacity: 0.7;
  }
  .explain {
    padding: 10px 12px;
    border-radius: 10px;
    background: color-mix(in srgb, var(--accent) 10%, transparent);
    max-width: 760px;
  }
  .explain ul {
    margin: 6px 0 0;
    padding-left: 18px;
    display: grid;
    gap: 4px;
  }
  .made {
    display: grid;
    gap: 8px;
    margin-top: 10px;
  }
  .reach {
    list-style: none;
    padding: 0;
    display: grid;
    gap: 6px;
    max-width: 640px;
  }
  .reach li {
    display: grid;
    grid-template-columns: minmax(96px, 200px) 1fr minmax(48px, auto);
    gap: 10px;
    align-items: center;
    font-size: 14px;
  }
  .reach .bar {
    height: 8px;
    border-radius: 4px;
    background: color-mix(in srgb, var(--text) 14%, transparent);
    overflow: hidden;
  }
  .reach .bar span {
    display: block;
    height: 100%;
    border-radius: 4px;
    background: var(--accent);
  }
  .by {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(180px, 1fr));
    gap: 14px;
  }
  .by div {
    display: grid;
    gap: 2px;
    font-size: 13px;
    align-content: start;
  }
  @media (max-width: 620px) {
    .backstage-nav { border-radius: 12px; }
    .backstage-nav :is(button, a) { width: 32px; height: 32px; font-size: 15px; }
  }
  .filters :global(select),
  .filters :global(input[type="search"]) {
    width: auto !important;
    flex: 0 1 auto;
  }
  .filters :global(input[type="search"]) {
    flex: 1 1 220px;
  }
  .filters label {
    display: inline-flex;
    gap: 6px;
    align-items: center;
  }
  .filters :global(input[type="checkbox"]) {
    width: auto !important;
    margin: 0;
  }
  .order {
    cursor: pointer;
  }
  .order.open td,
  .detail td {
    background: color-mix(in srgb, var(--accent) 6%, transparent);
  }
  .detail dl {
    display: grid;
    grid-template-columns: max-content 1fr;
    gap: 4px 14px;
    margin: 4px 0;
    font-size: 13px;
  }
  .detail dt {
    color: var(--dim);
  }
  .detail dd {
    margin: 0;
  }
  .state {
    font: 600 11px/1.6 var(--mono);
    padding: 1px 8px;
    border-radius: 999px;
    background: var(--raised);
  }
  .state.paid {
    background: color-mix(in srgb, #22c55e 30%, transparent);
  }
  .state.pending {
    background: color-mix(in srgb, #eab308 30%, transparent);
  }
  .state.failed,
  .state.cancelled,
  .state.refunded {
    background: color-mix(in srgb, #ef4444 25%, transparent);
  }
  .wish {
    padding: 8px 0;
    border-bottom: 1px solid var(--line);
  }
  .cc {
    width: 70px !important;
    min-width: 0 !important;
    display: inline-block;
  }
  .editor .body {
    min-height: 320px;
    font-family: ui-monospace, monospace;
    font-size: 13px;
  }
  .link {
    background: none;
    border: 0;
    padding: 0;
    color: var(--primary);
    text-decoration: underline;
    cursor: pointer;
    font: inherit;
  }
  @media (max-width: 560px) {
    .two {
      grid-template-columns: 1fr;
    }
  }
</style>
