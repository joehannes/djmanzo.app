/**
 * The writers of the crew's letters (`worker/writers.ts`): every provider
 * in one table, called with plain fetch, its model taken from its own list,
 * its refusals said in plain words, several asked side by side, and every
 * draft kept so a campaign's writer is what the server holds. The providers
 * are stood in for by what their APIs answer.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { FIELDS } from "../worker/payments";
import { guide } from "../worker/guide";
import { screen } from "../worker/moderation";
import { advise, report } from "../worker/insights";
import { generate, post } from "../worker/blog";
import { reply } from "../worker/outreach";
import { WRITERS, chatModels, pickModel, provider, request, writerOf, writers, type Compat } from "../worker/writers";
import { crew, openSite } from "./people";

afterEach(() => vi.unstubAllGlobals());

const COMPAT = WRITERS.filter((w): w is Compat => w.kind === "compat");

/** A key of the shape each provider issues, as the settings take it. */
const KEYS: Record<string, string> = {
  OPENAI_API_KEY: "sk-proj-Ab3_dE5-fGh7iJk" + "9LmN0pQr2StU4vWx6YzA8bC",
  GEMINI_API_KEY: "AIzaSyD-a1B2c3D4e5F" + "6g7H8i9J0kLmNoPqRsT",
  MISTRAL_API_KEY: "Ab3dE5fGh7iJk9Lm" + "N0pQr2StU4vWx6Yz",
  GROQ_API_KEY: "gsk_Ab3dE5fGh7iJk9LmN0pQr2S" + "tU4vWx6YzA8bC0dE2fG4hI6jK8l",
  DEEPSEEK_API_KEY: "sk-0123456789abcd" + "ef0123456789abcdef",
  XAI_API_KEY: "xai-Ab3dE5fGh7iJk9LmN0pQr2StU4vWx6YzA8bC" + "0dE2fG4hI6jK8lMn0pQr2StU4vWx6YzA8bC0dE2fG",
  CEREBRAS_API_KEY: "csk-ab3de5fgh7ijk9lmn0pq" + "r2stu4vwx6yza8bc0de2fg4h",
  TOGETHER_API_KEY: "tgp_v1_Ab3dE5fGh7iJk9LmN0" + "pQr2StU4vWx6YzA8bC0dE2fG4",
  ANTHROPIC_API_KEY: "sk-ant-api03-Ab3dE5fGh7iJk9LmN0pQ" + "r2StU4vWx6YzA8bC-0dE2fG4hI6jK8lAA",
  OPENROUTER_API_KEY: "sk-or-v1-012" + "3456789abcdef",
};
const keyOf = (w: Compat) => KEYS[w.key!];

interface Call {
  url: string;
  method: string;
  auth: string | null;
  body: any;
}

/** Every provider's API as it answers: model lists from `lists`, chats from `answer`, each call kept. */
function world(
  answer: (w: Compat, body: any, n: number) => Response = (w, body) => Response.json({ model: body.model, choices: [{ message: { content: `{"subject": "From ${w.id}", "body": "Hi {name},\\n\\n{vouchers}\\n\\n${w.label}"}` } }] }),
  lists: (w: Compat) => Response = (w) => Response.json({ data: [{ id: "some-embedding-model" }, { id: w.prefer[w.prefer.length - 1] }, { id: w.prefer[1] ?? w.prefer[0] }] }),
) {
  const calls: Call[] = [];
  const chats = new Map<string, number>();
  vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => {
    const u = String(url);
    const h = new Headers(init?.headers);
    const call = { url: u, method: init?.method ?? "GET", auth: h.get("authorization"), body: init?.body ? JSON.parse(String(init.body)) : null };
    calls.push(call);
    for (const w of COMPAT) {
      if (u === `${w.base}/models`) return lists(w);
      if (u === `${w.base}/chat/completions`) {
        const n = (chats.get(w.id) ?? 0) + 1;
        chats.set(w.id, n);
        return answer(w, call.body, n);
      }
    }
    if (u.startsWith("https://openrouter.ai/api/v1/models"))
      return Response.json({ data: ["meta-llama/llama-3.3-70b-instruct:free", "google/gemma-3-27b-it:free", "qwen/qwen3-32b:free", "mistralai/mistral-small:free"].map((id) => ({ id, name: id, context_length: 131072, pricing: { prompt: "0", completion: "0" } })) });
    if (u === "https://openrouter.ai/api/v1/key") return Response.json({ data: { free_model_daily_requests: { remaining: 47, limit: 50 } } });
    if (u === "https://openrouter.ai/api/v1/chat/completions") {
      calls[calls.length - 1].url = `openrouter:${call.body.model}`;
      return Response.json({ error: { message: "Rate limit exceeded" } }, { status: 429 });
    }
    if (u === "https://api.resend.com/emails") return Response.json({ id: "email_1" });
    throw new Error(`unexpected fetch ${u}`);
  });
  return { calls, chat: (w: Compat) => calls.filter((c) => c.url === `${w.base}/chat/completions`) };
}

const allKeys = () => Object.fromEntries(COMPAT.map((w) => [w.key!, keyOf(w)]));
const db = (env: never) => (env as unknown as { DB: { sqlite: { prepare(sql: string): { all(...a: unknown[]): any[]; get(...a: unknown[]): any } } } }).DB.sqlite;

