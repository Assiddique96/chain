import { Router } from "express";
import { z } from "zod";
import { prisma } from "../db";
import { HttpError, asyncHandler, authenticate, requireRole, validate } from "../middleware";
import { audit } from "../audit";

export const casesRouter = Router();
casesRouter.use(authenticate);

const scope = (u: { id: string; role: string }) =>
  u.role === "ADMIN" || u.role === "AUDITOR" ? {} : { OR: [{ createdById: u.id }, { assignments: { some: { userId: u.id } } }] };

const include = { createdBy: { select: { name: true } }, assignments: { include: { user: { select: { id: true, name: true, role: true } } } }, _count: { select: { evidence: true } } };

casesRouter.get("/", asyncHandler(async (req, res) => {
  res.json(await prisma.case.findMany({ where: scope(req.user!), include, orderBy: { createdAt: "desc" } }));
}));

casesRouter.get("/:id", asyncHandler(async (req, res) => {
  const c = await prisma.case.findFirst({ where: { AND: [{ id: req.params.id }, scope(req.user!)] }, include });
  if (!c) throw new HttpError(404, "Case not found");
  res.json(c);
}));

const caseBody = z.object({
  reference: z.string().trim().min(3).max(50).regex(/^[A-Za-z0-9\-\/_.]+$/, "Use letters, digits and - / _ . only"),
  title: z.string().trim().min(3).max(200), description: z.string().trim().min(3).max(4000),
  category: z.string().trim().min(2).max(100), agency: z.string().trim().min(2).max(150),
  assigneeIds: z.array(z.string().uuid()).max(30).default([]),
});

casesRouter.post("/", requireRole("INVESTIGATOR"), validate(caseBody), asyncHandler(async (req, res) => {
  const { assigneeIds, ...data } = req.body;
  const ids = [...new Set([req.user!.id, ...assigneeIds])];
  const created = await prisma.case.create({
    data: { ...data, createdById: req.user!.id, assignments: { create: ids.map((userId: string) => ({ userId })) } }, include,
  });
  await audit(req, "CASE_CREATED", "case", created.id, { reference: created.reference });
  res.status(201).json(created);
}));

casesRouter.patch("/:id", requireRole("INVESTIGATOR"),
  validate(caseBody.omit({ reference: true }).partial().extend({ status: z.enum(["OPEN", "CLOSED"]).optional() })),
  asyncHandler(async (req, res) => {
    const existing = await prisma.case.findFirst({ where: { id: req.params.id, createdById: req.user!.id } });
    if (!existing) throw new HttpError(404, "Case not found or you are not its owner");
    const { assigneeIds, ...data } = req.body;
    const updated = await prisma.$transaction(async (tx) => {
      if (assigneeIds) {
        const ids = [...new Set([existing.createdById, ...assigneeIds])] as string[];
        await tx.caseAssignment.deleteMany({ where: { caseId: existing.id } });
        await tx.caseAssignment.createMany({ data: ids.map((userId) => ({ caseId: existing.id, userId })) });
      }
      return tx.case.update({ where: { id: existing.id }, data, include });
    });
    await audit(req, "CASE_UPDATED", "case", existing.id, req.body);
    res.json(updated);
  }));
