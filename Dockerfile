# Single-container demo image: Hardhat local chain + API + built web app (for Render's free tier).
# The chain, database schema and demo accounts are rebuilt on every start (see deploy/start.sh).
FROM node:20-bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates && rm -rf /var/lib/apt/lists/*
ENV HARDHAT_DISABLE_TELEMETRY_PROMPT=true NODE_ENV=production
WORKDIR /app
COPY . .

# Install with dev dependencies on purpose: the API runs through tsx and Hardhat is a dev dependency.
RUN cd contracts && NODE_ENV=development npm install && npx hardhat compile
RUN cd backend && NODE_ENV=development npm install && npx prisma generate
RUN cd frontend && NODE_ENV=development npm install && npx vite build

RUN sed -i 's/\r$//' deploy/start.sh && chmod +x deploy/start.sh
EXPOSE 10000
CMD ["sh", "deploy/start.sh"]
