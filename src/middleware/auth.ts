
import type { Request, RequestHandler } from "express";
import { COOKIE_NAME, verifyToken } from "../lib/auth";
import { env } from "../config/env";
import { User } from "../models/User";
import { HttpError } from "./error";

function readUserId(req: Request): string | null {
  const token = req.cookies?.[COOKIE_NAME];
  return typeof token === "string" ? verifyToken(token) : null;
}

export const optionalAuth: RequestHandler = (req, res, next) => {
  const userId = readUserId(req);

  if (userId) {
    res.locals.userId = userId;
  }

  next();
};

export const requireAuth: RequestHandler = (req, res, next) => {
  const userId = readUserId(req);

  if (!userId) {
    throw new HttpError(401, "Please log in to continue");
  }

  res.locals.userId = userId;
  next();
};

export const requireAdmin: RequestHandler = async (req, res, next) => {
  const userId = readUserId(req);

  if (!userId) {
    throw new HttpError(401, "Please log in to continue");
  }

  const user = await User.findById(userId)
    .select("role email")
    .lean();

  const adminEmail = env.ADMIN_EMAIL?.trim().toLowerCase();

  if (
    !user ||
    user.role !== "admin" ||
    !adminEmail ||
    user.email.toLowerCase() !== adminEmail
  ) {
    throw new HttpError(403, "Admin access required");
  }

  res.locals.userId = userId;
  next();
};
