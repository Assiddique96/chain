# System Architecture

FORENSIC-CHAIN NG is a research proof of concept. The blockchain is a **local Hardhat development chain**, not a decentralised production network.

## 1. Layers

| Layer | Technology | Responsibility |
|---|---|---|
| Presentation | React, TypeScript, Tailwind CSS, Recharts, Lucide | Login, dashboard, case/evidence/transfer/examination/verification screens, explorer, audit, reports |
| Application | Node.js, Express, TypeScript, Zod | Authentication, RBAC, business rules, hashing, verification, PDF reports |
| Database | PostgreSQL + Prisma | Users, cases, evidence metadata, custody events, transfers, examinations, verifications, blockchain transaction records, audit logs, notifications |
| Blockchain | Solidity `ForensicChainOfCustody`, Hardhat node, ethers.js v6 | Append-only, tamper-evident record of custody events and hashes |
| Evidence storage | Server file system (`backend/storage`), random file names, read-only mode | Actual evidence files (never on-chain) |

```mermaid
flowchart LR
  UI[React SPA] -- "REST + httpOnly cookie" --> API[Express API]
  API --> DB[(PostgreSQL)]
  API --> FS[(Evidence storage - off-chain)]
  API -- "ethers.js (gateway signer)" --> CH[Hardhat node + ForensicChainOfCustody]
```

## 2. Data flow: evidence registration
1. Investigator submits metadata + file (multipart) to `POST /api/evidence`.
2. Backend checks role, case assignment, extension allow-list, declared MIME type, magic bytes and size limit.
3. SHA-256 is calculated over the uploaded bytes.
4. File is written off-chain under a random name and marked read-only.
5. Evidence + file rows are stored (the original hash is never updated afterwards).
6. A `BlockchainTransaction` row is created as PENDING; `registerEvidence` is sent to the node and awaited.
7. Row becomes CONFIRMED (tx hash, block, event index, confirmation time) or FAILED (error text, arguments kept for retry).
8. A `CustodyEvent` row links the event to that transaction row. The response reports the true chain status.

## 3. Data flow: transfer
`initiateTransfer` is written on-chain when the request is created. On acceptance the **chain write happens first**; the database custodian changes only if that transaction is CONFIRMED. If it fails, the API answers 502, custody is unchanged and the transfer stays pending.

## 4. Security architecture
- **Authentication**: bcrypt (cost 12) password hashes; JWT in an `httpOnly`, `SameSite=Strict` cookie (`Secure` in production); account status and role re-read from the database on every request; login rate limiting; uniform error for bad user/password.
- **Authorization**: every route declares allowed roles (`requireRole`) and object-level visibility (`visibleWhere`). Invisible records return 404.
- **Input handling**: Zod validation for every body/query; Prisma parameterised queries (no string-built SQL); sanitised filenames; server-generated storage names.
- **Files**: allow-list (no executables/scripts), size cap, magic-byte checks, read-only storage, examination never rewrites the original.
- **Integrity**: SHA-256 comparison of file vs database vs blockchain; mismatch creates a CRITICAL audit event and flags the evidence without altering the original hash.
- **Auditability**: `AuditLog` for logins, denials, registrations, transfers, examinations, verifications, reports, user changes; on-chain events for custody-relevant actions.
- **Secrets**: only in environment variables (`.env.example` provided); no secrets in frontend code.
- **HTTP**: Helmet headers, CORS restricted to the configured origin, 100 KB JSON body limit, generic 500 errors (details only in server log).

## 5. Known architectural limits (see Chapter 5 notes)
- Single gateway signer submits all transactions; the acting user's wallet address is passed as data, not as a signature.
- Single local node: no distributed consensus, so tamper-resistance is demonstrated, not production-grade.
- Evidence files are on one server disk; no encryption at rest or backup is implemented.
