import { Router } from "express";
import crypto from "crypto";
import { z } from "zod";
import { prisma } from "../db";
import { HttpError, asyncHandler, authenticate, requireRole, upload, validate } from "../middleware";
import { audit, notify } from "../audit";
import { sanitizeFilename, sha256, removeStored, storeFile, validateUpload, readStored } from "../files";
import { toBytes32, ZERO_HASH } from "../chain";
import { buildTimeline, getVisibleEvidence, recordCustodyEvent, verifyEvidence, visibleWhere, walletOf } from "../services";

export const evidenceRouter = Router();
export const transfersRouter = Router();
export const examinationsRouter = Router();
export const verificationsRouter = Router();
for (const r of [evidenceRouter, transfersRouter, examinationsRouter, verificationsRouter]) r.use(authenticate);

const text = (max: number, min = 2) => z.string().trim().min(min).max(max);
const uuid = z.string().uuid();

// ------------------------------------------------------------------ list / detail
evidenceRouter.get("/", asyncHandler(async (req, res) => {
  const { q, status, caseId, category } = req.query as Record<string, string | undefined>;
  const filters: any[] = [visibleWhere(req.user!)];
  if (status) filters.push({ status });
  if (caseId) filters.push({ caseId });
  if (category) filters.push({ category });
  if (q) filters.push({ OR: [{ name: { contains: q, mode: "insensitive" } }, { evidenceCode: { contains: q, mode: "insensitive" } }, { originalFilename: { contains: q, mode: "insensitive" } }, { case: { reference: { contains: q, mode: "insensitive" } } }] });
  res.json(await prisma.evidence.findMany({
    where: { AND: filters }, orderBy: { registeredAt: "desc" }, take: 300,
    include: { case: { select: { reference: true, title: true } }, currentCustodian: { select: { id: true, name: true } } },
  }));
}));

evidenceRouter.get("/:id", asyncHandler(async (req, res) => {
  const base = await getVisibleEvidence(req.user!, req.params.id);
  if (!base) throw new HttpError(404, "Evidence not found");
  const ev = await prisma.evidence.findUniqueOrThrow({
    where: { id: base.id },
    include: {
      case: true, registeredBy: { select: { name: true, role: true } }, currentCustodian: { select: { id: true, name: true, role: true } },
      files: { select: { id: true, kind: true, filename: true, size: true, sha256: true, uploadedAt: true } },
      transfers: { orderBy: { createdAt: "desc" }, include: { from: { select: { name: true } }, to: { select: { name: true } } } },
      examinations: { orderBy: { createdAt: "desc" }, include: { analyst: { select: { name: true } } } },
      verifications: { orderBy: { createdAt: "desc" }, take: 1, include: { verifiedBy: { select: { name: true } } } },
    },
  });
  res.json(ev);
}));

evidenceRouter.get("/:id/custody", asyncHandler(async (req, res) => {
  const ev = await getVisibleEvidence(req.user!, req.params.id);
  if (!ev) throw new HttpError(404, "Evidence not found");
  res.json({ evidenceCode: ev.evidenceCode, events: await buildTimeline(ev.id) });
}));

// ------------------------------------------------------------------ registration (Module 4)
const regBody = z.object({
  caseId: uuid, name: text(200), description: text(4000, 3), category: text(100),
  collectionLocation: text(200), collectedAt: z.coerce.date(), collectingOfficer: text(150),
  collectionMethod: text(200), sourceDescription: text(500),
});

