# ---------- OMEGA / LesExpats backend ----------
# Production image. Build context: ./backend
#
# Rules (see docs/ai-coo/ZERO_COST_DEPLOYMENT_PLAN.md):
#   - reproducible install from package-lock.json (npm ci)
#   - NO `prisma db push`, NO seed, NO migration at container start.
#     Migrations run explicitly: GitHub Actions "DB migrate" workflow
#     (manual) or `npm run db:migrate:deploy` from a trusted machine.
FROM node:20-alpine

WORKDIR /app
# Prisma engines need OpenSSL on alpine
RUN apk add --no-cache openssl

# Install exact versions (prisma CLI is a runtime dependency so the
# generate step never fetches an unpinned version through npx).
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --no-audit --no-fund

# Generate the Prisma client for this platform at build time
COPY prisma ./prisma
RUN npx --no-install prisma generate

COPY src ./src

ENV NODE_ENV=production
USER node
EXPOSE 4000

# Liveness only — /api/live never touches the database, so health probes do
# not keep a scale-to-zero database (Neon Free) awake.
HEALTHCHECK --interval=30s --timeout=5s --start-period=30s --retries=5 \
  CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||4000)+'/api/live').then(r=>{if(!r.ok)process.exit(1)}).catch(()=>process.exit(1))"

CMD ["node", "src/server.js"]
