# Blockchain Design

**Environment:** Hardhat local development network (chainId 31337, automine). This is a proof-of-concept chain, not a decentralised production network.

## Contract: `ForensicChainOfCustody.sol`
- **Access control:** the deployer is `admin`; only `admin` can call `setRecorder`. Only addresses flagged as recorders can submit events (the backend gateway wallet).
- **Append-only:** events are pushed to a per-evidence array. There are no edit or delete functions (asserted by an automated test).
- **Functions:** `registerEvidence`, `initiateTransfer`, `confirmReceipt`, `rejectTransfer`, `recordExamination`, `recordVerification`, `recordGenericEvent` (ACCESS, REPORT, DISPOSITION only), and read functions `getOriginalHash`, `getEventCount`, `getEvent`, `getHistory`.
- **Rules:** duplicate registration, empty ID, zero hash, unregistered evidence and restricted event types revert with custom errors. Only `confirmReceipt` changes the on-chain custodian.
- **Events emitted:** `CustodyEventRecorded(evidenceKey, evidenceId, eventType, index, actor, timestamp)` and `RecorderUpdated`.

### Event record
| Field | Meaning |
|---|---|
| evidenceId | Application evidence code (e.g. EV-2026-1A2B3C) |
| eventType | REGISTERED, TRANSFER_INITIATED, TRANSFER_ACCEPTED, TRANSFER_REJECTED, EXAMINATION, VERIFICATION, ACCESS, REPORT, DISPOSITION |
| previousCustodian / newCustodian | Wallet addresses of the users involved |
| timestamp | Block timestamp |
| metadata | Short description or reference (no sensitive content) |
| evidenceHash | SHA-256 relevant to the event (original hash, observed hash, report hash) |
| actor | Wallet address of the acting user |
| recorder | `msg.sender`, i.e. the gateway that submitted the transaction |

## On-chain vs off-chain
| On-chain | Off-chain (database / storage) |
|---|---|
| Evidence code, SHA-256 digests, event type, custodians (wallet addresses), timestamps, short metadata | Evidence files, descriptions, collection details, user identities, case data, examination text, reports, audit logs |

## Workflows
1. **Registration:** hash -> store -> DB -> `registerEvidence`.
2. **Transfer:** `initiateTransfer` -> recipient accepts -> `confirmReceipt` (custodian changes on-chain and in DB only after confirmation).
3. **Examination:** DB record -> `recordExamination` (report hash if a report is uploaded).
4. **Verification:** `getOriginalHash` is read and compared; the observed hash is written with `recordVerification`.
5. **Retrieval/inspection:** `getHistory` for timeline cross-checking; explorer decodes the real transaction from the node.

## Deployment
`cd contracts && npm run deploy:local` writes `backend/blockchain/deployment.json` (address, chainId, ABI). The contract address and ABI are read from this file; no address is hard-coded.

## Important caveat
Restarting `hardhat node` wipes the chain. The database would then reference transactions that no longer exist (verification would report VERIFICATION_UNAVAILABLE). After restarting the node, redeploy and reset the database (`npx prisma migrate reset`, then `npm run seed`).

## Limitations
- **Custodial gateway:** users do not sign their own transactions; the gateway signs and passes the user's address as data. A production design would use per-user signing (wallets, HSM, or an enterprise identity layer).
- **Single node:** tamper-evidence relies on the node's history; no multi-party consensus is demonstrated.
- **Public metadata:** event metadata is stored in clear text on-chain; keep it free of personal data.
