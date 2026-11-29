FROM node:22-bookworm-slim AS builder
WORKDIR /app

RUN npm install -g npm@latest

COPY package.json ./
COPY front/package.json ./front/
COPY shared/package.json ./shared/

RUN rm -f package-lock.json && npm install

COPY shared ./shared
COPY front ./front

WORKDIR /app/front
RUN npm run build -- --configuration production

FROM nginx:alpine
COPY --from=builder /app/front/dist/*/browser /usr/share/nginx/html
COPY front/nginx.conf /etc/nginx/conf.d/default.conf
EXPOSE 80
CMD ["nginx", "-g", "daemon off;"]