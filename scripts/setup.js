/* Gets Dhruv's free ears, voice and laptop brain. Run it again any time: it carries on where it stopped.
   --first gets only what he needs to start, --more gets the rest, --json reports progress to the app. */
import { createWriteStream, existsSync, mkdirSync, statSync, renameSync, rmSync } from "node:fs";
import { spawn } from "node:child_process";
import { MODELS as M } from "../server/paths.js";
import { join } from "node:path";

const S = "https://github.com/k2-fsa/sherpa-onnx/releases/download";
const ARG = process.argv.slice(2), JSONS = ARG.includes("--json"), say = (t) => !JSONS && console.log(t);
// The first four are all he needs to hear and speak.
const ALL = [
  ["ears, quick", `${S}/asr-models/sherpa-onnx-whisper-base.tar.bz2`, "base.tar.bz2", 207557382, "sherpa-onnx-whisper-base"],
  ["speech finder", `${S}/asr-models/silero_vad.onnx`, "silero_vad.onnx", 643854],
  ["name listener", `${S}/kws-models/sherpa-onnx-kws-zipformer-zh-en-3M-2025-12-20.tar.bz2`, "name.tar.bz2", 32885699, "sherpa-onnx-kws-zipformer-zh-en-3M-2025-12-20"],
  ["voice", `${S}/tts-models/sherpa-onnx-supertonic-3-tts-int8-2026-05-11.tar.bz2`, "voice.tar.bz2", 128774318, "sherpa-onnx-supertonic-3-tts-int8-2026-05-11"],
  ["Hindi ears", `${S}/asr-models/sherpa-onnx-omnilingual-asr-1600-languages-300M-ctc-int8-2025-11-12.tar.bz2`, "hindi.tar.bz2", 292571207, "sherpa-onnx-omnilingual-asr-1600-languages-300M-ctc-int8-2025-11-12"],
  ["laptop brain", "https://huggingface.co/unsloth/Qwen3.5-2B-GGUF/resolve/main/Qwen3.5-2B-Q4_K_M.gguf", "Qwen3.5-2B-Q4_K_M.gguf", 0],
  ["ears, careful", `${S}/asr-models/sherpa-onnx-whisper-small.tar.bz2`, "small.tar.bz2", 639387718, "sherpa-onnx-whisper-small"],
];
const PARTS = ARG.includes("--first") ? ALL.slice(0, 4) : ARG.includes("--more") ? ALL.slice(4) : ALL;
const bytes = new Map(PARTS.map((p) => [p[0], existsSync(join(M, p[4] || p[2])) ? p[3] : existsSync(join(M, `${p[2]}.part`)) ? Math.min(p[3], statSync(join(M, `${p[2]}.part`)).size) : 0])), total = PARTS.reduce((a, p) => a + p[3], 0);
let told = 0; const tell = (name, n) => { bytes.set(name, n); if (JSONS && Date.now() - told > 250) { told = Date.now(); console.log(JSON.stringify({ got: [...bytes.values()].reduce((a, b) => a + b, 0), total })); } };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
async function part([name, url, file, size, folder]) {
  const done = join(M, folder || file), tmp = join(M, `${file}.part`);
  if (existsSync(done)) return say(`✓ ${name}`);
  for (let fails = 0; ; ) {
    const have = existsSync(tmp) ? statSync(tmp).size : 0;
    if (size && have === size) break;
    if (size && have > size) { rmSync(tmp); continue; }
    try {
      const r = await fetch(url, { headers: have ? { range: `bytes=${have}-` } : {}, signal: AbortSignal.timeout(3600000) });
      if (r.status === 416) break;
      if (!r.ok) throw new Error(`answer ${r.status}`);
      const more = r.status === 206, total = (more ? have : 0) + +(r.headers.get("content-length") || 0);
      let got = more ? have : 0, shown = 0;
      const out = createWriteStream(tmp, { flags: more ? "a" : "w" });
      try { for await (const c of r.body) { if (!out.write(c)) await new Promise((k) => out.once("drain", k)); got += c.length; tell(name, got); if (total && got / total - shown > 0.2) { shown = got / total; say(`  ${name} ${Math.round(shown * 100)}%`); } } }
      finally { await new Promise((k) => out.end(k)); }
      if (total && statSync(tmp).size !== total) throw new Error("it stopped early");
      break;
    } catch (e) { const now = existsSync(tmp) ? statSync(tmp).size : 0; fails = now > have ? 0 : fails + 1; if (fails > 8) throw new Error(`${name}: ${e.message}. Check your internet and run setup again.`); await wait(3000); }
  }
  if (folder) {
    const box = join(M, `${folder}.unpacking`); rmSync(box, { recursive: true, force: true }); mkdirSync(box);
    told = 0; tell(name, size);
    const bad = await new Promise((k) => spawn(join(process.env.SystemRoot || "C:/Windows", "System32/tar.exe"), ["-xf", tmp, "-C", box], { stdio: "ignore", windowsHide: true }).on("error", () => k(1)).on("exit", (c) => k(c !== 0)));
    if (bad) { rmSync(box, { recursive: true, force: true }); rmSync(tmp); throw new Error(`${name} arrived damaged. Run setup again.`); }
    renameSync(join(box, folder), done); rmSync(box, { recursive: true, force: true }); rmSync(tmp);
  } else renameSync(tmp, done);
  say(`✓ ${name}`);
}
const r = await Promise.allSettled(PARTS.map(part));
const bad = r.filter((x) => x.status === "rejected");
bad.forEach((b) => console.error("✗", b.reason.message));
if (!JSONS) console.log(bad.length ? "Not finished yet." : "Everything is here. Start Dhruv with: npm start");
process.exit(bad.length ? 1 : 0);
