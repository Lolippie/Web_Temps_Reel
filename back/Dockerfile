
# =========================
# Stage 1 : BUILD
# =========================
FROM node:22-alpine AS builder

WORKDIR /app

# Configuration des workspaces
COPY package*.json ./
COPY back/package*.json ./back/
COPY shared/package*.json ./shared/

# Installation des dépendances
RUN npm ci

# Copie des sources
COPY shared ./shared
COPY back ./back

# Compilation du package shared
WORKDIR /app/shared
RUN npm run build

# Génération du client Prisma
WORKDIR /app/back
RUN npx prisma generate --schema=prisma/schema.prisma

# Compilation NestJS
RUN npm run build

# Copie du moteur natif Prisma dans dist.
# Son nom dépend de l'architecture de la machine (x86_64 : linux-musl-openssl-3.0.x,
# ARM / Mac Apple Silicon : linux-musl-arm64-openssl-3.0.x), d'où le motif.
RUN cp /app/back/generated/prisma/libquery_engine-*.so.node \
       /app/back/dist/generated/prisma/


# =========================
# Stage 2 : PRODUCTION
# =========================
FROM node:22-alpine AS production

WORKDIR /app

COPY package*.json ./
COPY back/package*.json ./back/
COPY shared/package*.json ./shared/

RUN npm ci

COPY --from=builder /app/back/dist ./back/dist
COPY --from=builder /app/shared/dist ./shared/dist

# Fichiers Prisma
COPY --from=builder /app/back/prisma ./back/prisma
COPY --from=builder /app/back/prisma.config.ts ./back/prisma.config.ts

WORKDIR /app/back

EXPOSE 4181

CMD ["sh", "-c", "npx prisma migrate deploy && npx prisma db seed && node dist/src/main.js"]