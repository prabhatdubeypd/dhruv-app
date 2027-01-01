import { knownSign } from "./signs.js";

/* His eyes for your hands. The camera runs only while this is on, and pictures never leave the page: each one is looked at and dropped. */
const far = (a, b) => Math.hypot(a.x - b.x, (a.y - b.y) * 0.75), clamp = (x, a, b) => Math.max(a, Math.min(b, x));
/** The sign, read from the fingers themselves: which are straight and which are folded. Used when the model is not sure. */
export function fingers(p) {
  const w = p[0], size = far(w, p[9]) || 0.01, st = [], cu = []; for (const k of [5, 9, 13, 17]) { const tip = far(p[k + 3], w), mid = far(p[k + 1], w); st.push(tip > mid * 1.12); cu.push(tip < mid * 1.02); }
  const is = (t) => t.split("").every((c, i) => (c === "1" ? st[i] : cu[i])), out = far(p[4], p[17]) > far(p[3], p[17]) * 1.05 && far(p[4], p[5]) > size * 0.45, rise = (p[2].y - p[4].y) * 0.75;
  if (is("1110")) return !out ? "Three" : ""; if (is("0001")) return out ? "Call" : "";
  if (is("1111")) return out ? "Open_Palm" : ""; if (is("1001")) return out ? "ILoveYou" : ""; if (is("1100")) return far(p[8], p[12]) > far(p[5], p[9]) * 1.25 ? "Victory" : ""; if (is("1000")) return !out && p[8].y < p[5].y - size * 0.4 ? "Pointing_Up" : "";
  if (is("0000")) { const top = [5, 6, 9, 10, 13, 17].map((i) => p[i].y); if (rise > size * 0.35 && p[4].y < Math.min(...top)) return "Thumb_Up"; if (rise < -size * 0.35 && p[4].y > Math.max(...top)) return "Thumb_Down"; return far(p[4], p[9]) < size * 0.75 ? "Closed_Fist" : ""; }
  return "";
}
const HOLD = { Victory: "shape", Pointing_Up: "colour", ILoveYou: "dance", Open_Palm: "stop", Thumb_Up: "up", Thumb_Down: "down", Three: "pause", Call: "screens" };
const holds = (s) => HOLD[s] || (s.startsWith("my:") ? s : "");
/** What the hands are doing, from their points. `up`: he is on the screen. `asking`: he waits for a yes or no. `play`: without it, only waking and sleeping count.
    Asleep, only one thing counts: a fist that opens. Awake, an open hand that closes sends him away.
    After each of these the hand has to leave the picture first, so lowering it does nothing by accident. */
