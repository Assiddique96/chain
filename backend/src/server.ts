import { app } from "./app";
import { config } from "./config";
import { getStatus } from "./chain";

app.listen(config.port, async () => {
  console.log(`FORENSIC-CHAIN NG API listening on http://localhost:${config.port}`);
  const s = await getStatus();
  console.log(s.connected ? `Blockchain connected: chain ${s.chainId}, contract ${s.contractAddress}` : `WARNING blockchain not available: ${(s as any).error}`);
});
