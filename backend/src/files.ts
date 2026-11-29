import crypto from "crypto";
import fs from "fs/promises";
import path from "path";
import { config } from "./config";
import { HttpError } from "./middleware";

export const sha256 = (buf: Buffer | Uint8Array): string => crypto.createHash("sha256").update(buf).digest("hex");

// Allow-list of evidence file types. Executables and scripts are deliberately excluded.
const ALLOWED: Record<string, { mime: string[]; magic?: number[] }> = {
  ".txt": { mime: ["text/plain"] }, ".log": { mime: ["text/plain"] }, ".csv": { mime: ["text/csv", "text/plain", "application/vnd.ms-excel"] },
  ".json": { mime: ["application/json", "text/plain"] }, ".eml": { mime: ["message/rfc822", "text/plain"] },
  ".pdf": { mime: ["application/pdf"], magic: [0x25, 0x50, 0x44, 0x46] },
  ".png": { mime: ["image/png"], magic: [0x89, 0x50, 0x4e, 0x47] },
  ".jpg": { mime: ["image/jpeg"], magic: [0xff, 0xd8, 0xff] }, ".jpeg": { mime: ["image/jpeg"], magic: [0xff, 0xd8, 0xff] },
  ".zip": { mime: ["application/zip", "application/x-zip-compressed"], magic: [0x50, 0x4b] },
  ".docx": { mime: ["application/vnd.openxmlformats-officedocument.wordprocessingml.document", "application/zip"], magic: [0x50, 0x4b] },
  ".xlsx": { mime: ["application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", "application/zip"], magic: [0x50, 0x4b] },
  ".bin": { mime: ["application/octet-stream"] }, ".img": { mime: ["application/octet-stream"] }, ".pcap": { mime: ["application/octet-stream", "application/vnd.tcpdump.pcap"] },
};
export const ALLOWED_EXTENSIONS = Object.keys(ALLOWED);

export function sanitizeFilename(name: string): string {
  return path.basename(name).replace(/[\x00-\x1f<>:"/\\|?*]/g, "_").slice(0, 200) || "unnamed";
}

/** Validates extension, declared MIME type and (where applicable) magic bytes. */
export function validateUpload(file: Express.Multer.File | undefined): Express.Multer.File {
  if (!file) throw new HttpError(400, "An evidence file is required");
  if (file.size === 0) throw new HttpError(400, "Empty files cannot be registered as evidence");
  const ext = path.extname(file.originalname).toLowerCase();
  const rule = ALLOWED[ext];
  if (!rule) throw new HttpError(400, `File type '${ext || "unknown"}' is not allowed. Allowed: ${ALLOWED_EXTENSIONS.join(", ")}`);
  if (!rule.mime.includes(file.mimetype) && file.mimetype !== "application/octet-stream")
    throw new HttpError(400, `Declared content type '${file.mimetype}' does not match '${ext}'`);
  if (rule.magic && !rule.magic.every((b, i) => file.buffer[i] === b))
    throw new HttpError(400, `File content does not look like a valid '${ext}' file`);
  return file;
}

/** Stores a file off-chain under a random server-generated name (never the user's filename),
 *  then marks it read-only so the application cannot overwrite it by accident. */
export async function storeFile(buf: Buffer): Promise<string> {
  await fs.mkdir(config.storageDir, { recursive: true });
  const ref = `${crypto.randomUUID()}.bin`;
  const full = path.join(config.storageDir, ref);
  await fs.writeFile(full, buf, { flag: "wx", mode: 0o444 });
  return ref;
}
export const readStored = (ref: string) => fs.readFile(path.join(config.storageDir, path.basename(ref)));
export const removeStored = (ref: string) => fs.unlink(path.join(config.storageDir, path.basename(ref))).catch(() => undefined);
export const storedPath = (ref: string) => path.join(config.storageDir, path.basename(ref));
