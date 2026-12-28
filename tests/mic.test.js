import test from "node:test"; import assert from "node:assert/strict"; import { pickMic, micNow, openMic, oneMic } from "../web/src/mic.js";
const d = (deviceId, label, groupId = label) => ({ kind: "audioinput", deviceId, label, groupId });
const array = d("a", "Microphone Array (Intel Smart Sound)"), mix = d("s", "Stereo Mix (Realtek(R) Audio)"), buds = d("b", "Headset (Buds)");
test("Stereo Mix is never used while a real microphone exists", () => assert.equal(pickMic([d("default", "Default - Stereo Mix (Realtek(R) Audio)"), mix, array]), "a"));
test("Windows' own choice is kept when it is real", () => assert.equal(pickMic([d("default", "Default - Headset (Buds)"), buds, mix, array]), ""));
test("nothing better, or no names yet, means Windows' choice", () => { assert.equal(pickMic([d("default", "Default - Stereo Mix"), mix]), ""); assert.equal(pickMic([d("default", "")]), ""); assert.equal(pickMic([]), ""); });
test("earphones coming or going are noticed", () => assert.notEqual(micNow([d("default", "Default - Headset (Buds)"), buds, array]), micNow([d("default", "Default - Microphone Array"), array])));
test("names hidden at first: he looks again and lets go of the fake one", async () => {
  let n = 0, stopped = []; const asked = [], all = [d("default", "Default - Stereo Mix"), mix, array];
  const md = { enumerateDevices: async () => (n++ ? all : all.map((x) => ({ ...x, label: "" }))), getUserMedia: async ({ audio }) => { const id = audio.deviceId?.exact || "default"; asked.push(id); return { id, getTracks: () => [{ stop: () => stopped.push(id) }] }; } };
  const { stream } = await openMic(md); assert.equal(stream.id, "a"); assert.deepEqual(asked, ["default", "a"]); assert.deepEqual(stopped, ["default"]);
});
const slow = () => { const log = { open: 0, live: new Set() }; const m = oneMic(async () => { const x = { id: ++log.open }; log.live.add(x); await new Promise((r) => setTimeout(r, 15)); return x; }, (x) => log.live.delete(x)); return { log, m }; };
test("asked twice at the same moment, only one microphone opens", async () => { const { log, m } = slow(); await Promise.all([m.on(), m.on(), m.on()]); await m.on(); assert.equal(log.open, 1); assert.equal(log.live.size, 1); });
test("muted while it was still opening, nothing stays open", async () => { const { log, m } = slow(); const p = m.on(); m.off(); await p; assert.equal(log.live.size, 0); assert.equal(m.now, null); });
test("moving to other earphones closes the old microphone first", async () => { const { log, m } = slow(); await m.on(); const first = m.now; m.off(); await m.on(); assert.equal(log.live.size, 1); assert.ok(!log.live.has(first)); });
test("after a failure he can try again", async () => { let n = 0; const m = oneMic(async () => { if (!n++) throw new Error("busy"); return {}; }, () => {}); await assert.rejects(m.on()); await m.on(); assert.ok(m.now); });
