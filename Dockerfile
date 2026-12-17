# ---- build stage ----
FROM node:20-slim AS build
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
RUN npm run build

# ---- runtime stage ----
FROM node:20-slim
WORKDIR /app
ENV NODE_ENV=production \
    PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD=1

COPY package*.json ./
RUN npm ci --omit=dev

# Chromium plus its system dependencies for Playwright
RUN npx playwright install --with-deps chromium

COPY --from=build /app/dist ./dist

ENTRYPOINT ["node", "dist/index.js"]
