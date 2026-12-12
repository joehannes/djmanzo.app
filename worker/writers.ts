/**
 * Who writes: every AI this site can draft with, in one table.
 *
 * The crew's letters and answers (`worker/outreach.ts`), the writer picker
 * and the "AI writers" list in Backstage, and the site's own AI through
 * `siteJson` (the guide, blog drafts, the first read of new posts, the
 * reading of Insights) all read `WRITERS`, so a provider added here is
 * offered everywhere at once and `AI_PROVIDER` can name any of them.
 *
 * Three writers have their own way in: Claude on the owner's Anthropic key
 * (the SDK, `worker/model.ts`), OpenRouter's free models tried in turn
 * (`worker/openrouter.ts`), and Cloudflare's Workers AI within the day's
 * free share. Every other provider speaks the same OpenAI-compatible
 * `/chat/completions`, so each is one entry -- a base address, the settings
 * holding its key and model, a few models known to write a plain letter
 * well -- called with plain fetch. The Worker has no Node APIs, and one
 * request shape is easier to prove than eight SDKs.
 *
 * A model id is never trusted alone: providers retire models every few
 * months. The model is the one the crew picked or typed, else the
 * provider's own list (`GET {base}/models` with the key, kept six hours)
 * filtered by the short list of preferences below, else the first chat
 * model that list returned. A preference no longer listed is skipped, not
 * sent.
 */

import Anthropic from "@anthropic-ai/sdk";
import { z } from "zod";
import type { AppEnv } from "./env";
import { fail, HttpError } from "./http";
import { anthropic, modelFor, overBudget, spentToday, workersJson, workersModel, DAILY_NEURONS, type Message } from "./model";
import * as openrouter from "./openrouter";
import type { Field } from "./payments";

export type WriterId = "claude" | "openrouter" | "workers-ai" | "openai" | "gemini" | "mistral" | "groq" | "deepseek" | "xai" | "cerebras" | "together";

interface Common {
  id: WriterId;
  label: string;
  /** Where a key is made, or the provider's own page. */
  keysPage: string;
  /** The setting holding the key; null for Workers AI, which is a binding. */
  key: Field | null;
  /** The setting naming the model it writes with. */
  model: Field;
  /** Said beside it in Backstage when the provider has a free tier. */
  free: string | null;
}

/** An OpenAI-compatible provider: one `fetch` to `{base}/chat/completions`. */
export interface Compat extends Common {
  kind: "compat";
  base: string;
  /** Models it writes well with, best first; used only when its list has them. */
  prefer: readonly string[];
  /** Whether to ask for `response_format: json_object`; a 400 is tried once more without it. */
  json: boolean;
  /** The parameter that caps the answer: OpenAI's newer models refuse `max_tokens`. */
  cap: "max_tokens" | "max_completion_tokens";
  /** The least room an answer is given, for models that think first and count the thinking. */
  room: number;
  /** Whether a listed model chats, beyond what its id says. */
  chats?: (m: Listed) => boolean;
}

/** A writer with its own way in: the Anthropic SDK, OpenRouter's free models, the Workers AI binding. */
export interface Own<K extends "claude" | "openrouter" | "workers-ai"> extends Common {
  kind: K;
}

export type Writer = Compat | Own<"claude"> | Own<"openrouter"> | Own<"workers-ai">;

/** What a provider's model list says of a model, as far as this file reads it. */
export interface Listed {
  id?: string;
  name?: string;
  display_name?: string;
  type?: string;
  active?: boolean;
  capabilities?: { completion_chat?: boolean };
}

export interface Model {
  id: string;
  name: string;
}

