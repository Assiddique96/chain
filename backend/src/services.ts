/** Shared domain services: visibility rules, custody recording, timeline verification, integrity verification. */
import { Prisma, EventType, VerificationResult } from "@prisma/client";
import { prisma } from "./db";
import { AuthUser } from "./middleware";
import { audit } from "./audit";
import * as chain from "./chain";
import { readStored, sha256 } from "./files";

/** Evidence a user is allowed to see. Admin and Auditor have read access to all evidence. */
export function visibleWhere(u: AuthUser): Prisma.EvidenceWhereInput {
  if (u.role === "ADMIN" || u.role === "AUDITOR") return {};
  return {
    OR: [
      { registeredById: u.id },
      { currentCustodianId: u.id },
      { transfers: { some: { OR: [{ fromId: u.id }, { toId: u.id }] } } },
      { case: { assignments: { some: { userId: u.id } } } },
    ],
  };
}

export async function getVisibleEvidence(u: AuthUser, id: string) {
  const ev = await prisma.evidence.findFirst({ where: { AND: [{ id }, visibleWhere(u)] } });
  return ev; // null => treated as 404 so existence is not leaked
}

interface RecordArgs {
  evidenceId: string; evidenceCode: string; type: EventType; actor: AuthUser;
  previousCustodianId?: string | null; newCustodianId?: string | null;
  description: string; evidenceHash?: string | null;
  chainFn: string; chainArgs: unknown[];
}

/** Records a custody event on the blockchain and in the database. The DB row always links to the
 *  BlockchainTransaction so the true status (PENDING / CONFIRMED / FAILED) stays visible. */
export async function recordCustodyEvent(a: RecordArgs) {
  const tx = await chain.recordOnChain(a.chainFn, a.chainArgs);
  const event = await prisma.custodyEvent.create({
    data: {
      evidenceId: a.evidenceId, type: a.type, actorId: a.actor.id,
      previousCustodianId: a.previousCustodianId ?? null, newCustodianId: a.newCustodianId ?? null,
      description: a.description, evidenceHash: a.evidenceHash ?? null, blockchainTxId: tx.id,
    },
  });
  if (tx.status === "FAILED")
    await audit(null, "BLOCKCHAIN_TX_FAILED", "evidence", a.evidenceId, { type: a.type, error: tx.error, txRecord: tx.id }, "WARNING", a.actor.id);
  return { event, tx };
}

export const walletOf = async (userId: string) => (await prisma.user.findUniqueOrThrow({ where: { id: userId } })).walletAddress;

/** Builds the custody timeline from database records and cross-checks each event against the chain. */
export async function buildTimeline(evidenceId: string) {
  const ev = await prisma.evidence.findUniqueOrThrow({ where: { id: evidenceId } });
  const events = await prisma.custodyEvent.findMany({
    where: { evidenceId }, orderBy: { createdAt: "asc" }, include: { actor: { select: { name: true, role: true, walletAddress: true } }, blockchainTx: true },
  });
  const userIds = [...new Set(events.flatMap((e) => [e.previousCustodianId, e.newCustodianId]).filter(Boolean) as string[])];
  const users = await prisma.user.findMany({ where: { id: { in: userIds } }, select: { id: true, name: true } });
  const nameOf = new Map(users.map((u) => [u.id, u.name]));

  let onChain: chain.ChainEvent[] | null = null;
  try { onChain = await chain.getHistory(ev.evidenceCode); } catch { onChain = null; }

  return events.map((e) => {
    const tx = e.blockchainTx;
    let verification: "ON_CHAIN_MATCH" | "ON_CHAIN_MISMATCH" | "PENDING" | "FAILED" | "CHAIN_UNAVAILABLE" = "PENDING";
    if (tx?.status === "FAILED") verification = "FAILED";
    else if (tx?.status === "CONFIRMED") {
      const c = tx.eventIndex != null && onChain ? onChain[tx.eventIndex] : undefined;
      if (!onChain) verification = "CHAIN_UNAVAILABLE";
      else if (!c) verification = "ON_CHAIN_MISMATCH";
      else {
        const expectedHash = (e.evidenceHash ?? "0".repeat(64)).toLowerCase();
        const ok = c.eventType === e.type && c.evidenceHash === expectedHash && c.actor.toLowerCase() === e.actor.walletAddress.toLowerCase();
        verification = ok ? "ON_CHAIN_MATCH" : "ON_CHAIN_MISMATCH";
      }
    }
    return {
      id: e.id, type: e.type, createdAt: e.createdAt, description: e.description, evidenceHash: e.evidenceHash,
      actor: { name: e.actor.name, role: e.actor.role },
      previousCustodian: e.previousCustodianId ? nameOf.get(e.previousCustodianId) ?? null : null,
      newCustodian: e.newCustodianId ? nameOf.get(e.newCustodianId) ?? null : null,
      chain: tx ? { id: tx.id, status: tx.status, txHash: tx.txHash, blockNumber: tx.blockNumber, eventIndex: tx.eventIndex, error: tx.error, confirmationMs: tx.confirmationMs } : null,
      verification,
    };
  });
}

