/* The lines he says on his website, spoken by his real voice. Run: node scripts/voice-clips.mjs (needs ffmpeg) */
import { spawnSync } from "node:child_process"; import { writeFileSync, rmSync } from "node:fs";
const { speak } = await import("../server/speech.js");
const L = { call: "Call Mummy now?", late: "राहुल को, मैं लेट हूँ, भेजूँ?", water: "ठीक है, 20 मिनट बाद याद दिला दूँगा।", song: "Playing Kesariya.", who: "मैं ध्रुव हूँ, इस लैपटॉप पर आपका साथी।", yes: "Calling Mummy.", sent: "भेज दिया।", no: "Okay, I won't.", nahi: "ठीक है, नहीं करूँगा।", hello: "I'm here." };
for (const [k, t] of Object.entries(L)) {
  const a = await speak(t), b = Buffer.alloc(44 + a.samples.length * 2); b.write("RIFF", 0); b.writeUInt32LE(b.length - 8, 4); b.write("WAVEfmt ", 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(a.rate, 24); b.writeUInt32LE(a.rate * 2, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write("data", 36); b.writeUInt32LE(a.samples.length * 2, 40);
  a.samples.forEach((x, i) => b.writeInt16LE(Math.max(-1, Math.min(1, x)) * 32767, 44 + i * 2)); writeFileSync(`site/public/voice/${k}.wav`, b);
  const r = spawnSync("ffmpeg", ["-y", "-loglevel", "error", "-i", `site/public/voice/${k}.wav`, "-b:a", "64k", `site/public/voice/${k}.mp3`]); rmSync(`site/public/voice/${k}.wav`); console.log(k, (a.samples.length / a.rate).toFixed(1) + "s", r.status);
}
process.exit(0);
