# Chapter Four: Results (working draft)

> Fill the bracketed items after running the system. Everything in this chapter must come from your own runs. No survey or interview results exist in this project; if your dissertation includes participant data, report it in a separate section clearly labelled as empirical research.

## 4.1 Implementation description
Describe the implemented modules using `system_architecture.md`, `database_design.md` and `blockchain_design.md`: React front end, Express API, PostgreSQL via Prisma, `ForensicChainOfCustody` contract on a local Hardhat chain, off-chain storage, SHA-256 hashing, RBAC, audit logging, PDF reports.

## 4.2 Screenshots
Capture with `tools/screenshots.mjs` (saved in `documentation/screenshots/`) or manually:
| Figure | Page | File |
|---|---|---|
| 4.1 | Login | [screenshots/01-login.png] |
| 4.2 | Dashboard | [screenshots/02-dashboard.png] |
| 4.3 | Evidence registration confirmation | [capture manually] |
| 4.4 | Evidence details and custody timeline | [screenshots/evidence-details.png] |
| 4.5 | Integrity verification: VERIFIED | [capture manually] |
| 4.6 | Integrity verification: INTEGRITY MISMATCH | [capture manually] |
| 4.7 | Blockchain explorer | [screenshots/blockchain.png] |
| 4.8 | Audit trail | [screenshots/audit.png] |

## 4.3 Smart contract test results
Paste the output of `cd contracts && npm test`: [paste]

## 4.4 System test results
Insert the tables from `documentation/evaluation_results.md`: summary, test cases, hash timing, latency, verification accuracy. [paste]

## 4.5 Interpretation (write after you have results)
Guidance on what you may legitimately discuss:
- Whether every test case passed and, if not, which failed and why.
- How hash time scales with file size and how it compares with blockchain confirmation time (note: the local chain uses automine and 200 ms receipt polling, so confirmation times are not representative of public networks).
- Whether single-bit modifications were always detected (report the actual counts).
- That authorization tests show backend enforcement, not frontend hiding.
- That simulated conditions (storage/database tampering, forced chain failure) demonstrate detection and handling logic, not real-world attack coverage.

## 4.6 Threats to validity
Single machine, single local node, synthetic data, small sample sizes (`EVAL_RUNS`), measurements include HTTP overhead.
