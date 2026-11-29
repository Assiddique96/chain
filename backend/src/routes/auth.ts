import { Router } from "express";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import rateLimit from "express-rate-limit";
import { z } from "zod";
import { prisma } from "../db";
import { config, isProd } from "../config";
import { COOKIE, HttpError, asyncHandler, authenticate, validate } from "../middleware";
import { audit } from "../audit";

export const authRouter = Router();

// Constant-time-ish defence against user enumeration: always run one bcrypt comparison.
const DUMMY_HASH = bcrypt.hashSync("not-a-real-password", 12);

const loginLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 30, standardHeaders: true, legacyHeaders: false,
  message: { error: "Too many login attempts. Try again later." } });

authRouter.post("/login", loginLimiter, validate(z.object({ email: z.string().email().max(200), password: z.string().min(1).max(200) })),
  asyncHandler(async (req, res) => {
    const { email, password } = req.body;
    const user = await prisma.user.findUnique({ where: { email: email.toLowerCase() } });
    const ok = await bcrypt.compare(password, user?.passwordHash ?? DUMMY_HASH);
    if (!user || !ok || user.status !== "ACTIVE") {
      await audit(req, "LOGIN_FAILED", "user", user?.id ?? null, { email, reason: !user || !ok ? "bad credentials" : "account disabled" }, "WARNING");
      throw new HttpError(401, "Invalid email or password");
    }
    const token = jwt.sign({ sub: user.id }, config.jwtSecret, { expiresIn: config.jwtExpiresIn as any });
    res.cookie(COOKIE, token, { httpOnly: true, sameSite: "strict", secure: isProd, maxAge: 8 * 3600 * 1000, path: "/" });
    await prisma.user.update({ where: { id: user.id }, data: { lastLoginAt: new Date() } });
    await audit(req, "LOGIN_SUCCESS", "user", user.id, {}, "INFO", user.id);
    res.json({ user: { id: user.id, name: user.name, email: user.email, role: user.role } });
  }));

authRouter.post("/logout", authenticate, asyncHandler(async (req, res) => {
  await audit(req, "LOGOUT", "user", req.user!.id);
  res.clearCookie(COOKIE, { path: "/" });
  res.json({ ok: true });
}));

authRouter.get("/me", authenticate, (req, res) => {
  const { id, name, email, role } = req.user!;
  res.json({ user: { id, name, email, role } });
});

authRouter.get("/notifications", authenticate, asyncHandler(async (req, res) => {
  const items = await prisma.notification.findMany({ where: { userId: req.user!.id }, orderBy: { createdAt: "desc" }, take: 30 });
  res.json({ items, unread: items.filter((n) => !n.read).length });
}));

authRouter.post("/notifications/read", authenticate, asyncHandler(async (req, res) => {
  await prisma.notification.updateMany({ where: { userId: req.user!.id, read: false }, data: { read: true } });
  res.json({ ok: true });
}));
