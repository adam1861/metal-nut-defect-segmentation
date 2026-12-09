# Contributing

Open an issue describing a reproducible bug or a proposed experiment. For code
changes, use a branch and pull request with a concise motivation and validation.
Do not commit datasets, credentials, generated builds or unrelated checkpoints.
Keep the MVTec attribution on any sample images or derived visualizations.

```bash
python -m venv .venv
source .venv/bin/activate
pip install torch==2.5.1 torchvision==0.20.1 --index-url https://download.pytorch.org/whl/cpu
pip install -r requirements-dev.txt
python -m pytest -q
ruff check api training tests scripts --select E9,F63,F7,F82
cd frontend
npm ci
npm run build
```

For ML changes, report the seed, data split, model and preprocessing settings,
checkpoint hash and held-out per-class IoU/F1. Tune on validation data, keep the
test split untouched, and discuss false positives rather than relying on pixel
accuracy alone. See the [model card](docs/MODEL_CARD.md).
