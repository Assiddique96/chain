/**
 * Blockchain gateway. All on-chain writes go through recordOnChain():
 *  1. a BlockchainTransaction row is created with status PENDING (arguments stored for retry)
 *  2. the transaction is really submitted to the local Hardhat node and awaited
 *  3. the row becomes CONFIRMED (txHash, block, event index) or FAILED (error text)
 * A failure is never reported as success; failed rows can be retried with retryTransaction().
 */
import fs from "fs";
import path from "path";
import { Contract, JsonRpcProvider, Wallet } from "ethers";
import { prisma } from "./db";
import { config } from "./config";

const DEPLOYMENT_FILE = path.resolve(__dirname, "../blockchain/deployment.json");
export const EVENT_TYPES = ["REGISTERED", "TRANSFER_INITIATED", "TRANSFER_ACCEPTED", "TRANSFER_REJECTED", "EXAMINATION", "VERIFICATION", "ACCESS", "REPORT", "DISPOSITION"] as const;
export const ZERO_HASH = "0x" + "0".repeat(64);
export const toBytes32 = (hex: string) => "0x" + hex.toLowerCase();
const fromBytes32 = (b: string) => b.replace(/^0x/, "").toLowerCase();

const provider = new JsonRpcProvider(config.rpcUrl, undefined, { batchMaxCount: 1, cacheTimeout: -1 });
provider.pollingInterval = 200; // fast receipt polling so measured confirmation times are not dominated by the 4s default
const signer = new Wallet(config.signerKey, provider);

let deployment: { address: string; abi: any[]; chainId: number; deployedAt: string; network: string } | null = null;
let contract: Contract | null = null;
function load() {
  if (contract) return contract;
  if (!fs.existsSync(DEPLOYMENT_FILE)) throw new Error("Contract not deployed. Run: cd contracts && npm run deploy:local");
  deployment = JSON.parse(fs.readFileSync(DEPLOYMENT_FILE, "utf8"));
  contract = new Contract(deployment!.address, deployment!.abi, signer);
  return contract;
}
export const getContract = load;

// ---- simulated-fault switch used ONLY by the "failed blockchain transaction" test (disabled in production)
let simulateFault = false;
export const setSimulatedFault = (v: boolean) => { simulateFault = v; };
export const isSimulatedFault = () => simulateFault;

// ---- serialise submissions so one signer never reuses a nonce
let queue: Promise<unknown> = Promise.resolve();
const enqueue = <T>(fn: () => Promise<T>): Promise<T> => {
  const p = queue.then(fn, fn);
  queue = p.catch(() => undefined);
  return p;
};

async function attempt(id: string) {
  const row = await prisma.blockchainTransaction.findUniqueOrThrow({ where: { id } });
  const { fn, args } = row.payload as { fn: string; args: unknown[] };
  const started = Date.now();
  await prisma.blockchainTransaction.update({ where: { id }, data: { attempts: { increment: 1 }, status: "PENDING", error: null } });
  try {
    if (simulateFault) throw new Error("SIMULATED_FAULT: blockchain submission disabled for testing");
    const c = load();
    const nonceHex: string = await provider.send("eth_getTransactionCount", [signer.address, "pending"]);
    const tx = await (c as any)[fn](...args, { nonce: parseInt(nonceHex, 16) });
    const receipt = await tx.wait();
    let eventIndex: number | null = null;
    for (const log of receipt.logs) {
      try {
        const parsed = c.interface.parseLog(log);
        if (parsed?.name === "CustodyEventRecorded") eventIndex = Number(parsed.args.index);
      } catch { /* log from another contract */ }
    }
    return prisma.blockchainTransaction.update({
      where: { id },
      data: { status: "CONFIRMED", txHash: tx.hash, blockNumber: receipt.blockNumber, eventIndex, confirmationMs: Date.now() - started, confirmedAt: new Date(), error: null },
    });
  } catch (e: any) {
    const msg = String(e?.shortMessage ?? e?.reason ?? e?.message ?? e).slice(0, 500);
    return prisma.blockchainTransaction.update({ where: { id }, data: { status: "FAILED", error: msg } });
  }
}

export async function recordOnChain(fn: string, args: unknown[]) {
  const row = await prisma.blockchainTransaction.create({ data: { kind: fn, payload: { fn, args } as object } });
  return enqueue(() => attempt(row.id));
}

export async function retryTransaction(id: string) {
  const row = await prisma.blockchainTransaction.findUniqueOrThrow({ where: { id } });
  if (row.status !== "FAILED") throw new Error("Only FAILED transactions can be retried");
  return enqueue(() => attempt(id));
}

// ---------------------------------------------------------------- read helpers
export async function getOriginalHash(evidenceCode: string): Promise<string> {
  return fromBytes32(await load().getOriginalHash(evidenceCode));
}

export interface ChainEvent {
  index: number; eventType: string; previousCustodian: string; newCustodian: string;
  timestamp: number; metadata: string; evidenceHash: string; actor: string; recorder: string;
}
export async function getHistory(evidenceCode: string): Promise<ChainEvent[]> {
  const raw = await load().getHistory(evidenceCode);
  return raw.map((e: any, i: number) => ({
    index: i, eventType: EVENT_TYPES[Number(e.eventType)], previousCustodian: e.previousCustodian, newCustodian: e.newCustodian,
    timestamp: Number(e.timestamp), metadata: e.metadata, evidenceHash: fromBytes32(e.evidenceHash), actor: e.actor, recorder: e.recorder,
  }));
}

export async function getStatus() {
  const base = {
    network: "Local development blockchain (Hardhat) - proof of concept, not a production network",
    rpcUrl: config.rpcUrl, simulatedFault: simulateFault,
  };
  try {
    const c = load();
    const [blockNumber, net, total, authorised] = await Promise.all([
      provider.getBlockNumber(), provider.getNetwork(), c.totalEvents(), c.recorders(signer.address),
    ]);
    return { ...base, connected: true, chainId: Number(net.chainId), blockNumber, contractAddress: deployment!.address,
      deployedAt: deployment!.deployedAt, gatewayAddress: signer.address, gatewayAuthorised: Boolean(authorised), totalOnChainEvents: Number(total) };
  } catch (e: any) {
    return { ...base, connected: false, error: String(e?.shortMessage ?? e?.message ?? e).slice(0, 200) };
  }
}

/** Looks up a transaction directly on the node and decodes the contract call. */
export async function inspectTransaction(hash: string) {
  const c = load();
  const [tx, receipt] = await Promise.all([provider.getTransaction(hash), provider.getTransactionReceipt(hash)]);
  if (!tx || !receipt) return null;
  const block = await provider.getBlock(receipt.blockNumber);
  const parsed = c.interface.parseTransaction({ data: tx.data });
  return {
    hash, blockNumber: receipt.blockNumber, blockHash: receipt.blockHash, timestamp: block?.timestamp ?? null,
    from: tx.from, to: tx.to, status: receipt.status === 1 ? "success" : "reverted", gasUsed: receipt.gasUsed.toString(),
    function: parsed?.name ?? null,
    arguments: parsed ? parsed.fragment.inputs.map((inp, i) => ({ name: inp.name, value: String(parsed.args[i]) })) : [],
  };
}

export const wallet = { address: signer.address };
