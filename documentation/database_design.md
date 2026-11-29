# Database Design

PostgreSQL, managed with Prisma (`backend/prisma/schema.prisma`). Generate the migration with `npx prisma migrate dev --name init`; the migration SQL is then stored in `backend/prisma/migrations/`.

```mermaid
erDiagram
  User ||--o{ Case : creates
  User ||--o{ CaseAssignment : "assigned to"
  Case ||--o{ CaseAssignment : has
  Case ||--o{ Evidence : contains
  User ||--o{ Evidence : "registers / holds"
  Evidence ||--o{ EvidenceFile : has
  Evidence ||--o{ CustodyEvent : "history"
  Evidence ||--o{ TransferRequest : "transfers"
  Evidence ||--o{ ExaminationRecord : "examined"
  Evidence ||--o{ IntegrityVerification : "verified"
  BlockchainTransaction ||--o{ CustodyEvent : "recorded by"
  User ||--o{ AuditLog : acts
  User ||--o{ Notification : receives
```

## Tables
| Table | Purpose | Key fields |
|---|---|---|
| User | Accounts (role enum replaces a separate Roles table: four fixed roles) | id, email (unique), passwordHash, role, status, walletAddress (unique), lastLoginAt |
| Case | Investigation | reference (unique), title, description, category, agency, status, createdById |
| CaseAssignment | Personnel authorised on a case | composite PK (caseId, userId) |
| Evidence | Evidence metadata | evidenceCode (unique, also the on-chain ID), caseId, name, description, category, originalFilename, fileType, fileSize, collection fields, **sha256 (original, never updated)**, storageRef, status, registeredById, currentCustodianId, registeredAt |
| EvidenceFile | Stored files (ORIGINAL or EXAMINATION_REPORT) | evidenceId, kind, filename, storagePath, mimeType, size, sha256, uploadedById |
| CustodyEvent | Chronological custody history | evidenceId, type, actorId, previous/newCustodianId, description, evidenceHash, blockchainTxId |
| BlockchainTransaction | Real transaction state | kind, status (PENDING/CONFIRMED/FAILED), txHash (unique), blockNumber, eventIndex, payload (retry arguments), error, attempts, confirmationMs |
| TransferRequest | Transfer workflow | evidenceId, fromId, toId, reason, status, responseNote, createdAt, respondedAt |
| ExaminationRecord | Examination activities | evidenceId, analystId, startedAt, endedAt, activities, findings, reportFileId |
| IntegrityVerification | Every verification attempt | evidenceId, verifiedById, result, source, originalHash, currentHash, chainHash, chainTxHash, durationMs |
| AuditLog | Security/audit events | actorId, action, entity, entityId, severity, details (JSON), ip |
| Notification | In-app notifications | userId, message, link, read |

## Constraints and indexes
- Unique: user email, wallet address, case reference, evidence code, blockchain tx hash.
- Foreign keys on every relation; cascade only for CaseAssignment.
- Indexes on evidence (caseId, currentCustodianId, status), custody events (evidenceId+createdAt, type), transfers (evidenceId; toId+status), verifications (evidenceId+createdAt, result), audit (createdAt, severity, entity), notifications (userId+read).
- Normalisation: custodian names are not duplicated; they are resolved from `User`.

## Consistency with the blockchain
- Every custody event row references a `BlockchainTransaction` row whose status is never faked.
- The timeline endpoint re-reads the chain history and marks each event `ON_CHAIN_MATCH` or `ON_CHAIN_MISMATCH`.
- Failed transactions keep their arguments so `retryTransaction` can re-submit exactly the same call; confirmed transactions cannot be retried (no duplicates).
