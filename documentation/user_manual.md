# User Manual

## Starting and logging in
Open http://localhost:5173. Demo accounts (synthetic; password is the `SEED_PASSWORD` you set in `backend/.env`):

| Role | Email |
|---|---|
| System Administrator | admin@fcng.test |
| Investigator | investigator@fcng.test |
| Forensic Analyst | analyst@fcng.test |
| Supervisor / Auditor | auditor@fcng.test |

Your name and role appear at the top right. Use the door icon to log out.

## What each role can do
| Role | Capabilities |
|---|---|
| Administrator | Users, settings, view all evidence, audit trail, blockchain explorer, reports. Cannot register evidence or change custody |
| Investigator | Create/update cases, register evidence, initiate transfers of evidence they hold, accept transfers addressed to them, reports |
| Forensic Analyst | Accept transfers, record examinations on evidence they hold, verify integrity, reports |
| Supervisor / Auditor | Read all evidence, custody histories, explorer, audit trail, verify integrity, reports |

## Register evidence (Investigator)
1. Create a case under **Cases** (unique reference).
2. Open **Register evidence**, choose the case, fill the details and attach a **synthetic** file (see `demo/`).
3. Submit. The confirmation shows the Evidence ID, SHA-256 and blockchain transaction. If the chain status is FAILED the evidence is saved but not on-chain; use Retry on the evidence page.

## Transfer evidence
1. Investigator: **Transfers** > Initiate a transfer, choose evidence, recipient and reason.
2. Recipient receives a notification (bell icon) and sees the request under "Awaiting your response".
3. Recipient accepts or rejects. Custody changes only on acceptance, after the blockchain record is written.

## Record an examination (Analyst)
**Examinations** > choose evidence you hold, enter start/end, activities, findings, optional report > Save.

## Verify integrity (Analyst or Auditor)
1. **Integrity verification** > choose evidence.
2. Leave the file empty to check the stored file, or attach a copy to test it (the copy is hashed, never stored).
3. Result: VERIFIED, INTEGRITY MISMATCH, RECORD INCONSISTENCY or VERIFICATION UNAVAILABLE, with original, current and blockchain hashes. Mismatches create a critical audit event; nothing is repaired.

## Custody history and blockchain inspection
Open an evidence record. The timeline lists every event with actor, custody change, transaction hash and an on-chain check. Click a transaction hash to see it as reported by the blockchain node.

## Reports
**Reports** (or buttons on the evidence page) generate the chain-of-custody and integrity PDFs. Each report's SHA-256 is added to the custody history. Reports describe technical integrity checks; they do not establish legal admissibility.

## Demonstration script
1. Log in as Investigator; run `npm run demo-files` in `backend` to create `demo/sample_evidence.txt` and `demo/sample_evidence_modified.txt`.
2. Create a case; register `sample_evidence.txt`.
3. Transfer to Amaka Analyst; log in as the analyst and accept.
4. Record an examination; run integrity verification (VERIFIED).
5. Verify again attaching `sample_evidence_modified.txt` (INTEGRITY MISMATCH).
6. Open the custody timeline and download the reports.
