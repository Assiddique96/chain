# Testing and Evaluation

All results are produced by running the code; none are written by hand. Run the tests, then paste or cite the generated files.

## 1. Automated suites
| Suite | Command | Output |
|---|---|---|
| Smart contract tests (Hardhat, 9 tests) | `cd contracts && npm test` | Console output; copy into Chapter 4 |
| Integration + measurement suite (real API, DB, files, chain) | `cd backend && npm run evaluate` | `documentation/evaluation_results.md` and `.json` |

## 2. Test cases and expected outcomes
| Requirement area | Test IDs (in `evaluate.ts`) | Expected outcome |
|---|---|---|
| Successful registration | EVID-01, CHAIN-01 | HTTP 201; blockchain status CONFIRMED with a real tx hash |
| SHA-256 generation | HASH-01 | Server hash equals independently calculated hash |
| File validation | EVID-02, EVID-03 | Disallowed type and content/extension mismatch rejected (400) |
| Transfer + acceptance | XFER-01 to XFER-09 | Custodian unchanged until acceptance; both steps CONFIRMED on-chain; double acceptance blocked |
| Unauthorized attempts / RBAC | AUTH-02, RBAC-00 to RBAC-09, EXAM-03, XFER-05 | 401/403/404 as appropriate |
| Integrity verification | VERIFY-01, VERIFY-04 | VERIFIED |
| Modified evidence detection | VERIFY-02, VERIFY-03, VERIFY-05, TAMPER-01, TAMPER-02 | INTEGRITY_MISMATCH; original hash preserved; evidence flagged only for stored-file mismatch |
| Other outcomes | TAMPER-03, TAMPER-04 | VERIFICATION_UNAVAILABLE; RECORD_INCONSISTENCY |
| Blockchain recording | CHAIN-00, CHAIN-02, EXAM-02 | Transaction decodable directly from the node |
| Custody history retrieval | HIST-01, HIST-02 | All events present; each matches its on-chain record |
| Failed blockchain transactions | FAIL-01 to FAIL-03 | FAILED (never "committed"); retry confirms; second retry refused |
| Audit | AUDIT-01 | CRITICAL security events recorded |
| Report generation | REPORT-01, REPORT-02 | Valid PDF returned |

## 3. Simulated conditions (must be stated in the dissertation)
- Storage tampering, missing file and database/chain disagreement are induced by the script writing directly to the storage directory and database (labelled SIMULATED).
- The failed blockchain transaction uses an in-process fault switch (disabled when `NODE_ENV=production`).
- All evidence is synthetic; the chain is a single local node with automine.

## 4. Measurements collected
SHA-256 time by file size (1 KB to 10 MB), registration time, blockchain confirmation time, transfer and acceptance time, verification time, report generation time, verification accuracy (true/false positives and negatives over `EVAL_RUNS` pristine and single-bit-flipped copies), and authorization pass/fail counts.

## 5. Evaluation criteria
Functional correctness (all test cases pass), integrity detection (no false negatives/positives in the sample), access control (all unauthorized attempts refused), transparency under failure (no false success), and measured latency reported without a pass/fail target.

## 6. Actual results
Run `npm run evaluate` and include `documentation/evaluation_results.md`. Do not reuse numbers from another machine. Record the machine specification (the report includes Node version, OS and CPU count).
