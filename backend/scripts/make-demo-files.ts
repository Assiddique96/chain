import fs from "fs";
import path from "path";
import { syntheticLog, modifiedLog } from "./synthetic";

const dir = path.resolve(__dirname, "../../demo");
fs.mkdirSync(dir, { recursive: true });
fs.writeFileSync(path.join(dir, "sample_evidence.txt"), syntheticLog());
fs.writeFileSync(path.join(dir, "sample_evidence_modified.txt"), modifiedLog());
console.log("Wrote demo/sample_evidence.txt and demo/sample_evidence_modified.txt (synthetic)");
