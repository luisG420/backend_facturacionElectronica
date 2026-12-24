import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { randomBytes } from "node:crypto";
if (!existsSync(".env")) {
  let s = readFileSync(".env.example", "utf8")
    .replace(
      "REPLACE_WITH_RANDOM_SECRET_AT_LEAST_48_CHARACTERS",
      randomBytes(48).toString("hex"),
    )
    .replace(
      "REPLACE_WITH_64_HEXADECIMAL_CHARACTERS",
      randomBytes(32).toString("hex"),
    )
    .replace(
      "REPLACE_WITH_STRONG_PASSWORD",
      randomBytes(24).toString("base64url"),
    );
  writeFileSync(".env", s, { mode: 0o600 });
  console.log(
    "Configuracion local creada. Credenciales del administrador en .env",
  );
}
await import("./migrate.js");
