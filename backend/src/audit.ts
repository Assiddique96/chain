import { Request } from "express";
import { Severity } from "@prisma/client";
import { prisma } from "./db";

/** Writes an audit record. Audit failures must never break the main request. */
export async function audit(
  req: Request | null,
  action: string,
  entity: string,
  entityId?: string | null,
  details?: Record<string, unknown>,
  severity: Severity = "INFO",
  actorIdOverride?: string
) {
  try {
    await prisma.auditLog.create({
      data: {
        actorId: actorIdOverride ?? req?.user?.id ?? null,
        action, entity, entityId: entityId ?? null, severity,
        details: (details ?? {}) as object,
        ip: req?.ip ?? null,
      },
    });
  } catch (e) {
    console.error("audit log write failed", e);
  }
}

export async function notify(userId: string, message: string, link?: string) {
  await prisma.notification.create({ data: { userId, message, link } });
}
