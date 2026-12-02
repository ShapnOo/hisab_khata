import "dotenv/config";
import { z } from "zod";

const envSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().int().min(1).max(65535).default(4000),
  APP_NAME: z.string().min(1).default("HisabKhataAPI"),

  DATABASE_URL: z.string().min(10, "DATABASE_URL must be a valid PostgreSQL connection string"),

  JWT_ACCESS_SECRET: z
    .string()
    .min(32, "JWT_ACCESS_SECRET must be at least 32 characters for HS256 cryptographic strength"),
  JWT_ISSUER: z.string().min(1).default("hisab-khata-api"),
  JWT_AUDIENCE: z.string().min(1).default("hisab-khata-clients"),
  ACCESS_TOKEN_TTL_SECONDS: z.coerce.number().int().min(60).max(3600).default(3600),
  REFRESH_TOKEN_TTL_DAYS: z.coerce.number().int().min(1).max(90).default(7),

  COOKIE_SECURE: z
    .string()
    .default("false")
    .transform((v) => v.toLowerCase() === "true"),
  COOKIE_SAME_SITE: z.enum(["lax", "strict", "none"]).default("lax"),
  COOKIE_DOMAIN: z.string().optional().default(""),

  CORS_ALLOWED_ORIGINS: z.string().default("http://localhost:3000"),
  ENABLE_SWAGGER: z
    .string()
    .default("false")
    .transform((v) => v.toLowerCase() === "true"),

  STORAGE_DRIVER: z.enum(["local", "s3"]).default("local"),
  LOCAL_STORAGE_PATH: z.string().default("./storage/private"),
  MAX_ATTACHMENT_SIZE_BYTES: z.coerce.number().int().positive().default(5_242_880),
  MAX_ATTACHMENTS_PER_PURCHASE: z.coerce.number().int().positive().max(20).default(5),

  SEED_OWNER_NAME: z.string().default("Business Owner"),
  SEED_OWNER_EMAIL: z.string().email().default("owner@hisabkhata.local"),
  SEED_OWNER_PASSWORD: z.string().min(12).default("ChangeMeOwner#2026!"),
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  process.stderr.write(
    `Invalid environment configuration: ${JSON.stringify(parsed.error.flatten().fieldErrors)}\n`,
  );
  process.exit(1);
}

const data = parsed.data;

if (data.NODE_ENV === "production" && !data.COOKIE_SECURE) {
  process.stderr.write(
    "WARNING: COOKIE_SECURE=false in production. Only use this for LAN HTTP deployments; use COOKIE_SECURE=true behind HTTPS.\n",
  );
}

if (data.COOKIE_SAME_SITE === "none" && !data.COOKIE_SECURE) {
  process.stderr.write("SECURITY ERROR: COOKIE_SAME_SITE=none requires COOKIE_SECURE=true.\n");
  process.exit(1);
}

if (data.STORAGE_DRIVER === "s3") {
  process.stderr.write(
    "CONFIGURATION ERROR: STORAGE_DRIVER=s3 is not implemented yet. Use STORAGE_DRIVER=local.\n",
  );
  process.exit(1);
}

export const env = {
  ...data,
  isProduction: data.NODE_ENV === "production",
  isTest: data.NODE_ENV === "test",
  allowedOrigins: data.CORS_ALLOWED_ORIGINS.split(",")
    .map((origin) => origin.trim().replace(/\/+$/, ""))
    .filter(Boolean),
};
