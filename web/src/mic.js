/* Which microphone to listen with. "Stereo Mix" and its cousins record the computer's own sound, not the person, so they are never used while a real one exists. */
const FAKE = /stereo ?mix|what u hear|wave ?out|loopback|monitor of/i;
/** The id to ask for: "" means Windows' own choice, which is right unless that is a fake one. */
const dead = new Set();
/** A microphone that only gives silence is passed over, until something is plugged in or out. */
export const passOver = (label) => dead.add(label); export const forgive = () => dead.clear();
export const pickMic = (all) => {
  const ins = all.filter((d) => d.kind === "audioinput"), def = ins.find((d) => d.deviceId === "default") || ins[0];
  const bad = (l) => FAKE.test(l) || dead.has(l.replace(/^(?:Default|Communications) - /, ""));
  if (!def || !bad(def.label)) return "";
  const real = ins.filter((d) => !["default", "communications"].includes(d.deviceId) && d.label && !bad(d.label));
  return (real.find((d) => /microphone|mic\b|headset/i.test(d.label)) || real[0])?.deviceId || "";
};
/** What we would be listening with now, to notice when earphones come or go. */
export const micNow = (all) => { const id = pickMic(all), d = all.find((x) => x.kind === "audioinput" && x.deviceId === (id || "default")); return d ? `${d.groupId}|${d.label}` : ""; };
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
  let now = null, busy = null, want = false;
  return {
    get now() { return now; },
    on() { want = true; if (now || busy) return busy; busy = (async () => { try { const m = await open(); if (want) now = m; else close(m); } finally { busy = null; } })(); return busy; },
    off() { want = false; const m = now; now = null; if (m) close(m); },
  };
}