evidenceRouter.post("/", requireRole("INVESTIGATOR"), upload.single("file"), validate(regBody), asyncHandler(async (req, res) => {
  const t0 = Date.now();
  const user = req.user!;
  const b = req.body as z.infer<typeof regBody>;
  const file = validateUpload(req.file);
  const c = await prisma.case.findFirst({ where: { id: b.caseId, assignments: { some: { userId: user.id } } } });
  if (!c) throw new HttpError(404, "Case not found or you are not assigned to it");
  if (c.status !== "OPEN") throw new HttpError(409, "Evidence can only be registered against an open case");

  const h0 = process.hrtime.bigint();
  const hash = sha256(file.buffer); // initial SHA-256 of the exact uploaded bytes
  const hashMs = Number(process.hrtime.bigint() - h0) / 1e6;

  const storageRef = await storeFile(file.buffer);
  const filename = sanitizeFilename(file.originalname);
  const code = `EV-${new Date().getFullYear()}-${crypto.randomBytes(3).toString("hex").toUpperCase()}`;
  let evidence;
  try {
    evidence = await prisma.evidence.create({
      data: {
        evidenceCode: code, caseId: c.id, name: b.name, description: b.description, category: b.category,
        originalFilename: filename, fileType: file.mimetype, fileSize: file.size,
        collectionLocation: b.collectionLocation, collectedAt: b.collectedAt, collectingOfficer: b.collectingOfficer,
        collectionMethod: b.collectionMethod, sourceDescription: b.sourceDescription,
        sha256: hash, storageRef, registeredById: user.id, currentCustodianId: user.id,
        files: { create: { kind: "ORIGINAL", filename, storagePath: storageRef, mimeType: file.mimetype, size: file.size, sha256: hash, uploadedById: user.id } },
      },
    });
  } catch (e) { await removeStored(storageRef); throw e; }
  await audit(req, "EVIDENCE_REGISTERED", "evidence", evidence.id, { code, sha256: hash, size: file.size, caseRef: c.reference });

  // On-chain registration: hash + identifiers only, never the file itself.
  const { tx } = await recordCustodyEvent({
    evidenceId: evidence.id, evidenceCode: code, type: "REGISTERED", actor: user, newCustodianId: user.id, evidenceHash: hash,
    description: `Evidence registered and initial SHA-256 recorded (case ${c.reference})`,
    chainFn: "registerEvidence", chainArgs: [code, toBytes32(hash), user.walletAddress, user.walletAddress, `case=${c.reference};file=${filename}`],
  });
  res.status(201).json({
    evidence, sha256: hash, hashMs, registrationMs: Date.now() - t0,
    blockchain: { status: tx.status, txHash: tx.txHash, blockNumber: tx.blockNumber, confirmationMs: tx.confirmationMs, error: tx.error, transactionId: tx.id },
  });
}));

// ------------------------------------------------------------------ controlled file access (logged)
evidenceRouter.get("/:id/file", requireRole("INVESTIGATOR", "ANALYST", "AUDITOR"), asyncHandler(async (req, res) => {
  const ev = await getVisibleEvidence(req.user!, req.params.id);
  if (!ev) throw new HttpError(404, "Evidence not found");
  let buf: Buffer;
  try { buf = await readStored(ev.storageRef); } catch { throw new HttpError(404, "Stored evidence file could not be retrieved"); }
  const { tx } = await recordCustodyEvent({
    evidenceId: ev.id, evidenceCode: ev.evidenceCode, type: "ACCESS", actor: req.user!, evidenceHash: sha256(buf),
    previousCustodianId: ev.currentCustodianId, newCustodianId: ev.currentCustodianId, description: "Evidence file downloaded (read-only access)",
    chainFn: "recordGenericEvent", chainArgs: [ev.evidenceCode, 6, req.user!.walletAddress, toBytes32(sha256(buf)), "file download"],
  });
  res.setHeader("X-Blockchain-Status", tx.status);
  res.setHeader("Content-Disposition", `attachment; filename="${ev.originalFilename.replace(/"/g, "")}"`);
  res.type("application/octet-stream").send(buf);
}));

// ------------------------------------------------------------------ transfers (Module 6)
evidenceRouter.post("/:id/transfer", requireRole("INVESTIGATOR"),
  validate(z.object({ toId: uuid, reason: text(1000, 5) })),
  asyncHandler(async (req, res) => {
    const user = req.user!;
    const ev = await getVisibleEvidence(user, req.params.id);
    if (!ev) throw new HttpError(404, "Evidence not found");
    if (ev.currentCustodianId !== user.id) throw new HttpError(403, "Only the current custodian can initiate a transfer");
    if (await prisma.transferRequest.findFirst({ where: { evidenceId: ev.id, status: "PENDING" } })) throw new HttpError(409, "A transfer for this evidence is already pending");
    const to = await prisma.user.findFirst({ where: { id: req.body.toId, status: "ACTIVE", role: { in: ["ANALYST", "INVESTIGATOR"] } } });
    if (!to) throw new HttpError(400, "Recipient must be an active analyst or investigator");
    if (to.id === user.id) throw new HttpError(400, "You cannot transfer evidence to yourself");

    const t0 = Date.now();
    const transfer = await prisma.$transaction(async (tx) => {
      const t = await tx.transferRequest.create({ data: { evidenceId: ev.id, fromId: user.id, toId: to.id, reason: req.body.reason } });
      if (ev.status !== "FLAGGED") await tx.evidence.update({ where: { id: ev.id }, data: { status: "IN_TRANSIT" } });
      return t;
    });
    await audit(req, "TRANSFER_INITIATED", "evidence", ev.id, { to: to.id, reason: req.body.reason });
    await notify(to.id, `${user.name} wants to transfer evidence ${ev.evidenceCode} to you.`, `/transfers`);
    const { tx } = await recordCustodyEvent({
      evidenceId: ev.id, evidenceCode: ev.evidenceCode, type: "TRANSFER_INITIATED", actor: user, previousCustodianId: user.id, newCustodianId: to.id,
      description: `Transfer requested: ${req.body.reason}`,
      chainFn: "initiateTransfer", chainArgs: [ev.evidenceCode, user.walletAddress, to.walletAddress, user.walletAddress, req.body.reason.slice(0, 200)],
    });
    res.status(201).json({ transfer, transferMs: Date.now() - t0, blockchain: { status: tx.status, txHash: tx.txHash, error: tx.error, confirmationMs: tx.confirmationMs } });
  }));

