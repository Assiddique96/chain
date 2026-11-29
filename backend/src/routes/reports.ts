import { Router } from "express";
import PDFDocument from "pdfkit";
import { prisma } from "../db";
import { HttpError, asyncHandler, authenticate } from "../middleware";
import { audit } from "../audit";
import { sha256 } from "../files";
import { toBytes32 } from "../chain";
import { buildTimeline, getVisibleEvidence, recordCustodyEvent } from "../services";

export const reportsRouter = Router();
reportsRouter.use(authenticate);

const DISCLAIMER =
  "Scope of this report: it documents a technical integrity check (SHA-256 comparison between the stored file, the database record and the " +
  "record on a local development blockchain). It does not by itself establish legal admissibility. Admissibility is decided by the court under " +
  "the applicable law and depends on lawful acquisition, authentication and certification procedures that are outside this system. " +
  "This is a research prototype running on a local test blockchain, not a production network.";

const fmt = (d: Date | string) => new Date(d).toISOString().replace("T", " ").slice(0, 19) + " UTC";

function render(build: (doc: PDFKit.PDFDocument) => void): Promise<Buffer> {
  return new Promise((resolve) => {
    const doc = new PDFDocument({ size: "A4", margin: 48, info: { Title: "FORENSIC-CHAIN NG report", Producer: "FORENSIC-CHAIN NG" } });
    const chunks: Buffer[] = [];
    doc.on("data", (c) => chunks.push(c));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    build(doc);
    doc.end();
  });
}
const h1 = (d: PDFKit.PDFDocument, t: string) => d.font("Helvetica-Bold").fontSize(16).fillColor("#0f1b33").text(t).moveDown(0.3);
const h2 = (d: PDFKit.PDFDocument, t: string) => d.moveDown(0.8).font("Helvetica-Bold").fontSize(11.5).fillColor("#0f1b33").text(t).moveDown(0.2);
const kv = (d: PDFKit.PDFDocument, k: string, v: string, mono = false) => {
  d.font("Helvetica-Bold").fontSize(9).fillColor("#444").text(k, { continued: true }).font(mono ? "Courier" : "Helvetica").fillColor("#000").text(`  ${v}`);
};
const para = (d: PDFKit.PDFDocument, t: string) => d.font("Helvetica").fontSize(9).fillColor("#000").text(t);

async function load(req: any) {
  const ev = await getVisibleEvidence(req.user, req.params.id);
  if (!ev) throw new HttpError(404, "Evidence not found");
  const full = await prisma.evidence.findUniqueOrThrow({
    where: { id: ev.id },
    include: { case: true, registeredBy: true, currentCustodian: true, examinations: { orderBy: { createdAt: "asc" }, include: { analyst: true } },
      verifications: { orderBy: { createdAt: "desc" }, take: 10, include: { verifiedBy: true } } },
  });
  return full;
}

async function finish(req: any, res: any, ev: { id: string; evidenceCode: string }, kind: string, pdf: Buffer) {
  const hash = sha256(pdf);
  // The generated report itself is logged on-chain (its SHA-256), so report generation appears in the custody history.
  const { tx } = await recordCustodyEvent({
    evidenceId: ev.id, evidenceCode: ev.evidenceCode, type: "REPORT", actor: req.user, evidenceHash: hash,
    description: `${kind} report generated`, chainFn: "recordGenericEvent", chainArgs: [ev.evidenceCode, 7, req.user.walletAddress, toBytes32(hash), `${kind} report`],
  });
  await audit(req, "REPORT_GENERATED", "evidence", ev.id, { kind, reportSha256: hash });
  res.setHeader("Content-Type", "application/pdf");
  res.setHeader("Content-Disposition", `attachment; filename="${ev.evidenceCode}-${kind}.pdf"`);
  res.setHeader("X-Report-SHA256", hash);
  res.setHeader("X-Blockchain-Status", tx.status);
  res.send(pdf);
}

