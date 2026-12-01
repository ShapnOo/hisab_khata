import crypto from "node:crypto";
import argon2 from "argon2";
import { SignJWT, jwtVerify } from "jose";
import { env } from "../../config/env.js";
import type { RoleCode } from "../constants/permissions.js";

const secretKey = new TextEncoder().encode(env.JWT_ACCESS_SECRET);

export interface AccessTokenClaims {
  sub: string;
  roleCode: RoleCode;
  sessionId: string;
  jti: string;
  exp: number;
  iat: number;
}

export async function hashPassword(plainPassword: string): Promise<string> {
  return argon2.hash(plainPassword, {
    type: argon2.argon2id,
    memoryCost: 65_536,
    timeCost: 3,
    parallelism: 1,
  });
}

export async function verifyPassword(hash: string, plainPassword: string): Promise<boolean> {
  try {
    return await argon2.verify(hash, plainPassword);
  } catch {
    return false;
  }
}

export function generateOpaqueToken(byteLength = 32): string {
  return crypto.randomBytes(byteLength).toString("hex");
}

export function sha256Hex(value: string): string {
  return crypto.createHash("sha256").update(value, "utf8").digest("hex");
}

export function timingSafeEqualString(a: string, b: string): boolean {
  const hashA = crypto.createHash("sha256").update(a, "utf8").digest();
  const hashB = crypto.createHash("sha256").update(b, "utf8").digest();
  return crypto.timingSafeEqual(hashA, hashB);
}

export async function signAccessToken(payload: {
  userId: string;
  roleCode: RoleCode;
  sessionId: string;
  jti?: string;
}): Promise<{ token: string; jti: string; expiresAt: Date }> {
  const jti = payload.jti ?? crypto.randomUUID();
  const nowSeconds = Math.floor(Date.now() / 1000);
  const expSeconds = nowSeconds + env.ACCESS_TOKEN_TTL_SECONDS;

  const token = await new SignJWT({
    roleCode: payload.roleCode,
    sessionId: payload.sessionId,
  })
    .setProtectedHeader({ alg: "HS256", typ: "JWT" })
    .setSubject(payload.userId)
    .setIssuer(env.JWT_ISSUER)
    .setAudience(env.JWT_AUDIENCE)
    .setJti(jti)
    .setIssuedAt(nowSeconds)
    .setExpirationTime(expSeconds)
    .sign(secretKey);

  return {
    token,
    jti,
    expiresAt: new Date(expSeconds * 1000),
  };
}

export async function verifyAccessToken(token: string): Promise<AccessTokenClaims> {
  const { payload } = await jwtVerify(token, secretKey, {
    algorithms: ["HS256"],
    issuer: env.JWT_ISSUER,
    audience: env.JWT_AUDIENCE,
  });

  if (
    typeof payload.sub !== "string" ||
    typeof payload.roleCode !== "string" ||
    typeof payload.sessionId !== "string" ||
    typeof payload.jti !== "string" ||
    typeof payload.exp !== "number" ||
    typeof payload.iat !== "number"
  ) {
    throw new Error("Malformed access token claims");
  }

  return {
    sub: payload.sub,
    roleCode: payload.roleCode as RoleCode,
    sessionId: payload.sessionId,
    jti: payload.jti,
    exp: payload.exp,
    iat: payload.iat,
  };
}
