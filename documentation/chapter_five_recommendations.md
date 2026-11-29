# Chapter Five: Summary, Conclusion and Recommendations (working draft)

## 5.1 Summary of implementation findings
Summarise from your own `evaluation_results.md`: [number of tests passed/total], [verification accuracy], [typical registration and confirmation times], [authorization tests passed]. The implementation demonstrates that hashing, an append-only contract, role-based access and audit logging can be combined into a verifiable custody trail for digital evidence.

## 5.2 Conclusion
State only what the evidence supports: the prototype records custody events immutably on a local chain, detects modifications of a file relative to its registered hash, handles blockchain failures without false success, and enforces permissions in the backend. The prototype does not prove legal admissibility; admissibility is a legal determination that depends on lawful acquisition, authentication and certification outside this system. Do not draw legal conclusions without legal sources and expert input.

## 5.3 Limitations
1. Local single-node development chain; no distributed consensus.
2. Custodial gateway signer; users do not sign transactions themselves.
3. Evidence files stored on one server disk; no encryption at rest, backup or key management.
4. Event metadata is plaintext on-chain.
5. Verification can only show a file matches the hash registered at intake; it cannot show the evidence was unaltered before registration.
6. Concurrent acceptance of one transfer by two requests could create an extra on-chain event (database state stays consistent).
7. No multi-factor authentication, no formal penetration test, no load testing.
8. Synthetic data and small samples.

## 5.4 Recommendations
1. Pilot with a permissioned or consortium network (for example Hyperledger Besu or Fabric) shared between agencies.
2. Per-user signing using wallets or hardware-backed keys.
3. Encrypted, replicated evidence storage with key management and retention policy.
4. Multi-factor authentication and an external identity provider.
5. Align workflows with recognised forensic standards (for example ISO/IEC 27037) with legal review for the Nigerian context.
6. Commission an independent security assessment before any operational use.

## 5.5 Future research
Per-user cryptographic signing; anchoring batches of events to reduce cost; privacy-preserving metadata; interoperability between agencies; usability studies with practitioners (this would produce empirical data and must be reported separately); formal verification of the contract.