describe("the settings take each provider's real key formats and refuse typos", () => {
  const ok = (f: keyof typeof FIELDS, v: string) => FIELDS[f].check.test(v);

  it("accepts the keys providers issue, old formats and new", () => {
    for (const [f, v] of Object.entries(KEYS)) expect(ok(f as keyof typeof FIELDS, v), f).toBe(true);
    // OpenAI's classic and service-account keys beside the project key.
    expect(ok("OPENAI_API_KEY", "sk-Ab3dE5fGh7iJk9LmN0pQT3" + "BlbkFJr2StU4vWx6YzA8bC0dE2")).toBe(true);
    expect(ok("OPENAI_API_KEY", "sk-svcacct-Ab3dE5fGh7iJk9L" + "mN0pQr2StU4vWx6Yz-A8bC0dE2")).toBe(true);
    // Together's older keys: 64 hex characters.
    expect(ok("TOGETHER_API_KEY", "0123456789abcdef0123456789abcdef" + "0123456789abcdef0123456789abcdef")).toBe(true);
    expect(ok("WORKERS_AI_MODEL", "@cf/google/gemma-4-26b-a4b-it")).toBe(true);
    for (const m of ["gpt-4.1-mini", "models/gemini-2.5-flash", "meta-llama/Llama-3.3-70B-Instruct-Turbo", "qwen-3-235b-a22b-instruct-2507"]) expect(ok("OPENAI_MODEL", m), m).toBe(true);
  });

  it("refuses another provider's key, a key cut short, a space, a wrong prefix", () => {
    const refused: [keyof typeof FIELDS, string][] = [
      ["OPENAI_API_KEY", KEYS.OPENROUTER_API_KEY],
      ["OPENAI_API_KEY", KEYS.ANTHROPIC_API_KEY],
      ["OPENAI_API_KEY", "sk-pro" + "j-short"],
      ["OPENAI_API_KEY", "sk-proj-Ab3dE5fGh7iJk9 LmN0pQr2StU4vWx6YzA8bC"],
      ["OPENAI_API_KEY", "sk_proj_Ab3dE5fGh7iJk9LmN0pQr2StU4vWx6YzA8bC"],
      ["GEMINI_API_KEY", "AIzbSyD-a1B2c3D4e5F6g7H8i9J0kLmNoPqRsT"],
      ["GEMINI_API_KEY", "AIzaSyD-a1B2"],
      ["MISTRAL_API_KEY", KEYS.GROQ_API_KEY],
      ["MISTRAL_API_KEY", "Ab3dE5fGh7iJk9LmN0pQr2St-U4vWx6Yz"],
      ["GROQ_API_KEY", "gsk-Ab3dE5fGh7iJk9LmN0pQr2StU4vWx6YzA8bC0dE2fG4hI6jK8l"],
      ["GROQ_API_KEY", "gsk_short"],
      ["DEEPSEEK_API_KEY", KEYS.OPENAI_API_KEY],
      ["DEEPSEEK_API_KEY", KEYS.OPENROUTER_API_KEY],
      ["XAI_API_KEY", "xai_Ab3dE5fGh7iJk9LmN0pQr2StU4vWx6YzA8bC0dE2fG"],
      ["CEREBRAS_API_KEY", "csk_ab3de5fgh7ijk9lmn0pqr2stu4vwx6yza8bc0de2fg4h"],
      ["TOGETHER_API_KEY", KEYS.MISTRAL_API_KEY],
      ["TOGETHER_API_KEY", KEYS.DEEPSEEK_API_KEY],
      ["ANTHROPIC_API_KEY", KEYS.OPENROUTER_API_KEY],
      ["ANTHROPIC_API_KEY", "sk-ant-short"],
      ["WORKERS_AI_MODEL", "gemma-4-26b"],
      ["OPENAI_MODEL", "not a model"],
    ];
    for (const [f, v] of refused) expect(ok(f, v), `${f} took ${v}`).toBe(false);
  });

  it("has a key and a model setting for every writer, and lets AI_PROVIDER name each of them", () => {
    for (const w of WRITERS) {
      expect(FIELDS[w.model].secret, w.model).toBe(false);
      if (w.key) expect(FIELDS[w.key].secret, w.key).toBe(true);
      expect(ok("AI_PROVIDER", w.id), w.id).toBe(true);
    }
    expect(ok("AI_PROVIDER", "off")).toBe(true);
    expect(ok("AI_PROVIDER", "gpt")).toBe(false);
  });
});

