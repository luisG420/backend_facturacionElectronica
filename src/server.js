import { config } from "./config.js";
import { createApp } from "./app.js";
import { pool, query } from "./db.js";
import { startWorker } from "./worker.js";
import { networkInterfaces } from "node:os";
import { whatsappService } from "./whatsapp.js";
await query("SELECT 1");
const app = createApp(),
  server = app.listen(config.PORT, config.HOST, () => {
    const hosts =
      config.HOST === "0.0.0.0"
        ? [
            "127.0.0.1",
            ...Object.values(networkInterfaces())
              .flat()
              .filter(
                (address) =>
                  address.family === "IPv4" &&
                  !address.internal &&
                  !address.address.startsWith("169.254."),
              )
              .map((address) => address.address),
          ]
        : [config.HOST];
    console.log("Thanix listo. Direcciones de Swagger:");
    for (const host of new Set(hosts))
      console.log(`http://${host}:${config.PORT}/docs/`);
  });
const stop = config.ENABLE_WORKER === "true" ? startWorker() : async () => {};
if (config.WHATSAPP_ENABLED === "true")
  void whatsappService.restore().catch(() => {});
let closing = false;
for (const signal of ["SIGINT", "SIGTERM"])
  process.on(signal, async () => {
    if (closing) return;
    closing = true;
    await stop();
    await whatsappService.close();
    await new Promise((resolve) => server.close(resolve));
    await pool.end();
    process.exit(0);
  });
