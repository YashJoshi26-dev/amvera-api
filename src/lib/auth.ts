import jwt from "jsonwebtoken";
import type { Response } from "express";
import { env } from "../config/env";

export const COOKIE_NAME = "amvera_token";

const SECONDS_PER_DAY = 86_400;

const cookieBase = {
  httpOnly: true,
  sameSite: "lax" as const,
  secure: env.NODE_ENV === "production",
  path: "/",
};

export function signToken(userId: string): string {
  return jwt.sign({ sub: userId }, env.JWT_SECRET, {
    expiresIn: env.JWT_EXPIRES_DAYS * SECONDS_PER_DAY,
  });
}

export function verifyToken(token: string): string | null {
  try {
    const payload = jwt.verify(token, env.JWT_SECRET);
    return typeof payload === "object" && typeof payload.sub === "string"
      ? payload.sub
      : null;
  } catch {
    return null;
  }
}

export function setAuthCookie(res: Response, token: string): void {
  res.cookie(COOKIE_NAME, token, {
    ...cookieBase,
    maxAge: env.JWT_EXPIRES_DAYS * SECONDS_PER_DAY * 1000,
  });
}

export function clearAuthCookie(res: Response): void {
  res.clearCookie(COOKIE_NAME, cookieBase);
}