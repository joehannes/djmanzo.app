/**
 * Campaigns, second part: a writer chosen by the crew (OpenRouter's free
 * models beside Claude), a gift code made for each person or each domain as
 * the letter goes, and replies read and answered from Backstage. OpenRouter
 * and Resend are stood in for by what their APIs answer.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { plainText } from "../worker/mailparse";
import { OPENROUTER_FALLBACK } from "../worker/model";
import { order, rankFree } from "../worker/openrouter";
import { codeBlock, fillIn, ownWords, reply, writers } from "../worker/outreach";
import { record } from "../worker/voucher";
import { crew, openSite } from "./people";

afterEach(() => vi.unstubAllGlobals());

const MAIL = { RESEND_API_KEY: "re_test_AbCdEfGhIjKl", MAIL_FROM: "djmanzo <hello@djmanzo.test>" };
const KEY = { OPENROUTER_API_KEY: "sk-or-v1-0123456789abcdef" };

const LISTED = [
  { id: "openrouter/auto", name: "Auto", context_length: 2_000_000, pricing: { prompt: "-1", completion: "-1" } },
  { id: "openrouter/free", name: "Free router", context_length: 200_000, pricing: { prompt: "0", completion: "0" } },
  { id: "anthropic/some-paid-model", name: "Paid", context_length: 200_000, pricing: { prompt: "0.000003", completion: "0.000015" } },
  { id: "meta-llama/llama-3.2-3b-instruct:free", name: "Llama 3.2 3B", context_length: 131_072, pricing: { prompt: "0", completion: "0" } },
  { id: "qwen/qwen-2.5-coder-32b-instruct:free", name: "Qwen coder", context_length: 32_768, pricing: { prompt: "0", completion: "0" } },
  { id: "google/gemma-3-27b-it:free", name: "Gemma 3 27B", context_length: 131_072, pricing: { prompt: "0", completion: "0" } },
  { id: "meta-llama/llama-3.3-70b-instruct:free", name: "Llama 3.3 70B", context_length: 131_072, pricing: { prompt: "0", completion: "0" } },
  { id: "some-lab/writer-40b", name: "Zero-priced, no suffix", context_length: 65_536, pricing: { prompt: "0", completion: "0" } },
  { id: "black-forest-labs/image:free", name: "Pictures", context_length: 0, pricing: { prompt: "0", completion: "0" }, architecture: { output_modalities: ["image"] } },
];

interface Sent {
  to: string[];
  subject: string;
  text: string;
  reply_to?: string;
}

/** OpenRouter and Resend, as their APIs answer: each chat answered by `answer(model)` in turn, every mail kept. */
function world(answer: (model: string) => Response = () => Response.json({ choices: [{ message: { content: "{}" } }] }), refuse: (to: string) => boolean = () => false) {
  const mails: Sent[] = [];
  const chats: string[] = [];
  vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => {
    const u = String(url);
    if (u.startsWith("https://openrouter.ai/api/v1/models")) return Response.json({ data: LISTED });
    if (u === "https://openrouter.ai/api/v1/key") return Response.json({ data: { free_model_daily_requests: { used: 3, limit: 50, remaining: 47 } } });
    if (u === "https://openrouter.ai/api/v1/chat/completions") {
      const model = JSON.parse(String(init?.body)).model as string;
      chats.push(model);
      return answer(model);
    }
    if (u === "https://api.resend.com/emails") {
      const m = JSON.parse(String(init?.body)) as Sent;
      if (refuse(m.to[0])) return new Response("no", { status: 500 });
      mails.push(m);
      return Response.json({ id: `email_${mails.length}` });
    }
    throw new Error(`unexpected fetch ${u}`);
  });
  return { mails, chats };
}

