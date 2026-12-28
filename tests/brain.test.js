import test, { after } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
process.env.DHRUV_NO_BRAIN = "1"; process.env.DHRUV_DATA = mkdtempSync(join(tmpdir(), "dhruv-"));
const store = await import("../server/store.js"), { setSecret } = await import("../server/secrets.js"), { think, cost } = await import("../server/brain.js"), { makeAgent } = await import("../server/agent.js"), { psStop } = await import("../server/ps.js"), { SKILLS } = await import("../server/skills/index.js");
after(() => { psStop(); store.close(); });
const real = fetch; let sent = [], reply;
globalThis.fetch = async (u, o) => { if (String(u).includes("api.anthropic.com")) { sent.push(JSON.parse(o.body)); return new Response(JSON.stringify(reply), { status: 200 }); } return real(u, o); };
const o = { text: "why is the sky blue", memory: { facts: [], old: [] }, recent: [], signal: new AbortController().signal, allowTools: true };
store.setSetting("onlineUrl", "https://api.anthropic.com/v1"); store.setSetting("onlineModel", "claude-haiku-5-5"); await setSecret("onlineKey", "not-a-real-key");
test("price adds up", () => assert.equal(cost("https://api.anthropic.com/v1", "claude-haiku-5-5", 1e6, 1e6), 0.6));
test("he counts what he spends", async () => { reply = { choices: [{ message: { content: "Air scatters blue light." } }], usage: { prompt_tokens: 5000, completion_tokens: 100 } }; const r = await think(o); assert.equal(r.via, "online"); assert.ok(Math.abs(store.spent().usd - 0.00055) < 1e-9); });
test("hidden tools are never offered to an AI", () => { const n = sent[0].tools.map((t) => t.function.name); assert.ok(!n.includes("OPEN")); assert.ok(n.includes("more_tools")); assert.ok(n.length < 30); });
test("private things don't go online", async () => { const n = sent.length; await think({ ...o, private: true, data: "my mail", allowTools: false }).catch(() => {}); assert.equal(sent.length, n); });
test("an AI can't skip the question", async () => { let did = 0; const p = SKILLS.get("power"); p.run = async () => { did++; return { say: "x" }; }; const out = [], a = makeAgent((m) => out.push(m)); reply = { choices: [{ message: { tool_calls: [{ function: { name: "power", arguments: '{"action":"shutdown"}' } }] } }], usage: {} }; await a.handle("I am done with everything for today my friend"); assert.equal(did, 0); assert.ok(a.waiting); });
test("he stops at the limit", async () => { store.addSpend(5); const n = sent.length; await think(o).catch(() => {}); assert.equal(sent.length, n); });
test("the small brain can't claim it did something", async () => { const { honest } = await import("../server/brain.js"); assert.equal(honest("The meeting is on Monday at ten. I will remind you of that."), "The meeting is on Monday at ten."); assert.equal(honest("I've sent the email."), ""); assert.equal(honest("Rahul is your brother."), "Rahul is your brother."); });
test("live facts are never guessed", async () => { store.setSetting("brain", "local"); for (const text of ["how is my phone battery doing", "what is the latest cricket score"]) assert.match((await think({ ...o, text })).say, /can't check|isn't installed/); });
test("the smart brain: quick settings, a second model when busy, and a clear word about a bad key", async (t) => {
  const { hearOnline, wav } = await import("../server/brain.js"), { setSecret } = await import("../server/secrets.js"), real = globalThis.fetch, calls = [];
  t.after(async () => { globalThis.fetch = real; await setSecret("onlineKey", ""); store.setSetting("onlineUrl", ""); store.setSetting("onlineModel", ""); store.setSetting("hearing", "laptop"); });
  store.setSetting("monthlyLimit", 100); store.setSetting("brain", "auto"); store.setSetting("onlineUrl", "https://api.groq.com/openai/v1"); store.setSetting("onlineModel", "openai/gpt-oss-120b"); await setSecret("onlineKey", "test-only");
  globalThis.fetch = async (u, q) => { const b = typeof q.body === "string" ? JSON.parse(q.body) : q.body; calls.push([String(u), b]); if (b.model === "openai/gpt-oss-120b") return new Response("{}", { status: 429 }); if (b.get?.("model") === "whisper-large-v3") return Response.json({ text: " Open Chrome. " }); return Response.json({ choices: [{ message: { content: "Because of **light**." } }], usage: { prompt_tokens: 1000, completion_tokens: 20 } }); };
  const r = await think({ ...o, text: "why is the sky blue", allowTools: true });
  assert.equal(r.say, "Because of light."); assert.deepEqual(calls.map((c) => c[1].model), ["openai/gpt-oss-120b", "openai/gpt-oss-20b"]); assert.equal(calls[0][1].reasoning_effort, "low");
  assert.equal(await hearOnline(new Float32Array(1600)), null); // Off until the user chooses it.
  store.setSetting("hearing", "online"); assert.equal((await hearOnline(new Float32Array(1600))).text, "Open Chrome."); assert.equal(wav(new Float32Array(10)).length, 64);
  // A shaky English guess is checked against Hindi, and the surer one wins.
  const tries = []; globalThis.fetch = async (u, q) => { const l = q.body.get("language"); tries.push(l); return Response.json(l === "hi" ? { text: "मम्मी को कॉल करो", language: "hindi", segments: [{ avg_logprob: -0.2, no_speech_prob: 0.01, compression_ratio: 1 }] } : { text: "Mummy go call caro", language: "english", segments: [{ avg_logprob: -0.9, no_speech_prob: 0.01, compression_ratio: 1 }] }); };
  assert.deepEqual(await hearOnline(new Float32Array(1600)), { text: "मम्मी को कॉल करो", sure: true }); assert.deepEqual(tries, [null, "hi"]);
  // When one hearing model has used its free amount, the other takes over, and then he says so once.
  const { earsTired } = await import("../server/brain.js"), used = []; let dead = ["whisper-large-v3"]; globalThis.fetch = async (u, q) => { const m = q.body.get("model"); used.push(m); return dead.includes(m) ? new Response("{}", { status: 429, headers: { "retry-after": "900" } }) : Response.json({ text: "Open Chrome.", language: "english", segments: [{ avg_logprob: -0.1, no_speech_prob: 0.01, compression_ratio: 1 }] }); };
  assert.equal((await hearOnline(new Float32Array(1600))).text, "Open Chrome."); assert.deepEqual(used, ["whisper-large-v3", "whisper-large-v3-turbo"]); assert.equal(earsTired(), null); dead.push("whisper-large-v3-turbo"); assert.equal(await hearOnline(new Float32Array(1600)), null); assert.match(earsTired(), /free amount for now.*until about \d/); assert.equal(earsTired(), null);
  globalThis.fetch = async () => new Response("{}", { status: 401 }); store.setSetting("brain", "auto");
  assert.match((await think({ ...o, text: "tell me a joke" }).catch((e) => ({ say: e.message }))).say, /key isn't accepted/);
});
test("a full day and a busy minute are told apart", async () => { const { refusal } = await import("../server/brain.js"); assert.deepEqual(refusal("Rate limit reached for model `whisper-large-v3` on requests per day (RPD): Limit 100, Used 100, Requested 1. Please try again in 14m24s.", null), { day: true, secs: 864, all: 100, used: 100 }); assert.deepEqual(refusal("Rate limit reached on requests per minute (RPM): Limit 10, Used 10, Requested 1. Please try again in 5.5s.", "6"), { day: false, secs: 6, all: 10, used: 10 }); assert.equal(refusal("", "30").secs, 30); });
test("Gemini listens only with a yes, only when Groq has run out, and never in laptop-only mode", async (t) => {
  const { hearOnline, earsOnline } = await import("../server/brain.js"), keep = globalThis.fetch, calls = [], w = new Float32Array(1600);
  t.after(async () => { globalThis.fetch = keep; await setSecret("onlineKey", ""); await setSecret("geminiKey", ""); store.setSetting("geminiEars", false); store.setSetting("onlineUrl", ""); store.setSetting("hearing", "laptop"); store.setSetting("brain", "auto"); });
  globalThis.fetch = async (u) => { calls.push(String(u)); return /googleapis/.test(u) ? Response.json({ candidates: [{ content: { parts: [{ text: "मम्मी को WhatsApp पर कॉल करो।" }] } }] }) : new Response("{}", { status: 429, headers: { "retry-after": "900" } }); };
  store.setSetting("brain", "auto"); store.setSetting("hearing", "online"); store.setSetting("onlineUrl", "https://api.groq.com/openai/v1"); await setSecret("onlineKey", "test-only"); await setSecret("geminiKey", "test-only");
  assert.equal(await hearOnline(w), null); assert.ok(!calls.some((u) => /googleapis/.test(u)));
  store.setSetting("geminiEars", true); assert.equal((await hearOnline(w)).text, "मम्मी को WhatsApp पर कॉल करो।"); assert.ok(!calls.some((u) => /test-only/.test(u))); // The key never goes in the address.
  store.setSetting("brain", "local"); calls.length = 0; assert.equal(earsOnline(), false); assert.equal(await hearOnline(w), null); assert.equal(calls.length, 0);
});
