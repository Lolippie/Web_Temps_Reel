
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

# Copie du moteur natif Prisma dans dist
RUN cp /app/back/generated/prisma/libquery_engine-linux-musl-openssl-3.0.x.so.node \
       /app/back/dist/generated/prisma/


# =========================
# Stage 2 : PRODUCTION
# =========================
FROM node:22-alpine AS production

WORKDIR /app

# Configuration des workspaces
COPY package*.json ./
COPY back/package*.json ./back/
COPY shared/package*.json ./shared/

# Installation des dépendances de production
RUN npm ci --omit=dev

# Copie du backend compilé
COPY --from=builder /app/back/dist ./back/dist

# Copie du package shared compilé
COPY --from=builder /app/shared/dist ./shared/dist

# Configuration du répertoire backend
WORKDIR /app/back

EXPOSE 4181

CMD ["node", "dist/src/main.js"]
