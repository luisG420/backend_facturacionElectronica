FROM node:22-bookworm-slim
WORKDIR /app
RUN apt-get update && apt-get install -y --no-install-recommends openssl chromium fonts-liberation && rm -rf /var/lib/apt/lists/*
COPY package*.json .puppeteerrc.cjs ./
RUN npm ci --omit=dev
COPY . .
RUN mkdir -p /app/storage/whatsapp && chown -R node:node /app/storage
ENV HOST=0.0.0.0 OPENSSL_BIN=openssl WHATSAPP_BROWSER_PATH=/usr/bin/chromium
EXPOSE 3000
USER node
CMD ["node", "src/server.js"]