export function handPlay() {
  let base = null, drag = null, sign = "", seen = "", seenAt = 0, since = 0, fired = "", again = 0, wide = 0, fist = -1e9, dust = false;
  let lastHands = -1e9, count = 0, countAt = 0, wait = false, was = null, open = null, path = [], swiped = -1e9, both = 0, bothDone = false, soft = [], shut = null, swipedTo = 0;
  const clear = () => { base = drag = open = shut = null; sign = seen = fired = ""; wide = both = 0; bothDone = false; soft = []; };
  /* Where one hand is, and whether it holds something, for his screens. */
  return (...a) => { const o = look(...a), h = a[0], on = a[4]?.up !== false && !wait && h.length === 1 && soft[0]; return on ? { ...o, at: { x: soft[0].x, y: soft[0].y }, pinch: !!drag } : o; };
  function look(hands, signs, now, zoom, { up = true, asking = false, play = true } = {}) {
    const out = {}; if (was !== up) { was = up; const w = wait; clear(); path = []; swipedTo = 0; fist = -1e9; if (!up) dust = false; wait = w; }
    // Someone at the back of the room is not talking to him.
    let h = hands.map((p, i) => { const size = far(p[0], p[9]) || 0.01; return { x: 1 - p[9].x, y: p[9].y, size, tall: p[0].y - p[9].y > size * 0.5, pinch: far(p[4], p[8]) / size, s: signs[i] || "" }; }).filter((x) => x.size > 0.07);
    if (!h.length) { if (now - lastHands > 400) { wait = false; clear(); } if (now - lastHands > 600) { swipedTo = 0; path = []; } return { ...out, busy: false, hand: now - lastHands < 1500 }; } // A hand lost for a blink is still there.
    const gap = now - lastHands, slow = gap > 150 && gap < 1000; lastHands = now; out.hand = true; if (wait) return { ...out, busy: false };
    if (h.length !== count) { count = h.length; countAt = now; soft = []; } // Shaky points are evened out: slow moves are smooth, quick ones are not held back.
    h = h.sort((a, b) => a.x - b.x).map((x, i) => { const o = soft[i]; if (!o) return (soft[i] = { ...x }); const k = clamp(Math.hypot(x.x - o.x, x.y - o.y) * 14, 0.35, 1); return (soft[i] = { ...x, x: o.x + (x.x - o.x) * k, y: o.y + (x.y - o.y) * k }); });
    // One odd picture in between does not change a sign.
    const raw = h.length === 1 ? h[0].s : ""; if (raw !== seen) { seen = raw; seenAt = now; } if (raw !== sign && now - seenAt >= 90) { sign = raw; since = seenAt; fired = ""; } const s = sign, held = raw === s ? now - since : 0, one = h[0];

    if (!up) {
      // On a busy laptop he sees only a few pictures a second. Then two in a row that agree are enough.
      const sure = (ms) => held > ms || (slow && held >= gap);
      if (s === "Closed_Fist" && sure(300) && one.size > 0.1 && one.tall) shut = now;
      if (s === "Open_Palm" && sure(200) && one.tall && shut && now - shut < 1300 + (slow ? gap : 0)) { clear(); wait = true; out.sign = "wake"; }
      return { ...out, busy: false };
    }
    if (h.length === 2 && !play) return { ...out, busy: false };
    if (h.length === 2) {
      drag = null; path = []; if (h.every((x) => x.s === "Victory")) { base = null; both ||= now; if (now - both > 550 && !bothDone) { bothDone = true; out.sign = "photo"; } return { ...out, busy: true }; } if (h.some((x) => x.s === "Victory")) { base = null; return { ...out, busy: true }; } both = 0; bothDone = false;
      if (now - countAt < 160) return { ...out, busy: true }; // Hands passing by are not a grip yet.
      const d = Math.max(0.03, Math.hypot(h[0].x - h[1].x, (h[0].y - h[1].y) * 0.75)), mid = { x: (h[0].x + h[1].x) / 2, y: (h[0].y + h[1].y) / 2 }; if (base) out.slide = [(mid.x - base.mid.x) * 1.2, (mid.y - base.mid.y) * 1.2]; else wide = 0; base ??= { d, zoom }; base.mid = mid; wide += (d - wide) * 0.5;
      out.zoom = clamp(base.zoom * (d / base.d), 0.12, 14); out.pull = clamp((wide - 0.55) / 0.25, 0, 1); out.busy = true; return out;
    }
    path.push({ x: one.x, y: one.y, at: now }); while (now - path[0].at > 950) path.shift();
    base = null; wide = both = 0; bothDone = false; if (now - countAt < 160) return { ...out, busy: false };
    // A pinch closes firmly and lets go only when the fingers are well apart, so it does not flicker. A fist is not a pinch.
    if (play && raw !== "Closed_Fist" && s !== "Closed_Fist" && one.pinch < (drag ? 0.6 : 0.4)) { if (drag) out.turn = [(one.x - drag.x) * 5, (one.y - drag.y) * 4]; drag = one; path = []; open = null; return { ...out, busy: true }; }
    drag = null;
    // A swipe crosses a good part of the picture, sideways, in under a second. A fast hand blurs, so its sign is unknown and it may be missing for half of the way.
    const a = path.reduce((m, q) => (Math.abs(one.x - q.x) > Math.abs(one.x - m.x) ? q : m)), dx = one.x - a.x, dy = one.y - a.y, near = path.find((q) => now - q.at < 300), moved = Math.hypot(one.x - near.x, one.y - near.y), way = Math.sign(dx);
    if (play && Math.abs(dx) > 0.4 && Math.abs(dy) < Math.abs(dx) * 0.45 && one.size > 0.1 && s !== "Closed_Fist" && raw !== "Closed_Fist") { path = [path.at(-1)]; if (way === -swipedTo) return { ...out, busy: false }; swiped = now; swipedTo = way; fired = "swipe"; open = null; return { ...out, busy: false, sign: way > 0 ? "next" : "previous" }; } // Bringing the hand back is not a swipe the other way.
    if (moved > 0.12) { since = now; return { ...out, busy: false }; } // Signs count only from a hand that is still.
    if (now - swiped < 700) return { ...out, busy: false };
    if (s === "Open_Palm" && held > 200 && !dust) open = now;
    if (s === "Closed_Fist" && held > 300) { fist = now; if (dust && !fired) { dust = false; fired = out.sign = "whole"; } else if (!fired && !dust && open && held > 450 && since - open < 900) { clear(); wait = true; dust = false; fist = -1e9; out.sign = "sleep"; return { ...out, busy: false }; } }
    if (!play) return { ...out, busy: false };
    if (s === "Open_Palm" && !fired && now - fist < 1100 && !dust) { dust = true; fired = out.sign = "dust"; open = null; }
    if (!fired && held > 600 && holds(s)) { fired = holds(s); if (asking && /^(?:up|down)$/.test(fired)) fired = fired === "up" ? "yes" : "no"; out.sign = fired; again = now + 700; }
    else if (/^(?:up|down)$/.test(fired) && fired === holds(s) && !asking && now > again) { again = now + 450; out.sign = fired; } // Hold the thumb, and it goes on.
    out.busy = false; return out;
  }
}
const signsOf = (r, mine) => (r.landmarks || []).map((p, i) => { const k = knownSign(p, mine); if (k) return k; const g = r.gestures?.[i]?.[0]; return g?.score > 0.55 && g.categoryName !== "None" ? g.categoryName : fingers(p); });
/** After sleep Windows sometimes never answers when asked for the camera. Then he stops waiting, and lets go of a camera that comes too late. */
const inTime = (asked, ms = 15000) => { let late = false, t; asked.then((s) => late && s.getTracks().forEach((x) => x.stop()), () => {}); return Promise.race([asked, new Promise((_, no) => { t = setTimeout(() => { late = true; no(new Error("Windows did not open the camera in time")); }, ms); })]).finally(() => clearTimeout(t)); };
/** `mode()` says whether he is on the screen. While he sleeps he looks only a few times a second. */
export async function watchHands({ onMove, zoom, mode = () => ({}), onRaw, mine = () => [], onLost = () => {}, media = navigator.mediaDevices }) {
  const { GestureRecognizer } = await import("@mediapipe/tasks-vision"), files = { wasmLoaderPath: "/hands/vision_wasm_internal.js", wasmBinaryPath: "/hands/vision_wasm_internal.wasm" };
  // Some graphics chips find no hands and say nothing, so the processor does it.
  const eye = await GestureRecognizer.createFromOptions(files, { baseOptions: { modelAssetPath: "/hands/gesture_recognizer.task", delegate: "CPU" }, runningMode: "VIDEO", numHands: 2 }), stream = await inTime(media.getUserMedia({ video: { width: 640, height: 480, frameRate: 24 } })).catch((e) => { eye.close(); throw e; });
  const v = document.createElement("video"); v.srcObject = stream; v.muted = true; await v.play();
  const read = handPlay(); let on = true, at = -1, t = 0; const stop = () => { if (!on) return; on = false; clearTimeout(t); stream.getTracks().forEach((x) => x.stop()); v.srcObject = null; eye.close(); };
  stream.getVideoTracks()[0]?.addEventListener("ended", () => { if (on) { stop(); onLost(); } });
  const look = () => { if (!on) return; const m = mode(); let hand = false; if (v.currentTime !== at) { at = v.currentTime; const now = performance.now(), r = eye.recognizeForVideo(v, now), s = signsOf(r, mine()), o = read(r.landmarks || [], s, now, zoom(), m); hand = o.hand; onRaw?.(r.landmarks || [], s, now); onMove(o); } t = setTimeout(look, m.up === false && !hand ? 220 : 20); };
  look(); return stop;
}
