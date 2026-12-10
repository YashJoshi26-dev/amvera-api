import { Router } from "express";
import bcrypt from "bcryptjs";
import rateLimit from "express-rate-limit";
import { z } from "zod";
import { User } from "../models/User";
import { HttpError } from "../middleware/error";
import { requireAuth } from "../middleware/auth";
import { clearAuthCookie, setAuthCookie, signToken } from "../lib/auth";

const router = Router();

const BCRYPT_ROUNDS = 12;
// Unknown email par bhi compare chalta hai, taaki response time se email guess na ho
const DUMMY_HASH = bcrypt.hashSync("amvera-dummy-password", BCRYPT_ROUNDS);

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 20,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  message: { error: "Too many attempts. Please try again later." },
});

const registerSchema = z.object({
  name: z.string().trim().min(2, "Enter your full name").max(80),
  email: z.string().trim().toLowerCase().email("Enter a valid email").max(120),
  phone: z.string().regex(/^[6-9]\d{9}$/, "Enter a valid 10-digit mobile number"),
  password: z
    .string()
    .min(8, "Password must be at least 8 characters")
    .max(72, "Password is too long"),
});

const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email("Enter a valid email"),
  password: z.string().min(1, "Enter your password").max(72),
});

type UserLike = {
  id: string;
  name: string;
  email: string;
  phone: string;
  role: string;
};

const publicUser = (u: UserLike) => ({
  id: u.id,
  name: u.name,
  email: u.email,
  phone: u.phone,
  role: u.role,
});

const isDuplicateKey = (err: unknown): boolean =>
  typeof err === "object" && err !== null && "code" in err && err.code === 11000;

router.post("/register", authLimiter, async (req, res) => {
  const data = registerSchema.parse(req.body);

  if (await User.exists({ email: data.email })) {
    throw new HttpError(409, "An account with this email already exists");
  }

  const passwordHash = await bcrypt.hash(data.password, BCRYPT_ROUNDS);

  try {
    const user = await User.create({
      name: data.name,
      email: data.email,
      phone: data.phone,
      passwordHash,
    });
    setAuthCookie(res, signToken(user.id));
    res.status(201).json({ user: publicUser(user) });
  } catch (err) {
    if (isDuplicateKey(err)) {
      throw new HttpError(409, "An account with this email already exists");
    }
    throw err;
  }
});

router.post("/login", authLimiter, async (req, res) => {
  const { email, password } = loginSchema.parse(req.body);

  const user = await User.findOne({ email }).select("+passwordHash");
  const ok = await bcrypt.compare(password, user?.passwordHash ?? DUMMY_HASH);
  if (!user || !ok) throw new HttpError(401, "Invalid email or password");

  setAuthCookie(res, signToken(user.id));
  res.json({ user: publicUser(user) });
});

router.post("/logout", (_req, res) => {
  clearAuthCookie(res);
  res.status(204).end();
});

router.get("/me", requireAuth, async (_req, res) => {
  const user = await User.findById(res.locals.userId);
  if (!user) {
    clearAuthCookie(res);
    throw new HttpError(401, "Please log in to continue");
  }
  res.json({ user: publicUser(user) });
});

export default router;