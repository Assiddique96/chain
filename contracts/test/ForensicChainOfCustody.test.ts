import { describe, it } from "mocha";
import { expect } from "chai";
import { ethers } from "hardhat";

const H1 = "0x" + "11".repeat(32);
const H2 = "0x" + "22".repeat(32);

describe("ForensicChainOfCustody", () => {
  async function setup() {
    const [admin, recorder, outsider, alice, bob] = await ethers.getSigners();
    const c = await (await ethers.getContractFactory("ForensicChainOfCustody")).deploy();
    await c.setRecorder(recorder.address, true);
    return { c, admin, recorder, outsider, alice, bob };
  }
  const key = (id: string) => ethers.keccak256(ethers.toUtf8Bytes(id));

  it("registers evidence and stores the original hash", async () => {
    const { c, recorder, alice } = await setup();
    await expect(c.connect(recorder).registerEvidence("EV-1", H1, alice.address, alice.address, "registered"))
      .to.emit(c, "CustodyEventRecorded");
    expect(await c.getOriginalHash("EV-1")).to.equal(H1);
    expect(await c.getEventCount("EV-1")).to.equal(1);
    const ev = await c.getFunction("getEvent")("EV-1", 0);
    expect(Number(ev.eventType)).to.equal(0);
    expect(ev.newCustodian).to.equal(alice.address);
    expect(ev.recorder).to.equal(recorder.address);
  });

  it("rejects duplicate registration, empty id and zero hash", async () => {
    const { c, recorder, alice } = await setup();
    await c.connect(recorder).registerEvidence("EV-1", H1, alice.address, alice.address, "");
    await expect(c.connect(recorder).registerEvidence("EV-1", H2, alice.address, alice.address, "")).to.be.revertedWithCustomError(c, "AlreadyRegistered");
    await expect(c.connect(recorder).registerEvidence("", H1, alice.address, alice.address, "")).to.be.revertedWithCustomError(c, "EmptyEvidenceId");
    await expect(c.connect(recorder).registerEvidence("EV-2", ethers.ZeroHash, alice.address, alice.address, "")).to.be.revertedWithCustomError(c, "ZeroHash");
  });

  it("blocks non-recorders from submitting events (authorised submission only)", async () => {
    const { c, outsider, alice } = await setup();
    await expect(c.connect(outsider).registerEvidence("EV-1", H1, alice.address, alice.address, "")).to.be.revertedWithCustomError(c, "NotRecorder");
  });

  it("only admin can manage recorders; revoked recorders lose access", async () => {
    const { c, recorder, outsider, alice } = await setup();
    await expect(c.connect(outsider).setRecorder(outsider.address, true)).to.be.revertedWithCustomError(c, "NotAdmin");
    await c.setRecorder(recorder.address, false);
    await expect(c.connect(recorder).registerEvidence("EV-1", H1, alice.address, alice.address, "")).to.be.revertedWithCustomError(c, "NotRecorder");
  });

  it("updates the on-chain custodian only when receipt is confirmed", async () => {
    const { c, recorder, alice, bob } = await setup();
    const r = c.connect(recorder);
    await r.registerEvidence("EV-1", H1, alice.address, alice.address, "");
    await r.initiateTransfer("EV-1", alice.address, bob.address, alice.address, "analysis");
    expect(await c.currentCustodian(key("EV-1"))).to.equal(alice.address);
    await r.confirmReceipt("EV-1", alice.address, bob.address, bob.address, "received");
    expect(await c.currentCustodian(key("EV-1"))).to.equal(bob.address);
    const h = await c.getHistory("EV-1");
    expect(h.map((e: any) => Number(e.eventType))).to.deep.equal([0, 1, 2]);
  });

  it("rejected transfers leave custodian unchanged", async () => {
    const { c, recorder, alice, bob } = await setup();
    const r = c.connect(recorder);
    await r.registerEvidence("EV-1", H1, alice.address, alice.address, "");
    await r.initiateTransfer("EV-1", alice.address, bob.address, alice.address, "x");
    await r.rejectTransfer("EV-1", alice.address, bob.address, bob.address, "no");
    expect(await c.currentCustodian(key("EV-1"))).to.equal(alice.address);
  });

  it("records examination and verification events with hashes", async () => {
    const { c, recorder, alice } = await setup();
    const r = c.connect(recorder);
    await r.registerEvidence("EV-1", H1, alice.address, alice.address, "");
    await r.recordExamination("EV-1", alice.address, H2, "exam");
    await r.recordVerification("EV-1", alice.address, H1, "VERIFIED");
    const h = await c.getHistory("EV-1");
    expect(h[1].evidenceHash).to.equal(H2);
    expect(h[2].evidenceHash).to.equal(H1);
    expect(await c.totalEvents()).to.equal(3);
  });

  it("refuses events for unregistered evidence and blocks restricted types via generic function", async () => {
    const { c, recorder, alice } = await setup();
    const r = c.connect(recorder);
    await expect(r.initiateTransfer("NOPE", alice.address, alice.address, alice.address, "")).to.be.revertedWithCustomError(c, "NotRegistered");
    await r.registerEvidence("EV-1", H1, alice.address, alice.address, "");
    await expect(r.recordGenericEvent("EV-1", 0, alice.address, H1, "")).to.be.revertedWithCustomError(c, "InvalidEventType");
    await expect(r.recordGenericEvent("EV-1", 2, alice.address, H1, "")).to.be.revertedWithCustomError(c, "InvalidEventType");
    await r.recordGenericEvent("EV-1", 7, alice.address, H1, "report");
  });

  it("is append-only: history is preserved and exposes no edit/delete functions", async () => {
    const { c, recorder, alice } = await setup();
    await c.connect(recorder).registerEvidence("EV-1", H1, alice.address, alice.address, "");
    const before = await c.getFunction("getEvent")("EV-1", 0);
    await c.connect(recorder).recordVerification("EV-1", alice.address, H2, "later");
    const after = await c.getFunction("getEvent")("EV-1", 0);
    expect(after.evidenceHash).to.equal(before.evidenceHash);
    expect(after.timestamp).to.equal(before.timestamp);
    const names = c.interface.fragments.filter((f) => f.type === "function").map((f: any) => f.name);
    expect(names.some((n: string) => /^(edit|update|delete|remove)/i.test(n))).to.equal(false);
    await expect(c.getFunction("getEvent")("EV-1", 99)).to.be.revertedWithCustomError(c, "IndexOutOfRange");
  });
});