describe("OpenRouter's free models, for the crew's letters", () => {
  it("keeps only what costs nothing and writes text, the most suitable for a letter first", () => {
    const ranked = rankFree(LISTED).map((m) => m.id);
    expect(ranked[0]).toBe("meta-llama/llama-3.3-70b-instruct:free");
    expect(ranked).toContain("some-lab/writer-40b");
    for (const never of ["openrouter/auto", "openrouter/free", "anthropic/some-paid-model", "black-forest-labs/image:free"]) expect(ranked).not.toContain(never);
    // A tiny model and a code model come last.
    expect(ranked.slice(-2).sort()).toEqual(["meta-llama/llama-3.2-3b-instruct:free", "qwen/qwen-2.5-coder-32b-instruct:free"]);
  });

  it("tries the model asked for, then the three most suitable, then OpenRouter's free router, and never a paid one", () => {
    const free = rankFree(LISTED);
    expect(order(free, "google/gemma-3-27b-it:free")).toEqual(["google/gemma-3-27b-it:free", "meta-llama/llama-3.3-70b-instruct:free", free[1].id, free[2].id, "openrouter/free"].filter((x, i, a) => a.indexOf(x) === i));
    expect(order(free, "anthropic/some-paid-model")).not.toContain("anthropic/some-paid-model");
    expect(order([], null)).toEqual(["openrouter/free"]);
  });

  it("drafts a letter with the next free model when one is rate-limited, and says which wrote it", async () => {
    const { chats } = world((model) =>
      model.includes("llama-3.3")
        ? Response.json({ error: { code: 429, message: "Rate limit exceeded" } }, { status: 429 })
        : Response.json({ model, choices: [{ message: { content: '```json\n{"subject": "A gift for you", "body": "Hi {name},\\n\\n{vouchers}\\n\\nThe crew"}\n```' } }] }),
    );
    const env = openSite(KEY) as never;
    const r = await crew(env)("/api/admin/outreach/draft", { method: "POST", json: { about: "a summer gift", writer: "openrouter" } });
    expect(r.status).toBe(200);
    expect(r.data).toMatchObject({ subject: "A gift for you", body: "Hi {name},\n\n{vouchers}\n\nThe crew" });
    expect(chats[0]).toBe("meta-llama/llama-3.3-70b-instruct:free");
    expect(r.data.by).toBe(`openrouter:${chats[1]}`);
  });

  it("with no key, or a wrong one, says where a free key is made", async () => {
    world((model) => Response.json({ error: { message: "No auth credentials found" } }, { status: 401 }));
    const none = await crew(openSite() as never)("/api/admin/outreach/draft", { method: "POST", json: { about: "x", writer: "openrouter" } });
    expect(none.status).toBe(400);
    expect(none.data.error).toContain("https://openrouter.ai/keys");
    const wrong = await crew(openSite(KEY) as never)("/api/admin/outreach/draft", { method: "POST", json: { about: "x", writer: "openrouter" } });
    expect(wrong.status).toBe(400);
    expect(wrong.data.error).toMatch(/Check the key.*openrouter\.ai\/keys/);
  });

  it("lists the free models and the key's free allowance for Backstage, and a key set there is kept sealed", async () => {
    world();
    const env = openSite() as never;
    expect((await crew(env)("/api/admin/payments", { method: "PUT", json: { values: { OPENROUTER_API_KEY: "sk-or-v1-0123456789abcdef" } } })).status).toBe(200);
    const w = (await crew(env)("/api/admin/outreach/writers")).data;
    expect(w).toMatchObject({ openrouter: true, preferred: "openrouter", key: { set: true, ok: true, remaining: 47, limit: 50 }, keysPage: "https://openrouter.ai/keys" });
    expect(w.models[0].id).toBe("meta-llama/llama-3.3-70b-instruct:free");
    expect(JSON.stringify((await crew(env)("/api/admin/payments")).data)).not.toContain("0123456789abcdef");
  });

  it("takes a model id as OpenRouter writes one, `:free` and capitals included, its own fallback among them", async () => {
    world();
    const env = openSite() as never;
    const set = async (id: string) => (await crew(env)("/api/admin/payments", { method: "PUT", json: { values: { OPENROUTER_MODEL: id } } })).status;
    expect(await set(OPENROUTER_FALLBACK)).toBe(200);
    expect(await set("meta-llama/Llama-3.3-70B-Instruct:free")).toBe(200);
    expect(await set("not a model")).toBe(400);
  });
});

