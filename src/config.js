import "dotenv/config";
import { z } from "zod";
const env = z
  .object({
    NODE_ENV: z
      .enum(["development", "test", "production"])
      .default("development"),
    HOST: z.string().default("127.0.0.1"),
    PORT: z.coerce.number().int().default(3000),
    DB_HOST: z.string().default("127.0.0.1"),
    DB_PORT: z.coerce.number().int().default(3308),
    DB_USER: z.string().default("root"),
    DB_PASSWORD: z.string().default(""),
    DB_NAME: z
      .string()
      .regex(/^[a-zA-Z0-9_]+$/)
      .default("facturacion_saas_thanix"),
    JWT_SECRET: z.string().min(48),
    JWT_ACCESS_TTL_SECONDS: z.coerce
      .number()
      .int()
      .min(3600)
      .max(86400)
      .default(3600),
    MASTER_KEY: z.string().regex(/^[a-f0-9]{64}$/i),
    CORS_ORIGINS: z.string().default("http://localhost:3000"),
    API_RATE_IP_PER_MINUTE: z.coerce
      .number()
      .int()
      .min(10)
      .max(100000)
      .default(30000),
    API_RATE_READ_PER_MINUTE: z.coerce
      .number()
      .int()
      .min(10)
      .max(10000)
      .default(6000),
    API_RATE_READ_DEDUPE_MS: z.coerce
      .number()
      .int()
      .min(0)
      .max(10000)
      .default(2000),
    API_RATE_WRITE_PER_MINUTE: z.coerce
      .number()
      .int()
      .min(5)
      .max(1000)
      .default(120),
    OPENSSL_BIN: z
      .string()
      .default(
        process.platform === "win32"
          ? "C:/Program Files/Git/usr/bin/openssl.exe"
          : "openssl",
      ),
    PYTHON_BIN: z.string().default("python"),
    WHATSAPP_ENABLED: z.enum(["true", "false"]).default("true"),
    WHATSAPP_BROWSER_PATH: z.string().default(""),
    WHATSAPP_SESSION_DIR: z.string().default("storage/whatsapp"),
    WHATSAPP_MAX_SESSIONS: z.coerce.number().int().min(1).max(8).default(3),
    WHATSAPP_SEND_TIMEOUT_MS: z.coerce
      .number()
      .int()
      .min(1000)
      .max(120000)
      .default(45000),
    WHATSAPP_INIT_TIMEOUT_MS: z.coerce
      .number()
      .int()
      .min(1000)
      .max(180000)
      .default(120000),
    SMTP_HOST: z.string().trim().default(""),
    SMTP_PORT: z.coerce.number().int().min(1).max(65535).default(465),
    SMTP_USER: z.string().trim().default(""),
    SMTP_PASS: z.string().default(""),
    SMTP_FROM: z.union([z.email(), z.literal("")]).default(""),
    SMTP_TIMEOUT_MS: z.coerce
      .number()
      .int()
      .min(1000)
      .max(60000)
      .default(15000),
    APIS_PERU_TOKEN: z.string().trim().default(""),
    APIS_PERU_TIMEOUT_MS: z.coerce
      .number()
      .int()
      .min(1000)
      .max(30000)
      .default(10000),
    SUNAT_TIMEOUT_MS: z.coerce
      .number()
      .int()
      .min(1000)
      .max(90000)
      .default(45000),
    SUNAT_SUMMARY_TIMEOUT_MS: z.coerce
      .number()
      .int()
      .min(1000)
      .max(180000)
      .default(90000),
    WORKER_INTERVAL_MS: z.coerce.number().int().min(500).default(3000),
    ENABLE_WORKER: z.enum(["true", "false"]).default("true"),
    SUNAT_DEFAULT_ENV: z.enum(["BETA", "PRODUCCION"]).default("PRODUCCION"),
  })
  .parse(process.env);
if (
  env.NODE_ENV === "production" &&
  (env.DB_USER === "root" || !env.DB_PASSWORD)
)
  throw new Error(
    "Produccion requiere un usuario MySQL limitado con contraseña",
  );
export const config = env;
