import { readdir } from "node:fs/promises";
import { spawnSync } from "node:child_process";
let failures = 0;
for (const dir of ["src", "src/docs", "scripts", "tests", "public/docs"])
  for (const f of await readdir(dir)) {
    if (!f.endsWith(".js")) continue;
    const r = spawnSync(process.execPath, ["--check", dir + "/" + f], {
      encoding: "utf8",
    });
    if (r.status) {
      console.error(r.stderr);
      failures++;
    }
  }
if (failures) process.exit(1);
console.log("Sintaxis JS correcta");
