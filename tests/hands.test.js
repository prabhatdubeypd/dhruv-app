import test from "node:test"; import assert from "node:assert/strict"; import { handPlay } from "../web/src/hands.js";
/** One hand's points: where it is as he sees himself in a mirror, how near, and whether thumb and finger touch. */
const hand = (x = 0.5, y = 0.5, o = {}) => { const size = o.size || 0.2, m = 1 - x, up = o.lying ? 0 : 1, p = Array.from({ length: 21 }, () => ({ x: m, y })); p[9] = { x: m, y }; p[0] = up ? { x: m, y: y + size / 0.75 } : { x: m + size, y }; const w = o.pinch ? 0.02 : size * 1.2; p[4] = { x: m - w / 2, y }; p[8] = { x: m + w / 2, y }; return p; };
const none = [[], []], F = "Closed_Fist", P = "Open_Palm";
function play(steps, start = {}) { const read = handPlay(), got = [], s = { up: false, asking: false, zoom: 1, ...start }; let t = 1000; for (const [ms, what, extra] of steps) { Object.assign(s, extra); for (const e = t + ms, a = t; t < e; t += s.up ? 50 : 80) { const [h, g] = typeof what === "function" ? what((t - a) / ms) : what, o = read(h, g, t, s.zoom, s); if (o.sign) { got.push(o.sign); if (o.sign === "wake") s.up = true; if (o.sign === "sleep") s.up = false; } s.last = o; } } return { got, s }; }
const one = (sign, o) => [[hand(0.5, 0.5, o)], [sign]];
test("a fist that opens wakes him, and an open hand that closes sends him away", () => {
  assert.deepEqual(play([[600, one(F)], [600, one(P)]]).got, ["wake"]);
  assert.deepEqual(play([[600, one(F)], [1500, one(P)], [600, one(F)], [600, one(P)]]).got, ["wake"]); // The hand has not left yet: nothing more happens.
  assert.deepEqual(play([[600, one(F)], [600, one(P)], [700, none], [450, one(P)], [900, one(F)]]).got, ["wake", "sleep"]);
  assert.deepEqual(play([[450, one(P)], [900, one(F)], [600, one(P)]], { up: true }).got, ["sleep"]); // Letting the fist go does not call him back.
  assert.deepEqual(play([[450, one(P)], [900, one(F)], [700, none], [500, one(F)], [500, one(P)]], { up: true }).got, ["sleep", "wake"]);
});
test("nothing else wakes him", () => {
  const wave = (k) => [[hand(0.5 + 0.2 * Math.sin(k * 20))], [P]], no = [[[3000, one(P)]], [[3000, one(F)]], [[3000, wave]], [[2000, one("Thumb_Up")]], [[700, one(F)], [2000, one("")], [700, one(P)]], [[600, one(F, { size: 0.08 })], [600, one(P, { size: 0.08 })]], [[600, one(F, { lying: true })], [600, one(P, { lying: true })]], [[160, one(F)], [160, one(P)], [160, one(F)], [160, one(P)]], [[900, [[hand(0.3), hand(0.7)], [F, F]]], [900, [[hand(0.3), hand(0.7)], [P, P]]]]];
  for (const s of no) assert.deepEqual(play(s).got, [], JSON.stringify(s.map((x) => x[0])));
});
test("a lost or misread picture in between does not break a sign", () => {
  const odd = (sign) => (k) => (Math.round(k * 12) % 6 === 3 ? none : one(sign)); assert.deepEqual(play([[800, odd(F)], [800, odd(P)]]).got, ["wake"]);
  const read = handPlay(), got = []; for (let i = 0; i < 40; i++) { const o = read(...one(i % 7 === 5 ? "Victory" : "Thumb_Up"), 1000 + i * 50, 1, { up: true, asking: true }); if (o.sign) got.push(o.sign); } assert.equal(got.includes("shape"), false);
});
test("swipes, volume, dance, screenshot, and yes or no", () => {
  const go = (a, b) => (k) => [[hand(a + (b - a) * k)], [P]], up = { up: true };
  assert.deepEqual(play([[250, one("")], [350, go(0.2, 0.8)], [500, none]], up).got, ["next"]); assert.deepEqual(play([[250, one("")], [350, go(0.8, 0.2)], [500, none]], up).got, ["previous"]);
  // As measured on a real hand: blurred, without a sign, missing for half a second, and then brought back.
  const blur = [[300, one("")], [100, [[hand(0.19)], [""]]], [500, none], [900, [[hand(0.9, 0.6)], [""]]], [350, go(0.9, 0.3)], [900, none]]; assert.deepEqual(play([[200, [[hand(0.18)], [""]]], ...blur.slice(1)], up).got, ["next"]);
  assert.deepEqual(play([[200, [[hand(0.9)], [""]]], [800, (k) => [[hand(0.9 - 0.7 * k, 0.4 + 0.15 * k)], [""]]], [700, none], [200, [[hand(0.9)], [""]]], [800, (k) => [[hand(0.9 - 0.7 * k)], [""]]], [700, none]], up).got, ["previous", "previous"]);
  assert.deepEqual(play([[250, one(P)], [400, (k) => [[hand(0.5, 0.3 + 0.5 * k)], [P]]], [600, none]], up).got, []); // A hand that is lowered.
  const loud = play([[2200, one("Thumb_Up")]], up).got; assert.ok(loud.length >= 3 && loud.every((x) => x === "up"), String(loud)); assert.deepEqual(play([[2200, one("Thumb_Up")]], { up: true, asking: true }).got, ["yes"]); assert.deepEqual(play([[900, one("Thumb_Down")]], { up: true, asking: true }).got, ["no"]);
  assert.deepEqual(play([[900, one("Thumb_Up")], [900, one("Thumb_Up"), { asking: true }]], up).got.filter((x) => x === "yes"), []); // A question that appears while the thumb is up for the volume is not answered.
  assert.deepEqual(play([[1500, one("ILoveYou")]], up).got, ["dance"]); assert.deepEqual(play([[1500, [[hand(0.3), hand(0.7)], ["Victory", "Victory"]]]], up).got, ["photo"]); assert.deepEqual(play([[1500, one("Victory")]], up).got, ["shape"]);
});
test("both hands zoom, a pinch turns, and shaking hands stay calm", () => {
  const z = play([[400, [[hand(0.4), hand(0.6)], ["", ""]]], [600, [[hand(0.2), hand(0.8)], ["", ""]]]], { up: true }).s.last; assert.ok(z.zoom > 2.4 && z.zoom < 3.3, String(z.zoom));
  const read = handPlay(); let raw = 0, calm = 0, was = null; for (let i = 0; i < 60; i++) { const j = 0.006 * (i % 2 ? 1 : -1), o = read([hand(0.5 + j, 0.5, { pinch: true })], [""], 1000 + i * 50, 1, { up: true }); if (was != null) raw += Math.abs(j - was) * 5; was = j; if (o.turn) calm += Math.abs(o.turn[0]); } assert.ok(calm < raw * 0.6, `${calm} ${raw}`);
  assert.equal(play([[1500, one(F, { pinch: true })]], { up: true }).s.last.busy, false); // A fist is not a pinch.
});
test("with only the wake sign turned on, no other sign does anything", () => { const s = { up: true, play: false }; assert.deepEqual(play([[2000, one("Thumb_Up")], [900, one("Victory")], [600, none], [500, one(F)], [450, one(P)], [900, one(F)]], s).got, ["sleep"]); });
test("on a busy laptop, with only a few pictures a second, the wake sign still works and nothing else wakes him", () => {
  const slow = (gap, steps) => { const read = handPlay(), got = []; let t = 1000; for (const [ms, what] of steps) for (const e = t + ms; t < e; t += gap) { const o = read(...what, t, 1, { up: false }); if (o.sign) got.push(o.sign); } return got; };
  for (const gap of [180, 250, 350, 450]) {
    assert.deepEqual(slow(gap, [[1000, one(F)], [1000, one(P)]]), ["wake"], `${gap}`);
    for (const no of [[[3000, one(P)]], [[3000, one(F)]], [[gap, one(F)], [2000, one(P)]], [[1000, one(F)], [gap, one(P)], [2000, one("")]], [[1000, one(F)], [2500, one("")], [1000, one(P)]], [[2000, one("Thumb_Up")], [1000, one(P)]]]) assert.deepEqual(slow(gap, no), [], `${gap} ${JSON.stringify(no.map((x) => x[0]))}`);
  }
});
/* A drawn hand: which fingers are up (thumb, index, middle, ring, little), as the camera would see it. */
import { fingers } from "../web/src/hands.js"; import { shapeOf, learnSign, knownSign } from "../web/src/signs.js";
const draw = (f, { x = 0.5, y = 0.8, k = 0.25, shake = 0 } = {}) => { const j = () => (Math.random() - 0.5) * shake, p = [[0, 0]], T = f[0] === "1" ? [[-0.3, 0.2], [-0.55, 0.4], [-0.8, 0.55], [-1.05, 0.68]] : [[-0.25, 0.25], [-0.35, 0.5], [-0.2, 0.68], [0.02, 0.7]]; p.push(...T); [-0.3, -0.02, 0.22, 0.44].forEach((a, i) => { const b = i === 1 ? 1 : 0.94; p.push([a, b], ...(f[i + 1] === "1" ? [[a * 1.15, b + 0.4], [a * 1.25, b + 0.65], [a * 1.3, b + 0.88]] : [[a, b + 0.25], [a, b - 0.05], [a, b - 0.25]])); }); return p.map(([a, b]) => ({ x: x + a * k + j(), y: y - (b * k) / 0.75 + j() })); };
test("three fingers and the call sign are read from the fingers", () => { assert.equal(fingers(draw("01110")), "Three"); assert.equal(fingers(draw("10001")), "Call"); assert.equal(fingers(draw("01100")), "Victory"); assert.deepEqual(play([[1500, one("Three")]], { up: true }).got, ["pause"]); assert.deepEqual(play([[1500, one("Call")]], { up: true }).got, ["screens"]); });
test("a taught sign is known again, near or far, and no other hand is taken for it", () => {
  const looks = (f) => Array.from({ length: 30 }, (_, i) => shapeOf(draw(f, { k: 0.2 + i * 0.004, shake: 0.008 }))), mine = [{ name: "open YouTube", ...learnSign(looks("01001")) }, { name: "Three", as: "Three", ...learnSign(looks("01110")) }]; assert.ok(mine.every((x) => x.looks));
  for (let i = 0; i < 40; i++) { assert.equal(knownSign(draw("01001", { k: 0.14 + i * 0.005, x: 0.3 + i * 0.01, shake: 0.008 }), mine), "my:open YouTube"); assert.equal(knownSign(draw("01110", { shake: 0.008 }), mine), "Three"); for (const no of ["00000", "11111", "01100", "01000", "10001", "11001"]) assert.equal(knownSign(draw(no, { shake: 0.008 }), mine), "", no); }
  assert.equal(learnSign([...looks("01001").slice(0, 15), ...looks("11111").slice(0, 15)]), null); assert.equal(learnSign(looks("01001").slice(0, 5)), null);
  assert.deepEqual(play([[1500, one("my:open YouTube")]], { up: true }).got, ["my:open YouTube"]); assert.deepEqual(play([[1500, one("my:open YouTube")]], { up: true, play: false }).got, []);
});
test("the hand is a pointer for his screens, and a pinch holds", () => { const o = play([[600, [[hand(0.3, 0.4, { pinch: true })], [""]]]], { up: true }).s.last; assert.ok(Math.abs(o.at.x - 0.3) < 0.02 && o.pinch); assert.equal(play([[600, one("")]], { up: true }).s.last.pinch, false); assert.equal(play([[600, one("")]], { up: false }).s.last.at, undefined); });
