/* His eyes for your hands. The camera runs only while this is on, and pictures never leave the page: each one is looked at and dropped. */
const far = (a, b) => Math.hypot(a.x - b.x, (a.y - b.y) * 0.75), clamp = (x, a, b) => Math.max(a, Math.min(b, x));
/** What the hands are doing, from their points. Two hands apart: bigger. One pinched hand: turn him. A fist that opens: dust. A fist again: whole. */
export function handPlay() {
  let base = null, drag = null, sign = "", since = 0, fired = false, wide = 0, fist = -1e9, dust = false;
  return (hands, signs, now, zoom) => {
    const out = {}, h = hands.map((p) => { const size = far(p[0], p[9]) || 0.01; return { x: 1 - p[9].x, y: p[9].y, size, pinch: far(p[4], p[8]) / size < 0.42 }; });
    if (h.length === 2) {
      drag = null; const d = Math.max(0.03, Math.hypot(h[0].x - h[1].x, (h[0].y - h[1].y) * 0.75)); const mid = { x: (h[0].x + h[1].x) / 2, y: (h[0].y + h[1].y) / 2 }; if (base) out.slide = [(mid.x - base.mid.x) * 1.2, (mid.y - base.mid.y) * 1.2]; base ??= { d, zoom }; base.mid = mid; wide += (d - wide) * 0.5;
      out.zoom = clamp(base.zoom * (d / base.d), 0.12, 14); out.pull = clamp((wide - 0.55) / 0.25, 0, 1);
    } else {
      base = null; wide = 0;
      if (h.length === 1 && h[0].pinch) { if (drag) out.turn = [(h[0].x - drag.x) * 5, (h[0].y - drag.y) * 4]; drag = h[0]; } else drag = null;
    }
    // A sign counts after it is held for a moment, once, and only with one hand.
    const s = h.length === 1 && !h[0].pinch ? signs[0] || "" : "";
    if (s !== sign) { sign = s; since = now; fired = false; }
    const held = now - since; if (s === "Closed_Fist" && held > 350) { fist = now; if (dust && !fired) { dust = false; fired = true; out.sign = "whole"; } }
    if (s === "Open_Palm" && !fired && now - fist < 1100 && !dust) { dust = fired = true; out.sign = "dust"; }
    if (!fired && held > 650 && ["Victory", "Pointing_Up"].includes(s)) { fired = true; out.sign = s === "Victory" ? "shape" : "colour"; }
    if (!fired && held > 650 && ["Open_Palm", "Thumb_Up", "Thumb_Down"].includes(s)) { fired = true; out.sign = { Open_Palm: "stop", Thumb_Up: "yes", Thumb_Down: "no" }[s]; }
    out.busy = h.length === 2 || !!drag; return out;
  };
}
export async function watchHands({ onMove, zoom, media = navigator.mediaDevices }) {
  const { GestureRecognizer } = await import("@mediapipe/tasks-vision"), files = { wasmLoaderPath: "/hands/vision_wasm_internal.js", wasmBinaryPath: "/hands/vision_wasm_internal.wasm" };
  // Some graphics chips find no hands and say nothing, so the processor does it.
  const eye = await GestureRecognizer.createFromOptions(files, { baseOptions: { modelAssetPath: "/hands/gesture_recognizer.task", delegate: "CPU" }, runningMode: "VIDEO", numHands: 2 }), stream = await media.getUserMedia({ video: { width: 640, height: 480, frameRate: 24 } }).catch((e) => { eye.close(); throw e; });
  const v = document.createElement("video"); v.srcObject = stream; v.muted = true; await v.play();
  const read = handPlay(); let on = true, at = -1;
  const look = () => { if (!on) return; if (v.currentTime !== at) { at = v.currentTime; const now = performance.now(), r = eye.recognizeForVideo(v, now); onMove(read(r.landmarks || [], (r.gestures || []).map((g) => (g[0]?.score > 0.6 ? g[0].categoryName : "")), now, zoom())); } setTimeout(look, 55); };
  look(); return () => { on = false; stream.getTracks().forEach((t) => t.stop()); eye.close(); };
}