describe("each OpenAI-compatible provider, called with plain fetch", () => {
  it("is sent its key as a Bearer, the model, the messages, its answer cap and JSON mode where it takes it", async () => {
    const { chat } = world();
    const env = openSite(allKeys()) as never;
    for (const w of COMPAT) {
      const r = await crew(env)("/api/admin/outreach/draft", { method: "POST", json: { about: "a summer gift", tone: "warm", writer: w.id, model: w.prefer[0] } });
      expect(r.status, `${w.id}: ${JSON.stringify(r.data)}`).toBe(200);
      expect(r.data).toMatchObject({ subject: `From ${w.id}`, body: `Hi {name},\n\n{vouchers}\n\n${w.label}`, by: `${w.id}:${w.prefer[0]}` });
      const [sent] = chat(w);
      expect(sent.method).toBe("POST");
      expect(sent.auth).toBe(`Bearer ${keyOf(w)}`);
      expect(sent.body.model).toBe(w.prefer[0]);
      expect(sent.body.messages.map((m: { role: string }) => m.role)).toEqual(["system", "user", "system"]);
      expect(sent.body.messages[1].content).toContain("What it is about: a summer gift");
      expect(sent.body.messages[2].content).toContain('"subject"');
      expect(sent.body[w.cap]).toBeGreaterThanOrEqual(1600);
      expect(sent.body[w.cap === "max_tokens" ? "max_completion_tokens" : "max_tokens"]).toBeUndefined();
      expect(sent.body.response_format, w.id).toEqual(w.json ? { type: "json_object" } : undefined);
    }
    // OpenAI's newer models refuse max_tokens; it is sent the parameter they take.
    expect(writerOf("openai")).toMatchObject({ cap: "max_completion_tokens" });
  });

  it("builds the same request the tests saw, from one pure function", () => {
    const groq = writerOf("groq") as Compat;
    const msgs = [{ role: "user" as const, content: "hi" }];
    expect(request(groq, "m", msgs, 100, true)).toEqual({ model: "m", messages: msgs, max_tokens: groq.room, response_format: { type: "json_object" } });
    expect(request(groq, "m", msgs, 3000, false)).toEqual({ model: "m", messages: msgs, max_tokens: 3000 });
  });

  it("writes with the first preference the provider lists, else the first chat model, and takes a typed id as it is", async () => {
    const groq = writerOf("groq") as Compat;
    const gemini = writerOf("gemini") as Compat;
    expect(pickModel(chatModels(groq, { data: [{ id: "whisper-large-v3" }, { id: "some-new-model" }, { id: groq.prefer[2] }, { id: groq.prefer[1] }] }), groq.prefer)).toBe(groq.prefer[1]);
    expect(pickModel(chatModels(groq, { data: [{ id: "whisper-large-v3" }, { id: "meta-llama/llama-guard-4-12b" }, { id: "some-new-model" }] }), groq.prefer)).toBe("some-new-model");
    // Google writes `models/` in front; Together answers a bare array with a type per model.
    expect(chatModels(gemini, { data: [{ id: "models/gemini-2.5-flash" }, { id: "models/text-embedding-004" }, { id: "models/imagen-4" }] }).map((m) => m.id)).toEqual(["gemini-2.5-flash"]);
    expect(chatModels(writerOf("together")!, [{ id: "a/chat-one", type: "chat" }, { id: "a/picture", type: "image" }, { id: "a/vectors", type: "embedding" }]).map((m) => m.id)).toEqual(["a/chat-one"]);
    expect(chatModels(writerOf("openai")!, { data: [{ id: "gpt-4.1-mini" }, { id: "text-embedding-3-small" }, { id: "gpt-4o-realtime-preview" }, { id: "dall-e-3" }, { id: "gpt-3.5-turbo-instruct" }, { id: "o4-mini" }] }).map((m) => m.id)).toEqual(["gpt-4.1-mini", "o4-mini"]);

    const { calls, chat } = world();
    const env = openSite({ GROQ_API_KEY: KEYS.GROQ_API_KEY }) as never;
    expect((await crew(env)("/api/admin/outreach/draft", { method: "POST", json: { about: "x", writer: "groq" } })).data.by).toBe(`groq:${groq.prefer[1]}`);
    // The list is kept: the second letter asks Groq for none.
    await crew(env)("/api/admin/outreach/draft", { method: "POST", json: { about: "y", writer: "groq" } });
    expect(calls.filter((c) => c.url.endsWith("/models"))).toHaveLength(1);
    // A model typed by the crew is sent as typed, listed or not.
    await crew(env)("/api/admin/outreach/draft", { method: "POST", json: { about: "z", writer: "groq", model: "brand-new-model-2027" } });
    expect(chat(groq).at(-1)!.body.model).toBe("brand-new-model-2027");
    // The model set in Backstage wins over the list.
    await crew(env)("/api/admin/payments", { method: "PUT", json: { values: { GROQ_MODEL: "llama-3.1-8b-instant" } } });
    expect((await crew(env)("/api/admin/outreach/draft", { method: "POST", json: { about: "w", writer: "groq" } })).data.by).toBe("groq:llama-3.1-8b-instant");
  });

  it("says plainly when the key is refused, the provider is busy, the money is gone or it is down", async () => {
    const said = async (status: number, error: unknown, writer = "openai") => {
      world(() => Response.json(error, { status }));
      const r = await crew(openSite(allKeys()) as never)("/api/admin/outreach/draft", { method: "POST", json: { about: "x", writer, model: "m" } });
      return { status: r.status, error: String(r.data.error) };
    };
    const refused = await said(401, { error: { message: "Incorrect API key provided", code: "invalid_api_key" } });
    expect(refused.status).toBe(400);
    expect(refused.error).toMatch(/^OpenAI: key refused \(Incorrect API key provided\)\. Check it, or make a new one at https:\/\/platform\.openai\.com\/api-keys\.$/);
    const busy = await said(429, { error: { message: "Rate limit reached", code: "rate_limit_exceeded" } }, "groq");
    expect(busy.status).toBe(429);
    expect(busy.error).toContain("Groq: busy, try another writer");
    // OpenAI says 429 for an account with no credit left; its code tells the two apart.
    const broke = await said(429, { error: { message: "You exceeded your current quota", type: "insufficient_quota", code: "insufficient_quota" } });
    expect(broke).toEqual({ status: 402, error: "OpenAI: no credit left on this key (You exceeded your current quota)." });
    // Google answers a wrong key with 400 and a one-element array.
    const google = await said(400, [{ error: { code: 400, message: "API key not valid. Please pass a valid API key.", status: "INVALID_ARGUMENT" } }], "gemini");
    expect(google.error).toContain("Google Gemini: key refused");
    const down = await said(503, { error: { message: "overloaded" } }, "mistral");
    expect(down).toMatchObject({ status: 502 });
    expect(down.error).toContain("Mistral is down just now (503)");
    vi.stubGlobal("fetch", async () => {
      throw new TypeError("fetch failed");
    });
    const gone = await crew(openSite(allKeys()) as never)("/api/admin/outreach/draft", { method: "POST", json: { about: "x", writer: "deepseek", model: "m" } });
    expect(gone.data.error).toBe("DeepSeek could not be reached; try another writer.");
    const none = await crew(openSite() as never)("/api/admin/outreach/draft", { method: "POST", json: { about: "x", writer: "xai" } });
    expect(none.status).toBe(400);
    expect(none.data.error).toContain("xAI Grok has no key: set XAI_API_KEY");
  });

  it("asks once more without JSON mode when a model refuses it, and only then", async () => {
    const { chat } = world((w, body, n) => (n === 1 ? Response.json({ error: { message: "response_format json_object is not supported for this model" } }, { status: 400 }) : Response.json({ model: body.model, choices: [{ message: { content: [{ type: "text", text: '{"subject": "S", "body": "B"}' }] } }] })));
    const env = openSite(allKeys()) as never;
    const r = await crew(env)("/api/admin/outreach/draft", { method: "POST", json: { about: "x", writer: "together", model: "m" } });
    expect(r.data).toMatchObject({ subject: "S", body: "B" });
    const sent = chat(writerOf("together") as Compat);
    expect(sent.map((c) => c.body.response_format?.type ?? null)).toEqual(["json_object", null]);
  });
});

