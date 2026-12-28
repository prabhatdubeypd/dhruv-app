/* Subtitles for a video, made on this laptop. Windows takes out the sound, his own ears write it down. */
import { promises as fs } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname, basename, extname } from "node:path";
import { ps } from "./ps.js";
import { hear, makeCutter } from "./speech.js";
const T = (s) => { const ms = Math.round(s * 1000), p = (n, w = 2) => String(n).padStart(w, "0"); return `${p(Math.floor(ms / 36e5))}:${p(Math.floor(ms / 6e4) % 60)}:${p(Math.floor(ms / 1000) % 60)},${p(ms % 1000, 3)}`; };
export async function subtitles(file) {
  const out = join(tmpdir(), `dhruv-sound-${Date.now()}.wav`);
  await ps(`Add-Type -AssemblyName System.Runtime.WindowsRuntime
$m=[WindowsRuntimeSystemExtensions].GetMethods() | Where-Object { $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 }
$op=($m | Where-Object { $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation\`1' })[0]; $ap=($m | Where-Object { $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncActionWithProgress\`1' })[0]
function W($o,$t){ $k=$op.MakeGenericMethod($t).Invoke($null,@($o)); [void]$k.Wait(); $k.Result }
[void][Windows.Storage.StorageFile,Windows.Storage,ContentType=WindowsRuntime]; [void][Windows.Media.Transcoding.MediaTranscoder,Windows.Media.Transcoding,ContentType=WindowsRuntime]; [void][Windows.Media.MediaProperties.MediaEncodingProfile,Windows.Media.MediaProperties,ContentType=WindowsRuntime]
$i=W ([Windows.Storage.StorageFile]::GetFileFromPathAsync($a.i)) ([Windows.Storage.StorageFile]); $d=W ([Windows.Storage.StorageFolder]::GetFolderFromPathAsync((Split-Path $a.o))) ([Windows.Storage.StorageFolder]); $f=W ($d.CreateFileAsync((Split-Path $a.o -Leaf),[Windows.Storage.CreationCollisionOption]::ReplaceExisting)) ([Windows.Storage.StorageFile])
$p=[Windows.Media.MediaProperties.MediaEncodingProfile]::CreateWav([Windows.Media.MediaProperties.AudioEncodingQuality]::Low); $p.Audio=[Windows.Media.MediaProperties.AudioEncodingProperties]::CreatePcm(16000,1,16)
$r=W ((New-Object Windows.Media.Transcoding.MediaTranscoder).PrepareFileTranscodeAsync($i,$f,$p)) ([Windows.Media.Transcoding.PrepareTranscodeResult]); if(-not $r.CanTranscode){ throw "Windows can't read the sound in that file" }
$k=$ap.MakeGenericMethod([double]).Invoke($null,@($r.TranscodeAsync())); [void]$k.Wait(); 'ok'`, { i: file, o: out }, 600000);
  const b = await fs.readFile(out); await fs.rm(out, { force: true }); const at = b.indexOf("data") + 8, pcm = new Int16Array(b.buffer.slice(b.byteOffset + at, b.byteOffset + at + ((b.length - at) & ~1))), f = Float32Array.from(pcm, (x) => x / 32768);
  const c = makeCutter(), lines = []; const take = async (l) => { for (const x of l) { const t = (await hear(x)).text; if (t) lines.push({ from: x.at / 16000, to: (x.at + x.length) / 16000, t }); } };
  for (let i = 0; i < f.length; i += 1600) await take(c.push(f.subarray(i, i + 1600))); await take(c.push(new Float32Array(16000)));
  if (lines.length) await fs.writeFile(join(dirname(file), `${basename(file, extname(file))}.srt`), `\ufeff${lines.map((l, i) => `${i + 1}\r\n${T(l.from)} --> ${T(l.to)}\r\n${l.t}\r\n`).join("\r\n")}`, { flag: "wx" }).catch((e) => { throw e.code === "EEXIST" ? new Error("There is already a subtitle file next to it") : e; });
  return { n: lines.length, lines };
}
