# MetalScope interface

React + Vite + Lucide. See the root [README](../README.md) for the complete app.

```bash
npm ci
npm run dev
```

Vite runs on port 3000 and proxies `/predict`, `/health` and `/examples` to the
local FastAPI server on port 8000. `npm run build` writes `build/`, which FastAPI
serves in Docker. `VITE_API_URL` optionally overrides the API origin at build time.

The interface supports sample selection, upload validation, prediction overlays,
class masks, coverage metrics and a downloadable JSON inspection report.
