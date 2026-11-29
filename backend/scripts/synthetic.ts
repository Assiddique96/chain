/** Synthetic evidence only. IPs use documentation ranges (RFC 5737); no real data. */
export function syntheticLog(): Buffer {
  const lines: string[] = [];
  for (let i = 0; i < 200; i++) {
    const sec = String(i % 60).padStart(2, "0");
    lines.push(`2026-03-01T10:${String(Math.floor(i / 60)).padStart(2, "0")}:${sec}Z srv-demo sshd[${1000 + i}]: Failed password for invalid user test${i % 7} from 192.0.2.${i % 250} port ${40000 + i}`);
  }
  return Buffer.from(lines.join("\n") + "\n", "utf8");
}
/** Same file with a single word changed - used to demonstrate mismatch detection. */
export function modifiedLog(): Buffer {
  return Buffer.from(syntheticLog().toString("utf8").replace("Failed password for invalid user test4", "Accepted password for invalid user test4"), "utf8");
}
