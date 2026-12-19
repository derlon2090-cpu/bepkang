import { openSync, existsSync, writeSync, closeSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
process.chdir(fileURLToPath(new URL("../", import.meta.url)));
const log = openSync("daily-training.log", "a");
const npm = join(
  dirname(process.execPath),
  "node_modules",
  "npm",
  "bin",
  "npm-cli.js",
);
function run(name) {
  const result = spawnSync(process.execPath, [npm, "run", name], {
    windowsHide: true,
    stdio: ["ignore", log, log],
  });
  if (result.error) writeSync(log, result.error.message);
  return result.status ?? 1;
}
writeSync(log, new Date().toISOString() + "\n");
let code =
  (!existsSync(".next/BUILD_ID") && run("build")) || run("train:daily");
if (code === 0 || code === 2) {
  const sync = run("train:sync");
  if (sync && !code) code = sync;
}
if (code) {
  const text =
    code === 2
      ? "تم إيقاف التدريب عند بلوغ سقف التكلفة اليومي."
      : "تعذّر تشغيل التدريب أو فحص المحلّل. راجع daily-training.log";
  spawnSync(
    "powershell.exe",
    [
      "-NoProfile",
      "-NonInteractive",
      "-Command",
      "(New-Object -ComObject WScript.Shell).Popup('" +
        text +
        "',300,'Kangaroo',48)",
    ],
    { windowsHide: true },
  );
}
closeSync(log);
process.exitCode = code;