describe("Backstage's AI writers", () => {
  it("lists every writer with where its key comes from, masked, its model, and the free tier where there is one", async () => {
    world();
    const env = openSite({ MISTRAL_API_KEY: KEYS.MISTRAL_API_KEY }) as never;
    expect((await crew(env)("/api/admin/payments", { method: "PUT", json: { values: { GROQ_API_KEY: KEYS.GROQ_API_KEY, OPENAI_MODEL: "gpt-4.1-mini" } } })).status).toBe(200);
    const w = (await crew(env)("/api/admin/outreach/writers")).data;
    expect(w.list.map((x: { id: string }) => x.id)).toEqual(WRITERS.map((x) => x.id));
    const by = (id: string) => w.list.find((x: { id: string }) => x.id === id);
    expect(by("groq")).toMatchObject({ ready: true, key: { field: "GROQ_API_KEY", set: true, from: "backstage", shown: `…${KEYS.GROQ_API_KEY.slice(-4)}` } });
    expect(by("mistral")).toMatchObject({ ready: true, key: { set: true, from: "worker secret" } });
    expect(by("openai")).toMatchObject({ ready: false, key: { set: false, from: null }, model: { field: "OPENAI_MODEL", set: true, shown: "gpt-4.1-mini" }, inUse: "gpt-4.1-mini" });
    expect(by("workers-ai").key).toBeNull();
    for (const id of ["openrouter", "gemini", "groq", "cerebras", "mistral", "workers-ai"]) expect(by(id).free, id).toBeTruthy();
    for (const id of ["openai", "deepseek", "xai", "together", "claude"]) expect(by(id).free, id).toBeNull();
    expect(JSON.stringify(w)).not.toContain(KEYS.GROQ_API_KEY);
    expect(JSON.stringify(w)).not.toContain(KEYS.MISTRAL_API_KEY);
    // The picker's list, from the same table, with the one ready first preferred.
    expect(w.preferred).toBe("groq");
    expect(w.ready).toMatchObject({ groq: true, mistral: true, openai: false });
  });

  it("checks a key by reading the provider's model list with it, and says what it found", async () => {
    world(undefined, (w) => (w.id === "openai" ? Response.json({ error: { message: "Incorrect API key provided" } }, { status: 401 }) : Response.json({ data: [{ id: "text-embedding-3" }, { id: w.prefer[0] }] })));
    const env = openSite({ GROQ_API_KEY: KEYS.GROQ_API_KEY, OPENAI_API_KEY: KEYS.OPENAI_API_KEY }) as never;
    const good = (await crew(env)("/api/admin/outreach/writers/groq/check", { method: "POST" })).data;
    expect(good).toMatchObject({ id: "groq", ok: true, model: "llama-3.3-70b-versatile", said: "The key works: 1 models listed; letters are written with llama-3.3-70b-versatile." });
    // What was read is kept, and Backstage shows it without asking again.
    expect((await crew(env)("/api/admin/outreach/writers")).data.list.find((x: { id: string }) => x.id === "groq").models).toEqual([{ id: "llama-3.3-70b-versatile", name: "llama-3.3-70b-versatile" }]);
    const bad = (await crew(env)("/api/admin/outreach/writers/openai/check", { method: "POST" })).data;
    expect(bad).toMatchObject({ ok: false });
    expect(bad.said).toContain("OpenAI: key refused (Incorrect API key provided)");
    expect((await crew(env)("/api/admin/outreach/writers/cerebras/check", { method: "POST" })).data).toMatchObject({ ok: null, said: "No key is set: one is made at https://cloud.cerebras.ai." });
    expect((await crew(env)("/api/admin/outreach/writers/openrouter/check", { method: "POST" })).data).toMatchObject({ ok: null });
    expect((await crew(env)("/api/admin/outreach/writers/nobody/check", { method: "POST" })).status).toBe(404);
  });
});

