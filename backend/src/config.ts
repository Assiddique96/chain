import "dotenv/config";
import path from "path";

const get = (key: string, fallback?: string): string => {
  const v = process.env[key] ?? fallback;
  if (v === undefined || v === "") throw new Error(`Missing required environment variable ${key}`);
  return v;
};

export const config = {
  port: Number(get("PORT", "4000")),
  nodeEnv: get("NODE_ENV", "development"),
  corsOrigin: get("CORS_ORIGIN", "http://localhost:5173"),
  jwtSecret: get("JWT_SECRET"),
  jwtExpiresIn: get("JWT_EXPIRES_IN", "8h"),
  storageDir: path.resolve(get("STORAGE_DIR", "./storage")),
  maxUploadBytes: Number(get("MAX_UPLOAD_MB", "10")) * 1024 * 1024,
  rpcUrl: get("CHAIN_RPC_URL", "http://127.0.0.1:8545"),
  signerKey: get("CHAIN_SIGNER_PRIVATE_KEY"),
};

if (config.jwtSecret.length < 32) throw new Error("JWT_SECRET must be at least 32 characters");
export const isProd = config.nodeEnv === "production";
