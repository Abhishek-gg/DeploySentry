# AI Usage Log

This log distinguishes the limited Code0 assistance during the initial backend work from the later implementation completed with OpenAI Codex CLI.

## Code0 - initial backend foundation

I used the Code0 VS Code extension during the initial backend development. Code0 helped establish the basic backend foundation, and its available usage/quota was exhausted early in the project.

The repository history includes an initial `Backend foundation` commit (`6ac7655`). The foundation in that commit includes the root npm workspace setup, the server workspace and its Express application, `GET /api/health`, dotenv configuration, Mongoose connectivity, environment examples, and server startup with error handling and graceful shutdown. This describes the delivered foundation that Code0 assisted with; the commit history does not record Code0 prompts, individual interactions, or per-file tool attribution, so none are claimed here.

After that foundation was in place, I independently ran the backend, confirmed that it connected to MongoDB, and verified the health endpoint. These checks established that the initial server could start and respond as expected.

## OpenAI Codex CLI - continued development

After Code0's available usage was exhausted, I continued the remaining implementation with OpenAI Codex CLI. This later work includes authentication, service management, the health-check engine and worker, incident management, deployment tracking and correlation, the React dashboard, Docker Compose support, and GitHub Actions CI.

## Attribution summary

- **Code0 VS Code extension:** limited assistance with the initial backend foundation only.
- **OpenAI Codex CLI:** used for the remaining implementation after Code0 usage was exhausted.

No later feature work is attributed to Code0, and no Code0 prompts or interactions are represented as if they occurred.
