/* How he is doing, in plain words. */
import { hasPart } from "./parts.js";
import { settings } from "./store.js";
import { live } from "./live.js";
import { earsReady, voiceReady } from "./speech.js";
import { localReady, onlineReady, spareReady, spareNames, earsOnline, brainName } from "./brain.js";
import { version } from "./update.js";
export const status = { mic: null, micAt: 0, loud: 0 };
export async function health() {
  const t = Date.now(), net = await fetch("https://www.gstatic.com/generate_204", { signal: AbortSignal.timeout(5000) }).then((r) => r.status === 204, () => false), ms = Date.now() - t, s = settings();
  const low = Object.entries(live.limits).filter(([, x]) => Date.now() - x.at < 24 * 36e5 && x.all && x.left != null).map(([m, x]) => ({ m: m === "whisper-large-v3" ? "exact hearing" : m === "whisper-large-v3-turbo" ? "exact hearing, spare" : m.split("/").pop(), ...x }));
  return [
    { name: "Version", ok: !live.update, text: live.update ? `${version}, and ${live.update.version} is ready` : version },
    { name: "Microphone", ok: status.mic === true && status.loud > 0.0001, text: status.mic !== true ? "off" : status.loud > 0.0001 ? "on, and I hear sound" : "on, but silent" },
    { name: "Hearing", ok: earsReady(), text: !earsReady() ? "still being set up" : earsOnline() ? "exact, with the laptop's as a spare" : "on this laptop" },
    { name: "Voice", ok: voiceReady(), text: voiceReady() ? "ready" : "still being set up" },
    { name: "Internet", ok: net, text: net ? (ms < 800 ? "good" : "slow") : "not working" },
    { name: "Smart brain", ok: onlineReady() || s.brain === "local" || !(s.onlineUrl || s.thinker), text: onlineReady() ? `${brainName().name} is connected` : s.onlineUrl || s.thinker ? "no key" : "not used" },
    { name: "Spare brain", ok: true, text: spareReady() ? `${spareNames()} ${spareNames().includes("then") ? "are" : "is"} ready` : "none" },
    { name: "Laptop brain", ok: true, text: localReady() ? "ready" : "not here yet" },
    { name: "Only your voice", ok: true, text: s.onlyMe ? (hasPart("me") ? "on" : "getting its part") : "off" },
    ...low.map((x) => ({ name: `Free today, ${x.m}`, ok: x.left > 5, text: `${x.left} of ${x.all} left${x.left ? "" : ". A little comes back every 15 minutes"}` })),
  ];
}