/*
  The table, in the order a letter's writer is chosen when the crew picks
  none: OpenRouter's free models, then Claude (the site's first writer),
  then those with a free tier, then the paid ones, and Workers AI last,
  whose free share the guide and the moderation also live on.
*/
export const WRITERS: readonly Writer[] = [
  {
    id: "openrouter",
    kind: "openrouter",
    label: "OpenRouter, free models",
    key: "OPENROUTER_API_KEY",
    model: "OPENROUTER_MODEL",
    keysPage: openrouter.KEYS_PAGE,
    free: "Free models on a free key: 50 requests a day, 1,000 after buying 10 credits.",
  },
  { id: "claude", kind: "claude", label: "Claude", key: "ANTHROPIC_API_KEY", model: "CLAUDE_MODEL", keysPage: "https://console.anthropic.com/settings/keys", free: null },
  {
    id: "gemini",
    kind: "compat",
    label: "Google Gemini",
    base: "https://generativelanguage.googleapis.com/v1beta/openai",
    key: "GEMINI_API_KEY",
    model: "GEMINI_MODEL",
    keysPage: "https://aistudio.google.com/apikey",
    free: "Free tier on an AI Studio key, limited per minute and per day; on it Google may use what is sent to improve its models.",
    prefer: ["gemini-2.5-flash", "gemini-flash-latest", "gemini-2.5-flash-lite", "gemini-2.0-flash"],
    // Its compatible endpoint's JSON mode is not documented for every model; the words ask for JSON instead.
    json: false,
    cap: "max_tokens",
    room: 4000,
    chats: (m) => /^(gemini|gemma)/.test(bare(m.id)),
  },
  {
    id: "groq",
    kind: "compat",
    label: "Groq",
    base: "https://api.groq.com/openai/v1",
    key: "GROQ_API_KEY",
    model: "GROQ_MODEL",
    keysPage: "https://console.groq.com/keys",
    free: "Free tier, limited per minute and per day.",
    prefer: ["llama-3.3-70b-versatile", "openai/gpt-oss-120b", "moonshotai/kimi-k2-instruct", "qwen/qwen3-32b", "llama-3.1-8b-instant"],
    json: true,
    cap: "max_tokens",
    room: 1600,
    chats: (m) => m.active !== false,
  },
  {
    id: "cerebras",
    kind: "compat",
    label: "Cerebras",
    base: "https://api.cerebras.ai/v1",
    key: "CEREBRAS_API_KEY",
    model: "CEREBRAS_MODEL",
    keysPage: "https://cloud.cerebras.ai",
    free: "Free tier, limited per minute and per day.",
    prefer: ["llama-3.3-70b", "gpt-oss-120b", "qwen-3-235b-a22b-instruct-2507", "llama3.1-8b"],
    json: true,
    cap: "max_tokens",
    room: 1600,
  },
  {
    id: "mistral",
    kind: "compat",
    label: "Mistral",
    base: "https://api.mistral.ai/v1",
    key: "MISTRAL_API_KEY",
    model: "MISTRAL_MODEL",
    keysPage: "https://console.mistral.ai/api-keys",
    free: "Free tier (the Experiment plan), rate-limited; its terms say how what is sent may be used.",
    prefer: ["mistral-small-latest", "mistral-medium-latest", "mistral-large-latest", "open-mistral-nemo"],
    json: true,
    cap: "max_tokens",
    room: 1600,
    chats: (m) => m.capabilities?.completion_chat !== false && !/codestral|devstral/.test(bare(m.id)),
  },
  {
    id: "openai",
    kind: "compat",
    label: "OpenAI",
    base: "https://api.openai.com/v1",
    key: "OPENAI_API_KEY",
    model: "OPENAI_MODEL",
    keysPage: "https://platform.openai.com/api-keys",
    free: null,
    prefer: ["gpt-4.1-mini", "gpt-4o-mini", "gpt-5-mini", "gpt-4.1", "gpt-4o", "gpt-5"],
    json: true,
    cap: "max_completion_tokens",
    room: 4000,
    // Its list holds every kind of model; the chat ones are named gpt-…, o…, chatgpt-…
    chats: (m) => /^(gpt-|o\d|chatgpt-)/.test(bare(m.id)) && !/instruct|codex|davinci|babbage/.test(bare(m.id)),
  },
  {
    id: "deepseek",
    kind: "compat",
    label: "DeepSeek",
    base: "https://api.deepseek.com",
    key: "DEEPSEEK_API_KEY",
    model: "DEEPSEEK_MODEL",
    keysPage: "https://platform.deepseek.com/api_keys",
    free: null,
    prefer: ["deepseek-chat"],
    json: true,
    cap: "max_tokens",
    room: 1600,
  },
  {
    id: "xai",
    kind: "compat",
    label: "xAI Grok",
    base: "https://api.x.ai/v1",
    key: "XAI_API_KEY",
    model: "XAI_MODEL",
    keysPage: "https://console.x.ai",
    free: null,
    prefer: ["grok-4-fast-non-reasoning", "grok-3-mini", "grok-3", "grok-4"],
    json: false,
    cap: "max_tokens",
    room: 4000,
  },
  {
    id: "together",
    kind: "compat",
    label: "Together AI",
    base: "https://api.together.xyz/v1",
    key: "TOGETHER_API_KEY",
    model: "TOGETHER_MODEL",
    keysPage: "https://api.together.ai/settings/api-keys",
    free: null,
    prefer: ["meta-llama/Llama-3.3-70B-Instruct-Turbo", "Qwen/Qwen2.5-72B-Instruct-Turbo", "deepseek-ai/DeepSeek-V3", "openai/gpt-oss-120b"],
    json: true,
    cap: "max_tokens",
    room: 1600,
    // Its list is every model it serves, each with a type.
    chats: (m) => !m.type || m.type === "chat",
  },
  {
    id: "workers-ai",
    kind: "workers-ai",
    label: "Workers AI, free daily share",
    key: null,
    model: "WORKERS_AI_MODEL",
    keysPage: "https://developers.cloudflare.com/workers-ai/models/",
    free: "Free: Cloudflare's daily allowance, of which this site spends at most its share (AI_NEURONS_DAILY).",
  },
];