describe("a campaign gives each person a code as their letter goes", () => {
  async function campaign(env: never, spec: Record<string, unknown>) {
    const made = await crew(env)("/api/admin/outreach/campaigns", {
      method: "POST",
      json: { subject: "A gift", body: "Hi {name},\n\n{vouchers}\n\nThe crew", edition: "pro", percent: 100, valid_days: 30, ...spec },
    });
    expect(made.status).toBe(200);
    return made.data.campaign.id as string;
  }

  it("one code per person, taken up to X times, passed on by naming them, printed with where to take it", async () => {
    const { mails } = world();
    const env = openSite(MAIL) as never;
    const id = await campaign(env, { contacts: "Ana <ana@band.test>\nben@band.test", gift_mode: "code", gift_most: 3, gift_pass_on: true });
    expect((await crew(env)(`/api/admin/outreach/campaigns/${id}/send`, { method: "POST", json: {} })).data).toMatchObject({ sent: 2, failed: 0, left: 0 });
    expect(mails).toHaveLength(2);
    const codes = mails.map((m) => m.text.match(/Your gift code: (MANZO-GIFT-[A-Z0-9-]+)/)![1]);
    expect(new Set(codes).size).toBe(2);
    const ana = mails.find((m) => m.to[0] === "ana@band.test")!;
    expect(ana.text).toContain("Hi Ana,");
    expect(ana.text).toContain(`Take it here: https://djmanzo.test/redeem?id=${codes[mails.indexOf(ana)]}`);
    expect(ana.text).toContain("It can be taken 3 times.");
    expect(ana.text).toContain("whoever takes it names you (ana@band.test)");
    const kept = await record(env, codes[mails.indexOf(ana)]);
    expect(kept!.list).toEqual({ entries: [{ who: "ana@band.test", most: 3 }], most: 3, passOn: true });
    expect(kept!.campaign).toBe(id);
    const board = (await crew(env)("/api/admin/outreach")).data;
    expect(board.campaigns[0]).toMatchObject({ sent: 2, gift: { given: 2, taken: 0, allowed: 6 } });
    const detail = (await crew(env)(`/api/admin/outreach/campaigns/${id}`)).data;
    expect(detail.contacts.map((c: { code: string; allowed: number }) => [c.code?.startsWith("MANZO-GIFT-"), c.allowed])).toEqual([
      [true, 3],
      [true, 3],
    ]);
  });

  it("one code per domain, shared by everyone written to there, but never by everyone at a free-mail domain", async () => {
    const { mails } = world();
    const env = openSite(MAIL) as never;
    const id = await campaign(env, { contacts: "kim@school.test\njo@school.test\nsam@gmail.com", gift_mode: "domain", gift_most: 25 });
    await crew(env)(`/api/admin/outreach/campaigns/${id}/send`, { method: "POST", json: {} });
    const code = (to: string) => mails.find((m) => m.to[0] === to)!.text.match(/Your gift code: (\S+)/)![1];
    expect(code("kim@school.test")).toBe(code("jo@school.test"));
    expect(code("sam@gmail.com")).not.toBe(code("kim@school.test"));
    expect(mails.find((m) => m.to[0] === "kim@school.test")!.text).toContain("Everyone at school.test can take it with their school.test address: 25 times in all.");
    expect((await record(env, code("kim@school.test")))!.list!.entries).toEqual([{ who: "*@school.test", most: 25 }]);
    expect((await record(env, code("sam@gmail.com")))!.list!.entries).toEqual([{ who: "sam@gmail.com", most: 25 }]);
    // Two people, one code: the campaign counts it once.
    expect((await crew(env)("/api/admin/outreach")).data.campaigns[0].gift).toMatchObject({ given: 2, allowed: 50 });
  });

  it("a send that failed is tried again with the gift it was given, not a second one", async () => {
    let down = true;
    const { mails } = world(undefined, (to) => down && to === "ben@band.test");
    const env = openSite(MAIL) as never;
    const id = await campaign(env, { contacts: "ana@band.test\nben@band.test", gift_mode: "code", gift_most: 1 });
    expect((await crew(env)(`/api/admin/outreach/campaigns/${id}/send`, { method: "POST", json: {} })).data).toMatchObject({ sent: 1, failed: 1 });
    const first = (await crew(env)(`/api/admin/outreach/campaigns/${id}`)).data.contacts.find((c: { email: string }) => c.email === "ben@band.test").code;
    expect(first).toMatch(/^MANZO-GIFT-/);
    down = false;
    await crew(env)(`/api/admin/outreach/campaigns/${id}/requeue`, { method: "POST", json: {} });
    expect((await crew(env)(`/api/admin/outreach/campaigns/${id}/send`, { method: "POST", json: {} })).data).toMatchObject({ sent: 1, failed: 0 });
    expect(mails.find((m) => m.to[0] === "ben@band.test")!.text).toContain(first);
  });

  it("sends each letter, and the crew's answer to a reply, with the Reply-To set in Backstage; the imprint's until one is set", async () => {
    const { mails } = world();
    const env = openSite(MAIL) as never;
    const before = await campaign(env, { contacts: "ana@band.test", gift_mode: "code", gift_most: 1 });
    await crew(env)(`/api/admin/outreach/campaigns/${before}/send`, { method: "POST", json: {} });
    expect(mails.map((m) => m.reply_to)).toEqual(["owner@example.test"]);
    expect((await crew(env)("/api/admin/payments", { method: "PUT", json: { values: { OUTREACH_REPLY_TO: "crew@band.test" } } })).status).toBe(200);
    const id = await campaign(env, { contacts: "ben@band.test\nkim@school.test", gift_mode: "domain", gift_most: 5 });
    expect((await crew(env)(`/api/admin/outreach/campaigns/${id}/send`, { method: "POST", json: {} })).data).toMatchObject({ sent: 2, failed: 0 });
    expect(mails.slice(1).map((m) => [m.to[0], m.reply_to])).toEqual([
      ["ben@band.test", "crew@band.test"],
      ["kim@school.test", "crew@band.test"],
    ]);
    const r = await reply(env, "ben@band.test", "Re: A gift", "Thank you!");
    expect((await crew(env)(`/api/admin/outreach/replies/${r.id}/answer`, { method: "POST", json: { body: "You are welcome." } })).status).toBe(200);
    expect(mails[3]).toMatchObject({ to: ["ben@band.test"], reply_to: "crew@band.test" });
    // The panel reports it beside both sides' other fields.
    expect((await crew(env)("/api/admin/outreach")).data).toMatchObject({ replyTo: "crew@band.test", keysPage: "https://openrouter.ai/keys", claudeReady: false, writers: { claude: false, openrouter: false } });
  });

  it("starts a letter with the site's own AI when it was chosen and can answer, else the first writer the site has", () => {
    const both = { ...KEY, ANTHROPIC_API_KEY: "sk-ant-test", AI: {} };
    expect(writers(openSite(both) as never).preferred).toBe("openrouter");
    expect(writers(openSite({ ...both, AI_PROVIDER: "claude" }) as never).preferred).toBe("claude");
    expect(writers(openSite({ ...both, AI_PROVIDER: "workers-ai" }) as never).preferred).toBe("workers-ai");
    // Chosen without its key: not the default, and the first writer the site has is.
    expect(writers(openSite({ AI: {}, ANTHROPIC_API_KEY: "sk-ant-test", AI_PROVIDER: "openrouter" }) as never).preferred).toBe("claude");
    expect(writers(openSite({ ...both, AI_PROVIDER: "off" }) as never).preferred).toBe("openrouter");
  });

  it("prints the code where the letter places it, and then adds no block of its own", () => {
    const c = { gift_most: 1, gift_pass_on: 0 };
    const lines = codeBlock(c, "a@b.test", "MANZO-GIFT-AAAAAA", "https://x/redeem?id=MANZO-GIFT-AAAAAA", null);
    expect(lines).toEqual(["Your gift code: MANZO-GIFT-AAAAAA", "Take it here: https://x/redeem?id=MANZO-GIFT-AAAAAA"]);
    const placed = fillIn("Hi {name}, your code is {code}: {link}", { email: "a@b.test", name: "Al" }, lines, { code: "MANZO-GIFT-AAAAAA", link: "https://x/redeem?id=MANZO-GIFT-AAAAAA" });
    expect(placed).toBe("Hi Al, your code is MANZO-GIFT-AAAAAA: https://x/redeem?id=MANZO-GIFT-AAAAAA");
    expect(fillIn("Hi {name}.", { email: "a@b.test", name: "Al" }, lines, { code: "C", link: "L" })).toContain("Your gift code:");
  });
});

