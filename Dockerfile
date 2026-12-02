# Single-container production image (Frontend dist/ + Express API /api/v1)
# Ready for Google Cloud Run, Railway, Fly.io or Docker
FROM node:22-alpine

WORKDIR /app

# Install dependencies cleanly
COPY package.json package-lock.json* .npmrc* ./
RUN npm ci --legacy-peer-deps || npm install --legacy-peer-deps

# Copy application source & embedded Open Budget / Strategy datasets
COPY . .

# Build optimized Vite frontend into ./dist
RUN npm run build

ENV NODE_ENV=production
ENV PORT=8080

EXPOSE 8080

CMD ["npm", "start"]