export const WRITER_IDS = WRITERS.map((w) => w.id);

export function writerOf(id: string | null | undefined): Writer | null {
  return WRITERS.find((w) => w.id === String(id ?? "").trim()) ?? null;
}

/** A model id without the `models/` Google puts in front of it. */
const bare = (id: string | undefined) => String(id ?? "").replace(/^models\//, "");

const setting = (env: AppEnv, f: Field | null) => (f ? String((env as Record<string, unknown>)[f] ?? "").trim() : "");

/** Whether a writer can answer on this site: its key set, or for Workers AI, its binding there. */
export function ready(env: AppEnv, w: Writer): boolean {
  return w.kind === "workers-ai" ? !!env.AI : !!setting(env, w.key);
}

// --- The site's provider ----------------------------------------------------------------

export type Provider = WriterId | "off";

/**
 * Who speaks for the whole site (guide, moderation, blog drafts, the
 * reading of Insights): the writer `AI_PROVIDER` names when it can answer,
 * else Workers AI when bound, else nobody. Claude is never chosen without
 * being asked for: it costs per token.
 */
export function provider(env: AppEnv): Provider {
  const asked = env.AI_PROVIDER?.trim();
  if (asked === "off") return "off";
  const w = writerOf(asked);
  if (w && w.kind !== "workers-ai" && ready(env, w)) return w.id;
  return env.AI ? "workers-ai" : "off";
}

/**
 * Which writers this site has, and the one a letter is drafted with when the
 * crew picks none: the site's own AI when it was chosen and can answer,
 * else the first in the table that can.
 */
export function writers(env: AppEnv) {
  const can = Object.fromEntries(WRITERS.map((w) => [w.id, ready(env, w)])) as Record<WriterId, boolean>;
  const site = provider(env);
  const chosen = site !== "off" && env.AI_PROVIDER?.trim() === site ? site : null;
  return {
    claude: can.claude,
    openrouter: can.openrouter,
    workersAi: can["workers-ai"],
    ready: can,
    list: WRITERS.map((w) => ({ id: w.id, label: w.label, ready: can[w.id] })),
    preferred: (chosen ?? WRITERS.find((w) => can[w.id])?.id ?? null) as WriterId | null,
  };
}

// --- Models -----------------------------------------------------------------------------

/** Ids that are not for writing words, whoever lists them. */
const NOT_CHAT = /embed|whisper|tts|audio|realtime|transcri|dall-e|imagen|image|veo|moderation|rerank|guard|ocr|speech|sora|aqa|-live|computer-use|search/i;

/** The chat models out of a provider's list, as it came: `{data:[…]}` or a bare array. Pure. */
export function chatModels(w: Writer, listed: unknown): Model[] {
  const rows = (Array.isArray(listed) ? listed : ((listed as { data?: unknown[] } | null)?.data ?? [])) as Listed[];
  const out = new Map<string, Model>();
  for (const m of rows) {
    const id = bare(m?.id);
    if (!id || NOT_CHAT.test(id)) continue;
    if (w.kind === "compat" && w.chats && !w.chats(m)) continue;
    out.set(id, { id, name: String(m.display_name ?? m.name ?? id) });
  }
  return [...out.values()].slice(0, 200);
}

/** The model a writer uses when the crew names none: the first preference its list has, else the first model it listed. Pure. */
export function pickModel(listed: readonly Model[], prefer: readonly string[]): string | null {
  const have = new Set(listed.map((m) => m.id));
  return prefer.find((p) => have.has(p)) ?? listed[0]?.id ?? null;
}

const KEPT_FOR = 6 * 3600;

/** The KV key a provider's list is kept under: per key, so a new key reads the list again. */
async function keptAt(env: AppEnv, w: Writer): Promise<string> {
  const k = setting(env, w.key) || "binding";
  const h = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(k)));
  return `writers:models:${w.id}:${[...h.slice(0, 6)].map((b) => b.toString(16).padStart(2, "0")).join("")}`;
}

