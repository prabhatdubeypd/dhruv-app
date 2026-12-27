/* Puts Dhruv on the Desktop. */
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
const root = fileURLToPath(new URL("..", import.meta.url)).replace(/[\\/]$/, "");
const r = spawnSync("powershell.exe", ["-NoProfile", "-Command", "$s=(New-Object -ComObject WScript.Shell).CreateShortcut((Join-Path ([Environment]::GetFolderPath('Desktop')) 'Dhruv.lnk')); $s.TargetPath='wscript.exe'; $s.Arguments='\"'+$env:G_ROOT+'\\Dhruv.vbs\"'; $s.WorkingDirectory=$env:G_ROOT; $s.IconLocation=$env:G_ROOT+'\\brand\\dhruv.ico'; $s.Save()"], { env: { ...process.env, G_ROOT: root }, stdio: "inherit" });
console.log(r.status ? "I couldn't make the shortcut." : "Dhruv is on your Desktop.");
