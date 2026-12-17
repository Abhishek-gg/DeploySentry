FROM node:22-alpine AS build
WORKDIR /app

COPY package.json package-lock.json ./
COPY client/package.json ./client/package.json
COPY server/package.json ./server/package.json
COPY worker/package.json ./worker/package.json
COPY shared/package.json ./shared/package.json
RUN npm ci --workspace=@deploysentry/client

COPY client/ ./client/
RUN npm run build --workspace=@deploysentry/client

FROM nginx:1.27-alpine AS runtime
COPY client/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/client/dist /usr/share/nginx/html
EXPOSE 80