/** Integrity verification. The original hash is only READ; nothing is ever overwritten or repaired. */
export async function verifyEvidence(evidenceId: string, user: AuthUser, submittedCopy?: Buffer) {
  const t0 = Date.now();
  const ev = await prisma.evidence.findUniqueOrThrow({ where: { id: evidenceId } });
  const source = submittedCopy ? "SUBMITTED_COPY" : "STORED_FILE";

  let currentHash: string | null = null;
  if (submittedCopy) currentHash = sha256(submittedCopy);
  else { try { currentHash = sha256(await readStored(ev.storageRef)); } catch { currentHash = null; } }

  let chainHash: string | null = null;
  try { chainHash = await chain.getOriginalHash(ev.evidenceCode); } catch { chainHash = null; }

  const regEvent = await prisma.custodyEvent.findFirst({ where: { evidenceId, type: "REGISTERED" }, include: { blockchainTx: true } });
  const regTxHash = regEvent?.blockchainTx?.txHash ?? null;

  let result: VerificationResult;
  if (currentHash === null || chainHash === null) result = "VERIFICATION_UNAVAILABLE";
  else if (chainHash !== ev.sha256) result = "RECORD_INCONSISTENCY";   // DB and chain disagree
  else if (currentHash !== ev.sha256) result = "INTEGRITY_MISMATCH";   // file differs from registered hash
  else result = "VERIFIED";

  const record = await prisma.integrityVerification.create({
    data: {
      evidenceId, verifiedById: user.id, result, source, originalHash: ev.sha256, currentHash, chainHash, chainTxHash: regTxHash,
      durationMs: Date.now() - t0,
      notes: result === "VERIFIED" ? "Calculated hash matches the registered and on-chain hash." :
        result === "INTEGRITY_MISMATCH" ? "Calculated hash differs from the originally registered hash." :
        result === "RECORD_INCONSISTENCY" ? "Database hash and blockchain hash do not agree." : "File or blockchain record could not be retrieved.",
    },
  });

  const bad = result === "INTEGRITY_MISMATCH" || result === "RECORD_INCONSISTENCY";
  if (bad) {
    await audit(null, "SECURITY_INTEGRITY_ALERT", "evidence", evidenceId, { result, source, originalHash: ev.sha256, currentHash, chainHash }, "CRITICAL", user.id);
    // Only a problem with the STORED record flags the evidence. A mismatching submitted copy proves only that the copy differs.
    if (source === "STORED_FILE") await prisma.evidence.update({ where: { id: evidenceId }, data: { status: "FLAGGED" } });
  } else {
    await audit(null, "INTEGRITY_VERIFICATION", "evidence", evidenceId, { result, source }, result === "VERIFIED" ? "INFO" : "WARNING", user.id);
  }

  // Record the verification on-chain (observed hash is the hash actually calculated)
  const { tx } = await recordCustodyEvent({
    evidenceId, evidenceCode: ev.evidenceCode, type: "VERIFICATION", actor: user,
    description: `Integrity verification (${source}): ${result}`, evidenceHash: currentHash,
    previousCustodianId: ev.currentCustodianId, newCustodianId: ev.currentCustodianId,
    chainFn: "recordVerification", chainArgs: [ev.evidenceCode, user.walletAddress, currentHash ? chain.toBytes32(currentHash) : chain.ZERO_HASH, `${result} source=${source}`],
  });
  return { ...record, blockchainTransaction: { status: tx.status, txHash: tx.txHash, error: tx.error }, evidenceCode: ev.evidenceCode, verifiedBy: user.name };
}
