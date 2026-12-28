/* The online brains a person can choose, each with its own key. Claude and ChatGPT speak their own format here, because only that gives them tools, thinking and the discount for repeated words. Everything else speaks the common chat format. */
import { renameSync } from "node:fs";
import { settings, setSetting } from "./store.js";
import { getSecret, hasSecret, setSecret, secretFile } from "./secrets.js";

/* Models: name, then dollars per million tokens: in, out, read again, first saved. Checked on 28 December 2026. */
export const THINKERS = {
  claude: { name: "Claude", key: "claudeKey", url: "https://api.anthropic.com/v1", how: "claude", small: "claude-haiku-5-5", models: { "claude-opus-5-6": ["Opus 5.6", 4, 20, 0.2, 5], "claude-sonnet-5-6": ["Sonnet 5.6", 2, 10, 0.1, 2.5], "claude-haiku-5-5": ["Haiku 5.5", 0.1, 0.5, 0.01, 0.125] } },
  openai: { name: "ChatGPT", key: "openaiKey", url: "https://api.openai.com/v1", how: "openai", small: "gpt-6-luna", models: { "gpt-6.3-astra": ["GPT-6.3 Astra", 8, 40, 0.4, 10], "gpt-6.2-sol": ["GPT-6.2 Sol", 2, 10, 0.1, 2.5], "gpt-6-luna": ["GPT-6 Luna", 0.1, 0.5, 0.01, 0.125] } },
  gemini: { name: "Gemini", key: "geminiKey", url: "https://generativelanguage.googleapis.com/v1beta/openai", how: "chat", small: "gemini-3.5-flash-lite", models: { "gemini-4-carbon": ["Carbon", 4, 20, 4, 5], "gemini-helium": ["Helium", 1.5, 7.5, 1.5, 1.875], "gemini-3.5-flash-lite": ["3.5 Flash-Lite", 0.3, 2.5, 0.3, 0.3] } },
};
export const GROQ = { url: "https://api.groq.com/openai/v1", model: "openai/gpt-oss-120b" };

/** The brain connected in the first box: Groq, for nearly everybody. */
export const basic = () => { const s = settings(); return s.onlineUrl && s.onlineModel && hasSecret("onlineKey") ? { id: "", name: s.onlineUrl.includes("groq") ? "Groq" : "The online AI", key: "onlineKey", url: s.onlineUrl, how: "chat", model: s.onlineModel, small: s.onlineUrl.includes("groq") ? "openai/gpt-oss-20b" : s.onlineModel, groq: s.onlineUrl.includes("api.groq.com") } : null; };
/** Which brain does this piece of work: "talk" for a quick question, "job" for long jobs, writing and the screen. */
export function brainFor(work = "job") {
  const s = settings(), t = THINKERS[s.thinker];
  if (!t || !hasSecret(t.key)) return basic();
  if (work === "talk" && s.thinkFor === "jobs") { const b = basic(); if (b) return b; }
  return { ...t, id: s.thinker, model: t.models[s.thinkerModel] ? s.thinkerModel : Object.keys(t.models)[0], groq: false };
}
/** What one answer cost, when the list above knows the model. `u`: fresh, saved, again, out. */
export function priced(model, u) { const p = Object.values(THINKERS).map((t) => t.models[model]).find(Boolean) || [0, 10, 50, 10, 12.5]; return (u.fresh * p[1] + u.out * p[2] + u.again * p[3] + u.saved * p[4]) / 1e6; }

/** People who had put Claude or Gemini in the first box keep it, in its new place. */
export function moveOld() {
  const s = settings(), id = s.onlineUrl.includes("anthropic") ? "claude" : s.onlineUrl.includes("googleapis") ? "gemini" : ""; if (!id) return;
  if (hasSecret("onlineKey") && !hasSecret(THINKERS[id].key)) renameSync(secretFile("onlineKey"), secretFile(THINKERS[id].key));
  setSetting("thinker", id); setSetting("thinkerModel", s.onlineModel); setSetting("onlineUrl", ""); setSetting("onlineModel", "");
}
/** Keeps a key, and asks the company whether it works. Listing the models costs nothing. */
export async function keepKey(name, value) {
  const t = Object.values(THINKERS).find((x) => x.key === name); await setSecret(name, value.trim());
  if (name === "onlineKey" && value && !settings().onlineUrl) { setSetting("onlineUrl", GROQ.url); setSetting("onlineModel", GROQ.model); }
  if (value && name === "openrouterKey") try { const r = await fetch("https://openrouter.ai/api/v1/key", { headers: { authorization: `Bearer ${value.trim()}` }, signal: AbortSignal.timeout(9000) }); if (r.status === 401 || r.status === 403) return { ok: false, text: "OpenRouter doesn't accept that key. Copy it again, the whole of it." }; const f = r.ok && (await r.json()).data?.free_model_daily_requests; return { ok: true, text: `OpenRouter is connected.${f?.limit ? ` ${f.remaining} free questions left today.` : ""}` }; } catch { return { ok: true, text: "Saved. I couldn't reach OpenRouter to check it." }; }
  if (!value || (!t && name !== "onlineKey")) return null;
  const url = t?.url || settings().onlineUrl, who = t?.name || "Groq", k = value.trim();
  try { const r = await fetch(`${url}/models`, { headers: t?.how === "claude" ? { "x-api-key": k, "anthropic-version": VERSION } : { authorization: `Bearer ${k}` }, signal: AbortSignal.timeout(9000) }); return r.ok ? { ok: true, text: `${who} is connected.` } : r.status === 401 || r.status === 403 || r.status === 400 ? { ok: false, text: `${who} doesn't accept that key. Copy it again, the whole of it.` } : { ok: true, text: `The key is saved. ${who} didn't answer just now.` }; } catch { return { ok: true, text: `The key is saved. I couldn't reach ${who} to check it.` }; }
}