describe("several writers side by side, and every draft kept", () => {
  const letter = { about: "Pro is yours to keep", tone: "warm, short" };

  it("asks up to four at once, shows a failure in words beside the drafts, and keeps all of them", async () => {
    world((w, body) => (w.id === "openai" ? Response.json({ error: { message: "Incorrect API key provided" } }, { status: 401 }) : Response.json({ model: body.model, choices: [{ message: { content: `{"subject": "From ${w.id}", "body": "Body ${w.id}"}` } }] })));
    const env = openSite(allKeys()) as never;
    const r = await crew(env)("/api/admin/outreach/compare", { method: "POST", json: { ...letter, writers: [{ writer: "groq" }, { writer: "openai" }, { writer: "mistral", model: "mistral-large-latest" }] } });
    expect(r.status).toBe(200);
    const drafts = r.data.drafts as { id: string; writer: string; model: string; subject: string; body: string; error: string | null; ms: number }[];
    expect(drafts.map((d) => [d.writer, d.subject, d.error === null])).toEqual([
      ["groq", "From groq", true],
      ["openai", "", false],
      ["mistral", "From mistral", true],
    ]);
    expect(drafts[1].error).toContain("OpenAI: key refused");
    expect(drafts[2].model).toBe("mistral-large-latest");
    for (const d of drafts) expect(d.ms).toBeGreaterThanOrEqual(0);
    const kept = db(env).prepare("SELECT kind, writer, model, about, tone, subject, error IS NOT NULL AS failed, chosen FROM outreach_draft ORDER BY writer").all();
    expect(kept).toEqual([
      { kind: "letter", writer: "groq", model: (writerOf("groq") as Compat).prefer[1], about: letter.about, tone: letter.tone, subject: "From groq", failed: 0, chosen: 0 },
      { kind: "letter", writer: "mistral", model: "mistral-large-latest", about: letter.about, tone: letter.tone, subject: "From mistral", failed: 0, chosen: 0 },
      { kind: "letter", writer: "openai", model: "", about: letter.about, tone: letter.tone, subject: "", failed: 1, chosen: 0 },
    ]);
    const five = await crew(env)("/api/admin/outreach/compare", { method: "POST", json: { ...letter, writers: ["groq", "openai", "mistral", "gemini", "xai"] } });
    expect(five).toMatchObject({ status: 400, data: { error: "Compare at most 4 writers at once." } });
    expect((await crew(env)("/api/admin/outreach/compare", { method: "POST", json: { ...letter, writers: ["nobody"] } })).status).toBe(400);
  });

  it("holds OpenRouter to three of its free models when compared, so four writers stay within a request's fetches", async () => {
    const { calls } = world();
    const env = openSite({ ...allKeys(), OPENROUTER_API_KEY: KEYS.OPENROUTER_API_KEY }) as never;
    const r = await crew(env)("/api/admin/outreach/compare", { method: "POST", json: { ...letter, writers: ["openrouter", "groq", "cerebras", "gemini"] } });
    expect(r.data.drafts[0].error).toContain("No free model answered");
    expect(calls.filter((c) => c.url.startsWith("openrouter:"))).toHaveLength(3);
    expect(calls.length).toBeLessThanOrEqual(16);
  });

  it("compares answers to a reply too, kept against that reply", async () => {
    world((w, body) => Response.json({ model: body.model, choices: [{ message: { content: `{"body": "Yes, from ${w.id}."}` } }] }));
    const env = openSite(allKeys()) as never;
    const re = await reply(env, "ana@band.test", "Linux?", "Does it run on Linux?");
    const r = await crew(env)("/api/admin/outreach/compare", { method: "POST", json: { kind: "answer", reply: re.id, hint: "yes, the AppImage", writers: ["groq", "cerebras"] } });
    expect(r.data.drafts.map((d: { body: string }) => d.body)).toEqual(["Yes, from groq.", "Yes, from cerebras."]);
    expect(db(env).prepare("SELECT kind, reply, about FROM outreach_draft").all()).toEqual([
      { kind: "answer", reply: re.id, about: "yes, the AppImage" },
      { kind: "answer", reply: re.id, about: "yes, the AppImage" },
    ]);
  });

  it("takes a campaign's writer from the draft the crew chose, as kept, never from the browser's word", async () => {
    world();
    const env = openSite(allKeys()) as never;
    const r = await crew(env)("/api/admin/outreach/compare", { method: "POST", json: { ...letter, writers: ["groq", "cerebras"] } });
    const [groq, cerebras] = r.data.drafts;
    const make = async (extra: Record<string, unknown>) =>
      (await crew(env)("/api/admin/outreach/campaigns", { method: "POST", json: { subject: cerebras.subject, body: cerebras.body, contacts: "ana@band.test", gift_mode: "none", ...extra } })).data.campaign;
    const made = await make({ draft: cerebras.id, writer: "claude:made-up" });
    expect(made.writer).toBe(`cerebras:${cerebras.model}`);
    expect(db(env).prepare("SELECT writer, chosen, campaign FROM outreach_draft ORDER BY chosen DESC").all()).toEqual([
      { writer: "cerebras", chosen: 1, campaign: made.id },
      { writer: "groq", chosen: 0, campaign: null },
    ]);
    // A name sent by the browser alone is no writer; nor is a draft that failed, or an answer's draft.
    expect((await make({ writer: "groq:llama" })).writer).toBe("");
    db(env).prepare("UPDATE outreach_draft SET error='x' WHERE id=?").all(groq.id);
    expect((await make({ draft: groq.id })).writer).toBe("");
    expect((await crew(env)("/api/admin/outreach")).data.campaigns.find((c: { id: string }) => c.id === made.id).writer).toBe(`cerebras:${cerebras.model}`);
  });

  it("keeps the writer of an answer the crew sent from a draft, and marks that draft chosen", async () => {
    world((w, body) => Response.json({ model: body.model, choices: [{ message: { content: '{"body": "Yes, it runs on Linux."}' } }] }));
    const env = openSite({ ...allKeys(), RESEND_API_KEY: "re_test_AbCdEfGhIjKl", MAIL_FROM: "djmanzo <hello@djmanzo.test>" }) as never;
    const re = await reply(env, "ana@band.test", "Linux?", "Does it run on Linux?");
    const d = (await crew(env)(`/api/admin/outreach/replies/${re.id}/draft`, { method: "POST", json: { writer: "groq", model: "llama-3.3-70b-versatile" } })).data;
    expect(d).toMatchObject({ body: "Yes, it runs on Linux.", by: "groq:llama-3.3-70b-versatile" });
    expect((await crew(env)(`/api/admin/outreach/replies/${re.id}/answer`, { method: "POST", json: { body: "Yes, it runs on Linux!", draft: d.draft } })).status).toBe(200);
    const board = (await crew(env)("/api/admin/outreach")).data;
    expect(board.replies[0]).toMatchObject({ answer: "Yes, it runs on Linux!", answer_writer: "groq:llama-3.3-70b-versatile", answered_by: "Owner" });
    expect(db(env).prepare("SELECT chosen FROM outreach_draft WHERE id=?").get(d.draft)).toEqual({ chosen: 1 });
    // Written by hand: no writer.
    const other = await reply(env, "ben@band.test", "Hi", "Hello");
    await crew(env)(`/api/admin/outreach/replies/${other.id}/answer`, { method: "POST", json: { body: "Hello Ben", draft: d.draft } });
    expect((await crew(env)("/api/admin/outreach")).data.replies.find((r: { id: string }) => r.id === other.id).answer_writer).toBeNull();
  });

  it("keeps a single draft too, failed or not, with the id a campaign then names", async () => {
    world((w, body) => (w.id === "xai" ? Response.json({ error: "busy" }, { status: 429 }) : Response.json({ model: body.model, choices: [{ message: { content: '{"subject": "S", "body": "B"}' } }] })));
    const env = openSite(allKeys()) as never;
    const ok = (await crew(env)("/api/admin/outreach/draft", { method: "POST", json: { ...letter, writer: "deepseek" } })).data;
    expect(ok.draft).toMatch(/^draft_/);
    expect((await crew(env)("/api/admin/outreach/draft", { method: "POST", json: { ...letter, writer: "xai", model: "grok-3" } })).status).toBe(429);
    expect(db(env).prepare("SELECT writer, model, error FROM outreach_draft ORDER BY writer").all()).toEqual([
      { writer: "deepseek", model: "deepseek-chat", error: null },
      { writer: "xai", model: "grok-3", error: "xAI Grok: busy, try another writer or again in a minute (busy)." },
    ]);
  });
});

