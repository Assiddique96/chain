import { Router } from "express";
import bcrypt from "bcryptjs";
import { Wallet } from "ethers";
import { z } from "zod";
import { prisma } from "../db";
import { HttpError, asyncHandler, authenticate, requireRole, validate } from "../middleware";
import { audit } from "../audit";

export const usersRouter = Router();
usersRouter.use(authenticate);

const publicFields = { id: true, name: true, email: true, role: true, status: true, department: true, walletAddress: true, createdAt: true, lastLoginAt: true };
const password = z.string().min(10, "Password must be at least 10 characters").max(100)
  .regex(/[A-Z]/, "Password needs an uppercase letter").regex(/[a-z]/, "Password needs a lowercase letter").regex(/[0-9]/, "Password needs a digit");

// Lightweight directory for pickers (recipients, case assignees). No sensitive fields.
usersRouter.get("/directory", asyncHandler(async (_req, res) => {
  res.json(await prisma.user.findMany({ where: { status: "ACTIVE" }, select: { id: true, name: true, role: true, department: true }, orderBy: { name: "asc" } }));
}));

usersRouter.get("/", requireRole("ADMIN"), asyncHandler(async (_req, res) => {
  res.json(await prisma.user.findMany({ select: publicFields, orderBy: { createdAt: "asc" } }));
}));

usersRouter.post("/", requireRole("ADMIN"),
  validate(z.object({ name: z.string().trim().min(2).max(100), email: z.string().email().max(200), role: z.enum(["ADMIN", "INVESTIGATOR", "ANALYST", "AUDITOR"]), department: z.string().trim().max(100).optional(), password })),
  asyncHandler(async (req, res) => {
    const b = req.body;
    // Each user gets a blockchain identity. Only the PUBLIC address is stored; the app gateway signs transactions (documented limitation).
    const walletAddress = Wallet.createRandom().address;
    const user = await prisma.user.create({
      data: { name: b.name, email: b.email.toLowerCase(), role: b.role, department: b.department, walletAddress, passwordHash: await bcrypt.hash(b.password, 12) },
      select: publicFields,
    });
    await audit(req, "USER_CREATED", "user", user.id, { email: user.email, role: user.role });
    res.status(201).json(user);
  }));

usersRouter.patch("/:id", requireRole("ADMIN"),
  validate(z.object({ name: z.string().trim().min(2).max(100).optional(), role: z.enum(["ADMIN", "INVESTIGATOR", "ANALYST", "AUDITOR"]).optional(),
    status: z.enum(["ACTIVE", "DISABLED"]).optional(), department: z.string().trim().max(100).optional(), password: password.optional() })),
  asyncHandler(async (req, res) => {
    const { password: pw, ...rest } = req.body;
    if (req.params.id === req.user!.id && (rest.status === "DISABLED" || (rest.role && rest.role !== "ADMIN")))
      throw new HttpError(400, "You cannot disable or demote your own account");
    const data: any = { ...rest };
    if (pw) data.passwordHash = await bcrypt.hash(pw, 12);
    const user = await prisma.user.update({ where: { id: req.params.id }, data, select: publicFields });
    await audit(req, "USER_UPDATED", "user", user.id, { ...rest, passwordReset: Boolean(pw) });
    res.json(user);
  }));
