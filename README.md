# DeploySentry

DeploySentry monitors registered services, records deployments, and manages incidents based on scheduled health checks.

## Docker evaluation environment

Requirements: Docker Engine/Desktop with the Docker Compose plugin.

1. Create the root environment file from the safe template and replace `JWT_SECRET` with a strong private value:

   ```sh
   cp .env.example .env
   ```

   PowerShell equivalent: `Copy-Item .env.example .env`. Do not commit `.env`.

2. Build and start MongoDB, the API, monitoring worker, and production frontend:

   ```sh
   docker compose up --build -d
   ```

3. Open the dashboard at <http://localhost:8097>. The frontend's Nginx server proxies `/api` requests to the API container. The API is also available at <http://localhost:5000/api/health>.

4. Check container health and logs:

   ```sh
   docker compose ps
   docker compose logs -f api worker
   ```

5. Stop the application while retaining MongoDB data:

   ```sh
   docker compose down
   ```

   To remove the database volume as well, run `docker compose down --volumes`.

Compose uses `mongodb://mongodb:27017/deploysentry` for the API and worker. MongoDB data persists in the `mongodb_data` named volume. MongoDB, API, and frontend health checks gate dependent service startup. The worker starts only after MongoDB and the API report healthy.

## Local development

Docker support does not change the existing npm workspace workflow. For local development, keep MongoDB available at the URI in `.env`, then run:

```sh
npm install
npm run dev --workspace=server
npm run dev --workspace=client
npm run start --workspace=worker
```

The Vite development server keeps its existing `/api` proxy to `http://localhost:5000`.

## Checks

Run all workspace tests and build the production client:

```sh
npm test --workspaces --if-present
npm run build --workspace=client
```

## Continuous integration

GitHub Actions runs on every branch push and on pull requests targeting `main`. The workflow uses Node.js 22 with npm caching, starts an official MongoDB 7 service container with a readiness health check for the integration tests, and supplies a dedicated `deploysentry_ci` test database URI plus a CI-only JWT signing value. It installs from the lockfile using `npm ci`, runs all workspace tests, builds the production client, and validates the Compose configuration with `docker compose config --quiet`. CI does not start the application Compose stack, use production credentials, or require repository secrets; it uses the non-secret `.env.example` only to satisfy Compose's environment-file requirement.