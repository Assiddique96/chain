#!/bin/sh
# Boot sequence for the demo container. Everything is rebuilt each start because the local chain
# lives in memory and Render's free filesystem is not persistent.
set -e

cd /app/contracts
echo "[1/5] starting local Hardhat chain (127.0.0.1 only)"
./node_modules/.bin/hardhat node --hostname 127.0.0.1 --port 8545 &
CHAIN_PID=$!

echo "[2/5] waiting for the chain"
until node -e "fetch('http://127.0.0.1:8545',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({jsonrpc:'2.0',id:1,method:'eth_chainId',params:[]})}).then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))" 2>/dev/null; do
  if ! kill -0 $CHAIN_PID 2>/dev/null; then
    echo "ERROR: Hardhat node exited unexpectedly!"
    exit 1
  fi
  sleep 1
done

echo "[3/5] deploying the contract"
./node_modules/.bin/hardhat run scripts/deploy.ts --network localhost --no-compile

cd /app/backend
echo "[4/5] resetting the database schema and seeding demo accounts"
./node_modules/.bin/prisma db push --force-reset --skip-generate --accept-data-loss
npm run seed

echo "[5/5] starting the API and web app on port ${PORT:-10000}"
exec npm start
