# System Requirements

## Functional requirements
| ID | Requirement |
|---|---|
| FR-01 | Authenticate users and enforce four roles (Administrator, Investigator, Forensic Analyst, Supervisor/Auditor) in the backend |
| FR-02 | Administrator creates users, assigns roles, enables/disables accounts |
| FR-03 | Investigator creates cases with unique references and assigns personnel |
| FR-04 | Register evidence with metadata and file; generate SHA-256; store the file off-chain |
| FR-05 | Record each registration and custody event as a blockchain transaction |
| FR-06 | Transfer evidence: request, notify, accept/reject, update custodian only after recorded acceptance |
| FR-07 | Analyst records examination start/end, activities, findings and optional report |
| FR-08 | Verify integrity (stored file or submitted copy) against the database and blockchain; report one of four outcomes |
| FR-09 | Show a chronological custody timeline from real records with a per-event chain check |
| FR-10 | Generate chain-of-custody and integrity PDF reports with an admissibility disclaimer |
| FR-11 | Provide dashboard, explorer, audit trail, notifications |
| FR-12 | Handle failed blockchain transactions with PENDING/FAILED status and safe retry |

## Non-functional requirements
| ID | Requirement |
|---|---|
| NFR-01 | Security: hashed passwords, backend RBAC, input validation, file validation, no secrets in the frontend |
| NFR-02 | Integrity: original hash never overwritten; no silent repair |
| NFR-03 | Traceability: audit log for security-relevant actions |
| NFR-04 | Usability: responsive layout, confirmation dialogs for sensitive actions |
| NFR-05 | Maintainability: modular TypeScript code, documented configuration |
| NFR-06 | Performance: measured and reported (see `evaluation_results.md`); no fixed target is claimed |
| NFR-07 | Portability: runnable locally with documented commands |

## Hardware (development)
Any modern laptop/desktop: 4 GB RAM minimum (8 GB recommended), 2+ CPU cores, 2 GB free disk.

## Software
Node.js 20 LTS or newer (22 tested for syntax checking), npm 10+, PostgreSQL 16 (via Docker Compose or local install), Docker (optional), a current Chromium-based browser or Firefox.