/** A provider's list as kept, without asking it: what Backstage shows before anyone checks. */
export async function keptModels(env: AppEnv, w: Writer): Promise<Model[] | null> {
  if (w.kind === "openrouter") return ((await env.KV.get("openrouter:free-models", "json")) as Model[] | null) ?? null;
  if (!ready(env, w)) return null;
  return ((await env.KV.get(await keptAt(env, w), "json")) as Model[] | null) ?? null;
}

export interface Listing {
  /** Whether the provider answered with a list: null when there was nothing to ask with. */
  ok: boolean | null;
  models: Model[];
  /** What went wrong, in words, when it did. */
  said: string | null;
}

/**
 * A provider's models, asked of the provider with the key and kept six
 * hours (one fetch; none while kept). The answer to "does this key work"
 * too: a list comes back only to a key the provider takes.
 */
export async function listModels(env: AppEnv, w: Writer, fresh = false): Promise<Listing> {
  if (w.kind === "openrouter") {
    const models = (await openrouter.freeModels(env, fresh)).map((m) => ({ id: m.id, name: m.name }));
    return { ok: models.length ? true : null, models, said: models.length ? null : "OpenRouter's list could not be read just now." };
  }
  if (!ready(env, w)) return { ok: null, models: [], said: w.kind === "workers-ai" ? "Workers AI is not bound to this Worker." : "No key is set." };
  const at = await keptAt(env, w);
  if (!fresh) {
    const kept = (await env.KV.get(at, "json")) as Model[] | null;
    if (kept?.length) return { ok: true, models: kept, said: null };
  }
  let got: Listing;
  if (w.kind === "workers-ai") {
    try {
      const found = (await env.AI.models({ task: "Text Generation", per_page: 100, hide_experimental: true })) ?? [];
      got = { ok: true, models: found.map((m) => ({ id: m.name, name: m.name })).filter((m) => m.id && !NOT_CHAT.test(m.id)).slice(0, 200), said: null };
    } catch (e) {
      got = { ok: false, models: [], said: `Cloudflare did not list the models (${String((e as Error)?.message ?? e).slice(0, 160)}).` };
    }
  } else if (w.kind === "claude") {
    try {
      const page = await anthropic(env).models.list({ limit: 100 });
      got = { ok: true, models: page.data.map((m) => ({ id: m.id, name: m.display_name || m.id })), said: null };
    } catch (e) {
      got = { ok: false, models: [], said: plainly(w, e).text };
    }
  } else {
    const r = await fetch(`${w.base}/models`, { headers: { authorization: `Bearer ${setting(env, w.key)}` } }).catch(() => null);
    const body = r ? await r.json().catch(() => null) : null;
    if (!r) got = { ok: false, models: [], said: `${w.label} could not be reached.` };
    else if (!r.ok) got = { ok: false, models: [], said: refusal(w, r.status, errorOf(body)).text };
    else got = { ok: true, models: chatModels(w, body), said: null };
  }
  if (got.ok && got.models.length) await env.KV.put(at, JSON.stringify(got.models), { expirationTtl: KEPT_FOR });
  return got;
}

/**
 * The model a writer will use: the one asked for (picked or typed), else
 * the one set in Backstage, else the first preference its list has, else
 * the first model it listed. Fails in words when there is no list to pick
 * from and nothing was named.
 */
export async function modelOf(env: AppEnv, w: Compat, asked?: string | null): Promise<string> {
  const named = String(asked ?? "").trim() || setting(env, w.model);
  if (named) return named;
  const listed = await listModels(env, w);
  const picked = pickModel(listed.models, w.prefer);
  if (!picked) fail(listed.ok === false ? 400 : 502, `${w.label}: no model to write with${listed.said ? ` (${listed.said})` : ""}. Check the key, or type a model id.`);
  return picked;
}

// --- Asking -----------------------------------------------------------------------------