transfersRouter.get("/", asyncHandler(async (req, res) => {
  const u = req.user!;
  const where = u.role === "ADMIN" || u.role === "AUDITOR" ? {} : { OR: [{ fromId: u.id }, { toId: u.id }] };
  res.json(await prisma.transferRequest.findMany({
    where, orderBy: { createdAt: "desc" }, take: 200,
    include: { evidence: { select: { evidenceCode: true, name: true } }, from: { select: { name: true } }, to: { select: { id: true, name: true } } },
  }));
}));

transfersRouter.post("/:id/respond", requireRole("INVESTIGATOR", "ANALYST"),
  validate(z.object({ decision: z.enum(["ACCEPT", "REJECT"]), note: z.string().trim().max(1000).default("") })),
  asyncHandler(async (req, res) => {
    const user = req.user!;
    const t = await prisma.transferRequest.findUnique({ where: { id: req.params.id }, include: { evidence: true, from: true, to: true } });
    if (!t || t.toId !== user.id) throw new HttpError(404, "Transfer not found");
    if (t.status !== "PENDING") throw new HttpError(409, `This transfer was already ${t.status.toLowerCase()}`);
    const accept = req.body.decision === "ACCEPT";

    // The initiation must be confirmed on-chain first, so the on-chain order matches reality.
    const init = await prisma.custodyEvent.findFirst({ where: { evidenceId: t.evidenceId, type: "TRANSFER_INITIATED" }, orderBy: { createdAt: "desc" }, include: { blockchainTx: true } });
    if (init?.blockchainTx?.status !== "CONFIRMED") throw new HttpError(409, "The transfer request is not yet confirmed on the blockchain. Ask the sender or an administrator to retry it from the Blockchain page.");

    const t0 = Date.now();
    const note = req.body.note || (accept ? "Receipt confirmed" : "Transfer rejected");
    // Chain first: custody is NEVER changed in the database unless the blockchain record was written.
    const { tx, event } = await recordCustodyEvent({
      evidenceId: t.evidenceId, evidenceCode: t.evidence.evidenceCode, type: accept ? "TRANSFER_ACCEPTED" : "TRANSFER_REJECTED", actor: user,
      previousCustodianId: t.fromId, newCustodianId: accept ? t.toId : t.fromId, description: accept ? `Transfer accepted: ${note}` : `Transfer rejected: ${note}`,
      chainFn: accept ? "confirmReceipt" : "rejectTransfer", chainArgs: [t.evidence.evidenceCode, t.from.walletAddress, t.to.walletAddress, user.walletAddress, note.slice(0, 200)],
    });
    if (tx.status !== "CONFIRMED") {
      await prisma.custodyEvent.delete({ where: { id: event.id } }); // the event never happened; the failed tx row stays for retry/audit
      throw new HttpError(502, "The blockchain transaction failed, so custody was NOT changed. The transfer is still pending; please try again.", { error: tx.error });
    }
    await prisma.$transaction(async (db) => {
      const u = await db.transferRequest.updateMany({ where: { id: t.id, status: "PENDING" }, data: { status: accept ? "ACCEPTED" : "REJECTED", respondedAt: new Date(), responseNote: req.body.note || null } });
      if (u.count !== 1) throw new HttpError(409, "Transfer already processed");
      const cur = await db.evidence.findUniqueOrThrow({ where: { id: t.evidenceId } });
      const status = cur.status === "FLAGGED" ? "FLAGGED" : accept && user.role === "ANALYST" ? "UNDER_EXAMINATION" : "REGISTERED";
      await db.evidence.update({ where: { id: t.evidenceId }, data: { status, ...(accept ? { currentCustodianId: t.toId } : {}) } });
    });
    await audit(req, accept ? "TRANSFER_ACCEPTED" : "TRANSFER_REJECTED", "evidence", t.evidenceId, { transferId: t.id, from: t.fromId, to: t.toId });
    await notify(t.fromId, `${user.name} ${accept ? "accepted" : "rejected"} the transfer of ${t.evidence.evidenceCode}.`, `/evidence/${t.evidenceId}`);
    res.json({ status: accept ? "ACCEPTED" : "REJECTED", transferMs: Date.now() - t0, blockchain: { status: tx.status, txHash: tx.txHash, confirmationMs: tx.confirmationMs } });
  }));

