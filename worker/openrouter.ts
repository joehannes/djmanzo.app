/**
 * OpenRouter's free models, for the crew's letters (`worker/outreach.ts`).
 *
 * The owner pays for no AI. Claude stays one key away; OpenRouter is the
 * other way to have a letter drafted, on models whose price is nothing.
 * They still need a key, free to make at https://openrouter.ai/keys, set in
 * Backstage (kept sealed, `worker/payments.ts`) or as the Worker secret
 * `OPENROUTER_API_KEY`.
 *
 * Which free model: the one the crew picks, or the most suitable one this
 * file can see. The list is OpenRouter's own (`GET /api/v1/models`), read
 * at most every six hours and kept in KV, and ranked for writing a short,
 * plain letter: larger instruction-tuned chat models of the families known
 * to write well first, code and vision models last. Free models are rate
 * limited (OpenRouter's documentation: 20 a minute, 50 a day without
 * credits bought), so a model that answers 429 or is down is passed over
 * for the next, and `openrouter/free` — OpenRouter's own router, which picks
 * a free model at random — is the last resort. Nothing that costs money is
 * ever named.
 */

import type { AppEnv } from "./env";
import { fail } from "./http";

export const KEYS_PAGE = "https://openrouter.ai/keys";
const API = "https://openrouter.ai/api/v1";
/** OpenRouter's router over its free models. */
export const FREE_ROUTER = "openrouter/free";
const KEPT = "openrouter:free-models";

export interface FreeModel {
  id: string;
  name: string;
  context: number;
}

/** What OpenRouter's model list says of a model, as far as this file reads it. */
interface Listed {
  id?: string;
  name?: string;
  context_length?: number | null;
  pricing?: { prompt?: string; completion?: string; request?: string };
  architecture?: { output_modalities?: string[]; input_modalities?: string[] };
}

/** Whether a listed model costs nothing: a `:free` variant, or prompt and completion priced at zero (a router's `-1` is not free). */
export function isFree(m: Listed): boolean {
  if (!m.id || m.id.startsWith("openrouter/")) return false;
  if (m.architecture?.output_modalities && !m.architecture.output_modalities.includes("text")) return false;
  if (m.id.endsWith(":free")) return true;
  const zero = (v: string | undefined) => v !== undefined && Number(v) === 0;
  return zero(m.pricing?.prompt) && zero(m.pricing?.completion) && (m.pricing?.request === undefined || zero(m.pricing.request));
}

/** Families that write a plain letter well, best first; a model in none of them is ranked by its size alone. */
const FAMILIES: [RegExp, number][] = [
  [/llama-3\.3-70b|llama-4-maverick|llama-3\.1-405b|hermes-3-llama-3\.1-405b/, 100],
  [/gpt-oss-120b/, 96],
  [/deepseek-(chat|v3)|deepseek\/deepseek-v3|deepseek-r1(?!-distill)/, 92],
  [/qwen3-(235b|next|max)|qwen-2\.5-72b|qwen3-32b|qwen3-30b/, 88],
  [/gemma-4|gemma-3-27b/, 84],
  [/mistral-(small|medium|large)|mistral-nemo|mixtral/, 80],
  [/glm-4|kimi-k2|nemotron|command-r/, 76],
  [/llama-4-scout|llama-3\.1-70b|gpt-oss-20b|gemma-3-12b/, 70],
];

/** How suited a free model is to writing a letter: its family, its size, and away from code, vision and tiny models. */
export function suitability(m: { id: string; context: number }): number {
  const id = m.id.toLowerCase();
  let score = FAMILIES.find(([re]) => re.test(id))?.[1] ?? 40;
  const size = Number(id.match(/(\d+(?:\.\d+)?)b\b/)?.[1] ?? 0);
  score += Math.min(12, size / 12);
  if (size && size < 8) score -= 25;
  if (/coder|code|vision|-vl\b|vl-|embed|guard|ocr|math|audio|tts|voice/.test(id)) score -= 40;
  if (/distill/.test(id)) score -= 10;
  score += Math.min(4, (m.context || 0) / 64_000);
  return score;
}

/** The free models, most suitable first. Pure: given OpenRouter's list as it came. */
export function rankFree(listed: readonly Listed[]): FreeModel[] {
  return listed
    .filter(isFree)
    .map((m) => ({ id: m.id!, name: String(m.name ?? m.id), context: Number(m.context_length ?? 0) || 0 }))
    .sort((a, b) => suitability(b) - suitability(a) || b.context - a.context || a.id.localeCompare(b.id));
}

