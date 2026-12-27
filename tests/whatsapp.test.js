import test from "node:test"; import assert from "node:assert/strict";
import { lookFor, choose, titleOf } from "../server/skills/whatsapp.js"; import { commands } from "../server/intents.js";
test("the name is taken out of a chat row", () => { assert.equal(titleOf("Mummy ❤️ Wednesday"), "Mummy ❤️"); assert.equal(titleOf("Rahul 9:41 pm"), "Rahul"); assert.equal(titleOf("Team 12/12/2026"), "Team"); assert.equal(titleOf("Sunday Club"), "Sunday Club"); });
test("Mummy with a red heart is found however it is said", () => {
  const l = ["Mummy ❤️", "Dr. Yashi Dwivedi", "Sunny", "Tommy"];
  for (const s of ["Mummy", "mummy with red heart", "Mummy with a red heart emoji", "my mom", "मम्मी", "मम्मी जी", "Mummy ❤️"]) assert.equal(choose(lookFor(s), l).hit, "Mummy ❤️", s);
  assert.equal(choose(lookFor("Rohan"), l).hit, undefined);
  assert.deepEqual(choose(lookFor("Rahul"), ["Rahul", "Rahul 🔥"]).many, ["Rahul", "Rahul 🔥"]); assert.equal(choose(lookFor("rahul sharma"), ["Rahul Sharma", "Rahul Verma"]).hit, "Rahul Sharma");
  assert.equal(choose(lookFor("mummy with red heart"), ["Mummy", "Mummy ❤️"]).hit, "Mummy ❤️");
});
test("calls are understood", () => {
  for (const [s, to, video] of [["call Mummy with red heart", "Mummy with red heart"], ["open WhatsApp and call Mummy", "Mummy"], ["open and call Mummy with red heart", "Mummy with red heart"], ["find Mummy and call her", "Mummy"], ["मम्मी को कॉल करो", "मम्मी"], ["video call Rahul", "Rahul", true], ["mummy ko phone lagao", "mummy"]]) { const c = commands(s); assert.equal(c?.length, 1, s); assert.equal(c[0].tool, "whatsapp_call", s); assert.equal(c[0].args.to, to, s); if (video) assert.equal(c[0].args.video, true); }
  const m = commands("open WhatsApp and message Rahul that I'm late!")[0]; assert.equal(m.tool, "whatsapp_send"); assert.equal(m.args.text, "I'm late!");
});
test("Priya means Priya Own before Priyanka, and the first one is understood", async () => {
  const { picked } = await import("../server/intents.js"), l = ["Priya Own 🫡", "Priyanka", "Priyanka Choka", "Priyanshu Singh Medna"];
  assert.equal(choose(lookFor("Priya"), l).hit, "Priya Own 🫡"); assert.equal(choose(lookFor("प्रिया"), l).hit, "Priya Own 🫡");
  for (const t of ["the first one", "First one.", "pehla wala", "पहला वाला", "You are the first one."]) assert.equal(picked(t, l), l[0], t);
  assert.equal(picked("Priyanka Choka", l), l[2]); assert.equal(picked("second one", l), l[1]); assert.equal(picked("what is the weather in Delhi today", l), null);
  for (const t of ["Open WhatsApp and search Priya on.", "search Priya in WhatsApp"]) assert.deepEqual(commands(t).map((c) => [c.tool, c.args.to]), [["whatsapp_open", "Priya"]], t);
  for (const t of ["open WhatsApp and call Priya", "Open WhatsApp and call Priya on.", "call Priya"]) assert.deepEqual(commands(t).map((c) => [c.tool, c.args.to]), [["whatsapp_call", "Priya"]], t);
});
test("words nobody said are dropped", async () => { const { phantom } = await import("../server/intents.js"); for (const t of ["Thank you for watching.", "Subtitles by the Amara.org community", "Please subscribe to my channel"]) assert.ok(phantom(t), t); for (const t of ["Thank you", "Open WhatsApp", "show subtitles", "I was watching a movie"]) assert.ok(!phantom(t), t); });
