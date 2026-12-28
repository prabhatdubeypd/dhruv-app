/* Which microphone to listen with. "Stereo Mix" and its cousins record the computer's own sound, not the person, so they are never used while a real one exists. */
const FAKE = /stereo ?mix|what u hear|wave ?out|loopback|monitor of/i;
/** The id to ask for: "" means Windows' own choice, which is right unless that is a fake one. */
const dead = new Set();
/** A microphone that only gives silence is passed over, until something is plugged in or out. */
export const passOver = (label) => dead.add(label); export const forgive = () => dead.clear();
/* The microphone and speaker the person chose in Settings, kept on this laptop. Nothing chosen means automatic. */
const box = () => { try { return globalThis.window?.localStorage; } catch { return null; } };
export const chosen = (kind) => { try { return JSON.parse(box()?.getItem(`use-${kind}`)); } catch { return null; } };
export const choose = (kind, d) => { try { d ? box()?.setItem(`use-${kind}`, JSON.stringify({ id: d.deviceId, label: d.label })) : box()?.removeItem(`use-${kind}`); } catch { /* only for now, then */ } };
const plain = (d) => !["default", "communications"].includes(d.deviceId) && d.label;
/** The devices a person can choose from. */
export const devices = (all, kind) => all.filter((d) => d.kind === kind && plain(d) && !(kind === "audioinput" && FAKE.test(d.label)));
/** The chosen one if it is connected now, else nothing: automatic takes over until it is back. */
export const findChosen = (all, kind, want = chosen(kind)) => { const l = devices(all, kind); return want ? l.find((d) => d.deviceId === want.id) || l.find((d) => d.label === want.label) || null : null; };
export const pickMic = (all, want = chosen("audioinput")) => {
  const mine = findChosen(all, "audioinput", want); if (mine) return mine.deviceId;
  const ins = all.filter((d) => d.kind === "audioinput"), def = ins.find((d) => d.deviceId === "default") || ins[0];
  const bad = (l) => FAKE.test(l) || dead.has(l.replace(/^(?:Default|Communications) - /, ""));
  if (!def || !bad(def.label)) return "";
  const real = ins.filter((d) => !["default", "communications"].includes(d.deviceId) && d.label && !bad(d.label));
  return (real.find((d) => /microphone|mic\b|headset/i.test(d.label)) || real[0])?.deviceId || "";
};
/** What we would be listening with now, to notice when earphones come or go. */
export const micNow = (all, want) => { const id = pickMic(all, want), d = all.find((x) => x.kind === "audioinput" && x.deviceId === (id || "default")); return d ? `${d.groupId}|${d.label}` : ""; };
/** Sends his voice to the chosen speaker, or to the one Windows uses. */
export async function useSpeaker(c, md = navigator.mediaDevices, want = chosen("audiooutput")) {
  if (!c?.setSinkId) return; const id = findChosen(await md.enumerateDevices().catch(() => []), "audiooutput", want)?.deviceId || "";
  if ((c.sinkId || "") !== id) await c.setSinkId(id).catch(() => id && c.setSinkId("").catch(() => {}));
}
const WANT = { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 };
export async function openMic(md = navigator.mediaDevices) {
  const list = () => md.enumerateDevices().catch(() => []), get = (id) => md.getUserMedia({ audio: id ? { ...WANT, deviceId: { exact: id } } : WANT });
  let id = pickMic(await list()), stream = await get(id).catch((e) => { if (id) return get(""); throw e; });
  const all = await list(), again = pickMic(all); // Names can be hidden until the microphone is allowed, so look once more.
  if (!id && again) { const s = await get(again).catch(() => null); if (s) { stream.getTracks().forEach((t) => t.stop()); stream = s; } }
  return { stream, now: micNow(all) };
}
/** Keeps exactly one microphone open. Several parts of the page may ask for it at the same moment, and two at once would shuffle their sound together. */
export function oneMic(open, close) {
  let now = null, busy = null, want = false, turn = 0;
  return {
    get now() { return now; },
    on() { want = true; if (now || busy) return busy; busy = (async () => { try { for (let t; want && !now;) { t = turn; const m = await open(); if (want && t === turn) now = m; else close(m); } } finally { busy = null; } })(); return busy; }, // Turned off and on while opening: that one may be the old device, so open again.
    off() { want = false; turn++; const m = now; now = null; if (m) close(m); },
  };
}
