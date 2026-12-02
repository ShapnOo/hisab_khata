import type { CorsOptions } from "cors";
import { env } from "./env.js";
import { ForbiddenError } from "../common/errors/AppError.js";

export const corsOptions: CorsOptions = {
  origin: (origin, callback) => {
    // Allow non-browser clients (curl, server-to-server, Postman) when no Origin header is sent
    if (!origin) {
      callback(null, true);
      return;
    }

    if (env.allowedOrigins.includes(origin)) {
      callback(null, true);
      return;
    }

    if (
      env.ENABLE_SWAGGER &&
      !env.isProduction &&
      (origin === `http://localhost:${env.PORT}` || origin === `http://127.0.0.1:${env.PORT}`)
    ) {
      callback(null, true);
      return;
    }

    callback(new ForbiddenError(`Origin ${origin} is not allowed by CORS policy`, "CORS_FORBIDDEN"));
  },
  credentials: true,
  methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
  allowedHeaders: [
    "Content-Type",
    "Authorization",
    "X-CSRF-Token",
    "X-Request-Id",
    "Idempotency-Key",
  ],
  exposedHeaders: ["X-Request-Id"],
  maxAge: 600,
};
