# DeploySentry Testing Report

This report summarizes automated checks and manual verification for the Frigga Cloud assessment. It is based on the repository test sources, workspace scripts, CI workflow, current Compose status, and verification runs recorded below.

## 1. Testing objectives

Testing focuses on the core behaviors required for the MVP: request validation, per-user authorization, persisted health-check results, SSRF defenses, incident state transitions, deployment records and correlation, and clear frontend status/error presentation. The checks also verify that the client builds and the Compose configuration can be parsed.

## 2. Testing environment and tools

The local verification run used:

- Node.js `v22.15.0` and npm `10.9.2`.
- MongoDB 7 from the running Docker Compose stack, with the server integration tests pointed at a dedicated local test database and a test-only JWT signing value.
- Node.js built-in `node:test` for server integration tests.
- Vitest for client tests.
- Vite for the production build.
- Docker Compose for configuration validation and local service inspection.

The server test files connect to MongoDB in `before` hooks and disconnect in `after` hooks. Test records are generated with unique identifiers and cleaned up during teardown.

## 3. Backend test coverage

There are 35 automated server tests across `services.test.js`, `healthChecks.test.js`, `incidents.test.js`, and `deployments.test.js`.

### Authentication

The integration tests create valid JWTs with the token utility and exercise authentication middleware through protected routes. They verify unauthenticated requests are rejected and that cross-user resources are not disclosed.

There are no dedicated automated tests for registration, login, duplicate registration, incorrect passwords, token expiry, or the `/api/auth/me` profile endpoint. Authentication controller behavior is therefore not covered as directly as the other backend modules.

### Service CRUD and ownership validation

Tests cover service creation and defaults, missing or forged fields, URL validation, listing only owned services, updating and deleting an owned service, 404 responses for another user's service, and rejection of unauthenticated requests.

### Health-check execution and SSRF protection

Tests cover a successful response, unsuccessful HTTP status, timeout, connection failure, health-history persistence, manual check authorization/ownership, and prevention of duplicate concurrent checks.

SSRF-related coverage includes rejection of invalid schemes and localhost, private/loopback/link-local IPv4 and IPv6 literals, metadata destinations, and a DNS result containing a non-public address. Redirects are treated as failures and are not followed. Health-check resolver and request dependencies are injected in tests; the automated suite does not send checks to real external services.

### Incident creation and recovery

Tests verify that an incident opens only after three consecutive failures, that success resets a shorter failure streak, and that further failures do not duplicate an open incident. Recovery tests cover the first success, resolution after the second consecutive success, a failure resetting recovery, and a later outage opening a new incident. Concurrent processing and authenticated ownership/filtering are also tested.

### Deployment tracking and correlation

Tests cover deployment creation and validation, listing and filtering, rejection of another user's service, and cross-user access protection. Correlation coverage confirms that a recent deployment for the same service appears as a temporal association while an older deployment and a deployment for another service are excluded.

## 4. Frontend test coverage

The client has four Vitest assertions in `client/src/lib/api.test.js`. They check API validation/error message presentation and distinct status styling for `UP`, `DOWN`, and unknown statuses.

These are focused helper-level tests. The repository does not currently include automated component, route, browser interaction, or frontend end-to-end tests.

## 5. Integration and end-to-end manual verification

The server tests are integration tests: each suite connects to MongoDB, starts the Express app on an ephemeral local port, and exercises API routes over HTTP. Health-check result tests use injected resolver/request functions, so they do not validate real outbound DNS or endpoint behavior.

The application was manually verified by the user running through Docker at <http://localhost:8097>. During this report's verification, the frontend root returned HTTP 200 and `/api/health` through the frontend proxy returned HTTP 200 with the API health response. This confirms those paths are reachable; it is not an automated browser end-to-end suite.

## 6. Docker Compose verification

`docker compose config --quiet` passed. The currently running Compose services (MongoDB, API, worker, and frontend) were reported healthy/running by `docker compose ps`.

Compose configuration validation checks the Compose model and environment-file resolution. By itself, it is not a complete automated container test and does not prove that images build, containers start, or application flows work. The current local stack and the two HTTP paths described above were checked separately.

## 7. GitHub Actions CI verification

The CI workflow uses Node.js 22, npm caching, a MongoDB 7 service with a health check, `npm ci`, `npm test --workspaces --if-present`, the client production build, and `docker compose config --quiet`. It does not start the application Compose stack.

The GitHub Actions API reported the latest `CI` run on `main` as completed with a successful conclusion for commit `50e460edd479bf4ce115ea3155e29415bd960ec1` (push run, 2026-12-18 UTC). This SHA matches the local `HEAD` checked for this report.

## 8. Test results and known limitations

The local verification run for this report passed:

| Check | Result |
| --- | --- |
| Server integration tests | 35 passed, 0 failed |
| Client tests | 4 passed, 0 failed |
| Client production build | Passed |
| `docker compose config --quiet` | Passed |
| Docker frontend `/` | HTTP 200 |
| Frontend-proxied `/api/health` | HTTP 200 |
| Latest GitHub Actions CI run for local `HEAD` | Completed successfully |

Known limitations:

- Authentication registration and login flows do not have dedicated automated tests.
- Frontend tests cover API error/status helpers only; there is no automated browser end-to-end coverage.
- The worker scheduler has no standalone test script. Workspace test execution runs the client and server suites; the worker and shared workspaces currently define no test scripts.
- Health-check tests simulate DNS and HTTP behavior through injected dependencies rather than testing real external networks.
- Compose configuration validation in CI does not build or start containers.
- Test output includes non-fatal Mongoose deprecation warnings for the `new` option in `findOneAndUpdate`; tests still pass.
- No code-coverage percentage is reported because coverage instrumentation is not configured.