/** What a provider said went wrong, out of the shapes they say it in. */
export interface Said {
  message: string;
  code: string;
}

export function errorOf(body: unknown): Said {
  // Google's compatible endpoint answers an error as a one-element array.
  const b = (Array.isArray(body) ? body[0] : body) as Record<string, any> | null;
  const e = b?.error;
  const message = typeof e === "string" ? e : (e?.message ?? b?.message ?? (typeof b?.detail === "string" ? b.detail : "") ?? "");
  const code = String(e?.code ?? e?.type ?? b?.code ?? b?.type ?? "");
  return { message: String(message).slice(0, 240), code };
}

/**
 * A provider's refusal in the crew's words, and the status this site
 * answers with. `key` marks a refusal of the key itself, after which
 * nothing else is worth trying on that provider.
 */
export function refusal(w: Pick<Writer, "label" | "keysPage">, status: number, e: Said): { status: number; text: string; key: boolean } {
  const why = e.message ? ` (${e.message})` : "";
  // Google answers a wrong key with 400 and words about the key, not 401.
  if (status === 401 || status === 403 || (status === 400 && /api[ _-]?key|unauthori[sz]ed|authenticat/i.test(e.message)))
    return { status: 400, key: true, text: `${w.label}: key refused${why}. Check it, or make a new one at ${w.keysPage}.` };
  // OpenAI answers an account with no credit left with 429, as if it were busy; its code says which.
  if (status === 402 || /insufficient_quota/.test(e.code)) return { status: 402, key: false, text: `${w.label}: no credit left on this key${why}.` };
  if (status === 429) return { status: 429, key: false, text: `${w.label}: busy, try another writer or again in a minute${why}.` };
  if (status === 404 || /model/i.test(e.message) && /not (found|exist)|does not exist|unknown|no such|not supported/i.test(e.message))
    return { status: 400, key: false, text: `${w.label}: no such model${why}. Pick another, or check the key to read its list again.` };
  if (status >= 500) return { status: 502, key: false, text: `${w.label} is down just now (${status})${why}; try another writer.` };
  return { status: 502, key: false, text: `${w.label} said: ${e.message || `HTTP ${status}`}.` };
}

/** Any failure as words for the crew: this site's own, a provider's, or the SDK's. */
export function plainly(w: Pick<Writer, "label" | "keysPage">, e: unknown): { status: number; text: string } {
  if (e instanceof HttpError) return { status: e.status, text: e.message };
  if (e instanceof Anthropic.APIError) {
    const inner = (e.error as { error?: { message?: string; type?: string } } | undefined)?.error;
    return refusal(w, e.status ?? 502, { message: inner?.message ?? e.message, code: inner?.type ?? "" });
  }
  return { status: 502, text: `${w.label} could not be asked: ${String((e as Error)?.message ?? e).slice(0, 200)}.` };
}

/** The request an OpenAI-compatible provider is sent. Pure, for the tests. */
export function request(w: Compat, model: string, messages: readonly Message[], maxTokens: number, json: boolean): Record<string, unknown> {
  return {
    model,
    messages,
    [w.cap]: Math.max(maxTokens, w.room),
    ...(json ? { response_format: { type: "json_object" } } : {}),
  };
}

/** The words of a chat answer: a string, or a list of text parts. */
function contentOf(body: any): string {
  const c = body?.choices?.[0]?.message?.content;
  if (typeof c === "string") return c.trim();
  if (Array.isArray(c)) return c.map((p) => (typeof p === "string" ? p : (p?.text ?? ""))).join("").trim();
  return "";
}

export interface Answer {
  text: string;
  model: string;
}

/** One answer from an OpenAI-compatible provider: at most two fetches, the second only when JSON mode was refused. */
export async function compatChat(env: AppEnv, w: Compat, messages: readonly Message[], o: { model?: string | null; maxTokens: number }): Promise<Answer> {
  const key = setting(env, w.key);
  if (!key) fail(400, `${w.label} has no key: set ${w.key} under AI writers (one is made at ${w.keysPage}).`);
  const model = await modelOf(env, w, o.model);
  for (const json of w.json ? [true, false] : [false]) {
    const r = await fetch(`${w.base}/chat/completions`, {
      method: "POST",
      headers: { authorization: `Bearer ${key}`, "content-type": "application/json" },
      body: JSON.stringify(request(w, model, messages, o.maxTokens, json)),
    }).catch(() => null);
    if (!r) fail(502, `${w.label} could not be reached; try another writer.`);
    const body = (await r.json().catch(() => null)) as any;
    if (r.ok) {
      const text = contentOf(body);
      if (!text) fail(502, `${w.label} (${model}) gave an empty answer; try again, or another model.`);
      return { text, model: String(body?.model ?? model) };
    }
    const no = refusal(w, r.status, errorOf(body));
    // A 400 that is not about the key may be JSON mode this model does not do: once more without it.
    if (json && r.status === 400 && !no.key) continue;
    fail(no.status, no.text);
  }
  fail(502, `${w.label} did not answer.`);
}

