# Deployment

The application is packaged as one Docker web service. FastAPI serves both
inference and the compiled React assets; no separate frontend host or public API
origin is required. One worker and one PyTorch thread reduce memory pressure.

## Render

- Source: this GitHub repository, `main`.
- Runtime: Docker, `Dockerfile` at the repository root.
- Plan: Free, Frankfurt region.
- Start: container CMD; binds `0.0.0.0` on Render's injected `PORT`.
- Readiness: `GET /health` reports whether the checkpoint loaded.
- Data: no database, disk, credentials or paid model provider needed.

Free instances sleep after inactivity, so opening the demo may take about a
minute. CPU inference can be slower than local execution. Only one inspection
runs at a time; additional concurrent requests receive a retryable HTTP 429.
Keep one process: additional workers duplicate the model in memory.

The Docker build installs pinned CPU PyTorch wheels before other Python packages,
uses `npm ci` for a locked frontend build, copies only the active checkpoint,
and runs as a non-root user. Full training datasets are not part of the image.

Verify a deployment by checking its terminal `live` status, fetching `/health`,
opening the UI, and posting `demo/examples/scratch.png` to `/predict`. Merely
creating a service does not establish that the model is deployed successfully.

## Hugging Face alternative

The same Dockerfile is compatible with Docker Spaces using `sdk: docker` and
`app_port: 7860` in the Space README metadata. A Space creation attempt in this
session was rejected by the account's billing requirements, so Render is used.
