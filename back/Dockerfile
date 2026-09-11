# Stage 1: Build
FROM node:22-alpine AS builder

WORKDIR /app

# Fichiers du workspace
COPY package*.json ./
COPY back/package*.json ./back/
COPY shared/package*.json ./shared/

RUN npm ci

# Sources
COPY shared ./shared
COPY back ./back

WORKDIR /app/back

RUN npm run build


# Stage 2: Production
FROM node:22-alpine

WORKDIR /app

# Fichiers nécessaires aux dépendances
COPY package*.json ./
COPY back/package*.json ./back/
COPY shared/package*.json ./shared/

RUN npm ci --omit=dev

# Application compilée
COPY --from=builder /app/back/dist ./back/dist

WORKDIR /app/back

EXPOSE 4181

CMD ["node", "dist/main"]