FROM node:22-alpine AS dependencies
WORKDIR /app

COPY package.json package-lock.json ./
COPY server/package.json ./server/package.json
COPY worker/package.json ./worker/package.json
COPY shared/package.json ./shared/package.json
COPY client/package.json ./client/package.json

RUN npm ci --omit=dev --workspace=@deploysentry/server --workspace=@deploysentry/worker --include-workspace-root=false

FROM node:22-alpine AS runtime
ENV NODE_ENV=production
WORKDIR /app

COPY --from=dependencies --chown=node:node /app/node_modules ./node_modules
COPY --chown=node:node package.json ./package.json
COPY --chown=node:node server/package.json ./server/package.json
COPY --chown=node:node server/src ./server/src
COPY --chown=node:node worker/package.json ./worker/package.json
COPY --chown=node:node worker/src ./worker/src
COPY --chown=node:node shared/package.json ./shared/package.json
COPY --chown=node:node shared/src ./shared/src

USER node
EXPOSE 5000
CMD ["npm", "run", "start", "--workspace=@deploysentry/server"]