/** The free models OpenRouter lists now, most suitable first; read at most every six hours. Empty when OpenRouter cannot be reached. */
export async function freeModels(env: AppEnv, fresh = false): Promise<FreeModel[]> {
  if (!fresh) {
    const kept = (await env.KV.get(KEPT, "json")) as FreeModel[] | null;
    if (kept?.length) return kept;
  }
  const key = env.OPENROUTER_API_KEY;
  const r = await fetch(`${API}/models?output_modalities=text`, { headers: key ? { authorization: `Bearer ${key}` } : {} }).catch(() => null);
  if (!r?.ok) return [];
  const body = (await r.json().catch(() => null)) as { data?: Listed[] } | null;
  const ranked = rankFree(body?.data ?? []);
  if (ranked.length) await env.KV.put(KEPT, JSON.stringify(ranked), { expirationTtl: 6 * 3600 });
  return ranked;
}

/** The models to try, in order: the one asked for (or set in Backstage), else the three most suitable, then OpenRouter's free router. Only free ones. */
export function order(free: readonly FreeModel[], asked?: string | null): string[] {
  const want = String(asked ?? "").trim();
  const known = new Set(free.map((m) => m.id));
  const first = want && (known.has(want) || want.endsWith(":free") || want === FREE_ROUTER) ? [want] : [];
  return [...new Set([...first, ...free.slice(0, 3).map((m) => m.id), FREE_ROUTER])];
}

/** Statuses after which the next model is tried: rate-limited, overloaded, down, timed out. */
const PASS_OVER = new Set([408, 429, 500, 502, 503, 504, 520, 524, 529]);

export interface Said {
  text: string;
  model: string;
}

/**
 * One answer from a free model: the first of `order` that answers with
 * words. Fails with what OpenRouter said when none did, or when no key is
 * set, naming where to make one.
 */
export async function chat(env: AppEnv, messages: readonly { role: "system" | "user" | "assistant"; content: string }[], opts: { model?: string | null; maxTokens?: number; origin?: string; tries?: number } = {}): Promise<Said> {
  const key = env.OPENROUTER_API_KEY;
  if (!key) fail(400, `Set an OpenRouter key in Backstage (free to make at ${KEYS_PAGE}) to write with OpenRouter's free models.`);
  // Each model tried is a fetch; a caller asking several writers at once (a comparison) keeps fewer, the free router still last.
  const all = order(await freeModels(env), opts.model ?? env.OPENROUTER_MODEL);
  const tries = opts.tries && all.length > opts.tries ? [...all.slice(0, Math.max(1, opts.tries - 1)), FREE_ROUTER] : all;
  const said: string[] = [];
  for (const model of tries) {
    const r = await fetch(`${API}/chat/completions`, {
      method: "POST",
      headers: {
        authorization: `Bearer ${key}`,
        "content-type": "application/json",
        ...(opts.origin ? { "http-referer": opts.origin } : {}),
        "x-openrouter-title": "djmanzo Backstage",
        "x-title": "djmanzo Backstage",
      },
      body: JSON.stringify({ model, messages, max_tokens: opts.maxTokens ?? 1600 }),
    }).catch(() => null);
    if (!r) {
      said.push(`${model}: unreachable`);
      continue;
    }
    const body = (await r.json().catch(() => null)) as { model?: string; error?: { message?: string; code?: number }; choices?: { message?: { content?: string | null } }[] } | null;
    const text = String(body?.choices?.[0]?.message?.content ?? "").trim();
    if (r.ok && text) return { text, model: body?.model ?? model };
    said.push(`${model}: ${body?.error?.message ?? (r.ok ? "an empty answer" : `HTTP ${r.status}`)}`);
    // A wrong key, no credit or a refusal is the same for every model: say it now.
    if (r.status === 401 || r.status === 402 || r.status === 403) fail(r.status === 401 ? 400 : r.status, `OpenRouter said: ${body?.error?.message ?? r.status}. ${r.status === 401 ? `Check the key, or make a new one at ${KEYS_PAGE}.` : ""}`.trim());
    if (r.ok || PASS_OVER.has(r.status)) continue;
    // A model OpenRouter no longer has, or a request it will not take for that model: the next may.
    if (r.status === 400 || r.status === 404) continue;
    break;
  }
  fail(502, `No free model answered just now (${said.slice(0, 4).join("; ")}). Free models are rate-limited; try again in a minute, or pick another model.`);
}

/** Whether the key works, and today's free allowance as OpenRouter counts it. */
export async function keyState(env: AppEnv): Promise<{ set: boolean; ok?: boolean; remaining?: number | null; limit?: number | null; said?: string }> {
  const key = env.OPENROUTER_API_KEY;
  if (!key) return { set: false };
  const r = await fetch(`${API}/key`, { headers: { authorization: `Bearer ${key}` } }).catch(() => null);
  if (!r) return { set: true, said: "OpenRouter could not be reached." };
  const body = (await r.json().catch(() => null)) as { data?: { free_model_daily_requests?: { remaining?: number; limit?: number } } ; error?: { message?: string } } | null;
  if (!r.ok) return { set: true, ok: false, said: body?.error?.message ?? `OpenRouter answered ${r.status}.` };
  const daily = body?.data?.free_model_daily_requests;
  return { set: true, ok: true, remaining: daily?.remaining ?? null, limit: daily?.limit ?? null };
}
