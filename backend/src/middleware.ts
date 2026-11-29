import { NextFunction, Request, RequestHandler, Response } from "express";
import jwt from "jsonwebtoken";
import { ZodError, ZodSchema } from "zod";
import multer from "multer";
import { Role } from "@prisma/client";
import { config } from "./config";
import { prisma } from "./db";
import { audit } from "./audit";

export interface AuthUser { id: string; email: string; name: string; role: Role; walletAddress: string }
declare global { namespace Express { interface Request { user?: AuthUser } } }

export const COOKIE = "fcng_token";

export class HttpError extends Error {
  constructor(public status: number, message: string, public details?: unknown) { super(message); }
}

export const asyncHandler =
  (fn: (req: Request, res: Response, next: NextFunction) => Promise<unknown>): RequestHandler =>
  (req, res, next) => { fn(req, res, next).catch(next); };

/** Verifies the JWT cookie AND re-checks the account in the database on every request,
 *  so disabled accounts or changed roles take effect immediately. */
export const authenticate = asyncHandler(async (req, _res, next) => {
  const token = req.cookies?.[COOKIE];
  if (!token) throw new HttpError(401, "Authentication required");
  let payload: { sub: string };
  try { payload = jwt.verify(token, config.jwtSecret) as { sub: string }; }
  catch { throw new HttpError(401, "Session expired or invalid"); }
  const u = await prisma.user.findUnique({ where: { id: payload.sub } });
  if (!u || u.status !== "ACTIVE") throw new HttpError(401, "Account unavailable");
  req.user = { id: u.id, email: u.email, name: u.name, role: u.role, walletAddress: u.walletAddress };
  next();
});

/** Backend RBAC. Every protected route declares which roles may call it. */
export const requireRole = (...roles: Role[]) =>
  asyncHandler(async (req, _res, next) => {
    if (!req.user || !roles.includes(req.user.role)) {
      await audit(req, "ACCESS_DENIED", "route", null, { method: req.method, path: req.originalUrl, role: req.user?.role }, "WARNING");
      throw new HttpError(403, "You do not have permission to perform this action");
    }
    next();
  });

export const validate =
  (schema: ZodSchema, source: "body" | "query" = "body"): RequestHandler =>
  (req, _res, next) => {
    const r = schema.safeParse(req[source]);
    if (!r.success) return next(r.error);
    (req as any)[source] = r.data;
    next();
  };

export const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: config.maxUploadBytes, files: 1, fields: 30 },
});

export function errorHandler(err: unknown, _req: Request, res: Response, _next: NextFunction) {
  if (err instanceof HttpError) return res.status(err.status).json({ error: err.message, details: err.details });
  if (err instanceof ZodError)
    return res.status(400).json({ error: "Invalid input", details: err.issues.map((i) => ({ field: i.path.join("."), message: i.message })) });
  if (err instanceof multer.MulterError)
    return res.status(400).json({ error: err.code === "LIMIT_FILE_SIZE" ? `File exceeds the ${config.maxUploadBytes / 1048576} MB limit` : `Upload error: ${err.message}` });
  const code = (err as any)?.code;
  if (code === "P2002") return res.status(409).json({ error: "A record with this unique value already exists" });
  console.error(err); // full detail stays server-side
  res.status(500).json({ error: "Internal server error" });
}
