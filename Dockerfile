# Single-container demo image: Hardhat local chain + API + built web app (for Render's free tier).
# The chain, database schema and demo accounts are rebuilt on every start (see deploy/start.sh).
FROM node:20-bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates && rm -rf /var/lib/apt/lists/*

ENV HARDHAT_DISABLE_TELEMETRY_PROMPT=true \
    NODE_ENV=development \
    NODE_OPTIONS="--max-old-space-size=1536"

WORKDIR /app
COPY . .

# Remove any host node_modules/package-lock.json in contracts so npm installs native Linux bindings (@nomicfoundation/edr-linux-x64-gnu)
RUN cd contracts && rm -rf node_modules package-lock.json && npm install && npx hardhat compile
RUN cd backend && npm install && npx prisma generate
RUN cd frontend && npm install && npx vite build

RUN sed -i 's/\r$//' deploy/start.sh && chmod +x deploy/start.sh

# Switch to production mode and set balanced runtime RAM for Render's 512MB free tier
ENV NODE_ENV=production \
    NODE_OPTIONS="--max-old-space-size=320"

EXPOSE 10000
CMD ["sh", "deploy/start.sh"]