/** The words that ask for JSON in the shape wanted, for writers that cannot be held to a schema. */
function shapeNote(schema: z.ZodType): Message {
  return { role: "system", content: `Answer with one JSON object and nothing else, in this shape (JSON Schema): ${JSON.stringify(z.toJSONSchema(schema))}` };
}

/** A JSON object out of a model's answer, past fences and words around it; null when there is none. */
export function jsonOut(text: string): Record<string, unknown> | null {
  const t = String(text ?? "").replace(/```(?:json)?/gi, "");
  const from = t.indexOf("{");
  const to = t.lastIndexOf("}");
  if (from < 0 || to <= from) return null;
  try {
    const v = JSON.parse(t.slice(from, to + 1));
    return v && typeof v === "object" ? (v as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

export interface Asked {
  /** The model picked or typed for this request. */
  model?: string | null;
  maxTokens: number;
  /** This site's address, which OpenRouter shows the owner beside each call. */
  origin?: string;
  /** For OpenRouter: how many of its free models may be tried (each is a fetch). */
  tries?: number;
}

/**
 * One JSON answer, held to `schema`, from the writer named: the value
 * (null when what came back is not in shape) and the model that answered.
 * Fails in words when the writer cannot be asked or refuses.
 */
export async function askJson<T>(env: AppEnv, id: WriterId, schema: z.ZodType<T>, messages: readonly Message[], o: Asked): Promise<{ value: T | null; model: string }> {
  const w = writerOf(id);
  if (!w) fail(400, `There is no writer called ${id}.`);
  const said = [...messages, shapeNote(schema)];
  const held = (text: string) => {
    const parsed = schema.safeParse(jsonOut(text));
    if (!parsed.success) console.error(JSON.stringify({ at: "writer", writer: w.id, said: text.slice(0, 300) }));
    return parsed.success ? parsed.data : null;
  };
  if (w.kind === "workers-ai") {
    if (!env.AI) fail(400, "Workers AI is not bound to this Worker.");
    const model = String(o.model ?? "").trim() || workersModel(env);
    return { value: await workersJson(env, schema, [...messages], o.maxTokens, model), model };
  }
  if (w.kind === "openrouter") {
    const r = await openrouter.chat(env, said, { model: o.model, maxTokens: o.maxTokens, origin: o.origin, tries: o.tries });
    return { value: held(r.text), model: r.model };
  }
  if (w.kind === "claude") {
    if (!ready(env, w)) fail(400, `Claude has no key: set ANTHROPIC_API_KEY under AI writers (one is made at ${w.keysPage}).`);
    try {
      const client = anthropic(env);
      const model = String(o.model ?? "").trim() || setting(env, w.model) || (await modelFor(env, client, "BLOG_MODEL"));
      const system = said.filter((m) => m.role === "system").map((m) => m.content).join("\n\n");
      const turns = said.filter((m) => m.role !== "system") as { role: "user" | "assistant"; content: string }[];
      const r = await client.messages.create({ model, max_tokens: o.maxTokens, system, messages: turns });
      return { value: held(r.content.map((c) => (c.type === "text" ? c.text : "")).join("")), model: r.model ?? model };
    } catch (e) {
      const p = plainly(w, e);
      fail(p.status, p.text);
    }
  }
  const r = await compatChat(env, w, said, o);
  return { value: held(r.text), model: r.model };
}

/** OpenRouter's free models tried per answer for the site's own AI (each a fetch). */
const SITE_TRIES = 3;

/**
 * One JSON answer from the site's own AI, held to a schema: what the
 * guide, the blog, the moderation and Insights ask through. Workers AI is
 * asked exactly as `workersJson` asks it (its schema enforced, the day's
 * share counted); any other provider is asked through its writer above,
 * so choosing OpenRouter or Groq for the site reaches every part of it
 * rather than silently falling back to Workers AI. Null when the answer is
 * out of shape, or when the site has no AI.
 */
export async function siteJson<T>(env: AppEnv, schema: z.ZodType<T>, messages: Message[], maxTokens: number): Promise<T | null> {
  const who = provider(env);
  if (who === "off") return null;
  if (who === "workers-ai") return workersJson(env, schema, messages, maxTokens);
  // OpenRouter held to three of its free models, as in a comparison: the blog asks for up to eight languages at once, and a request may make fifty fetches.
  return (await askJson(env, who, schema, messages, { maxTokens, tries: SITE_TRIES })).value;
}

// --- What Backstage shows and checks ------------------------------------------------------

/** One setting as Backstage sees it (`payments.view`): set or not, from where, a secret only by its end. */
export interface FieldView {
  set: boolean;
  from: "backstage" | "worker secret" | null;
  shown: string;
}

/**
 * Every writer for Backstage's "AI writers": whether it can answer, its key
 * (masked) and model settings, the model it would use now as far as is
 * known without asking anyone, its kept list, and the free-tier note.
 * Reads KV only; it asks no provider.
 */
export async function board(env: AppEnv, fields: Record<string, FieldView>) {
  return Promise.all(
    WRITERS.map(async (w) => {
      const models = await keptModels(env, w);
      const set = setting(env, w.model);
      const inUse =
        set ||
        (w.kind === "compat" ? pickModel(models ?? [], w.prefer) : w.kind === "workers-ai" ? workersModel(env) : w.kind === "claude" ? await env.KV.get("config:model:newest") : (models?.[0]?.id ?? null)) ||
        null;
      return {
        id: w.id,
        label: w.label,
        kind: w.kind,
        ready: ready(env, w),
        key: w.key ? { field: w.key, ...(fields[w.key] ?? { set: false, from: null, shown: "" }) } : null,
        model: { field: w.model, ...(fields[w.model] ?? { set: false, from: null, shown: "" }) },
        inUse,
        models,
        free: w.free,
        keysPage: w.keysPage,
      };
    }),
  );
}

/**
 * Whether a writer's key works, in a sentence: its model list asked for
 * afresh (the list comes back only to a key the provider takes), and for
 * OpenRouter, the day's free allowance too. One provider, one or two fetches.
 */
export async function check(env: AppEnv, id: string): Promise<{ id: WriterId; ok: boolean | null; said: string; models: Model[]; model: string | null }> {
  const w = writerOf(id);
  if (!w) fail(404, "There is no such writer.");
  if (w.kind === "openrouter") {
    const [k, l] = await Promise.all([openrouter.keyState(env), listModels(env, w, true)]);
    const said = !k.set
      ? `No key is set: one is free at ${w.keysPage}.`
      : k.ok
        ? `The key works${k.remaining != null ? `: ${k.remaining} of ${k.limit} free requests left today` : ""}. ${l.models.length} free models listed.`
        : `The key does not work: ${k.said ?? "OpenRouter refused it"}.`;
    return { id: w.id, ok: k.set ? !!k.ok : null, said, models: l.models.slice(0, 60), model: setting(env, w.model) || l.models[0]?.id || null };
  }
  const l = await listModels(env, w, true);
  if (w.kind === "workers-ai") {
    if (l.ok === null) return { id: w.id, ok: null, said: l.said ?? "Not bound.", models: [], model: null };
    const spent = Math.round(await spentToday(env));
    const share = Number(env.AI_NEURONS_DAILY) || DAILY_NEURONS;
    const over = await overBudget(env);
    return { id: w.id, ok: !over, said: `Bound to this Worker: ${spent} of today's ${share} neurons spent${over ? ", so it rests until tomorrow" : ""}.${l.ok ? "" : ` ${l.said}`}`, models: l.models, model: workersModel(env) };
  }
  const model = setting(env, w.model) || (w.kind === "compat" ? pickModel(l.models, w.prefer) : (l.models[0]?.id ?? null));
  if (l.ok === null) return { id: w.id, ok: null, said: `No key is set: one is made at ${w.keysPage}.`, models: [], model: null };
  if (!l.ok) return { id: w.id, ok: false, said: l.said ?? "It did not answer.", models: [], model };
  return { id: w.id, ok: true, said: `The key works: ${l.models.length} models listed${model ? `; letters are written with ${model}` : ""}.`, models: l.models, model };
}