const VERSION = "2026-10-21";
const textOf = (c) => (typeof c === "string" ? c : (c || []).filter((x) => x.type === "text").map((x) => x.text).join("\n"));
const json = (t) => { try { return JSON.parse(t || "{}"); } catch { return {}; } };

function forClaude(to, b) {
  const messages = [], add = (role, content) => { const l = messages.at(-1); if (!content.length) return; if (l?.role === role) l.content.push(...content); else messages.push({ role, content: [...content] }); };
  for (const m of b.messages) {
    if (m.role === "system") continue;
    if (m.role === "tool") add("user", [{ type: "tool_result", tool_use_id: m.tool_call_id, content: m.content || "Done." }]);
    else if (m.role === "assistant") add("assistant", m.raw?.how === "claude" ? m.raw.items : [...(m.content ? [{ type: "text", text: m.content }] : []), ...(m.tool_calls || []).map((c) => ({ type: "tool_use", id: c.id, name: c.function.name, input: json(c.function.arguments) }))]);
    else add("user", (typeof m.content === "string" ? [{ type: "text", text: m.content }] : m.content).map((x) => { if (x.type !== "image_url") return { type: "text", text: x.text }; const [, kind, data] = x.image_url.url.match(/^data:([^;]+);base64,(.*)$/s); return { type: "image", source: { type: "base64", media_type: kind, data } }; }).filter((x) => x.type !== "text" || x.text));
  }
  while (messages[0]?.role === "assistant") messages.shift(); // A talk has to begin with the user.
  return { url: `${to.url}/messages`, headers: (k) => ({ "x-api-key": k, "anthropic-version": VERSION }), body: { model: to.model, max_tokens: b.max, ...(b.keep ? { cache_control: { type: "ephemeral" } } : {}), system: b.messages.filter((m) => m.role === "system").map((m) => m.content).join("\n"), messages, output_config: { effort: b.effort || "low" }, ...(b.tools ? { tools: b.tools.map(({ function: f }) => ({ name: f.name, description: f.description, input_schema: f.parameters })), tool_choice: { type: b.choice || "auto" } } : {}), ...(b.onText ? { stream: true } : {}) } };
}
function fromClaude(j) {
  const u = j.usage || {}, items = j.content || [], no = j.stop_reason === "refusal";
  return { message: { role: "assistant", content: no ? "I can't help with that one." : items.filter((x) => x.type === "text").map((x) => x.text).join(""), tool_calls: no ? [] : items.filter((x) => x.type === "tool_use").map((x) => ({ id: x.id, type: "function", function: { name: x.name, arguments: JSON.stringify(x.input || {}) } })), raw: { how: "claude", items } }, cut: j.stop_reason === "max_tokens", used: { fresh: u.input_tokens || 0, saved: u.cache_creation_input_tokens || 0, again: u.cache_read_input_tokens || 0, out: u.output_tokens || 0 } };
}
function forOpenai(to, b) {
  const input = [];
  for (const m of b.messages) {
    if (m.role === "system") continue;
    if (m.role === "tool") input.push({ type: "function_call_output", call_id: m.tool_call_id, output: m.content || "Done." });
    else if (m.role === "assistant") { if (m.raw?.how === "openai") input.push(...m.raw.items); else { if (m.content) input.push({ role: "assistant", content: m.content }); for (const c of m.tool_calls || []) input.push({ type: "function_call", call_id: c.id, name: c.function.name, arguments: c.function.arguments }); } }
    else input.push({ role: "user", content: typeof m.content === "string" ? m.content : m.content.map((x) => (x.type === "image_url" ? { type: "input_image", image_url: x.image_url.url } : { type: "input_text", text: x.text })) });
  }
  return { url: `${to.url}/responses`, headers: (k) => ({ authorization: `Bearer ${k}` }), body: { model: to.model, store: false, max_output_tokens: b.max, reasoning: { effort: b.effort || "low" }, instructions: b.messages.filter((m) => m.role === "system").map((m) => m.content).join("\n"), input, ...(b.tools ? { tools: b.tools.map(({ function: f }) => ({ type: "function", name: f.name, description: f.description, parameters: f.parameters, strict: false })), tool_choice: b.choice || "auto" } : {}), ...(b.onText ? { stream: true } : {}) } };
}
function fromOpenai(j) {
  const items = j.output || [], u = j.usage || {}, again = u.input_tokens_details?.cached_tokens || 0;
  return { message: { role: "assistant", content: items.filter((x) => x.type === "message").flatMap((x) => x.content || []).map((x) => x.text || x.refusal || "").join(""), tool_calls: items.filter((x) => x.type === "function_call").map((x) => ({ id: x.call_id, type: "function", function: { name: x.name, arguments: x.arguments } })), raw: { how: "openai", items } }, cut: j.status === "incomplete", used: { fresh: 0, saved: Math.max(0, (u.input_tokens || 0) - again), again, out: u.output_tokens || 0 } }; // New words are counted at the price of saving them, to be safe.
}
/** Reads an answer as it is written. Claude's pieces are put back together; ChatGPT sends the whole answer at the end. */
async function stream(r, how, onText) {
  const dec = new TextDecoder(), j = { content: [], usage: {} }; let buf = "", whole = null;
  for await (const c of r.body) {
    buf += dec.decode(c, { stream: true }); const l = buf.split("\n"); buf = l.pop();
    for (const x of l) {
      if (!x.startsWith("data:")) continue; let e; try { e = JSON.parse(x.slice(5)); } catch { continue; }
      if (e.type === "error" || e.type === "response.failed") throw new Error("The online AI stopped halfway");
      if (how === "openai") { if (e.type === "response.output_text.delta") onText(e.delta); if (e.type === "response.completed" || e.type === "response.incomplete") whole = e.response; continue; }
      if (e.type === "message_start") Object.assign(j.usage, e.message.usage);
      else if (e.type === "content_block_start") j.content[e.index] = { ...e.content_block, part: "" };
      else if (e.type === "content_block_delta") { const k = j.content[e.index], d = e.delta; if (d.type === "text_delta") { k.text += d.text; onText(d.text); } else if (d.type === "input_json_delta") k.part += d.partial_json; }
      else if (e.type === "content_block_stop") { const k = j.content[e.index]; if (k.type === "tool_use") k.input = json(k.part); delete k.part; }
      else if (e.type === "message_delta") { j.stop_reason = e.delta.stop_reason; Object.assign(j.usage, e.usage); }
    }
  }
  if (how === "openai" && !whole) throw new Error("The online AI stopped halfway");
  return whole || j;
}
/** One question to Claude or ChatGPT. Gives { message, usd }, or an error that says what is wrong. */
export async function ask(to, b, signal) {
  const q = to.how === "claude" ? forClaude(to, b) : forOpenai(to, b), r = await fetch(q.url, { method: "POST", signal, headers: { "content-type": "application/json", ...q.headers(await getSecret(to.key)) }, body: JSON.stringify(q.body) });
  if (!r.ok) throw trouble(to, r.status, await r.text().catch(() => ""), r.headers.get("retry-after"));
  const live = b.onText && /event-stream/.test(r.headers.get("content-type") || ""), j = live ? await stream(r, to.how, b.onText) : await r.json(), x = to.how === "claude" ? fromClaude(j) : fromOpenai(j);
  if (x.cut && !x.message.content && !x.message.tool_calls.length) throw Object.assign(new Error(`${to.name} thought for too long. Ask it in a simpler way`), { usd: priced(to.model, x.used) });
  return { message: x.message, usd: priced(to.model, x.used) };
}
/** What went wrong, in plain words. */
export function trouble(to, status, body, wait) {
  if (/credit balance|insufficient_quota|billing/i.test(body)) return Object.assign(new Error(`${to.name} has no credit left. Add some on its website`), { broke: true });
  if (status === 401 || status === 403) return Object.assign(new Error("The key isn't accepted"), { key: true });
  if (status === 429 || status === 529 || status === 503) return Object.assign(new Error(`${to.name} is busy or has reached its limit`), { limit: true, wait: +wait || 15 });
  return Object.assign(new Error(`${to.name} answered with error ${status}`), { status });
}
