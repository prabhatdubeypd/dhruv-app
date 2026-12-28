import test, { after } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
process.env.DHRUV_NO_BRAIN = "1"; process.env.DHRUV_DATA = mkdtempSync(join(tmpdir(), "dhruv-"));
const { makeAgent } = await import("../server/agent.js");
const { SKILLS } = await import("../server/skills/index.js");
const { wa } = await import("../server/skills/messages.js"); // Tests never touch the real WhatsApp.
wa.openChat = async (to) => { if (to === "Rahul") return { title: "Rahul 🔥" }; throw new Error(`I can't find ${to} in your WhatsApp`); }; wa.sendIn = wa.callIn = async () => { throw new Error("tests must not send"); };
const store = await import("../server/store.js");
const { psStop } = await import("../server/ps.js");
after(() => { psStop(); store.close(); });

const ran = [];
for (const n of ["power", "whatsapp_send", "set_volume", "OPEN"]) { const s = SKILLS.get(n); s.run = async (a) => { ran.push([n, a]); return { say: `${n} ok` }; }; }
store.run("INSERT INTO contact(name,phone,email) VALUES('Rahul','919999999999','')");
const out = [], a = makeAgent((m) => out.push(m)), said = () => out.filter((m) => m.type === "say").at(-1).text;

const { dice } = await import("../server/manner.js"); dice.roll = () => 0; // Always his plain wording here.
test("risky things wait for a yes", async () => {
  await a.handle("shut down"); assert.equal(ran.length, 0); assert.ok(a.waiting); assert.match(said(), /Shut down the laptop/);
  await a.handle("no"); assert.equal(ran.length, 0); assert.ok(!a.waiting);
  await a.handle("yes"); assert.equal(ran.length, 0, "a late yes does nothing");
});
test("a new command drops the old question", async () => { await a.handle("shut down"); await a.handle("volume 20"); assert.deepEqual(ran.map((r) => r[0]), ["set_volume"]); await a.handle("yes"); assert.equal(ran.length, 1); });
test("a message says who and what before it goes", async () => { ran.length = 0; await a.handle("message Rahul that I'm late"); assert.equal(said(), `Send "I'm late" to Rahul?`); await a.handle("haan"); assert.equal(ran[0][1].who.title, "Rahul 🔥"); });
test("an unknown person is never guessed", async () => { ran.length = 0; await a.handle("message Zubin that hello"); assert.equal(ran.length, 0); assert.match(said(), /can't find Zubin/); });
test("stop cancels a question", async () => { ran.length = 0; await a.handle("shut down"); a.halt(); await a.handle("yes"); assert.equal(ran.length, 0); });
test("memory: remember, use, forget", async () => { await a.handle("remember that Rahul is my brother"); assert.deepEqual(store.recall("who is Rahul").facts, ["Rahul is my brother"]); await a.handle("remember my pin is 4821"); assert.match(said(), /don't keep/); await a.handle("forget Rahul"); await a.handle("yes"); assert.equal(store.recall("Rahul").facts.length, 0); });
test("a reminder fires once", async () => { const { due } = await import("../server/skills/daily.js"); await a.handle("remind me to drink water in 5 minutes"); assert.equal(due().length, 0); assert.equal(due(Date.now() + 3e5 + 1000)[0].text, "drink water"); assert.equal(due(Date.now() + 9e5).length, 0); });
test("he greets by the time of day, by name", async () => {
  const { greeting } = await import("../server/skills/daily.js"), { addFact, run } = await import("../server/store.js"), at = (h) => greeting(new Date(2031, 0, 5, h));
  run("DELETE FROM fact"); assert.equal(at(9), "Good morning. I'm ready when you are."); addFact("My name is Asha Rao");
  assert.match(at(5), /^Good morning, Asha\./); assert.match(at(14), /^Good afternoon, Asha\./); assert.match(at(18), /^Good evening, Asha\./); for (const h of [22, 2]) assert.match(at(h), /^Hello, Asha\. It's late/);
  run("INSERT INTO item(at,kind,text,due) VALUES(?,?,?,?)", 0, "reminder", "x", +new Date(2031, 0, 5, 20)); assert.match(at(9), /1 thing planned today/); run("DELETE FROM item"); run("DELETE FROM fact");
});
