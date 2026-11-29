import "dotenv/config";
import bcrypt from "bcryptjs";
import { Wallet } from "ethers";
import { PrismaClient, Role } from "@prisma/client";

const prisma = new PrismaClient();
const password = process.env.SEED_PASSWORD ?? "";

// Synthetic demonstration accounts only.
const users: { name: string; email: string; role: Role; department: string }[] = [
  { name: "Ada Administrator", email: "admin@fcng.test", role: "ADMIN", department: "ICT Unit" },
  { name: "Ibrahim Investigator", email: "investigator@fcng.test", role: "INVESTIGATOR", department: "Cybercrime Unit" },
  { name: "Amaka Analyst", email: "analyst@fcng.test", role: "ANALYST", department: "Digital Forensics Laboratory" },
  { name: "Samuel Supervisor", email: "auditor@fcng.test", role: "AUDITOR", department: "Quality Assurance" },
];

async function main() {
  if (password.length < 10) throw new Error("Set SEED_PASSWORD (min 10 chars) in backend/.env before seeding");
  for (const u of users) {
    await prisma.user.upsert({
      where: { email: u.email },
      update: {},
      create: { ...u, passwordHash: await bcrypt.hash(password, 12), walletAddress: Wallet.createRandom().address },
    });
  }
  console.log(`Seeded ${users.length} demo accounts (password from SEED_PASSWORD).`);
}
main().finally(() => prisma.$disconnect());
