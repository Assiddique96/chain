import { ethers, artifacts, network } from "hardhat";
import * as fs from "fs";
import * as path from "path";

// Deploys the contract and writes address + ABI where the backend expects them.
async function main() {
  const [deployer] = await ethers.getSigners();
  const factory = await ethers.getContractFactory("ForensicChainOfCustody");
  const contract = await factory.deploy();
  await contract.waitForDeployment();
  const address = await contract.getAddress();
  const artifact = artifacts.readArtifactSync("ForensicChainOfCustody");
  const out = {
    address,
    network: network.name,
    chainId: Number((await ethers.provider.getNetwork()).chainId),
    deployer: deployer.address,
    deployedAt: new Date().toISOString(),
    abi: artifact.abi,
  };
  const target = path.resolve(__dirname, "../../backend/blockchain/deployment.json");
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(target, JSON.stringify(out, null, 2));
  console.log(`ForensicChainOfCustody deployed at ${address} (local development chain)`);
  console.log(`Deployment info written to ${target}`);
}
main().catch((e) => { console.error(e); process.exit(1); });
