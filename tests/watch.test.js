import test from "node:test"; import assert from "node:assert/strict"; import { makeWatch } from "../app/watch.js";
const make = () => { const got = [], w = makeWatch({ reload: () => got.push("reload"), restart: () => got.push("restart"), unlock: () => got.push("unlock") }); let t = 1e6; return { got, w, run: (s, x) => { for (const e = t + s * 1000; t < e; t += 3000) w.tick(t, { line: 1, idle: 0, locked: false, ...x }); }, now: () => t }; };
test("a window that did not wake up is loaded again, and then all of him is started again", () => {
  const a = make(); a.run(30); assert.deepEqual(a.got, []); a.run(12, { line: 0 }); assert.deepEqual(a.got, ["reload"]); assert.equal(a.w.dead(), true); a.run(9, { line: 0 }); assert.deepEqual(a.got, ["reload", "restart"]);
  const b = make(); b.run(9); b.run(9, { line: 0 }); b.run(30); assert.deepEqual(b.got, ["reload"]); assert.equal(b.w.dead(), false);
});
test("nothing happens while he is still starting, while nobody is there, or for a short gap", () => {
  const a = make(); a.run(60, { line: 0 }); a.run(9); a.run(120, { line: 0, idle: 900 }); a.run(120, { line: 0, locked: true }); a.run(3, { line: 0 }); a.run(9); a.run(60, { line: null }); assert.deepEqual(a.got, []); assert.equal(a.w.dead(), false);
});
test("the camera and the ears come back when Windows forgets to say the laptop is awake", () => {
  const a = make(); a.run(9); a.w.closed(true, a.now()); a.run(3, { idle: 5 }); assert.deepEqual(a.got, []); a.run(60, { locked: true }); assert.deepEqual(a.got, []); a.run(9); assert.deepEqual(a.got, ["unlock"]);
  const b = make(); b.run(9); b.w.closed(true, b.now()); b.w.closed(false, b.now()); b.run(30); assert.deepEqual(b.got, []);
});