reportsRouter.get("/evidence/:id/custody", asyncHandler(async (req, res) => {
  const ev = await load(req);
  const timeline = await buildTimeline(ev.id);
  const last = ev.verifications[0];
  const pdf = await render((d) => {
    h1(d, "FORENSIC-CHAIN NG  |  Chain-of-Custody Report");
    para(d, `Generated ${fmt(new Date())} by ${req.user!.name} (${req.user!.role})`);
    h2(d, "1. Investigation");
    kv(d, "Case reference:", ev.case.reference); kv(d, "Title:", ev.case.title); kv(d, "Category:", ev.case.category); kv(d, "Agency:", ev.case.agency);
    h2(d, "2. Evidence identification");
    kv(d, "Evidence ID:", ev.evidenceCode); kv(d, "Name:", ev.name); kv(d, "Category:", ev.category);
    kv(d, "File:", `${ev.originalFilename} (${ev.fileSize} bytes, ${ev.fileType})`);
    kv(d, "Collected:", `${fmt(ev.collectedAt)} at ${ev.collectionLocation} by ${ev.collectingOfficer}`);
    kv(d, "Collection method:", ev.collectionMethod); kv(d, "Source:", ev.sourceDescription);
    kv(d, "Registered:", `${fmt(ev.registeredAt)} by ${ev.registeredBy.name}`); kv(d, "Current custodian:", ev.currentCustodian.name);
    kv(d, "Description:", ev.description);
    h2(d, "3. Integrity");
    kv(d, "Original SHA-256:", ev.sha256, true);
    kv(d, "Latest verification:", last ? `${last.result} on ${fmt(last.createdAt)} by ${last.verifiedBy.name}` : "No verification has been run yet");
    h2(d, "4. Custody timeline");
    for (const e of timeline) {
      d.font("Helvetica-Bold").fontSize(9).fillColor("#0f1b33").text(`${fmt(e.createdAt)}   ${e.type}   (${e.actor.name}, ${e.actor.role})`);
      para(d, e.description);
      if (e.previousCustodian || e.newCustodian) para(d, `Custody: ${e.previousCustodian ?? "-"}  ->  ${e.newCustodian ?? "-"}`);
      d.font("Courier").fontSize(7.5).fillColor("#333").text(`tx: ${e.chain?.txHash ?? e.chain?.status ?? "n/a"}   block: ${e.chain?.blockNumber ?? "-"}   chain check: ${e.verification}`);
      d.moveDown(0.5);
    }
    h2(d, "5. Examination activities");
    if (!ev.examinations.length) para(d, "No examinations recorded.");
    for (const x of ev.examinations) {
      para(d, `${fmt(x.startedAt)} to ${fmt(x.endedAt)} - ${x.analyst.name}`);
      para(d, `Activities: ${x.activities}`); para(d, `Findings: ${x.findings}`); d.moveDown(0.3);
    }
    h2(d, "6. Notice"); para(d, DISCLAIMER);
  });
  await finish(req, res, ev, "chain-of-custody", pdf);
}));

reportsRouter.get("/evidence/:id/integrity", asyncHandler(async (req, res) => {
  const ev = await load(req);
  const reg = await prisma.custodyEvent.findFirst({ where: { evidenceId: ev.id, type: "REGISTERED" }, include: { blockchainTx: true } });
  const last = ev.verifications[0];
  const pdf = await render((d) => {
    h1(d, "FORENSIC-CHAIN NG  |  Evidence Integrity Report");
    para(d, `Generated ${fmt(new Date())} by ${req.user!.name} (${req.user!.role})`);
    h2(d, "Evidence"); kv(d, "Evidence ID:", ev.evidenceCode); kv(d, "Case:", `${ev.case.reference} - ${ev.case.title}`); kv(d, "File:", ev.originalFilename);
    kv(d, "Registered:", `${fmt(ev.registeredAt)} by ${ev.registeredBy.name}`);
    h2(d, "Hash record");
    kv(d, "Original SHA-256 (database):", ev.sha256, true);
    kv(d, "Registration transaction:", reg?.blockchainTx?.txHash ?? "not confirmed on-chain", true);
    h2(d, "Most recent verification");
    if (!last) para(d, "No verification has been run for this evidence item. Run Integrity Verification first.");
    else {
      kv(d, "Result:", last.result); kv(d, "Verified at:", fmt(last.createdAt)); kv(d, "Verified by:", last.verifiedBy.name);
      kv(d, "Source checked:", last.source === "STORED_FILE" ? "Stored evidence file" : "Submitted copy"); kv(d, "Original hash:", last.originalHash, true);
      kv(d, "Calculated hash:", last.currentHash ?? "unavailable", true); kv(d, "Blockchain hash:", last.chainHash ?? "unavailable", true); kv(d, "Note:", last.notes ?? "");
    }
    h2(d, "Verification history (latest 10)");
    for (const v of ev.verifications) para(d, `${fmt(v.createdAt)}  ${v.result}  [${v.source}]  by ${v.verifiedBy.name}`);
    h2(d, "Notice"); para(d, DISCLAIMER);
  });
  await finish(req, res, ev, "integrity", pdf);
}));