describe("the site's own AI, whichever writer it is", () => {
  const groq = writerOf("groq") as Compat;
  const guideReq = () => new Request("https://djmanzo.test/api/guide", { method: "POST", headers: { "cf-connecting-ip": "198.51.100.9" } });

  it("is the provider AI_PROVIDER names once its key is set, and Workers AI until then", () => {
    expect(provider(openSite({ AI: {}, AI_PROVIDER: "groq" }) as never)).toBe("workers-ai");
    expect(provider(openSite({ AI: {}, AI_PROVIDER: "groq", GROQ_API_KEY: KEYS.GROQ_API_KEY }) as never)).toBe("groq");
    expect(writers(openSite({ AI: {}, AI_PROVIDER: "gemini", GEMINI_API_KEY: KEYS.GEMINI_API_KEY, GROQ_API_KEY: KEYS.GROQ_API_KEY }) as never).preferred).toBe("gemini");
  });

  it("speaks for the guide, screens posts and reads Insights on that provider, not on Workers AI", async () => {
    const ran: string[] = [];
    const ai = { run: async (model: string) => (ran.push(model), { response: {} }) };
    const { chat } = world((w, body) => {
      const shape = String(body.messages.at(-1).content);
      const content = shape.includes('"verdict"') ? { verdict: "hold", rule: "2", reason: "Advertising." } : shape.includes('"ideas"') ? { ideas: [{ saw: "Few visits", change: "Wait", why: "Too early" }] } : { say: "What do you play?", options: ["House"], actions: [] };
      return Response.json({ model: body.model, choices: [{ message: { content: JSON.stringify(content) } }] });
    });
    const env = openSite({ AI: ai, AI_PROVIDER: "groq", GROQ_API_KEY: KEYS.GROQ_API_KEY, GROQ_MODEL: "llama-3.3-70b-versatile" }) as never;
    expect(await guide(env, guideReq(), { turns: [] })).toMatchObject({ say: "What do you play?", options: ["House"] });
    expect(await screen(env, "Buy my mixes", "cheap")).toEqual({ verdict: "hold", rule: "2", reason: "Advertising." });
    const advice = await advise(env, await report(env, 7));
    expect(advice.ideas[0]).toMatchObject({ saw: "Few visits" });
    expect(chat(groq)).toHaveLength(3);
    expect(ran).toEqual([]);
  });

  it("reads Insights with the shop's money, its trials and the campaigns beside the visits, and says who read them", async () => {
    const asked: string[] = [];
    world((_w, body) => {
      asked.push(String(body.messages.map((m: { content: string }) => m.content).join("\n")));
      return Response.json({ model: body.model, choices: [{ message: { content: JSON.stringify({ ideas: [{ saw: "One sale", change: "Wait", why: "Too early" }] }) } }] });
    });
    const env = openSite({ AI: {}, AI_PROVIDER: "groq", GROQ_API_KEY: KEYS.GROQ_API_KEY, GROQ_MODEL: "llama-3.3-70b-versatile" }) as never;
    const kv = (env as unknown as { KV: KVNamespace }).KV;
    await kv.put("order:o1", "{}", { metadata: { u: "u1", s: "paid", t: 1900, c: "EUR", e: "pro", p: "perpetual", v: "stripe", at: Date.now() - 1000, pa: Date.now() - 1000 } });
    await kv.put("order:o2", "{}", { metadata: { u: "u2", s: "paid", t: 0, c: "EUR", e: "pro", p: "trial", v: "trial", at: Date.now() - 1000 } });
    db(env).prepare("INSERT INTO outreach_campaign (id, name, subject, body, created) VALUES ('camp_1', 'Beta thanks', 'S', 'B', 0)").run();
    db(env).prepare("INSERT INTO outreach_contact (id, campaign, email, status, sent) VALUES ('c1', 'camp_1', 'ana@example.test', 'sent', 1)").run();
    const got = await crew(env)("/api/admin/insights/advice", { method: "POST", json: { days: 7 } });
    expect(got.data).toEqual({ ideas: [{ saw: "One sale", change: "Wait", why: "Too early" }], by: "groq" });
    expect(asked).toHaveLength(1);
    const numbers = JSON.parse(asked[0].slice(asked[0].indexOf("{"), asked[0].lastIndexOf("}") + 1).split("\n")[0]);
    expect(numbers.money).toMatchObject({ paid: 1, revenue: { EUR: 1900 }, trials: { started: 1 } });
    expect(numbers.campaigns).toEqual([{ name: "Beta thanks", sent: 1, failed: 0, replyRate: 0, answerRate: null, takeRate: null, orders: 0, revenue: {} }]);
    expect(numbers.visits).toMatchObject({ period: { days: 7 }, now: { visits: 0 } });
    expect(asked[0]).toContain("never add two currencies together");
  });

  it("drafts the blog on that provider, and the post says which one wrote it", async () => {
    const { chat } = world((_w, body) => Response.json({ model: body.model, choices: [{ message: { content: JSON.stringify({ title: "Beatmatching by ear", excerpt: "One sentence.", body: "Words.", tags: ["craft"] }) } }] }));
    const env = openSite({ AI: {}, AI_PROVIDER: "groq", GROQ_API_KEY: KEYS.GROQ_API_KEY, GROQ_MODEL: "llama-3.3-70b-versatile" }) as never;
    expect(await generate(env, { topic: "Beatmatching by ear", languages: ["en", "de"] }, "crew")).toMatchObject([{ lang: "en", ok: true }, { lang: "de", ok: true }]);
    expect(chat(groq)).toHaveLength(2);
    expect(await post(env, "beatmatching-by-ear", "de", true)).toMatchObject({ title: "Beatmatching by ear", source: "ai:groq", published: false });
  });

  it("holds OpenRouter to three free models an answer when it speaks for the site", async () => {
    const { calls } = world();
    const env = openSite({ AI: {}, AI_PROVIDER: "openrouter", OPENROUTER_API_KEY: KEYS.OPENROUTER_API_KEY }) as never;
    // Every free model is busy here, so the screen has no verdict and the post waits for the crew.
    await expect(screen(env, "Hello", "A first post")).resolves.toBeNull();
    expect(calls.filter((c) => c.url.startsWith("openrouter:"))).toHaveLength(3);
  });
});

