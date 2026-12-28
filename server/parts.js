/* Extra parts that only come down when someone turns their feature on. Each one is checked before it is used. */
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, promises as fs } from "node:fs";
import { join } from "node:path";
import { MODELS } from "./paths.js";
const CDN = "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.5.0/wasm";
const PARTS = {
  hands: [["vision_wasm_internal.js", `${CDN}/vision_wasm_internal.js`, "67b4ad679449712b3711f2979a580f893980e05e6ccec74c89149094387ed8b4"], ["vision_wasm_internal.wasm", `${CDN}/vision_wasm_internal.wasm`, "19a52123f13011bc106556d5c40f5deda922e01220ebb9acca9b2c7292bd0122"], ["gesture_recognizer.task", "https://storage.googleapis.com/mediapipe-models/gesture_recognizer/gesture_recognizer/float16/1/gesture_recognizer.task", "97952348cf6a6a4915c2ea1496b4b37ebabc50cbbf80571435643c455f2b0482"]],
  me: [["me.onnx", "https://github.com/k2-fsa/sherpa-onnx/releases/download/speaker-recongition-models/3dspeaker_speech_campplus_sv_zh_en_16k-common_advanced.onnx", "53cab20ba8f2eb2f6e2d89ecc18e88ef3222169b61b4419cbc13666744a4574b"]],
};
export const partPath = (kind, f) => join(MODELS, kind, f);
export const hasPart = (kind) => PARTS[kind].every(([f]) => existsSync(partPath(kind, f)));
const busy = {};
export const getPart = (kind) => (busy[kind] ??= (async () => {
  mkdirSync(join(MODELS, kind), { recursive: true });
  for (const [f, url, sum] of PARTS[kind]) {
    if (existsSync(partPath(kind, f))) continue;
    const r = await fetch(url, { signal: AbortSignal.timeout(300000) }).catch(() => null); if (!r?.ok) throw new Error("I couldn't download that part. Check your internet");
    const b = Buffer.from(await r.arrayBuffer()); if (createHash("sha256").update(b).digest("hex") !== sum) throw new Error("That download arrived damaged. Try again");
    await fs.writeFile(partPath(kind, `${f}.part`), b); await fs.rename(partPath(kind, `${f}.part`), partPath(kind, f));
  }
})().finally(() => { delete busy[kind]; }));