// ------------------------------------------------------------------ examination (Module 7)
const examBody = z.object({ startedAt: z.coerce.date(), endedAt: z.coerce.date(), activities: text(4000, 5), findings: text(4000, 3) })
  .refine((v) => v.endedAt >= v.startedAt, { message: "End time must not be before start time", path: ["endedAt"] });

evidenceRouter.post("/:id/examinations", requireRole("ANALYST"), upload.single("file"), validate(examBody), asyncHandler(async (req, res) => {
  const user = req.user!;
  const ev = await getVisibleEvidence(user, req.params.id);
  if (!ev) throw new HttpError(404, "Evidence not found");
  if (ev.currentCustodianId !== user.id) throw new HttpError(403, "Only the current custodian can record examinations");
  const b = req.body as z.infer<typeof examBody>;

  let reportFileId: string | null = null; let reportHash: string | null = null; let ref: string | null = null;
  if (req.file) {
    const f = validateUpload(req.file);
    reportHash = sha256(f.buffer);
    ref = await storeFile(f.buffer);
    const rec = await prisma.evidenceFile.create({ data: { evidenceId: ev.id, kind: "EXAMINATION_REPORT", filename: sanitizeFilename(f.originalname), storagePath: ref, mimeType: f.mimetype, size: f.size, sha256: reportHash, uploadedById: user.id } });
    reportFileId = rec.id;
  }
  // Examination records are additive. The ORIGINAL evidence file is only ever read, never written.
  const exam = await prisma.examinationRecord.create({ data: { evidenceId: ev.id, analystId: user.id, startedAt: b.startedAt, endedAt: b.endedAt, activities: b.activities, findings: b.findings, reportFileId } });
  await audit(req, "EXAMINATION_RECORDED", "evidence", ev.id, { examinationId: exam.id, reportHash });
  const { tx } = await recordCustodyEvent({
    evidenceId: ev.id, evidenceCode: ev.evidenceCode, type: "EXAMINATION", actor: user, evidenceHash: reportHash,
    previousCustodianId: ev.currentCustodianId, newCustodianId: ev.currentCustodianId,
    description: `Examination recorded: ${b.activities.slice(0, 160)}`,
    chainFn: "recordExamination", chainArgs: [ev.evidenceCode, user.walletAddress, reportHash ? toBytes32(reportHash) : ZERO_HASH, `examination ${exam.id}`],
  });
  res.status(201).json({ examination: exam, blockchain: { status: tx.status, txHash: tx.txHash, error: tx.error, confirmationMs: tx.confirmationMs } });
}));

examinationsRouter.get("/", asyncHandler(async (req, res) => {
  res.json(await prisma.examinationRecord.findMany({
    where: { evidence: visibleWhere(req.user!) }, orderBy: { createdAt: "desc" }, take: 200,
    include: { evidence: { select: { id: true, evidenceCode: true, name: true } }, analyst: { select: { name: true } }, reportFile: { select: { filename: true, sha256: true } } },
  }));
}));

// ------------------------------------------------------------------ verification (Module 8)
evidenceRouter.post("/:id/verify", requireRole("ANALYST", "AUDITOR"), upload.single("file"), asyncHandler(async (req, res) => {
  const ev = await getVisibleEvidence(req.user!, req.params.id);
  if (!ev) throw new HttpError(404, "Evidence not found");
  const result = await verifyEvidence(ev.id, req.user!, req.file?.buffer);
  res.json(result);
}));

verificationsRouter.get("/", asyncHandler(async (req, res) => {
  res.json(await prisma.integrityVerification.findMany({
    where: { evidence: visibleWhere(req.user!) }, orderBy: { createdAt: "desc" }, take: 200,
    include: { evidence: { select: { id: true, evidenceCode: true, name: true } }, verifiedBy: { select: { name: true } } },
  }));
}));
