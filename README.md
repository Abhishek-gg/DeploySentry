# DeploySentry

DeploySentry is a deployment monitoring and incident intelligence application. Register HTTP health endpoints, review persisted check history, record releases, and track incidents when a service remains unhealthy.

## Application Screenshots

### Dashboard

A summary of service health, open incidents, and recent deployment activity.

![DeploySentry dashboard overview](docs/screenshots/Dashboard.png)

### Service details

Current service status, configuration, and persisted health-check history.

![Service details and health-check history](docs/screenshots/Service%20details.png)

### Deployments

Record a release and review deployment history by service, environment, and status.

![Deployment tracking and history](docs/screenshots/Deployments.png)

## Problem and features

Service outages are easy to miss, while release timelines and health signals often live in separate tools. DeploySentry brings those signals into one dashboard:

- Account registration and login with JWT-based API authentication.
- Per-user service registration, health URL configuration, check intervals, and health history.
- Scheduled and manually triggered HTTP(S) health checks with response timing and persisted results.
- Incident creation after sustained failures and automatic resolution after recovery.
- Manual deployment records with environment, version, status, and optional commit hash.
- Possible deployment associations when a deployment preceded an incident; these are temporal context, not proof of cause.
- Responsive dashboard for services, checks, incidents, and deployments.

## Architecture

```mermaid
flowchart LR
    subgraph Client["User interface"]
        direction TB
        Browser["Browser"]
        Frontend["React frontend<br/>Vite / Nginx"]
        Browser -->|Dashboard| Frontend
    end

    subgraph Runtime["DeploySentry processes"]
        direction TB
        API["Express API"]
        Worker["Independent Node.js monitoring worker<br/>node-cron"]
    end

    Mongo[("MongoDB")]
    Services["Registered external HTTP(S) endpoints"]

    Frontend -->|"REST requests (/api)"| API
    API -->|"Mongoose queries and updates"| Mongo
    Worker -->|"Read active service configuration"| Mongo
    Mongo -->|"Service configuration"| Worker
    Worker -->|"Persist health checks and incident state"| Mongo
    Worker -->|"Scheduled health probes"| Services

    classDef client fill:#eff6ff,stroke:#2563eb,color:#1e3a8a
    classDef backend fill:#ecfeff,stroke:#0891b2,color:#164e63
    classDef database fill:#f0fdf4,stroke:#16a34a,color:#14532d
    classDef external fill:#fff7ed,stroke:#ea580c,color:#7c2d12
    class Browser,Frontend client
    class API,Worker backend
    class Mongo database
    class Services external
```

The npm workspace contains `client`, `server`, `worker`, and `shared`. The worker runs independently from the API and shares server models and health-check processing code.

## Tech stack

- **Frontend:** React, Vite, JavaScript ES modules, Tailwind CSS, React Router, TanStack Query, Axios
- **API:** Node.js 22, Express, Mongoose, Zod, bcryptjs, JSON Web Tokens
- **Worker:** Node.js, node-cron
- **Database:** MongoDB
- **Container setup:** Docker Compose, Nginx
- **Checks:** Node.js test runner for server integration tests; Vitest for client tests; GitHub Actions CI

## Application workflow

1. Register and authenticate. The API validates request data and issues a signed JWT.
2. Register a service with its HTTP(S) health URL and an interval of at least 30 seconds. The service is owned by the authenticated user.
3. The worker polls for active services, schedules checks according to each interval, and prevents concurrent checks for the same service. Requests have an 8-second timeout, do not follow redirects, and discard response bodies.
4. HTTP 2xx responses are recorded as `UP`. Redirects, other HTTP statuses, unsafe destinations, timeouts, and connection failures are recorded as `DOWN`.
5. Three consecutive `DOWN` checks open an incident. A successful check before the threshold resets the failure streak. Two consecutive `UP` checks resolve an open incident; a failure during recovery resets the recovery count. This state is persisted in MongoDB.
6. Record deployments manually against an owned service. When an incident opens, deployments for that service from the preceding 30 minutes are attached as possible temporal associations. They are not confirmed causes.

## Local development

Requirements: Node.js 22, npm, and a MongoDB instance reachable from the development machine.

1. Create the root environment file and set a private JWT signing secret:

   ```sh
   cp .env.example .env
   ```

   PowerShell: `Copy-Item .env.example .env`. Edit `.env` before starting the API. Do not commit it.

2. Install the locked workspace dependencies:

   ```sh
   npm ci
   ```

