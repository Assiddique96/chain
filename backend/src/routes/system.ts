import { Router } from "express";
import { z } from "zod";
import { prisma } from "../db";
import { HttpError, asyncHandler, authenticate, requireRole, validate } from "../middleware";
import { audit } from "../audit";
import * as chain from "../chain";
import { visibleWhere } from "../services";
import { config, isProd } from "../config";
import { ALLOWED_EXTENSIONS } from "../files";

export const dashboardRouter = Router();
export const blockchainRouter = Router();
export const auditRouter = Router();
export const settingsRouter = Router();
for (const r of [dashboardRouter, blockchainRouter, auditRouter, settingsRouter]) r.use(authenticate);

// ---------------------------------------------------------------- dashboard (all figures computed from the database)
dashboardRouter.get("/", asyncHandler(async (req, res) => {
  const u = req.user!;
  const vis = visibleWhere(u);
  const [totalEvidence, activeCases, awaiting, flagged, byCategory, byType, byResult, recentEvents, verifs, chainStatus] = await Promise.all([
    prisma.evidence.count({ where: vis }),
    prisma.case.count({ where: { status: "OPEN", ...(u.role === "ADMIN" || u.role === "AUDITOR" ? {} : { OR: [{ createdById: u.id }, { assignments: { some: { userId: u.id } } }] }) } }),
    prisma.transferRequest.count({ where: { status: "PENDING", evidence: vis } }),
    prisma.evidence.count({ where: { AND: [vis, { status: "FLAGGED" }] } }),
    prisma.evidence.groupBy({ by: ["category"], where: vis, _count: { _all: true } }),
    prisma.custodyEvent.groupBy({ by: ["type"], where: { evidence: vis }, _count: { _all: true } }),
    prisma.integrityVerification.groupBy({ by: ["result"], where: { evidence: vis }, _count: { _all: true } }),
    prisma.custodyEvent.findMany({ where: { evidence: vis }, orderBy: { createdAt: "desc" }, take: 8,
      include: { actor: { select: { name: true } }, evidence: { select: { id: true, evidenceCode: true } }, blockchainTx: { select: { status: true, txHash: true } } } }),
    prisma.integrityVerification.findMany({ where: { evidence: vis }, orderBy: { createdAt: "desc" }, select: { evidenceId: true, result: true } }),
    chain.getStatus(),
  ]);
  const latest = new Map<string, string>();
  for (const v of verifs) if (!latest.has(v.evidenceId)) latest.set(v.evidenceId, v.result);
  const verified = [...latest.values()].filter((r) => r === "VERIFIED").length;
  const recentActivity = u.role === "ADMIN" || u.role === "AUDITOR"
    ? await prisma.auditLog.findMany({ orderBy: { createdAt: "desc" }, take: 8, include: { actor: { select: { name: true } } } })
    : await prisma.auditLog.findMany({ where: { actorId: u.id }, orderBy: { createdAt: "desc" }, take: 8, include: { actor: { select: { name: true } } } });
  res.json({
    cards: { totalEvidence, activeCases, awaitingTransferAcceptance: awaiting, verifiedEvidence: verified, integrityMismatches: flagged },
    charts: {
      evidenceByCategory: byCategory.map((r) => ({ name: r.category, value: r._count._all })),
      eventsByType: byType.map((r) => ({ name: r.type, value: r._count._all })),
      verificationsByResult: byResult.map((r) => ({ name: r.result, value: r._count._all })),
    },
    recentEvents, recentActivity, blockchain: chainStatus,
  });
}));

// ---------------------------------------------------------------- blockchain explorer
blockchainRouter.get("/status", asyncHandler(async (_req, res) => { res.json(await chain.getStatus()); }));

blockchainRouter.get("/transactions", requireRole("ADMIN", "AUDITOR"), asyncHandler(async (req, res) => {
  const status = req.query.status as string | undefined;
  res.json(await prisma.blockchainTransaction.findMany({
    where: status ? { status: status as any } : {}, orderBy: { createdAt: "desc" }, take: 300,
    include: { custodyEvents: { select: { type: true, evidence: { select: { id: true, evidenceCode: true } }, actor: { select: { name: true } } } } },
  }));
}));

blockchainRouter.get("/tx/:hash", validate(z.object({}).passthrough(), "query"), asyncHandler(async (req, res) => {
  const hash = req.params.hash;
  if (!/^0x[0-9a-fA-F]{64}$/.test(hash)) throw new HttpError(400, "Invalid transaction hash");
  const u = req.user!;
  if (u.role !== "ADMIN" && u.role !== "AUDITOR") {
    const linked = await prisma.custodyEvent.findFirst({ where: { blockchainTx: { txHash: hash }, evidence: visibleWhere(u) } });
    if (!linked) throw new HttpError(404, "Transaction not found");
  }
  let info;
  try { info = await chain.inspectTransaction(hash); } catch { throw new HttpError(502, "Blockchain node is not reachable"); }
  if (!info) throw new HttpError(404, "Transaction not found on the local chain");
  res.json(info);
}));

blockchainRouter.post("/transactions/:id/retry", asyncHandler(async (req, res) => {
  const u = req.user!;
  const row = await prisma.blockchainTransaction.findUnique({ where: { id: req.params.id }, include: { custodyEvents: { select: { actorId: true } } } });
  if (!row) throw new HttpError(404, "Transaction record not found");
  if (u.role !== "ADMIN" && !row.custodyEvents.some((e) => e.actorId === u.id)) throw new HttpError(403, "Only an administrator or the original actor can retry this transaction");
  if (row.status !== "FAILED") throw new HttpError(409, "Only FAILED transactions can be retried");
  const updated = await chain.retryTransaction(row.id);
  await audit(req, "BLOCKCHAIN_TX_RETRY", "blockchain_transaction", row.id, { result: updated.status, error: updated.error });
  res.json({ status: updated.status, txHash: updated.txHash, error: updated.error });
}));

// ---------------------------------------------------------------- audit trail
auditRouter.get("/", requireRole("ADMIN", "AUDITOR"), asyncHandler(async (req, res) => {
  const { severity, q } = req.query as Record<string, string | undefined>;
  res.json(await prisma.auditLog.findMany({
    where: { ...(severity ? { severity: severity as any } : {}), ...(q ? { OR: [{ action: { contains: q, mode: "insensitive" } }, { entity: { contains: q, mode: "insensitive" } }] } : {}) },
    orderBy: { createdAt: "desc" }, take: 300, include: { actor: { select: { name: true, role: true } } },
  }));
}));

// ---------------------------------------------------------------- settings (read-only configuration + test hook)
settingsRouter.get("/", requireRole("ADMIN"), asyncHandler(async (_req, res) => {
  res.json({
    environment: config.nodeEnv, storageDir: config.storageDir, maxUploadMb: config.maxUploadBytes / 1048576, allowedFileTypes: ALLOWED_EXTENSIONS,
    sessionLifetime: config.jwtExpiresIn, passwordHashing: "bcrypt (cost 12)", hashAlgorithm: "SHA-256", blockchain: await chain.getStatus(),
    users: await prisma.user.count(), faultInjectionAvailable: !isProd,
  });
}));

settingsRouter.post("/chain-fault", requireRole("ADMIN"), validate(z.object({ enabled: z.boolean() })), asyncHandler(async (req, res) => {
  if (isProd) throw new HttpError(403, "Fault injection is disabled in production");
  chain.setSimulatedFault(req.body.enabled);
  await audit(req, "SIMULATED_CHAIN_FAULT", "system", null, { enabled: req.body.enabled }, "WARNING");
  res.json({ simulatedFault: req.body.enabled });
}));
