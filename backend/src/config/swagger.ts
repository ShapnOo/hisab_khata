import { OpenAPIRegistry, OpenApiGeneratorV31, extendZodWithOpenApi } from "@asteasolutions/zod-to-openapi";
import { z } from "zod";
import { env } from "./env.js";

extendZodWithOpenApi(z);

export const openApiRegistry = new OpenAPIRegistry();

openApiRegistry.registerComponent("securitySchemes", "BearerAuth", {
  type: "http",
  scheme: "bearer",
  bearerFormat: "JWT",
  description: "Short-lived JWT Access Token returned by POST /api/v1/auth/login or /refresh",
});

openApiRegistry.registerComponent("securitySchemes", "CookieAuth", {
  type: "apiKey",
  in: "cookie",
  name: env.COOKIE_SECURE ? "__Host-hk_access" : "hk_access",
  description: "HttpOnly access token cookie set automatically for web sessions",
});

export function generateOpenApiDocument() {
  const generator = new OpenApiGeneratorV31(openApiRegistry.definitions);
  return generator.generateDocument({
    openapi: "3.1.0",
    info: {
      title: "Hisab Khata API",
      version: "1.0.0",
      description:
        "Token-authenticated REST API for Hisab Khata: Multi-user RBAC, Piece-based Inventory, Purchases with Attachments, Dual-mode Single/Bulk Sales, and Baki Ledger.",
    },
    servers: [
      {
        url: "/",
        description: "Current API server",
      },
    ],
  });
}
