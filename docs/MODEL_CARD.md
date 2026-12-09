# Model card — MetalScope U-Net

## Purpose and scope

An educational prototype for **supervised pixel-level segmentation** of color
anomalies and scratches on metal nuts photographed in the MVTec AD setting.
It demonstrates model training, evaluation, API deployment and result inspection.
It has not been validated for production quality control or safety decisions.
Bent and flipped nuts are outside the supported label set.

## Model and preprocessing

- Custom U-Net, base width 32, four downsampling stages, bilinear upsampling.
- RGB input resized to 256 × 256 and normalized with ImageNet mean/std.
- Three output labels: 0 background/normal surface, 1 color anomaly, 2 scratch.
- Pixel classification uses argmax; masks are resized to the original size with
  nearest-neighbor interpolation. No probability calibration is performed.
- Checkpoint: `models/best_unet_metalnut_colorscratch.pth`.
- Training code supports Adam, weighted cross-entropy, optional geometric
  augmentation and optional class-balanced image sampling. Best validation loss
  selects the checkpoint. Historical training settings/logs are not fully captured;
  current CLI defaults must not be mistaken for verified checkpoint provenance.

## Dataset and split protocol

Source: [MVTec AD](https://www.mvtec.com/research-teaching/datasets/mvtec-ad),
metal_nut category, under CC BY-NC-SA 4.0 (see [NOTICE](../NOTICE.md)).
All original `train/good` images enter training. Within each of `test/good`,
`test/color` and `test/scratch`, sorted images are shuffled with a seeded Python
RNG, then redistributed using 60% / 20% / remaining proportions. Counts are
rounded down for training and validation. `bent` and `flip` are excluded.

**The original MVTec test annotations are used for supervised training.** This
changes the benchmark protocol; these results must not be compared directly to
standard unsupervised MVTec AD results. The saved report contains 16 held-out
images (5 normal, 5 color, 6 scratch). Split membership from the local processed
artifacts is recorded in `data/split_manifest.json`, including content hashes.
Duplicate content and split overlap can be checked with
`scripts/audit_splits.py`. Image-level partitioning does not establish separation
by physical part, acquisition session or camera.

## Saved evaluation

Source: [`metal_nut_test_metrics_colorscratch.json`](../metrics/metal_nut_test_metrics_colorscratch.json).
These are historical saved results, not a newly retrained model or independent
external validation. On 2026-12-09, a CPU reevaluation of the included checkpoint
on the existing 16 test images reproduced the historical all-pixel confusion
matrix exactly. See [verification with environment and hashes](../metrics/reproduced_test_cpu.json).
Nut-only metrics were not rerun. The checkpoint hash is recorded in `models/checkpoint.json`.

| Metric (all pixels; defects exclude background) | Value |
| --- | ---: |
| Mean defect IoU | 0.5092 |
| Defect macro F1 | 0.6732 |
| Binary defect pixel precision | 0.5831 |
| Binary defect pixel recall | 0.8926 |
| Color IoU | 0.4567 |
| Scratch IoU | 0.5616 |
| Pixel accuracy (background included) | 0.9778 |

Image-level “any defect pixel” detection: TP 11, FP 4, FN 0, TN 1. Thus 4 of
5 normal test images are false positives under that sensitive rule. High pixel
accuracy is dominated by background and is not the headline quality measure.
The report also includes nut-only metrics, which use an estimated surface mask.
Do not present metrics over `split=all` as held-out performance.

## Coverage and quality decisions

Otsu thresholding, connected components and small-hole filling estimate the nut
surface. The coverage denominator excludes the background and aims to preserve
the central hole, but is heuristic and can fail with unfamiliar illumination or
framing. If no surface is found, the current implementation falls back to the
whole image. Output `nut_pixel_count` permits inspection of the denominator.

The API flags `is_defective` when any defect pixel falls on the estimated nut.
Separately, an illustrative rule returns REJECT only above 30% surface coverage.
This threshold was not calibrated against business costs or expert acceptance
criteria. ACCEPT therefore does not imply defect-free. Coverage is an area ratio,
not confidence, defect probability, or a measure of structural integrity.

## Limitations and next experiments

- Sixteen test images are insufficient to establish deployment reliability.
- False positives, especially on normal surfaces, require explicit attention.
- Benchmark capture conditions differ from production lighting, parts and cameras.
- No calibrated uncertainty, out-of-distribution detection or part-presence check.
- The historical checkpoint's exact training configuration is not fully recorded.
- Next: capture config/environment/checkpoint lineage per run; calibrate thresholds
  on validation data; compare a simple baseline; run repeated seeds with confidence
  intervals; collect a larger independent test set; test camera and lighting shifts.

## Deployment and privacy

FastAPI serves the React build and inference on a single origin. Uploads are
limited to 8 MiB, 1 million pixels and PNG/JPEG/WebP formats. Only one inference
runs at a time; simultaneous requests receive HTTP 429. Images are processed in
memory and not saved by the application. Hosting infrastructure may log request
metadata. Use non-sensitive images in the public demo. Free hosting may sleep.
