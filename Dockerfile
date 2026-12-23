FROM node:20-bookworm-slim
WORKDIR /app
RUN corepack enable
# install first (cached until deps change); frozen lockfile = exactly what is committed
COPY package.json pnpm-lock.yaml .npmrc ./
RUN pnpm install --frozen-lockfile
COPY . .
RUN pnpm build
ENV NODE_ENV=production
CMD ["pnpm", "start"]
