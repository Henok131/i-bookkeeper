FROM node:20-alpine AS builder
WORKDIR /app
COPY package.json package-lock.json* ./
# Install with dev dependencies for TypeScript build and Prisma generate
RUN npm ci
COPY tsconfig.json ./
COPY prisma ./prisma
COPY src ./src
# Build TS and generate Prisma client if schema present
RUN npm run build && npm run prisma:generate || true
# Prune dev dependencies but keep generated client
RUN npm prune --omit=dev

FROM node:20-alpine AS runner
WORKDIR /app
# Copy pruned node_modules and built dist from builder
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/dist ./dist
COPY --from=builder /app/package.json ./package.json
ENV NODE_ENV=production
ENV PORT=8787
EXPOSE 8787
CMD ["node", "dist/index.js"]