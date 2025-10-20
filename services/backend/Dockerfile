FROM node:20-alpine
WORKDIR /app
COPY package.json package-lock.json* ./
RUN npm ci
COPY tsconfig.json ./
COPY prisma ./prisma
COPY src ./src
RUN npm run build && npm run prisma:generate || true
ENV PORT=8787
EXPOSE 8787
CMD ["node", "dist/index.js"]