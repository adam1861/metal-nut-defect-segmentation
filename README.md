# MetalScope · Metal Nut Defect Segmentation

**An end-to-end computer vision project: from annotated images to an interactive inspection app.**

[![CI](https://github.com/adam1861/metal-nut-defect-segmentation/actions/workflows/ci.yml/badge.svg)](https://github.com/adam1861/metal-nut-defect-segmentation/actions/workflows/ci.yml)
[![Code: MIT](https://img.shields.io/badge/code-MIT-b9ed7b)](LICENSE)
![Python 3.12](https://img.shields.io/badge/Python-3.12-3776AB)
![PyTorch](https://img.shields.io/badge/ML-PyTorch-EE4C2C)
![FastAPI](https://img.shields.io/badge/API-FastAPI-009688)
![React](https://img.shields.io/badge/UI-React-61DAFB)

A lightweight **U-Net** segments color anomalies and scratches on metal nuts.
**FastAPI** serves real checkpoint inference and a **React** interface for sample
selection, uploads, overlays, class masks, surface coverage and JSON reports.

[**Try the live demo →**](https://metalscope-adam1861.onrender.com) ·
[Model card](docs/MODEL_CARD.md) · [Evaluation results](metrics/metal_nut_test_metrics_colorscratch.json) ·
[Technical deep dive](PROJECT_TECHNICAL_OVERVIEW.md)

> Free hosting can take about a minute to wake up after inactivity. This is a
> non-commercial research prototype, not a validated production inspection system.

## What this project demonstrates

- **Data preparation:** pixel-level labels, deterministic class-wise partitioning,
  an auditable split manifest and checks for duplicate content across splits.
- **Modeling:** a custom three-class U-Net, weighted cross-entropy, optional
  augmentation and balanced sampling, validation-based checkpoint selection.
- **Evaluation:** per-class IoU/F1, binary defect metrics and image-level errors,
  with explicit discussion of class imbalance and false positives.
- **ML engineering:** checkpoint fingerprints, bounded uploads, readiness checks,
  CPU inference, containerization and GitHub Actions.
- **Product delivery:** a responsive inspection workbench with real model outputs,
  a clear distinction between coverage and confidence, and downloadable results.

## A quick look

![MetalScope inspection workbench with a real scratch segmentation result](docs/demo.png)

Screenshot includes MVTec AD imagery; see [attribution and licensing](NOTICE.md).

Choose **Color anomaly**, **Surface scratch**, or **Normal surface** in the demo,
then select **Run inspection**. Switch between original, overlay and class mask.
The samples are held-out images from the local custom test partition; their known
labels are shown for exploration, not as a guarantee of the model's prediction.

## Results and their limits

Saved results for the deployed color/scratch checkpoint, evaluated at 256 × 256:

| Metric | Held-out test result |
| --- | ---: |
| Mean IoU, defect classes only | **0.5092** |
| Macro F1, defect classes only | **0.6732** |
| Color anomaly IoU | 0.4567 |
| Scratch IoU | 0.5616 |
| Binary defect pixel precision / recall | 0.5831 / 0.8926 |
| Test images | **16** (5 normal, 5 color, 6 scratch) |

**This is supervised segmentation on a custom split**, not the standard
unsupervised MVTec AD benchmark: annotated images from the original test folders
are redistributed into train/validation/test. The recorded local split contains
259 / 12 / 16 images. The 97.78% pixel accuracy is background-dominated, so it is
not used as the headline score. The “any defect pixel” image-level rule produces
four false positives among five normal test images (TP 11 / FP 4 / FN 0 / TN 1).

A CPU reevaluation on 2026-12-09 reproduced the saved all-pixel confusion matrix
exactly; see [checkpoint verification](metrics/reproduced_test_cpu.json). The exact historical training configuration
is not fully recorded, and the small test set does not establish production
reliability. The [model card](docs/MODEL_CARD.md) explains the protocol,
limitations and next experiments. Metrics from older multiclass experiments or
`split=all` are not the deployed model's held-out evidence.

## Architecture

```mermaid
flowchart LR
  A[MVTec AD images + masks] --> B[Seeded supervised split]
  B --> C[256 × 256 + normalization]
  C --> D[Train U-Net / validation selection]
  D --> E[Checkpoint]
  F[React upload / samples] --> G[FastAPI]
  E --> G
  G --> H[Class mask + surface coverage]
  H --> I[Overlay / inspection report]
```

The UI and API share one origin in production. Otsu thresholding and connected
components estimate the nut surface; defect coverage is the predicted defect
area divided by that estimated surface area. It is **not confidence**. An
illustrative 30% rejection threshold is uncalibrated; ACCEPT can still contain
defects and must not be interpreted as a production safety decision.

## Run locally

Requires Python 3.12 and Node.js 22 (or use Docker).

```bash
git clone https://github.com/adam1861/metal-nut-defect-segmentation.git
cd metal-nut-defect-segmentation
python -m venv .venv
source .venv/bin/activate
# Windows PowerShell: .venv\Scripts\Activate.ps1
pip install torch==2.5.1 torchvision==0.20.1 --index-url https://download.pytorch.org/whl/cpu
pip install -r requirements.txt
uvicorn api.main:app --host 0.0.0.0 --port 8000
```

In another terminal:

```bash
cd frontend
npm ci
npm run dev
```

Open **http://localhost:3000**. Vite proxies API and sample requests to port 8000.
The active trained checkpoint is included, so retraining is not needed for the
demo. Optional settings are documented in [.env.example](.env.example); export
them in your shell or use Uvicorn's `--env-file .env` option.

### Docker: UI + API together

```bash
docker build -t metalscope .
docker run --rm -p 7860:7860 metalscope
```

Open **http://localhost:7860**. The container runs as an unprivileged user with
one worker and bounded CPU threads. `PORT` is configurable for hosted platforms.

## Reproduce the workflow

Download **metal_nut** from the [official MVTec AD dataset page](https://www.mvtec.com/research-teaching/datasets/mvtec-ad)
and extract it to `data/raw/metal_nut/` (containing `train/`, `test/`, `ground_truth/`).
Full datasets and generated masks are intentionally excluded from the current
Git tree; three attributed demo examples are included separately.

```bash
python -m training.preprocess_metal_nut \
  --raw-dir data/raw/metal_nut --processed-dir data/processed/metal_nut \
  --train-ratio 0.6 --val-ratio 0.2 --seed 42

python -m training.train_unet_metalnut \
  --data-dir data/processed/metal_nut --image-size 256 \
  --batch-size 4 --epochs 50 --lr 1e-4 --seed 42 \
  --weights-path models/retrained_unet.pth

python -m training.evaluate_unet_metalnut \
  --data-dir data/processed/metal_nut --weights-path models/retrained_unet.pth \
  --split test --image-size 256 --output-json metrics/retrained_test.json
```

These commands demonstrate the supported workflow; they do not claim exact
reproduction of the historical checkpoint. Save your configuration, environment
and hashes when running a new experiment. Use validation data for tuning and
reserve test data for final reporting. Use a new output directory or explicit
`--overwrite` when regenerating a dataset; do not mix old and new split files.

## API

| Endpoint | Purpose |
| --- | --- |
| `GET /health` | Readiness and model/device status |
| `POST /predict` | Multipart field `image`; segmentation and coverage results |
| `GET /examples/{name}.png` | Three attributed sample images |
| `GET /docs` | Interactive OpenAPI documentation |

```bash
curl -X POST http://localhost:8000/predict \
  -F 'image=@demo/examples/scratch.png'
```

Responses include `class_pixel_percentages`, `defect_ratio_on_nut`,
`defect_ratio_image`, pixel counts, `dominant_defect`, `quality_decision`, and
base64 PNG mask/overlay fields. Ratios are in **[0, 1]**, not percentages.
Limits: 8 MiB, 1 million decoded pixels, PNG/JPEG/WebP; HTTP 429 when another
inspection is running. Uploads are not written to disk by the application.

## Repository guide

```text
api/                  FastAPI inference + static UI serving
frontend/             React / Vite inspection interface
training/             Preprocessing, U-Net, training and evaluation
models/               Active checkpoint + SHA-256 metadata
data/split_manifest.json  Recorded split membership + image hashes
demo/examples/        Three attributed held-out images
metrics/              Saved evaluation JSON (including historical experiments)
docs/                 Model card and deployment notes
scripts/              Split audit
tests/               API, inference and data integrity checks
.github/              CI, issue and pull request templates
Dockerfile            Reproducible single-service deployment
```

## Verification and contribution

```bash
pip install -r requirements-dev.txt
python -m pytest -q
python scripts/audit_splits.py
ruff check api training tests scripts --select E9,F63,F7,F82
cd frontend && npm ci && npm run build
```

GitHub Actions runs backend tests with the real checkpoint, split audits and the
frontend production build. See [CONTRIBUTING.md](CONTRIBUTING.md).

## License and attribution

Original code and documentation: [MIT](LICENSE), © Adam Lachkar.
MVTec AD images and annotations: **CC BY-NC-SA 4.0**. Dataset assets and their
derived visualizations are not relicensed under MIT. The checkpoint is provided
for non-commercial research demonstration. See [NOTICE.md](NOTICE.md) for source
paths, attribution and licensing scope.

Built by [**Adam Lachkar**](https://github.com/adam1861).