3. Start the API, worker, and client in separate terminals:

   ```sh
   npm run dev --workspace=server
   ```

   ```sh
   npm run start --workspace=worker
   ```

   ```sh
   npm run dev --workspace=client
   ```

The Vite development server proxies `/api` to `http://localhost:5000`. The API health endpoint is `http://localhost:5000/api/health`.

## Docker Compose

Requirements: Docker Engine/Desktop and the Docker Compose plugin.

1. Create `.env` from the template and replace the placeholder `JWT_SECRET` with a strong private value:

   ```sh
   cp .env.example .env
   ```

2. Build and start MongoDB, API, worker, and the production frontend:

   ```sh
   docker compose up --build -d
   ```

3. Open the dashboard at <http://localhost:8097>. Nginx serves the built frontend on container port 80 and proxies `/api` to the API service. The API is also published at <http://localhost:5000/api/health>.

4. Check service state and logs:

   ```sh
   docker compose ps
   docker compose logs -f api worker frontend
   ```

5. Stop the stack while keeping MongoDB data:

   ```sh
   docker compose down
   ```

MongoDB data is stored in the `mongodb_data` named volume. Compose health checks gate API and frontend startup; the worker waits for healthy MongoDB and API services. Inside Compose, the API and worker connect to `mongodb://mongodb:27017/deploysentry`. Compose publishes MongoDB on host port 27017 for local use. To remove the persisted database as well as stop the containers, run `docker compose down --volumes`.

## Environment variables

Copy `.env.example` to `.env` and configure these root-level variables:

| Variable | Purpose | Example in template |
| --- | --- | --- |
| `PORT` | API listen port | `5000` |
| `MONGODB_URI` | MongoDB connection string for local development | `mongodb://127.0.0.1:27017/deploysentry` |
| `JWT_SECRET` | Private signing key for authentication tokens | Placeholder; replace before running |
| `JWT_EXPIRES_IN` | Token lifetime accepted by the API | `1h` |

Docker Compose overrides `MONGODB_URI` with the internal MongoDB service URL. Keep real secrets in `.env` or a deployment secret manager; never commit them.

## Tests and build

The server integration tests use MongoDB and require `MONGODB_URI` and `JWT_SECRET` in the environment. Their setup connects to MongoDB and their teardown closes the connection. The client tests do not require a backend server.

```sh
npm test --workspaces --if-present
npm run build --workspace=client
```

Validate the Compose file without starting containers. If you have not created the root `.env` file yet, copy the safe template first; keep an existing `.env` instead of overwriting local settings.

```sh
cp .env.example .env
docker compose config --quiet
```

On PowerShell, use `Copy-Item .env.example .env` for the copy step.

## CI

[`.github/workflows/ci.yml`](.github/workflows/ci.yml) runs on every branch push and on pull requests targeting `main`. It uses Node.js 22 and npm caching, starts an official MongoDB 7 service with a health check, installs using `npm ci`, runs workspace tests, builds the frontend, and validates Compose with `docker compose config --quiet`. CI uses a dedicated test database and CI-only signing value; it does not start the application stack or require repository secrets.

## Security

- Protected API routes require a valid Bearer JWT. Passwords are hashed with bcryptjs, and password hashes are excluded from API responses.
- Service, incident, and deployment queries are scoped to the authenticated user. Deployment creation also verifies ownership of the referenced service; foreign-owned resources return not found.
- Zod schemas validate request inputs. Health URL validation accepts HTTP(S), rejects localhost and known private, loopback, link-local, reserved, and metadata destinations, and does not make a request during registration.
- The health-check executor resolves DNS before connecting, rejects a destination if any resolved address is non-public, and pins the connection to a checked address. It does not follow redirects.

## Current limitations and future improvements

- Deployments are entered manually; webhook ingestion and integrations with source control or deployment platforms are not implemented.
- Incident-deployment associations are based only on service and the preceding 30-minute window. They do not establish causality, and deployments recorded after an incident opens are not added.
- The application provides dashboard visibility, but alert delivery and notification integrations are not implemented.
- The Compose configuration is intended for local development and evaluation. MongoDB is unauthenticated and published on the host; production use needs private database access, authentication, managed secrets, and an appropriately hardened deployment environment.

## Documentation

- [AI-Assisted Development Report](docs/AI_USAGE_LOG.md) - summarizes the limited Code0 assistance and the subsequent development with OpenAI Codex CLI.
- [Testing Report](docs/TESTING_REPORT.md) - summarizes automated coverage, manual verification, CI results, and known testing limitations.