describe("Claude, from the moment its key is pasted in Backstage", () => {
  // Split so no whole key-shaped literal sits in the repository.
  const PASTED = "sk-ant-api03-Zy9xW8vU7tS6rQ5pO4nM" + "3lK2jI1hG0fE9dC8bA7-zY6xW5vU4tS3rQAA";
  const OLD = KEYS.ANTHROPIC_API_KEY;

  /** Anthropic's API as it answers: only the pasted key is taken; every call kept with the key and version it carried. */
  function anthropicApi() {
    const calls: { url: string; key: string | null; version: string | null; body: any }[] = [];
    vi.stubGlobal("fetch", async (input: RequestInfo | URL, init?: RequestInit) => {
      const req = new Request(input, init);
      const u = new URL(req.url);
      if (u.origin !== "https://api.anthropic.com") throw new Error(`unexpected fetch ${req.url}`);
      const call = { url: u.pathname, key: req.headers.get("x-api-key"), version: req.headers.get("anthropic-version"), body: req.method === "POST" ? await req.json() : null };
      calls.push(call);
      if (call.key !== PASTED) return Response.json({ type: "error", error: { type: "authentication_error", message: "invalid x-api-key" } }, { status: 401 });
      if (u.pathname === "/v1/models")
        return Response.json({
          data: [
            { type: "model", id: "claude-opus-5-5", display_name: "Claude Opus 5.5", created_at: "2026-11-01T00:00:00Z" },
            { type: "model", id: "claude-haiku-5-5", display_name: "Claude Haiku 5.5", created_at: "2026-10-01T00:00:00Z" },
          ],
          has_more: false,
          first_id: "claude-opus-5-5",
          last_id: "claude-haiku-5-5",
        });
      if (u.pathname === "/v1/messages")
        return Response.json({
          id: "msg_1",
          type: "message",
          role: "assistant",
          model: call.body.model,
          content: [{ type: "text", text: '{"subject": "From Claude", "body": "Hi {name},\\n\\n{vouchers}\\n\\nClaude"}' }],
          stop_reason: "end_turn",
          stop_sequence: null,
          usage: { input_tokens: 10, output_tokens: 20 },
        });
      throw new Error(`unexpected Anthropic path ${u.pathname}`);
    });
    return calls;
  }

  it("is ready, checks the key and writes a letter with it at once, the old Worker secret set aside", async () => {
    const calls = anthropicApi();
    // As in production: a Worker secret is set already, and it is not the key that works.
    const env = openSite({ ANTHROPIC_API_KEY: OLD }) as never;
    expect((await crew(env)("/api/admin/outreach/writers/claude/check", { method: "POST" })).data).toMatchObject({ id: "claude", ok: false });
    const beforePaste = calls.length;

    // The owner pastes the new key under AI writers, and nothing else.
    expect((await crew(env)("/api/admin/payments", { method: "PUT", json: { values: { ANTHROPIC_API_KEY: PASTED } } })).status).toBe(200);
    const listed = (await crew(env)("/api/admin/outreach/writers")).data;
    expect(listed.list.find((x: { id: string }) => x.id === "claude")).toMatchObject({
      ready: true,
      key: { field: "ANTHROPIC_API_KEY", set: true, from: "backstage", shown: `…${PASTED.slice(-4)}` },
      keysPage: writerOf("claude")!.keysPage,
    });
    expect(JSON.stringify(listed)).not.toContain(PASTED);
    expect(JSON.stringify((await crew(env)("/api/admin/payments")).data)).not.toContain(PASTED);

    expect((await crew(env)("/api/admin/outreach/writers/claude/check", { method: "POST" })).data).toMatchObject({
      id: "claude",
      ok: true,
      model: "claude-opus-5-5",
      said: "The key works: 2 models listed; letters are written with claude-opus-5-5.",
    });

    const made = await crew(env)("/api/admin/outreach/draft", { method: "POST", json: { about: "Pro is yours to keep", tone: "warm, short", writer: "claude" } });
    expect(made.status).toBe(200);
    expect(made.data).toMatchObject({ subject: "From Claude", by: "claude:claude-opus-5-5" });
    expect(made.data.draft).toMatch(/^draft_/);
    expect(db(env).prepare("SELECT writer, model, subject, error FROM outreach_draft").all()).toEqual([{ writer: "claude", model: "claude-opus-5-5", subject: "From Claude", error: null }]);

    // Every call after the paste carried the pasted key and an API version.
    const after = calls.slice(beforePaste);
    expect(after.length).toBeGreaterThan(0);
    for (const c of after) expect([c.url, c.key, !!c.version]).toEqual([c.url, PASTED, true]);
    // The letter's request holds nothing a current model refuses: no sampling settings,
    // no thinking switched off or budgeted, and no answer begun on Claude's behalf.
    const sent = after.filter((c) => c.url === "/v1/messages");
    expect(sent).toHaveLength(1);
    expect(sent[0].body.model).toBe("claude-opus-5-5");
    for (const k of ["temperature", "top_p", "top_k", "thinking"]) expect(sent[0].body, k).not.toHaveProperty(k);
    expect(sent[0].body.messages.at(-1).role).toBe("user");
    expect(String(sent[0].body.system ?? "").length).toBeGreaterThan(0);
    expect(sent[0].body.max_tokens).toBeGreaterThan(0);
  });
});