describe("replies, read and answered from Backstage", () => {
  it("reads the words out of a reply's MIME, and the person's own words out of the quoted letter", () => {
    const raw = [
      "From: Ana <ana@band.test>",
      "Subject: Re: A gift",
      'Content-Type: multipart/alternative; boundary="b1"',
      "",
      "--b1",
      "Content-Type: text/plain; charset=utf-8",
      "Content-Transfer-Encoding: quoted-printable",
      "",
      "Danke sch=C3=B6n! Does it work on Linux=3F",
      "",
      "On Tue, 8 Dec 2026 at 10:00, djmanzo <hello@djmanzo.test> wrote:",
      "> Hi Ana,",
      "--b1",
      "Content-Type: text/html; charset=utf-8",
      "",
      "<p>Danke schön!</p>",
      "--b1--",
    ].join("\r\n");
    const text = plainText(raw);
    expect(text).toContain("Danke schön! Does it work on Linux?");
    expect(ownWords(text)).toBe("Danke schön! Does it work on Linux?");
    const html = ["Content-Type: text/html; charset=utf-8", "Content-Transfer-Encoding: base64", "", btoa("<div>Hello<br>there &amp; thanks</div>")].join("\r\n");
    expect(plainText(html)).toBe("Hello\nthere & thanks");
  });

  it("drafts an answer with a free model, sends the crew's words, and keeps who answered", async () => {
    const { mails, chats } = world((model) => Response.json({ model, choices: [{ message: { content: '{"body": "Yes, it runs on Linux. — the djmanzo crew"}' } }] }));
    const env = openSite({ ...MAIL, ...KEY }) as never;
    const r = await reply(env, "Ana@Band.test", "Re: A gift", "Does it work on Linux?\n\nOn Tue someone wrote:\n> Hi");
    const drafted = (await crew(env)(`/api/admin/outreach/replies/${r.id}/draft`, { method: "POST", json: { writer: "openrouter" } })).data;
    expect(drafted.body).toBe("Yes, it runs on Linux. — the djmanzo crew");
    expect(chats).toHaveLength(1);
    const sent = await crew(env)(`/api/admin/outreach/replies/${r.id}/answer`, { method: "POST", json: { body: drafted.body } });
    expect(sent.status).toBe(200);
    expect(mails).toEqual([expect.objectContaining({ to: ["ana@band.test"], subject: "Re: A gift", text: drafted.body })]);
    const board = (await crew(env)("/api/admin/outreach")).data;
    expect(board.replies[0]).toMatchObject({ id: r.id, seen: 1, answer: drafted.body, answered_by: "Owner" });
    expect(board.unread).toBe(0);
  });
});
