FROM node:22-alpine AS builder
WORKDIR /app
COPY package.json package-lock.json ./
COPY apps/api/package.json apps/api/package.json
COPY apps/enterprise-web/package.json apps/enterprise-web/package.json
COPY apps/government-web/package.json apps/government-web/package.json
COPY packages/config/package.json packages/config/package.json
COPY packages/shared-types/package.json packages/shared-types/package.json
COPY packages/shared-validation/package.json packages/shared-validation/package.json
COPY packages/ui/package.json packages/ui/package.json
RUN npm ci
COPY . .
RUN npm run build:packages && npm run build --workspace @wtp/enterprise-web && npm run build --workspace @wtp/government-web

FROM nginx:1.27-alpine
COPY infrastructure/nginx/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=builder /app/apps/enterprise-web/dist /usr/share/nginx/html/enterprise
COPY --from=builder /app/apps/government-web/dist /usr/share/nginx/html/government
EXPOSE 80
