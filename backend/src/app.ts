import express from "express";
import fs from "fs";
import path from "path";
import helmet from "helmet";
import cors from "cors";
import cookieParser from "cookie-parser";
import { config } from "./config";
import { errorHandler } from "./middleware";
import { authRouter } from "./routes/auth";
import { usersRouter } from "./routes/users";
import { casesRouter } from "./routes/cases";
import { evidenceRouter, transfersRouter, examinationsRouter, verificationsRouter } from "./routes/evidence";
import { dashboardRouter, blockchainRouter, auditRouter, settingsRouter } from "./routes/system";
import { reportsRouter } from "./routes/reports";

export const app = express();
app.set("trust proxy", 1);
app.use(helmet());
app.use(cors({ origin: config.corsOrigin, credentials: true }));
app.use(express.json({ limit: "100kb" }));
app.use(cookieParser());

app.get("/api/health", (_req, res) => res.json({ ok: true }));
app.use("/api/auth", authRouter);
app.use("/api/users", usersRouter);
app.use("/api/cases", casesRouter);
app.use("/api/evidence", evidenceRouter);
app.use("/api/transfers", transfersRouter);
app.use("/api/examinations", examinationsRouter);
app.use("/api/verifications", verificationsRouter);
app.use("/api/dashboard", dashboardRouter);
app.use("/api/blockchain", blockchainRouter);
app.use("/api/audit", auditRouter);
app.use("/api/settings", settingsRouter);
app.use("/api/reports", reportsRouter);
app.use("/api", (_req, res) => res.status(404).json({ error: "Not found" }));

// Optional single-origin deployment: if the front end has been built, serve it from this server
// (used by the Docker/Render setup so cookies stay same-origin). Does nothing in local development.
const frontendDist = path.resolve(__dirname, "../../frontend/dist");
if (fs.existsSync(path.join(frontendDist, "index.html"))) {
  app.use(express.static(frontendDist));
  app.get("*", (_req, res) => res.sendFile(path.join(frontendDist, "index.html")));
}
app.use(errorHandler);
