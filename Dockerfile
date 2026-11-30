FROM node:24-bookworm-slim AS base
WORKDIR /app
RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates && rm -rf /var/lib/apt/lists/*

FROM base AS dependencies
RUN npm install --global pnpm@10.33.0
COPY package.json pnpm-lock.yaml ./
RUN pnpm install --frozen-lockfile

FROM dependencies AS migrate
RUN chown -R node:node node_modules/.pnpm/@prisma+engines@*/node_modules/@prisma/engines
COPY prisma.config.ts ./
COPY prisma ./prisma
USER node
RUN DATABASE_URL=postgresql://localhost/build node_modules/.bin/prisma version
CMD ["node_modules/.bin/prisma", "migrate", "deploy"]

FROM dependencies AS build
COPY prisma.config.ts tsconfig.json ./
COPY prisma ./prisma
COPY src ./src
RUN DATABASE_URL=postgresql://localhost/build pnpm db:generate && pnpm build
RUN CI=true pnpm prune --prod

FROM base AS runtime
ENV NODE_ENV=production PORT=3333
COPY --from=build /app/package.json ./
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/dist ./dist
USER node
EXPOSE 3333
CMD ["node", "dist/server.js"]

# No Render Free, o container aplica as migrations antes de abrir a porta HTTP.
FROM migrate AS render
ENV NODE_ENV=production PORT=3333
COPY --from=build /app/dist ./dist
EXPOSE 3333
CMD ["/bin/sh", "-c", "node_modules/.bin/prisma migrate deploy && exec node dist/server.js"]
